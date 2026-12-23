/* The risk calculator page. */
(function () {
  const GG = window.GG;
  const { html, store, Stage, Num, Gauge, Seg, Checks, rise } = GG;
  const { useState, useEffect, useRef } = React;
  const { motion, AnimatePresence } = window.Motion;

  const EMPTY = { heightUnit: "cm", waistUnit: "cm", gUnit: "mgdl" };
  const EXAMPLE = { ...EMPTY, age: "46", height: "162", weight: "72", waist: "92", sex: "female", diagnosed: "no", pregnant: "no",
    activity: "mild", daily30: "no", fruitveg: "yes", sugary: "daily", parents: "1", relative: "none", bpmed: "no", highsugar: "no" };
  const RANGE = { age: [1, 120, "Age"], height: [90, 230, "Height"], weight: [25, 250, "Weight"], waist: [40, 200, "Waist"],
    a1c: [3, 20, "HbA1c"], fpg: [20, 700, "Fasting glucose"], ogtt: [20, 900, "2-hour glucose"] };

  /* turn the typed form into the numbers the rules expect */
  function toData(f) {
    const d = {}, errors = [];
    for (const k in f) if (f[k] !== "" && f[k] !== false) d[k] = f[k];
    const num = (k) => (f[k] == null || f[k] === "" ? null : Number(f[k]));
    d.age = num("age"); d.weight = num("weight"); d.a1c = num("a1c");
    let h = num("height");
    if (h != null && f.heightUnit === "ft") { const [ft, inch = "0"] = String(f.height).split("."); h = (Number(ft) * 12 + Number(inch)) * 2.54; }
    d.height = h;
    const w = num("waist");
    d.waist = w == null ? null : f.waistUnit === "in" ? w * 2.54 : w;
    const k = f.gUnit === "mmol" ? 18.016 : 1;
    d.fpg = num("fpg") == null ? null : Math.round(num("fpg") * k);
    d.ogtt = num("ogtt") == null ? null : Math.round(num("ogtt") * k);
    for (const [key, [lo, hi, label]] of Object.entries(RANGE)) {
      if (d[key] != null && !(d[key] >= lo && d[key] <= hi)) { errors.push(label + " looks wrong. Check the number and the unit."); d[key] = null; }
    }
    if (d.sex === "male") delete d.pregnant;
    return { d, errors };
  }

  const TEXT = {
    "lab-diabetes": ["bad", "Your blood test is in the diabetes range", "See a doctor this week. A diagnosis is usually confirmed with a second test."],
    "test-now": ["bad", "Get a blood sugar test now", "Thirst, frequent urination or unexplained weight loss can be signs of diabetes, whatever your score says. See a doctor in the next few days."],
    "lab-prediabetes": ["warn", "Your blood test is in the prediabetes range", "This is the best time to act. Lifestyle change lowers the chance of diabetes. Repeat the test in a year or as your doctor advises."],
    "lab-normal": ["good", "Your blood test is in the normal range", "Keep your healthy habits. Test again in 1 to 3 years, sooner if your score is high."],
    "high": ["bad", "High risk. Get an HbA1c test", "Your answers suggest you may have diabetes or be close to it. A score cannot tell which, so please get tested."],
    "unsure": ["warn", "Not sure. Get an HbA1c test", "Your answers do not clearly point either way. A simple blood test will settle it."],
    "low": ["good", "Low risk on these questions", "This does not rule out diabetes. Adults aged 35 and over are still advised to test every 3 years."],
    "diabetes": ["info", "You are on the diabetes care path", "A risk score does not apply to someone who has diabetes or takes these medicines. Keep your follow-ups, and never stop a prescribed medicine without your doctor."],
    "child": ["info", "This check is for adults", "The scores here were not made for anyone under 18. Please see a doctor, soon if there is thirst, frequent urination or weight loss."],
    "pregnancy": ["info", "Ask your doctor for a pregnancy glucose test", "These scores do not apply in pregnancy. Every pregnant person should be screened for gestational diabetes."],
  };

  function advice(d, r) {
    if (r.pathway === "child" || r.pathway === "pregnancy" || d.kidney) return ["Ask your doctor before changing your food, drinks or exercise. Standard advice may not suit you."];
    const out = [];
    if (d.sugary === "daily") out.push("Start here: swap sweet tea, soft drinks and packed juice for water or tea without sugar.");
    else if (d.sugary === "weekly") out.push("Cut back on sweet drinks. Water is the first choice.");
    const bmi = d.weight && d.height ? d.weight / Math.pow(d.height / 100, 2) : null;
    if (bmi >= 23) out.push(`Your body mass index is ${bmi.toFixed(1)}. For South Asian adults 23 or more is overweight and 25 or more is obese. Losing 5 to 7% (${(d.weight * 0.05).toFixed(1)} to ${(d.weight * 0.07).toFixed(1)} kg) helps.`);
    if (d.activity !== "vigorous") out.push("Aim for 150 minutes of brisk walking or similar each week, spread over at least 3 days.");
    if (d.fruitveg === "no") out.push("Eat vegetables every day, and whole fruit instead of juice.");
    out.push("Fill half your plate with vegetables, and choose dal, pulses and whole grains over white rice and maida.");
    if (d.insulin || d.sulfo) out.push("Your medicine can cause low sugar. Ask your doctor before exercising more or eating less, and carry something sweet.");
    return out;
  }

  function whatIf(d, r) {
    if (!r.idrs || !["high", "unsure"].includes(r.outcome)) return null;
    const limit = d.sex === "female" ? 90 : 100, low = d.sex === "female" ? 80 : 90;
    const next = { ...d }, changes = [];
    if (d.waist >= low) { next.waist = (d.waist >= limit ? limit : low) - 1; changes.push(`your waist were ${Math.round(next.waist)} cm`); }
    if (d.activity === "mild" || d.activity === "none") { next.activity = "moderate"; changes.push("you exercised moderately"); }
    if (!changes.length) return null;
    return `If ${changes.join(" and ")}, your Indian score would be ${idrs(next).total} instead of ${r.idrs.total}. This shows how the score counts, not a promised change in your health.`;
  }

  /* The blood sugar shown in 3D comes only from a typed blood test. */
  function measured(d) {
    if (d.fpg != null) return { value: d.fpg, source: "your fasting value" };
    if (d.a1c != null) return { value: Math.round(28.7 * d.a1c - 46.7), source: "average estimated from your HbA1c" };
    return null;
  }

  const TEN_YEAR = (t) => (t < 7 ? 1 : t < 12 ? 4 : t < 15 ? 17 : t <= 20 ? 33 : 50);

  function Field({ label, id, f, set, children, ...rest }) {
    return html`<label className="f">${label}<span className="unit">
      <input id=${id} type="number" inputMode="decimal" step="any" value=${f[id] || ""} onChange=${(e) => set(id, e.target.value)} ...${rest} />${children}</span></label>`;
  }
  const Unit = ({ id, f, set, options, label }) => html`<select id=${id} aria-label=${label} value=${f[id]} onChange=${(e) => set(id, e.target.value)}>
    ${options.map(([v, t]) => html`<option key=${v} value=${v}>${t}</option>`)}</select>`;

  function Result({ d, r, errors }) {
    const [msg, setMsg] = useState("");
    const [text, setText] = useState("");
    const [past, setPast] = useState(() => store.get("gg-results"));
    const done = r.outcome !== "incomplete";
    const [tone, title, body] = done ? TEXT[r.outcome] : [];
    const sugar = measured(d);

    const summary = () => {
      const yes = ["thirst", "urine", "loss", "insulin", "sulfo", "othermed", "herbal", "kidney", "liver"].filter((k) => d[k]);
      return ["GlucoGate summary, " + new Date().toLocaleDateString(), "Result: " + title, `Age ${d.age}, sex ${d.sex || "not given"}`,
        d.waist ? `Waist ${Math.round(d.waist)} cm` : "", r.idrs ? `Indian Diabetes Risk Score ${r.idrs.total}/100; FINDRISC ${r.findrisc.total}/26` : "",
        d.a1c != null ? `HbA1c ${d.a1c}%` : "", d.fpg != null ? `Fasting glucose ${d.fpg} mg/dL` : "", d.ogtt != null ? `2-hour glucose ${d.ogtt} mg/dL` : "",
        yes.length ? "Reported: " + yes.join(", ") : "", "Screening aid only, not a diagnosis."].filter(Boolean).join("\n");
    };
    const copy = async () => {
      const s = summary();
      try { await navigator.clipboard.writeText(s); setMsg("Copied."); setText(""); }
      catch (e) { setText(s); setMsg("Select the text below and copy it."); }
    };
    const save = () => {
      const list = [{ date: new Date().toLocaleDateString(), title, idrs: r.idrs ? r.idrs.total : "–", findrisc: r.findrisc ? r.findrisc.total : "–" }, ...store.get("gg-results")].slice(0, 10);
      const ok = store.set("gg-results", list);
      setPast(list);
      setMsg(ok ? "Saved on this device." : "This browser would not save it.");
    };

    const warn = [];
    if (done && r.pathway !== "screening") {
      if (r.pathway !== "diabetes" && r.labs.level && r.labs.level !== "normal") warn.push("Your blood test value is above the normal range.");
      if (r.symptoms) warn.push("Your symptoms need checking.");
    }
    const herbRelevant = ["diabetes", "lab-diabetes", "lab-prediabetes"].includes(r.outcome);
    const what = done ? whatIf(d, r) : null;

    return html`
      <div id="result" aria-live="polite">
        ${errors.length > 0 && html`<div className="band warn">${errors.map((e) => html`<div key=${e}>${e}</div>`)}</div>`}
        ${r.urgent && html`<div className="band bad"><h2>Get medical help now</h2>Go to a hospital or call 112.</div>`}
        ${r.labs.low && html`<div className="band bad"><b>That fasting value is low.</b> If you feel shaky, sweaty or confused, take fast sugar and get help.</div>`}
        ${!done && html`
          <h2>Your result appears here</h2>
          <p className="muted">Answer the questions. The body model and the result update as you go.</p>
          ${r.missing.length > 0 && html`<p className="small">Still needed: ${r.missing.join(", ")}.</p>`}`}
        ${done && html`
          <${AnimatePresence} mode="wait">
            <${motion.div} key=${r.outcome} className=${"band " + tone} initial=${{ opacity: 0, x: 24 }} animate=${{ opacity: 1, x: 0 }} exit=${{ opacity: 0, x: -24 }} transition=${{ duration: 0.22 }}>
              <h2>${title}</h2>${body}
            <//>
          <//>
          ${warn.length > 0 && html`<div className="band bad"><b>${warn.join(" ")}</b> See a doctor in the next few days.</div>`}
          ${(r.idrs || sugar) && html`
            <div className="gauges">
              ${r.idrs && html`
              <${Gauge} title="Indian risk score" value=${r.idrs.total} suffix="" fraction=${r.idrs.total / 100}
                tone=${r.idrs.total >= 60 ? "bad" : r.idrs.total >= 30 ? "warn" : "good"}
                note=${`out of 100 · ${r.idrs.total >= 60 ? "High" : r.idrs.total >= 30 ? "Moderate" : "Low"}`} />
              <${Gauge} title="10-year chance" value=${TEN_YEAR(r.findrisc.total)} suffix="%" fraction=${TEN_YEAR(r.findrisc.total) / 100}
                tone=${r.findrisc.total >= 15 ? "bad" : r.findrisc.total >= 12 ? "warn" : "good"}
                note=${`FINDRISC ${r.findrisc.total} of 26 · ${r.findrisc.chance}`} />
              <${Gauge} title="Body mass index" value=${r.findrisc.bmi} decimals=${1} suffix="" fraction=${r.findrisc.bmi / 40}
                tone=${r.findrisc.bmi >= 25 ? "bad" : r.findrisc.bmi >= 23 ? "warn" : "good"}
                note=${r.findrisc.bmi >= 25 ? "obese (Asian cut-off)" : r.findrisc.bmi >= 23 ? "overweight (Asian cut-off)" : "kg/m²"} />`}
              ${d.a1c != null && html`<${Gauge} title="HbA1c" value=${d.a1c} decimals=${1} suffix="%" fraction=${d.a1c / 14}
                tone=${d.a1c >= 6.5 ? "bad" : d.a1c >= 5.7 ? "warn" : "good"} note="share of haemoglobin carrying sugar" />`}
              ${sugar ? html`<${Gauge} title="Blood sugar" value=${sugar.value} suffix="" fraction=${sugar.value / 300}
                    tone=${r.labs.level === "diabetes" ? "bad" : r.labs.level === "prediabetes" ? "warn" : "good"} note=${`mg/dL · ${(sugar.value / 1000).toFixed(2)}% of blood · ${sugar.source}`} />`
                : html`<div className="gauge empty"><div className="dial"><b>?</b></div><strong>Blood sugar</strong><small>Not measured. Questions cannot measure sugar.</small></div>`}
            </div>`}
          ${r.idrs && html`
            ${r.idrs.total > 0 && html`
              <h3>What makes up your Indian score</h3>
              <div className="shares">${r.idrs.parts.map(([name, pts]) => html`
                <div key=${name}><span>${name}</span>
                  <i><${motion.u} initial=${{ width: 0 }} animate=${{ width: (pts / r.idrs.total) * 100 + "%" }} transition=${{ duration: 0.7 }} /></i>
                  <b>${Math.round((pts / r.idrs.total) * 100)}%</b></div>`)}
              </div>`}
            <details><summary>Points behind both scores</summary><div className="scroll"><table><tbody>
              <tr><th>Indian score</th><th>Points</th></tr>${r.idrs.parts.map((p) => html`<tr key=${"i" + p[0]}><td>${p[0]}</td><td>${p[1]}</td></tr>`)}
              <tr><th>FINDRISC</th><th>Points</th></tr>${r.findrisc.parts.map((p) => html`<tr key=${"f" + p[0]}><td>${p[0]}</td><td>${p[1]}</td></tr>`)}
            </tbody></table></div></details>`}
          ${!r.idrs && r.pathway === "screening" && r.missing.length > 0 && html`<p className="small muted">To see your scores, add: ${r.missing.join(", ")}.</p>`}
          ${r.pathway === "diabetes" && d.a1c != null && html`<p>Your HbA1c is ${d.a1c}%. Many adults aim for below 7%, but your doctor sets your own target.</p>`}
          ${what && html`<h3>What could move your score</h3><p>${what}</p>`}
          <h3>What you can do</h3>
          <ul>${advice(d, r).map((a, i) => html`<${motion.li} key=${a} ...${rise(i)}>${a}<//>`)}</ul>
          ${r.flags.length > 0 ? html`<div className="band warn small"><b>Safety gate:</b> no herb information is shown because of ${r.flags.join(", ")}. Show every herbal or homeopathic product you take to your doctor.</div>`
            : html`
              ${d.herbal && html`<p className="small"><b>Show your herbal or homeopathic products to your doctor.</b> Some add to the effect of medicines or contain metals.</p>`}
              ${herbRelevant && html`<details><summary>Herb evidence to discuss with your doctor</summary><p className="small">Some single herbs lowered HbA1c slightly in trials of often weak quality. They are never a replacement for medicine. No doses are given here. <a href="#evidence">See the trial results</a>.</p></details>`}`}
          <div className="row">
            <${motion.button} type="button" id="copy" className="btn" whileHover=${{ y: -2 }} whileTap=${{ scale: 0.96 }} onClick=${copy}>Copy summary for my doctor<//>
            <${motion.button} type="button" id="save" className="btn ghost" whileHover=${{ y: -2 }} whileTap=${{ scale: 0.96 }} onClick=${save}>Save result<//>
          </div>
          <p id="msg" className="small" role="status">${msg}</p>
          ${text && html`<textarea id="summaryBox" rows="8" readOnly value=${text} aria-label="Summary text" onFocus=${(e) => e.target.select()}></textarea>`}`}
        ${past.length > 0 && html`
          <h3>Saved on this device</h3>
          <div className="scroll"><table><tbody><tr><th>Date</th><th>Result</th><th>Indian</th><th>FINDRISC</th></tr>
            ${past.map((p, i) => html`<tr key=${i}><td>${p.date}</td><td>${p.title}</td><td>${p.idrs}</td><td>${p.findrisc}</td></tr>`)}
          </tbody></table></div>
          <button type="button" className="btn ghost" onClick=${() => { store.set("gg-results", []); setPast([]); }}>Delete saved results</button>`}
      </div>`;
  }

  /* kept outside the component so answers survive moving between pages */
  let saved = window.claude?.hot?.data?.form || EMPTY;
  window.claude?.hot?.snapshot?.(() => ({ form: saved }));

  function CheckPage() {
    const [f, setF] = useState(saved);
    const resultRef = useRef(null);
    const [inView, setInView] = useState(false);
    useEffect(() => {
      const io = new IntersectionObserver((e) => setInView(e[0].isIntersecting), { rootMargin: "-70px 0px -35% 0px" });
      io.observe(resultRef.current);
      return () => io.disconnect();
    }, []);
    saved = f;
    const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
    const toggle = (k) => setF((o) => ({ ...o, [k]: !o[k] }));
    const { d, errors } = toData(f);
    const r = assess(d);
    const sugar = measured(d);

    const limit = d.sex === "female" ? [80, 90] : [90, 100];
    const waistTone = d.waist >= limit[1] ? "bad" : d.waist >= limit[0] ? "warn" : "good";
    const highlight = [];
    if (["high", "unsure", "test-now", "lab-diabetes", "lab-prediabetes", "diabetes"].includes(r.outcome)) highlight.push("pancreas");
    if (d.kidney) highlight.push("kidneys");
    if (d.liver) highlight.push("liver");
    if (d.bpmed === "yes") highlight.push("heart");
    const labels = [{ at: "blood", title: "Blood sugar", note: sugar ? sugar.value + " mg/dL" : "not measured", tone: "sugar" }];
    if (d.waist) labels.push({ at: "waist", title: "Waist " + Math.round(d.waist) + " cm", note: waistTone === "good" ? "in range" : "raised", tone: waistTone });
    if (highlight.includes("pancreas")) labels.push({ at: "pancreas", title: "Pancreas", note: "makes insulin", tone: "sugar" });
    if (d.kidney) labels.push({ at: "kidneys", title: "Kidneys", note: "reported condition" });
    if (d.liver) labels.push({ at: "liver", title: "Liver", note: "reported condition" });

    return html`
      <div className="page check">
        <${motion.header} className="intro" ...${rise(0)}>
          <h1>Check your diabetes risk</h1>
          <p>For adults, about two minutes. You need a measuring tape and a scale. Nothing you type leaves your browser. This is a screening estimate, and only a blood test can diagnose diabetes.</p>
        <//>
        <div className="check-grid">
          <${motion.form} id="form" autoComplete="off" onSubmit=${(e) => e.preventDefault()} ...${rise(1)}>
            <section className="panel">
              <div className="row spread"><h2>About you</h2>
                <div className="row"><button type="button" id="example" className="btn ghost" onClick=${() => setF(EXAMPLE)}>Fill an example</button>
                <button type="button" id="clear" className="btn ghost" onClick=${() => setF(EMPTY)}>Clear</button></div></div>
              <div className="grid2">
                <${Field} label="Age (years)" id="age" f=${f} set=${set} />
                <${Field} label="Height" id="height" f=${f} set=${set}><${Unit} id="heightUnit" label="Height unit" f=${f} set=${set} options=${[["cm", "cm"], ["ft", "feet"]]} /><//>
                <${Field} label="Weight (kg)" id="weight" f=${f} set=${set} />
                <${Field} label="Waist" id="waist" f=${f} set=${set}><${Unit} id="waistUnit" label="Waist unit" f=${f} set=${set} options=${[["cm", "cm"], ["in", "inches"]]} /><//>
              </div>
              <p className="small muted">Waist: measure around your middle at navel level, after breathing out. For feet, type 5.4 for 5 feet 4 inches.</p>
              <${Seg} label="Sex" value=${f.sex} onChange=${(v) => set("sex", v)} options=${[["female", "Female"], ["male", "Male"]]} />
              <${Seg} label="Has a doctor told you that you have diabetes?" value=${f.diagnosed} onChange=${(v) => set("diagnosed", v)} options=${[["no", "No"], ["yes", "Yes"]]} />
              ${f.sex !== "male" && html`<${Seg} label="Are you pregnant?" value=${f.pregnant} onChange=${(v) => set("pregnant", v)} options=${[["no", "No"], ["yes", "Yes"]]} />`}
            </section>
            <section className="panel">
              <h2>Daily life and family</h2>
              <${Seg} label="How active are you?" value=${f.activity} onChange=${(v) => set("activity", v)} options=${[["vigorous", "Hard exercise or heavy work"], ["moderate", "Moderate exercise"], ["mild", "Light exercise"], ["none", "Mostly sitting"]]} />
              <${Seg} label="Are you active for at least 30 minutes every day?" value=${f.daily30} onChange=${(v) => set("daily30", v)} options=${[["yes", "Yes"], ["no", "No"]]} />
              <${Seg} label="Do you eat vegetables or fruit every day?" value=${f.fruitveg} onChange=${(v) => set("fruitveg", v)} options=${[["yes", "Yes"], ["no", "No"]]} />
              <${Seg} label="Sweet tea, soft drinks or packed juice" value=${f.sugary} onChange=${(v) => set("sugary", v)} options=${[["daily", "Every day"], ["weekly", "Some days"], ["rarely", "Rarely"]]} />
              <${Seg} label="How many of your parents have or had diabetes?" value=${f.parents} onChange=${(v) => set("parents", v)} options=${[["0", "Neither"], ["1", "One"], ["2", "Both"]]} />
              <${Seg} label="Any other blood relative with diabetes?" value=${f.relative} onChange=${(v) => set("relative", v)} options=${[["none", "None"], ["near", "Brother, sister or child"], ["far", "Grandparent, aunt, uncle or cousin"]]} />
            </section>
            <section className="panel">
              <h2>Health and medicines</h2>
              <${Seg} label="Have you ever taken blood pressure medicine regularly?" value=${f.bpmed} onChange=${(v) => set("bpmed", v)} options=${[["no", "No"], ["yes", "Yes"]]} />
              <${Seg} label="Have you ever been told your sugar was high (check-up, illness or pregnancy)?" value=${f.highsugar} onChange=${(v) => set("highsugar", v)} options=${[["no", "No"], ["yes", "Yes"]]} />
              <${Checks} label="Do you have any of these now?" values=${f} onToggle=${toggle} options=${[["thirst", "Very thirsty"], ["urine", "Passing urine often"], ["loss", "Losing weight without trying"]]} />
              <${Checks} label="Any of these today?" values=${f} onToggle=${toggle} options=${[["vomit", "Vomiting with high sugar"], ["drowsy", "Confused or very drowsy"], ["breath", "Difficulty breathing"]]} />
              <${Checks} label="Medicines you take" values=${f} onToggle=${toggle} options=${[["insulin", "Insulin"], ["sulfo", "Glimepiride, gliclazide, glipizide or glibenclamide"], ["othermed", "Metformin or other diabetes medicine"], ["herbal", "Ayurvedic, herbal or homeopathic products"]]} />
              <${Checks} label="Has a doctor told you that you have" values=${f} onToggle=${toggle} options=${[["kidney", "Kidney disease"], ["liver", "Liver disease"]]} />
            </section>
            <section className="panel">
              <h2>Blood test results (optional)</h2>
              <p className="small muted">If you have a recent report, type the values. They count for more than any questionnaire.</p>
              <div className="grid2">
                <${Field} label="HbA1c (%)" id="a1c" f=${f} set=${set} />
                <${Field} label="Fasting glucose" id="fpg" f=${f} set=${set} />
                <${Field} label="2 hours after 75 g glucose" id="ogtt" f=${f} set=${set} />
                <label className="f">Glucose unit<${Unit} id="gUnit" label="Glucose unit" f=${f} set=${set} options=${[["mgdl", "mg/dL"], ["mmol", "mmol/L"]]} /></label>
              </div>
            </section>
          <//>
          <div className="body-col">
            <${Stage} scene="body" className="tall" label="3D model of your body showing waist, organs and blood flow"
              data=${{ waist: d.waist, sex: d.sex, glucose: sugar && sugar.value, waistTone, highlight, labels }}>
              <p className="caption">Drag to turn. Amber dots are sugar in the blood. ${sugar ? "Their number follows " + sugar.source + "." : "Without a blood test their number is for illustration only."} The body shape is schematic.</p>
            <//>
          </div>
          <${motion.div} className="result-col panel" ref=${resultRef} ...${rise(2)}>
            <${Result} d=${d} r=${r} errors=${errors} />
          <//>
        </div>
        ${!inView && r.outcome !== "incomplete" && html`<button type="button" id="jump" onClick=${() => resultRef.current.scrollIntoView({ behavior: "smooth" })}>See result: ${TEXT[r.outcome][1].split(". ")[0]}</button>`}
      </div>`;
  }

  GG.CheckPage = CheckPage;
  GG.toData = toData;
  GG.getForm = () => saved;
})();
