/* Shared React pieces: the 3D viewport, gauges, animated numbers, stored data. */
(function () {
  const GG = window.GG;
  const { useState, useEffect, useRef } = React;
  const { motion, animate } = window.Motion;
  const html = htm.bind(React.createElement);

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };

  function Stage({ scene, data, className, label, children, controls = true }) {
    const host = useRef(null), stage = useRef(null), latest = useRef(data);
    const [state, setState] = useState("loading");
    latest.current = data;
    useEffect(() => {
      let dead = false;
      GG.three().then((THREE) => {
        if (dead) return;
        try {
          stage.current = GG.createStage(THREE, host.current, scene, latest.current);
          setState("ready");
        } catch (e) { console.error(e); setState("failed"); }
      }).catch((e) => { console.error(e); setState("failed"); });
      return () => { dead = true; stage.current && stage.current.dispose(); stage.current = null; };
    }, [scene]);
    useEffect(() => { stage.current && stage.current.set(data || {}); });
    return html`
      <div className=${"stage " + (className || "")}>
        <div className="canvas" ref=${host} role="img" aria-label=${label}></div>
        ${state !== "ready" && html`<p className="stage-msg">${state === "loading" ? "Loading 3D view…"
          : "3D view is not available on this device. Everything else still works."}</p>`}
        ${controls && state === "ready" && html`
          <div className="zoom">
            <button type="button" aria-label="Zoom in" onClick=${() => stage.current.zoom(0.85)}>+</button>
            <button type="button" aria-label="Zoom out" onClick=${() => stage.current.zoom(1.18)}>−</button>
            <button type="button" aria-label="Reset view" onClick=${() => stage.current.reset()}>⟲</button>
          </div>`}
        ${children}
      </div>`;
  }

  function Num({ value, decimals = 0, suffix = "" }) {
    const el = useRef(null), from = useRef(0);
    useEffect(() => {
      const write = (v) => { if (el.current) el.current.textContent = v.toFixed(decimals) + suffix; };
      const c = animate(from.current, value, { duration: 0.8, ease: "easeOut", onUpdate: (v) => { from.current = v; write(v); } });
      /* if frames are not being drawn, still land on the right number */
      const t = setTimeout(() => { from.current = value; write(value); }, 950);
      return () => { c.stop(); clearTimeout(t); };
    }, [value, decimals, suffix]);
    return html`<span ref=${el}>${value.toFixed(decimals) + suffix}</span>`;
  }

  function Gauge({ fraction, value, decimals, suffix, tone, title, note }) {
    const C = 2 * Math.PI * 46;
    return html`
      <div className="gauge">
        <div className="dial">
          <svg viewBox="0 0 108 108" aria-hidden="true">
            <circle cx="54" cy="54" r="46" className="track" />
            <${motion.circle} cx="54" cy="54" r="46" className=${"arc " + tone} strokeDasharray=${C}
              initial=${{ strokeDashoffset: C }} animate=${{ strokeDashoffset: C * (1 - Math.min(1, Math.max(0.01, fraction))) }}
              transition=${{ duration: 1, ease: "easeOut" }} />
          </svg>
          <b><${Num} value=${value} decimals=${decimals} suffix=${suffix} /></b>
        </div>
        <strong>${title}</strong>
        <small>${note}</small>
      </div>`;
  }

  function Seg({ label, value, options, onChange }) {
    return html`
      <div className="q" role="group" aria-label=${label}>
        <span>${label}</span>
        <div className="seg">
          ${options.map(([v, text]) => html`
            <${motion.button} type="button" key=${v} id=${"f-" + label.length + "-" + v} data-v=${v}
              aria-pressed=${value === v} className=${value === v ? "on" : ""} whileTap=${{ scale: 0.95 }}
              onClick=${() => onChange(v)}>${text}<//>`)}
        </div>
      </div>`;
  }

  function Checks({ label, values, options, onToggle }) {
    return html`
      <div className="q" role="group" aria-label=${label}>
        <span>${label}</span>
        <div className="seg">
          ${options.map(([k, text]) => html`
            <${motion.button} type="button" key=${k} data-k=${k} aria-pressed=${!!values[k]} className=${values[k] ? "on" : ""}
              whileTap=${{ scale: 0.95 }} onClick=${() => onToggle(k)}>${values[k] ? "✓ " : ""}${text}<//>`)}
        </div>
      </div>`;
  }

  /* entrance used for page sections */
  const rise = (i = 0) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 },
    transition: { delay: 0.06 * i, duration: 0.5, ease: [0.2, 0.7, 0.2, 1] } });

  Object.assign(GG, { html, store, Stage, Num, Gauge, Seg, Checks, rise });
})();
