/* Home, sugar simulator, glucose log, food and remedies, architecture, method. */
(function () {
  const GG = window.GG;
  const { html, store, Stage, Num, Seg, rise } = GG;
  const { useState, useEffect, useMemo } = React;
  const { motion, AnimatePresence } = window.Motion;

  /* ------------------------------------------------------------------ home */
  const PARTS = {
    body: { title: "Whole body", text: "Sugar from food travels in the blood to every part of the body. Arteries are red, veins are blue, and each amber dot stands for glucose." },
    pancreas: { title: "Pancreas", text: "It releases insulin, the signal that lets sugar leave the blood and enter cells. In type 2 diabetes the body responds poorly to that signal and, over time, the pancreas makes less of it." },
    heart: { title: "Heart and vessels", text: "Years of high sugar damage the lining of blood vessels, which raises the risk of heart attack and stroke." },
    head: { title: "Brain and eyes", text: "The brain runs mainly on glucose. High sugar over years can damage the small vessels of the retina and lead to loss of sight." },
    legs: { title: "Legs and feet", text: "Damaged nerves and poor blood supply mean a small wound on the foot can go unnoticed and heal slowly." },
  };

  function Home() {
    const [focus, setFocus] = useState("body");
    const [layers, setLayers] = useState({ skin: true, skeleton: true, organs: true, blood: true });
    const [sugar, setSugar] = useState(95);
    const zone = sugar >= 126 ? ["bad", "diabetes range"] : sugar >= 100 ? ["warn", "prediabetes range"] : sugar >= 70 ? ["good", "normal fasting range"] : ["bad", "too low"];
    const labels = {
      body: [{ at: "brain", title: "Brain" }, { at: "heart", title: "Heart" }, { at: "liver", title: "Liver", note: "stores sugar" }, { at: "pancreas", title: "Pancreas", note: "makes insulin", tone: "sugar" }, { at: "blood", title: "Blood sugar", note: sugar + " mg/dL", tone: "sugar" }],
      pancreas: [{ at: "pancreas", title: "Pancreas", note: "releases insulin", tone: "sugar" }, { at: "liver", title: "Liver" }, { at: "stomach", title: "Stomach" }],
      heart: [{ at: "heart", title: "Heart" }, { at: "lungs", title: "Lungs" }],
      head: [{ at: "brain", title: "Brain" }],
      legs: [{ at: "blood", title: "Leg artery and vein" }],
    }[focus];
    return html`
      <div className="page home">
        <div className="hero">
          <div className="hero-text">
            <${motion.h1} ...${rise(0)}>See what sugar does inside your body<//>
            <${motion.p} ...${rise(1)}>Check your diabetes risk with two published scores, watch how blood sugar moves after a meal, and learn what the evidence says about food and remedies.<//>
            <${motion.div} className="row" ...${rise(2)}>
              <${motion.a} className="btn big" href="#check" whileHover=${{ scale: 1.04 }} whileTap=${{ scale: 0.97 }}>Check my risk<//>
              <${motion.a} className="btn big ghost" href="#sim" whileHover=${{ scale: 1.04 }} whileTap=${{ scale: 0.97 }}>Run the simulation<//>
            <//>
            <${motion.div} className="slider" ...${rise(3)}>
              <label htmlFor="heroSugar">Try a fasting sugar level</label>
              <div className="readout"><b className="amber"><${Num} value=${sugar} /></b><span>mg/dL</span><em className=${zone[0]}>${zone[1]}</em></div>
              <input id="heroSugar" type="range" min="60" max="300" value=${sugar} onChange=${(e) => setSugar(Number(e.target.value))} />
              <p className="small muted">That is ${(sugar / 1000).toFixed(2)}% of your blood by weight per volume, about ${(sugar * 0.05 / 4.2).toFixed(1)} teaspoons of sugar in 5 litres.</p>
            <//>
          </div>
          <div className="hero-stage">
            <${Stage} scene="body" className="hero-canvas" label="Rotating 3D human body with skeleton, organs and flowing blood"
              data=${{ focus, layers, glucose: sugar, highlight: focus === "body" ? ["pancreas"] : [focus === "head" ? "brain" : focus], labels }}>
              <div className="toggles" role="group" aria-label="Show layers">
                ${Object.keys(layers).map((k) => html`<button type="button" key=${k} aria-pressed=${layers[k]} className=${layers[k] ? "on" : ""}
                  onClick=${() => setLayers((l) => ({ ...l, [k]: !l[k] }))}>${{ skin: "Skin", skeleton: "Skeleton", organs: "Organs", blood: "Blood" }[k]}</button>`)}
              </div>
            <//>
            <div className="focusbar" role="group" aria-label="Look closer">
              ${Object.entries(PARTS).map(([k, p]) => html`<button type="button" key=${k} aria-pressed=${focus === k} className=${focus === k ? "on" : ""} onClick=${() => setFocus(k)}>
                ${focus === k && html`<${motion.i} layoutId="focus-pill" />`}<span>${p.title}</span></button>`)}
            </div>
            <${AnimatePresence} mode="wait">
              <${motion.p} key=${focus} className="explain" initial=${{ opacity: 0, y: 8 }} animate=${{ opacity: 1, y: 0 }} exit=${{ opacity: 0, y: -8 }}>${PARTS[focus].text}<//>
            <//>
          </div>
        </div>
        <${motion.section} className="facts" ...${rise(4)}>
          <div><b>589 million</b><span>adults live with diabetes worldwide</span></div>
          <div><b>252 million</b><span>of them do not know it</span></div>
          <div><b>101 million</b><span>people with diabetes in India</span></div>
          <div><b>136 million</b><span>more in India have prediabetes</span></div>
          <p className="small muted">Sources: <a href="https://idf.org/news-and-resources/news/idf-diabetes-atlas-11th-edition/">IDF Diabetes Atlas, 11th edition</a> and <a href="https://doi.org/10.1016/S2213-8587(23)00119-5">ICMR-INDIAB, 2023</a>.</p>
        <//>
      </div>`;
  }

  /* ------------------------------------------------------------------ simulator */
  /* Teaching curves shaped to the diagnostic ranges. Not a physiological model of any person. */
  const PROFILES = {
    normal: { name: "No diabetes", base: 90, rise: 40, peak: 45, sensitivity: 1, supply: 1 },
    pre: { name: "Prediabetes", base: 112, rise: 65, peak: 60, sensitivity: 0.6, supply: 1.15 },
    t2: { name: "Type 2 diabetes", base: 150, rise: 100, peak: 90, sensitivity: 0.25, supply: 0.8 },
  };
  function curveAt(p, carbs, walk, t) {
    const x = t / p.peak;
    const shape = x * Math.exp(1 - x);
    const benefit = walk && t > 15 ? 1 - 0.22 * Math.min(1, (t - 15) / 30) : 1;
    return p.base + p.rise * (carbs / 50) * shape * benefit;
  }
  const MEALS = [["Sweet tea and biscuits", 30], ["Roti, dal, sabzi", 50], ["Large plate of rice", 90]];

  function Sim() {
    const [who, setWho] = useState("normal");
    const [carbs, setCarbs] = useState(50);
    const [walk, setWalk] = useState(false);
    const [t, setT] = useState(45);
    const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const p = PROFILES[who];
    useEffect(() => {
      if (!playing) return;
      const id = setInterval(() => setT((v) => (v >= 180 ? 0 : v + 1)), 110);
      return () => clearInterval(id);
    }, [playing]);
    const g = curveAt(p, carbs, walk, t);
    const series = useMemo(() => Array.from({ length: 91 }, (_, i) => curveAt(p, carbs, walk, i * 2)), [who, carbs, walk]);
    const peak = Math.max(...series), twoHour = series[60];
    const insulin = Math.min(1, (0.18 + (g - p.base) / 85) * p.supply);
    const narrow = window.matchMedia("(max-width: 760px)").matches;
    const W = narrow ? 360 : 640, H = narrow ? 230 : 250, x = (m) => 40 + (m / 180) * (W - 64), y = (v) => H - 26 - ((Math.min(v, 340) - 60) / 280) * (H - 40);
    const path = series.map((v, i) => (i ? "L" : "M") + x(i * 2).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
    const tone = g >= 200 ? "bad" : g >= 140 ? "warn" : "good";
    return html`
      <div className="page">
        <${motion.header} className="intro" ...${rise(0)}>
          <h1>Watch sugar move after a meal</h1>
          <p>Pick a body and a meal, then press play. This is a teaching picture with typical shapes. It does not predict your own sugar.</p>
        <//>
        <div className="sim-grid">
          <${motion.div} ...${rise(1)}>
            <${Stage} scene="vessel" className="vessel" label=${`Blood vessel with sugar at ${Math.round(g)} milligrams per decilitre`} data=${{ glucose: g, insulin, sensitivity: p.sensitivity }}>
              <div className="hud">
                <div><small>Blood sugar</small><b className=${tone}>${Math.round(g)}</b><span>mg/dL</span></div>
                <div><small>Share of blood</small><b>${(g / 1000).toFixed(2)}%</b></div>
                <div><small>Minutes after meal</small><b>${t}</b></div>
                <div><small>Above fasting</small><b>+${Math.round((g / p.base - 1) * 100)}%</b></div>
              </div>
            <//>
            <div className="panel chart">
              <div className="row spread">
                <button type="button" id="play" className="btn" onClick=${() => setPlaying((v) => !v)}>${playing ? "Pause" : "Play"}</button>
                <input type="range" min="0" max="180" value=${t} aria-label="Minutes after the meal" onChange=${(e) => { setPlaying(false); setT(Number(e.target.value)); }} />
              </div>
              <svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Blood sugar over three hours">
                ${[100, 140, 200, 300].map((v) => html`<g key=${v}><line x1="40" x2=${W - 12} y1=${y(v)} y2=${y(v)} className="gridline" /><text x="34" y=${y(v) + 4} textAnchor="end">${v}</text></g>`)}
                ${[0, 60, 120, 180].map((m) => html`<text key=${m} x=${x(m)} y=${H - 6} textAnchor="middle">${m} min</text>`)}
                <${motion.path} key=${who + carbs + walk} d=${path} className="curve" initial=${{ pathLength: 0 }} animate=${{ pathLength: 1 }} transition=${{ duration: 0.8 }} />
                <line x1=${x(t)} x2=${x(t)} y1="10" y2=${H - 26} className="head" />
                <circle cx=${x(t)} cy=${y(g)} r="6" className="dot" />
              </svg>
            </div>
          <//>
          <${motion.aside} className="panel" ...${rise(2)}>
            <${Seg} label="Body" value=${who} onChange=${(v) => { setWho(v); setT(0); }} options=${Object.entries(PROFILES).map(([k, v]) => [k, v.name])} />
            <${Seg} label="Meal" value=${String(carbs)} onChange=${(v) => { setCarbs(Number(v)); setT(0); }} options=${MEALS.map(([n, c]) => [String(c), n])} />
            <label className="f">Carbohydrate: ${carbs} g<input type="range" min="10" max="120" step="5" value=${carbs} onChange=${(e) => setCarbs(Number(e.target.value))} /></label>
            <${Seg} label="Walk after the meal" value=${walk ? "yes" : "no"} onChange=${(v) => setWalk(v === "yes")} options=${[["no", "Sit"], ["yes", "Walk"]]} />
            <div className="pair">
              <div><small>Highest point</small><b><${Num} value=${peak} /></b></div>
              <div><small>At 2 hours</small><b><${Num} value=${twoHour} /></b></div>
            </div>
            <p className="small muted">For a standard 75 g glucose test, a 2-hour value under 140 is normal, 140 to 199 is prediabetes and 200 or more is diabetes. A meal is not that test.</p>
            <h3>What you are seeing</h3>
            <ul className="key"><li><i className="k-red"></i>Red discs are red blood cells</li><li><i className="k-amber"></i>Amber rings are glucose</li><li><i className="k-mint"></i>Green pieces are insulin</li><li><i className="k-door"></i>Rings on the cells are the doors that let sugar in</li></ul>
          <//>
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------------ glucose log */
  const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

  function Log() {
    const [saved, setSaved] = useState(() => store.get("gg-glucose"));
    const [demo, setDemo] = useState(null);
    const [msg, setMsg] = useState("");
    const [armed, setArmed] = useState(false);
    const [time, setTime] = useState(localNow);
    const [value, setValue] = useState("");
    const [type, setType] = useState("Fasting");
    const data = [...(demo || saved)].sort((a, b) => a.t - b.t);
    const s = glucoseStats(data);
    useEffect(() => { if (!armed) return; const id = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(id); }, [armed]);

    const add = (e) => {
      e.preventDefault();
      const list = [...store.get("gg-glucose"), { t: Date.parse(time), v: Number(value), type }];
      const ok = store.set("gg-glucose", list);
      setDemo(null); setSaved(list); setValue("");
      setMsg(ok ? "Reading added." : "This browser would not save it.");
    };
    const load = async (e) => {
      const input = e.target, file = input.files[0];
      if (!file) return;
      const { rows, skipped } = parseCSV(await file.text());
      input.value = "";
      if (!rows.length) return setMsg("No readings found. Each line needs a date and time, a comma, then glucose in mg/dL.");
      const list = store.get("gg-glucose").concat(rows);
      const ok = store.set("gg-glucose", list);
      setDemo(null); setSaved(list);
      setMsg(ok ? `Added ${rows.length} readings${skipped ? `, skipped ${skipped} lines` : ""}.` : "This browser would not save the file.");
    };
    const example = () => {
      const start = Date.now() - 14 * 864e5, rows = [];
      for (let i = 0; i < 14 * 96; i++) {
        const hr = (i % 96) / 4;
        const meal = [8, 13, 20].reduce((sum, m) => sum + (hr >= m ? 75 * Math.exp(-Math.pow(hr - m - 1, 2) / 1.2) : 0), 0);
        rows.push({ t: start + i * 9e5, v: Math.round(105 + meal + 14 * Math.sin(i / 37) + 6 * Math.sin(i / 5)) });
      }
      setDemo(rows); setMsg("");
    };
    const wipe = () => {
      if (!armed) return setArmed(true);
      setArmed(false); setDemo(null); setSaved([]); store.set("gg-glucose", []); setMsg("All readings deleted.");
    };

    let chart = null;
    if (s) {
      const narrow = window.matchMedia("(max-width: 760px)").matches;
      const W = narrow ? 360 : 900, H = narrow ? 230 : 260, t0 = data[0].t, t1 = data[data.length - 1].t, top = Math.max(250, ...data.map((r) => r.v)) + 10;
      const x = (t) => (t1 === t0 ? W / 2 : 40 + ((t - t0) / (t1 - t0)) * (W - 52));
      const y = (v) => 8 + (1 - (v - 40) / (top - 40)) * (H - 32);
      const day = (t) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
      chart = html`<svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Glucose readings over time, with the 70 to 180 range shaded">
        <rect x="40" y=${y(180)} width=${W - 52} height=${y(70) - y(180)} className="band-ok" />
        ${[70, 180, 250].map((v) => html`<g key=${v}><line x1="40" x2=${W - 12} y1=${y(v)} y2=${y(v)} className="gridline" /><text x="34" y=${y(v) + 4} textAnchor="end">${v}</text></g>`)}
        ${data.length > 1 && html`<polyline className="trace" points=${data.map((r) => x(r.t).toFixed(1) + "," + y(r.v).toFixed(1)).join(" ")} />`}
        ${data.length <= 200 && data.map((r, i) => html`<circle key=${i} cx=${x(r.t)} cy=${y(r.v)} r="4" className=${r.v < 70 ? "low" : r.v > 180 ? "high" : "ok"} />`)}
        <text x="40" y=${H - 4}>${day(t0)}</text><text x=${W - 12} y=${H - 4} textAnchor="end">${day(t1)}</text>
      </svg>`;
    }
    return html`
      <div className="page">
        <${motion.header} className="intro" ...${rise(0)}>
          <h1>Glucose log</h1>
          <p>Add readings from your glucometer, or import a CSV file exported from a continuous glucose monitor. Readings are stored only in this browser.</p>
        <//>
        <div className="log-grid">
          <${motion.div} className="panel" ...${rise(1)}>
            <form onSubmit=${add}>
              <label className="f">Date and time<input id="rTime" type="datetime-local" required value=${time} onChange=${(e) => setTime(e.target.value)} /></label>
              <label className="f">Glucose (mg/dL)<input id="rValue" type="number" min="20" max="600" step="any" required value=${value} onChange=${(e) => setValue(e.target.value)} /></label>
              <label className="f">When<select id="rType" value=${type} onChange=${(e) => setType(e.target.value)}>${["Fasting", "Before a meal", "2 hours after a meal", "Random", "Sensor"].map((o) => html`<option key=${o}>${o}</option>`)}</select></label>
              <button className="btn">Add reading</button>
            </form>
            <h3>Import a CSV</h3>
            <p className="small muted">One reading per line: date and time, then glucose in mg/dL. Example line: 2026-12-20 07:30, 112</p>
            <input id="csv" type="file" accept=".csv,.txt" aria-label="CSV file" onChange=${load} />
            <div className="row"><button type="button" id="demo" className="btn ghost" onClick=${example}>Show example data</button>
              <button type="button" id="wipe" className="btn ghost" onClick=${wipe}>${armed ? "Press again to delete" : "Delete all readings"}</button></div>
            <p id="trackMsg" className="small" role="status">${msg}</p>
          <//>
          <${motion.div} ...${rise(2)}>
            <${Stage} scene="columns" className="wide" label="3D columns of glucose readings" data=${{ values: data.map((r) => r.v) }}>
              ${data.length > 120 && html`<p className="caption">Each column covers ${Math.ceil(data.length / 120)} readings and shows the one furthest from normal, so highs and lows stay visible. The percentages below use every reading.</p>`}
            <//>
            <div className="panel" id="trackOut">
              ${!s && html`<p className="muted">No readings yet. Add one, import a file, or look at the example data.</p>`}
              ${s && html`
                ${demo && html`<div className="band info"><b>Example data.</b> These readings are made up to show how the page works.</div>`}
                ${s.veryLow > 0 && html`<div className="band bad"><b>${s.veryLow} reading(s) below 54 mg/dL.</b> Very low sugar is dangerous. Tell your doctor.</div>`}
                <div className="pair many">
                  <div><small>average, mg/dL</small><b><${Num} value=${s.mean} /></b></div>
                  <div><small>in range 70–180</small><b className="good"><${Num} value=${s.inRange} decimals=${1} suffix="%" /></b></div>
                  <div><small>below 70</small><b className="bad"><${Num} value=${s.below} decimals=${1} suffix="%" /></b></div>
                  <div><small>above 180</small><b className="amber"><${Num} value=${s.above} decimals=${1} suffix="%" /></b></div>
                  ${s.gmi && html`<div><small>estimated HbA1c (GMI)</small><b>${s.gmi}%</b></div>`}
                </div>
                ${chart}
                <p className="small muted">${s.n} reading(s). For many adults with diabetes using a sensor, the usual goal is over 70% in range and under 4% below 70. A few finger-prick readings cannot show this reliably. The HbA1c estimate appears only with 14 days of sensor data.</p>`}
            </div>
          <//>
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------------ evidence */
  function Evidence() {
    return html`
      <div className="page">
        <${motion.header} className="intro" ...${rise(0)}>
          <h1>Food, drinks and remedies</h1>
          <p>What published studies show. None of this replaces medicine your doctor has prescribed.</p>
        <//>
        <${motion.section} className="split" ...${rise(1)}>
          <div className="panel"><h2>Lifestyle change has the strongest evidence</h2>
            <p>In the Indian Diabetes Prevention Programme, 531 adults at high risk were followed for 3 years. <a href="https://doi.org/10.1007/s00125-005-0097-z">Ramachandran 2006</a></p></div>
          <div className="panel bars">
            ${[["No change", 55.0, "bad"], ["Metformin", 40.5, "warn"], ["Lifestyle change", 39.3, "good"]].map(([n, v, c], i) => html`
              <div key=${n}><span>${n}</span><i><${motion.u} className=${c} initial=${{ width: 0 }} animate=${{ width: v + "%" }} transition=${{ delay: 0.2 + i * 0.15, duration: 0.9 }} /></i><b>${v.toFixed(1)}%</b></div>`)}
            <p className="small muted">Share who developed diabetes</p>
          </div>
        <//>
        <section>
          <h2>Drinks, in adults who already have type 2 diabetes</h2>
          <p className="muted">Liquid height shows the risk of death, highest against lowest intake. Below 1 is lower risk. These studies show a link and cannot prove cause. <a href="https://doi.org/10.1136/bmj-2022-073406">Ma 2023</a></p>
          <${Stage} scene="drinks" className="wide tall-mid" label="Seven glasses: coffee 0.74, water 0.77, tea 0.79, low-fat milk 0.88, diet drinks 0.96, fruit juice 0.98, sugary drinks 1.20" />
          <p><b>What to do:</b> replace sugary drinks first. Water is the first choice. Coffee and tea without added sugar suit most adults. Eat whole fruit instead of juice.</p>
        </section>
        <section>
          <h2>Ayurvedic medicines in trials</h2>
          <p className="muted">Bars show the average fall in HbA1c in percentage points. White lines show the uncertainty (95% interval). Trial quality was often weak and side effects were often not reported.</p>
          <${Stage} scene="herbs" className="wide tall-mid" label="Nine herbs with HbA1c falls from 1.6 for bael to 0.3 for karela" />
          <details><summary>The same numbers as a table</summary><div className="scroll"><table><thead><tr><th>Medicine</th><th>Change in HbA1c, percentage points (95% CI)</th></tr></thead>
            <tbody>${HERBS.map((h) => html`<tr key=${h[0]}><td>${h[0]}</td><td>${h[1]}</td></tr>`)}</tbody></table></div></details>
          <p className="small muted">Pooled results from <a href="https://doi.org/10.3389/fphar.2022.821810">Chattopadhyay 2022</a>. A separate fenugreek review found −0.54 (−0.80 to −0.29) from seven trials (<a href="https://doi.org/10.3390/ijms241813999">Kim 2023</a>).</p>
          <div className="band warn">A herb that lowers sugar can cause dangerously low sugar with insulin or tablets such as glimepiride. This is for discussion with a doctor and gives no doses.</div>
          <div className="band bad"><b>Avoid rasa shastra (metal-based) products.</b> In a study of 193 Ayurvedic products sold online, 20.7% contained lead, mercury or arsenic, and 40.6% of rasa shastra products did. <a href="https://doi.org/10.1001/jama.300.8.915">Saper 2008</a></div>
        </section>
        <section className="panel">
          <h2>Homeopathy</h2>
          <p>The evidence does not show that homeopathy treats or prevents diabetes, so this site suggests no homeopathic remedy. One small prediabetes trial (60 people) reported a benefit at 3 months that was gone at 6 months (<a href="https://doi.org/10.1016/j.explore.2024.03.003">Banerjee 2024</a>).</p>
        </section>
      </div>`;
  }

  /* ------------------------------------------------------------------ architecture */
  const LAYER_TEXT = {
    sense: ["Sensing layer", "Devices and the person supply the data. This site takes typed measurements and glucometer or sensor CSV files. It does not connect to a device directly."],
    edge: ["Edge or fog layer", "Signals are cleaned close to the patient and urgent lows or highs raise an alert. Here, your browser checks ranges and flags urgent answers."],
    cloud: ["Cloud layer", "Ensemble models for tables and transformer models for glucose signals would run here. This part is a design. The site has no server and no trained model."],
    app: ["Application layer", "The result, the 'not sure' referral and the food advice. These work on this site. A clinician dashboard is not built."],
  };
  const PATHS = [["test", "Unclear or high risk", "The person is sent for an HbA1c test instead of being given a yes or no."],
    ["pass", "Passes every check", "General food and activity advice reaches the person."],
    ["herb", "Prediabetes, no flags", "Herb evidence is offered for discussion with a doctor, with no doses."],
    ["doctor", "A safety flag", "Insulin, pregnancy, kidney or liver disease: herb content is blocked."]];

  function Architecture() {
    const [view, setView] = useState("layers");
    const [layer, setLayer] = useState("app");
    const [path, setPath] = useState("test");
    return html`
      <div className="page">
        <${motion.header} className="intro" ...${rise(0)}>
          <h1>System architecture</h1>
          <p>The framework from the survey, in 3D. Solid shapes work on this site. Outlines are design only.</p>
        <//>
        <div className="tabs" role="tablist">
          ${[["layers", "Four layers"], ["gate", "Safety gate"]].map(([k, n]) => html`<button type="button" role="tab" key=${k} aria-selected=${view === k} className=${view === k ? "on" : ""} onClick=${() => setView(k)}>
            ${view === k && html`<${motion.i} layoutId="tab-pill" />`}<span>${n}</span></button>`)}
        </div>
        <div className="arch-grid">
          ${view === "layers"
            ? html`<${Stage} key="layers" scene="layers" className="arch" label="Four stacked layers: sensing, edge, cloud and application" data=${{ selected: layer, onPick: setLayer }} />`
            : html`<${Stage} key="gate" scene="gate" className="arch" label="Flow from answers through scores and the safety gate to advice or a stop" data=${{ path }} />`}
          <aside className="panel">
            ${view === "layers" ? html`
              <${Seg} label="Layer" value=${layer} onChange=${setLayer} options=${[["app", "Application"], ["cloud", "Cloud"], ["edge", "Edge or fog"], ["sense", "Sensing"]]} />
              <${AnimatePresence} mode="wait"><${motion.div} key=${layer} initial=${{ opacity: 0, x: 20 }} animate=${{ opacity: 1, x: 0 }} exit=${{ opacity: 0, x: -20 }}>
                <h2>${LAYER_TEXT[layer][0]}</h2><p>${LAYER_TEXT[layer][1]}</p><//><//>`
            : html`
              <${Seg} label="Follow one person through" value=${path} onChange=${setPath} options=${PATHS.map((p) => [p[0], p[1]])} />
              <${AnimatePresence} mode="wait"><${motion.p} key=${path} initial=${{ opacity: 0 }} animate=${{ opacity: 1 }} exit=${{ opacity: 0 }}>${PATHS.find((p) => p[0] === path)[2]}<//><//>
              <p className="small muted">People who already have diabetes skip the risk scores and take a separate care path.</p>`}
          </aside>
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------------ method */
  const STEPS = [
    ["Who is this?", "Children, pregnant people and people who already have diabetes get no risk score, because these scores were not built for them."],
    ["Urgent signs and blood tests", "These come before any questionnaire."],
    ["Two published scores", html`The <a href="https://pubmed.ncbi.nlm.nih.gov/16334618/">Indian Diabetes Risk Score</a> estimates whether diabetes may be present now. <a href="https://canadiantaskforce.ca/tools-resources/type-2-diabetes-2/type-2-diabetes-clinician-findrisc/">FINDRISC</a> estimates the chance of developing it in 10 years.`],
    ["\"Not sure\" is an answer", "A middle score, or two scores that disagree, leads to an HbA1c test instead of a yes or no."],
    ["Safety gate", "Insulin, glimepiride-type tablets, pregnancy, childhood, kidney or liver disease block herb information."],
  ];
  function Method() {
    const [step, setStep] = useState(0);
    return html`
      <div className="page">
        <${motion.header} className="intro" ...${rise(0)}>
          <h1>How it works</h1>
          <p>Five checks run in this order. The <a href="#architecture">architecture page</a> shows them in 3D.</p>
        <//>
        <${Stage} scene="steps" className="wide" label="Five checkpoints in a row; people leave at different checks" data=${{ selected: step, onPick: setStep }}>
          <p className="caption">Illustration only. Each dot is a person, and some leave the line at each check. Select a step to highlight it.</p>
        <//>
        <ol className="steps">${STEPS.map(([t, x], i) => html`<${motion.li} key=${t} className=${step === i ? "on" : ""} onMouseEnter=${() => setStep(i)} ...${rise(i + 1)}>
          <h2><button type="button" aria-pressed=${step === i} onClick=${() => setStep(i)}>${t}</button></h2><p>${x}</p><//>`)}</ol>
        <section className="panel">
          <h2>How accurate is it?</h2>
          <p>In the study that created the Indian score, a result of 60 or more found 72.5% of people with undiagnosed diabetes and correctly cleared 60.1% of people without it. About 17 of every 100 people flagged had diabetes. It can miss people, and it flags many who are healthy.</p>
          <p>FINDRISC was developed in Finland. Its 10-year figures have not been confirmed for Indian adults.</p>
          <p>This site is a research prototype. It has not been tested in a clinic. It does not yet use a trained machine-learning model or connect directly to sensors. The 3D body and the simulation are teaching pictures and are not anatomically exact.</p>
        </section>
        <section className="panel">
          <h2>Research behind it</h2>
          <p>Built from the survey "Internet of Medical Things and Artificial Intelligence for Diabetes Prediction With Ayurvedic, Homeopathic and Lifestyle Recommendation" by Bhumika Tewari, Department of Information Technology, RCC Institute of Information Technology, Kolkata.</p>
        </section>
      </div>`;
  }

  GG.pages = { home: Home, check: GG.CheckPage, sim: Sim, tracker: Log, evidence: Evidence, architecture: Architecture, method: Method };
})();
