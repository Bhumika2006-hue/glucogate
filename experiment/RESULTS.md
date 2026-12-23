# Knowing when to stop: leakage-aware diabetes screening that can answer "not sure"

Methods and results, ready to adapt into a research paper. All numbers come from `run_experiment.py`; full tables are in `tables.md`.

## Research questions
1. How much do duplicate records and balancing before splitting inflate reported performance?
2. If a model may answer "not sure", how many diabetes cases does it stop missing, and at what cost?
3. Does leakage also distort the "not sure" answer?

## Data
| Data set | Records | Diabetic | Note |
|---|---|---|---|
| UCI Early Stage Diabetes Risk (dataset 529) | 520 | 320 | Only 251 unique symptom profiles (173 diabetic) |
| Pima Indians Diabetes (OpenML 37) | 768 | 268 | Zeros in five measurements treated as missing |

## Methods
- Logistic regression, random forest (300 trees), gradient boosting, and a soft-voting ensemble of the three.
- Settings fixed in advance. No tuning.
- 10 repeats of 5-fold cross-validation. Values are mean ± standard deviation across repeats; these are not confidence intervals.
- Median imputation and SMOTE (own implementation, 5 neighbours) fitted on training folds, except in the deliberately leaky setting.
- "Not sure": class-conditional split conformal prediction around the ensemble. Two thirds of each training fold fit the models and one third calibrates. A prediction set with both answers, or neither, is reported as "not sure".

## Result 1: leakage inflates scores
With a random split on the UCI data, 68.2% of test records had an identical copy in training.

| Ensemble, UCI | Accuracy % | Sensitivity % | Specificity % | AUC |
|---|---|---|---|---|
| Random split | 97.2 ± 0.6 | 97.0 ± 0.9 | 97.6 ± 0.5 | 0.995 |
| Copies kept in one fold | 91.8 ± 1.0 | 93.1 ± 1.2 | 89.6 ± 1.2 | 0.972 |
| Duplicates removed | 91.5 ± 0.7 | 93.6 ± 0.6 | 86.9 ± 2.1 | 0.967 |

Tree models lost 4.8 to 6.4 accuracy points when copies were kept together; logistic regression lost 4.2.

On Pima, applying SMOTE before splitting raised the ensemble's sensitivity from 72.9% to 83.6% and AUC from 0.839 to 0.886, compared with SMOTE inside the training folds. In the leaky setting the test folds also contain synthetic records, which is part of the error being shown.

SMOTE done correctly raised sensitivity from 58.6% to 72.9% and lowered specificity from 85.6% to 78.1%, while AUC stayed the same (0.840 and 0.839). It moved the decision threshold and did not make the model better at ranking people.

## Result 2: "not sure" reduces missed cases, at a price
| Data, 95% target | Diabetics told "no", always answering | Diabetics told "no", with "not sure" | Share answered "not sure" |
|---|---|---|---|
| UCI, duplicates removed | 8.2% | 3.8% | 22.9% |
| Pima | 41.7% | 4.4% | 57.2% |

On Pima, more than half of people get no answer. The eight measurements are too weak to screen with high confidence, and they should be sent for a blood test.

"Always answering" uses a 0.5 threshold. Part of the gain could also be had by lowering that threshold, at the cost of more false alarms. A paper should compare the two.

## Result 3: leakage makes the model look sure of itself
UCI data, 95% target. Test records always had symptom profiles unseen in training.

| Calibration records | "Not sure" | Coverage, diabetic | Coverage, healthy |
|---|---|---|---|
| Share copies with fitting records | 4.4% | 91.7% | 87.4% |
| Kept apart | 15.2% | 94.7% | 93.9% |

With leaky calibration the model rarely said "not sure" and fell short of its 95% target. When the test data leak in the same way, coverage looks normal (see `tables.md`), so checking coverage on a random split would not reveal the problem.

## What did not work
- The ensemble did not beat random forest alone on UCI (91.8% against 93.3%, copies kept in one fold).
- On Pima the ensemble was no better than logistic regression (76.2% against 76.9% accuracy; AUC 0.840 against 0.835).

Do not claim the ensemble is best.

## Limitations
- UCI has no patient identifiers. Identical profiles could be different people with the same answers, so keeping them apart may be stricter than necessary.
- Both data sets are small and neither represents Indian adults. UCI comes from one hospital in Bangladesh and Pima contains only women from one community.
- No external test set.
- No comparison with the Indian Diabetes Risk Score, because these data lack some of its inputs.
- Leakage in these data sets and conformal prediction are both already known. Present this as a careful evaluation, not a new algorithm. Search the literature for the "leakage distorts abstention" finding before calling it new.

## Run it again
```
pip install -r requirements.txt
python run_experiment.py ../experiment_data .
```
It takes about 10 minutes. The data folder needs `diabetes_data_upload.csv` and `pima.arff`.
