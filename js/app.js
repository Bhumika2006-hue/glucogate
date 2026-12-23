/* Page shell and navigation. */
(function () {
  const GG = window.GG;
  const { html } = GG;
  const { useState, useEffect } = React;
  const { motion, AnimatePresence, MotionConfig } = window.Motion;

  const NAV = [["home", "Body"], ["check", "Risk check"], ["sim", "Sugar simulator"], ["tracker", "Glucose log"],
    ["evidence", "Food and remedies"], ["architecture", "Architecture"], ["method", "How it works"]];
  const current = () => (GG.pages[location.hash.slice(1)] ? location.hash.slice(1) : "home");

  function App() {
    const [page, setPage] = useState(current);
    useEffect(() => {
      const go = () => { setPage(current()); window.scrollTo(0, 0); };
      addEventListener("hashchange", go);
      return () => removeEventListener("hashchange", go);
    }, []);
    useEffect(() => {
      const nav = document.querySelector("nav"), on = document.querySelector('nav [aria-current="page"]');
      if (nav && on) nav.scrollTo({ left: on.offsetLeft - nav.clientWidth / 2 + on.clientWidth / 2 });
    }, [page]);
    const Page = GG.pages[page];
    return html`
      <${MotionConfig} reducedMotion="user">
        <header className="top">
          <a className="brand" href="#home"><span className="ring" aria-hidden="true"></span>GlucoGate</a>
          <nav aria-label="Sections">
            ${NAV.map(([k, n]) => html`<a key=${k} href=${"#" + k} aria-current=${page === k ? "page" : undefined}>
              <span>${n}</span>${page === k && html`<${motion.i} layoutId="nav-line" />`}</a>`)}
          </nav>
        </header>
        <${AnimatePresence} mode="wait" initial=${false}>
          <${motion.main} key=${page} initial=${{ opacity: 0 }} animate=${{ opacity: 1 }} exit=${{ opacity: 0 }} transition=${{ duration: 0.18 }}>
            <${Page} />
          <//>
        <//>
        <footer>In an emergency in India, call 112. This site gives general health information and is not medical advice.</footer>
      <//>`;
  }
  ReactDOM.createRoot(document.getElementById("app")).render(html`<${App} />`);
})();
