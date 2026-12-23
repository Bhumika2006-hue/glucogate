"""Leakage-aware diabetes screening with an option to answer "not sure".

Usage:  python run_experiment.py <data folder> <output folder>

Data folder:
  diabetes_data_upload.csv  UCI Early Stage Diabetes Risk Prediction (dataset 529)
  pima.arff                 Pima Indians Diabetes (OpenML dataset 37)

All model settings are fixed here in advance. Nothing is tuned on test results.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold
from sklearn.neighbors import NearestNeighbors
from sklearn.preprocessing import StandardScaler

REPEATS, FOLDS = 10, 5
ALPHAS = (0.10, 0.05)
MODELS = ("Logistic regression", "Random forest", "Gradient boosting", "Soft-voting ensemble")


def load_uci(folder):
    d = pd.read_csv(folder / "diabetes_data_upload.csv")
    y = (d.pop("class") == "Positive").astype(int).to_numpy()
    X = d.replace({"Yes": 1, "No": 0, "Male": 1, "Female": 0}).to_numpy(dtype=float)
    _, groups = np.unique(X, axis=0, return_inverse=True)   # identical answers share a group
    return X, y, groups.ravel()


def load_pima(folder):
    lines = (folder / "pima.arff").read_text().splitlines()
    start = next(i for i, s in enumerate(lines) if s.strip().lower() == "@data") + 1
    rows = [s.split(",") for s in lines[start:] if s.strip() and not s.startswith("%")]
    X = np.array([r[:-1] for r in rows], dtype=float)
    y = np.array([r[-1].strip() == "tested_positive" for r in rows], dtype=int)
    for col in (1, 2, 3, 4, 5):          # zero means "not measured" in these columns
        X[X[:, col] == 0, col] = np.nan
    return X, y


def impute(train, other):
    med = np.nanmedian(train, axis=0)
    return np.where(np.isnan(train), med, train), np.where(np.isnan(other), med, other)


def smote(X, y, seed, k=5):
    """Add synthetic minority rows until the two classes are the same size."""
    rng = np.random.default_rng(seed)
    counts = np.bincount(y)
    minority = int(np.argmin(counts))
    extra = counts.max() - counts.min()
    Xm = X[y == minority]
    Z = StandardScaler().fit(X).transform(Xm)
    near = NearestNeighbors(n_neighbors=k + 1).fit(Z).kneighbors(Z, return_distance=False)[:, 1:]
    base = rng.integers(0, len(Xm), extra)
    mate = near[base, rng.integers(0, k, extra)]
    new = Xm[base] + rng.random((extra, 1)) * (Xm[mate] - Xm[base])
    return np.vstack([X, new]), np.concatenate([y, np.full(extra, minority)])


def fit_predict(X_train, y_train, X_test, seed):
    """Probability of diabetes from each model for the test rows."""
    scaler = StandardScaler().fit(X_train)
    models = [
        LogisticRegression(max_iter=5000).fit(scaler.transform(X_train), y_train),
        RandomForestClassifier(n_estimators=300, random_state=seed, n_jobs=-1).fit(X_train, y_train),
        GradientBoostingClassifier(random_state=seed).fit(X_train, y_train),
    ]
    probs = [models[0].predict_proba(scaler.transform(X_test))[:, 1]]
    probs += [m.predict_proba(X_test)[:, 1] for m in models[1:]]
    probs.append(np.mean(probs, axis=0))
    return dict(zip(MODELS, probs))


def scores(y, p):
    pred = (p >= 0.5).astype(int)
    return {
        "accuracy": float(np.mean(pred == y)),
        "sensitivity": float(np.mean(pred[y == 1] == 1)),
        "specificity": float(np.mean(pred[y == 0] == 0)),
        "auc": float(roc_auc_score(y, p)),
        "brier": float(brier_score_loss(y, p)),
    }


def splitter(y, groups, seed, folds):
    if groups is None:
        return StratifiedKFold(folds, shuffle=True, random_state=seed).split(y, y)
    return StratifiedGroupKFold(folds, shuffle=True, random_state=seed).split(y, y, groups)


def cross_validate(X, y, groups=None, balance=None):
    """Repeated k-fold. balance: None, 'inside' (training folds only) or 'before' (leaky)."""
    per_model = {m: [] for m in MODELS}
    for seed in range(REPEATS):
        Xs, ys = X, y
        if balance == "before":
            filled, _ = impute(X, X)
            Xs, ys = smote(filled, y, seed)
        out = {m: np.zeros(len(ys)) for m in MODELS}
        for train, test in splitter(ys, groups, seed, FOLDS):
            X_train, X_test = impute(Xs[train], Xs[test])
            y_train = ys[train]
            if balance == "inside":
                X_train, y_train = smote(X_train, y_train, seed)
            for name, p in fit_predict(X_train, y_train, X_test, seed).items():
                out[name][test] = p
        for name in MODELS:
            per_model[name].append(scores(ys, out[name]))
    return {m: summarise(v) for m, v in per_model.items()}


def summarise(runs):
    return {k: [float(np.mean([r[k] for r in runs])), float(np.std([r[k] for r in runs], ddof=1))]
            for k in runs[0]}


def threshold(cal_scores, alpha):
    """Split-conformal quantile. Infinite when there are too few calibration rows."""
    n = len(cal_scores)
    rank = int(np.ceil((n + 1) * (1 - alpha)))
    return np.inf if rank > n else np.sort(cal_scores)[rank - 1]


def conformal(X, y, groups=None):
    """Class-conditional split conformal prediction around the ensemble."""
    runs = {a: [] for a in ALPHAS}
    forced = []
    for seed in range(REPEATS):
        prob = np.zeros(len(y))
        sets = {a: np.zeros((len(y), 2), dtype=bool) for a in ALPHAS}
        for train, test in splitter(y, groups, seed, FOLDS):
            sub = None if groups is None else groups[train]
            fit_i, cal_i = next(iter(splitter(y[train], sub, seed, 3)))   # two thirds fit, one third calibrate
            fit_i, cal_i = train[fit_i], train[cal_i]
            X_fit, X_rest = impute(X[fit_i], X[np.concatenate([cal_i, test])])
            p = fit_predict(X_fit, y[fit_i], X_rest, seed)["Soft-voting ensemble"]
            p_cal, p_test = p[:len(cal_i)], p[len(cal_i):]
            prob[test] = p_test
            for a in ALPHAS:
                q0 = threshold(p_cal[y[cal_i] == 0], a)          # score for class 0 is p
                q1 = threshold(1 - p_cal[y[cal_i] == 1], a)      # score for class 1 is 1 - p
                sets[a][test, 0] = p_test <= q0
                sets[a][test, 1] = (1 - p_test) <= q1
        forced.append({"missed_diabetics": float(np.mean(prob[y == 1] < 0.5)),
                       "accuracy": float(np.mean((prob >= 0.5) == y))})
        for a in ALPHAS:
            s = sets[a]
            answered = s.sum(axis=1) == 1
            said_yes = answered & s[:, 1]
            said_no = answered & s[:, 0]
            runs[a].append({
                "not_sure": float(1 - answered.mean()),
                "accuracy_when_answering": float(np.mean(said_yes[answered] == y[answered])),
                "missed_diabetics": float(np.mean(said_no[y == 1])),
                "false_alarms": float(np.mean(said_yes[y == 0])),
                "coverage_diabetic": float(np.mean(s[y == 1, 1])),
                "coverage_non_diabetic": float(np.mean(s[y == 0, 0])),
            })
    return {"forced_yes_no": summarise(forced), **{f"alpha_{a}": summarise(runs[a]) for a in ALPHAS}}


def calibration_leak_check(X, y, groups, alpha=0.05):
    """Test rows always have unseen answers. Only the fit/calibration split changes."""
    out = {}
    for label, grouped_cal in (("Copies shared between fitting and calibration", False),
                               ("Copies kept apart", True)):
        runs = []
        for seed in range(REPEATS):
            s = np.zeros((len(y), 2), dtype=bool)
            for train, test in splitter(y, groups, seed, FOLDS):
                sub = groups[train] if grouped_cal else None
                fit_i, cal_i = next(iter(splitter(y[train], sub, seed, 3)))
                fit_i, cal_i = train[fit_i], train[cal_i]
                p = fit_predict(X[fit_i], y[fit_i], X[np.concatenate([cal_i, test])], seed)["Soft-voting ensemble"]
                p_cal, p_test = p[:len(cal_i)], p[len(cal_i):]
                s[test, 0] = p_test <= threshold(p_cal[y[cal_i] == 0], alpha)
                s[test, 1] = (1 - p_test) <= threshold(1 - p_cal[y[cal_i] == 1], alpha)
            answered = s.sum(axis=1) == 1
            runs.append({"not_sure": float(1 - answered.mean()),
                         "coverage_diabetic": float(s[y == 1, 1].mean()),
                         "coverage_non_diabetic": float(s[y == 0, 0].mean())})
        out[label] = summarise(runs)
    return out


def leak_table(r):
    out = ["| Calibration | Not sure % | Coverage, diabetic % | Coverage, healthy % |", "|---|---|---|---|"]
    out += [f"| {k} | {pct(m['not_sure'])} | {pct(m['coverage_diabetic'])} | {pct(m['coverage_non_diabetic'])} |"
            for k, m in r.items()]
    return "\n".join(out)


def pct(v, digits=1):
    return f"{100 * v[0]:.{digits}f} ± {100 * v[1]:.{digits}f}"


def performance_table(results):
    out = ["| Setting | Model | Accuracy % | Sensitivity % | Specificity % | AUC | Brier |",
           "|---|---|---|---|---|---|---|"]
    for setting, by_model in results.items():
        for model, m in by_model.items():
            out.append(f"| {setting} | {model} | {pct(m['accuracy'])} | {pct(m['sensitivity'])} | "
                       f"{pct(m['specificity'])} | {m['auc'][0]:.3f} | {m['brier'][0]:.3f} |")
    return "\n".join(out)


def conformal_table(results):
    out = ["| Data | Method | Not sure % | Accuracy when answering % | Diabetics told 'no' % | "
           "Healthy told 'yes' % | Coverage, diabetic % | Coverage, healthy % |",
           "|---|---|---|---|---|---|---|---|"]
    for data, r in results.items():
        f = r["forced_yes_no"]
        out.append(f"| {data} | Always answers | 0 | {pct(f['accuracy'])} | {pct(f['missed_diabetics'])} | – | – | – |")
        for a in ALPHAS:
            m = r[f"alpha_{a}"]
            out.append(f"| {data} | Conformal, {int((1 - a) * 100)}% target | {pct(m['not_sure'])} | "
                       f"{pct(m['accuracy_when_answering'])} | {pct(m['missed_diabetics'])} | {pct(m['false_alarms'])} | "
                       f"{pct(m['coverage_diabetic'])} | {pct(m['coverage_non_diabetic'])} |")
    return "\n".join(out)


def main():
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    X, y, groups = load_uci(data)
    _, first = np.unique(groups, return_index=True)
    Xu, yu = X[first], y[first]
    Xp, yp = load_pima(data)
    facts = {"uci_rows": len(y), "uci_unique": len(yu), "uci_diabetic": int(y.sum()),
             "uci_unique_diabetic": int(yu.sum()), "pima_rows": len(yp), "pima_diabetic": int(yp.sum()),
             "pima_duplicate_rows": int(pd.DataFrame(Xp).duplicated().sum())}
    print(facts, flush=True)

    uci = {"Random split (copies can leak)": cross_validate(X, y),
           "Copies kept in one fold": cross_validate(X, y, groups=groups),
           "Duplicates removed": cross_validate(Xu, yu)}
    print("UCI done", flush=True)
    pima = {"No balancing": cross_validate(Xp, yp),
            "SMOTE inside training folds": cross_validate(Xp, yp, balance="inside"),
            "SMOTE before splitting (leaky)": cross_validate(Xp, yp, balance="before")}
    print("Pima done", flush=True)
    cp = {"UCI, random split (leaky)": conformal(X, y),
          "UCI, copies kept in one fold": conformal(X, y, groups=groups),
          "UCI, duplicates removed": conformal(Xu, yu),
          "Pima": conformal(Xp, yp)}
    print("Conformal done", flush=True)

    leak = calibration_leak_check(X, y, groups)
    (out / "results.json").write_text(json.dumps(
        {"facts": facts, "uci": uci, "pima": pima, "conformal": cp, "calibration_leak": leak}, indent=1))
    tables = ("## UCI early-stage data\n\n" + performance_table(uci) +
              "\n\n## Pima data\n\n" + performance_table(pima) +
              '\n\n## Allowing "not sure"\n\n' + conformal_table(cp) +
              "\n\n## Does leaky calibration survive new patients? (UCI, 95% target)\n\n" + leak_table(leak) +
              f"\n\nValues are mean ± standard deviation over {REPEATS} repeats of {FOLDS}-fold cross-validation.\n")
    (out / "tables.md").write_text(tables, encoding="utf-8")
    print(tables.encode("ascii", "replace").decode())


if __name__ == "__main__":
    main()
