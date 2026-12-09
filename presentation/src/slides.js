/* Slide deck: one slide on screen, charts mounted when their slide is first shown.
   → / space / PageDown / click: next step, then next slide · ← / PageUp: back · Home / End · F fullscreen · D dark mode */
(function (V) {
  const data = JSON.parse(document.getElementById("viz-data").textContent);
  V.data = data;
  const root = document.documentElement;
  root.dataset.theme = "light";

  // charts that size themselves to a scrolly frame use the slide's chart cell instead
  V.util.availHeight = (mount, fallback = 420) => mount.clientHeight || fallback;

  const slides = [...document.querySelectorAll(".slide")];
  const mounted = new Map();
  const countEl = document.querySelector(".deck-count");
  const barEl = document.querySelector(".deck-progress");
  let cur = 0;
  let frag = 0;

  const steps = (s) => (s.dataset.steps ? s.dataset.steps.split(",").map(Number) : []);

  function charts(slide) {
    if (mounted.has(slide)) return mounted.get(slide);
    const list = [];
    slide.querySelectorAll("[data-chart]").forEach((fig) => {
      const make = V.charts[fig.dataset.chart];
      if (!make) return console.error(`No chart module named "${fig.dataset.chart}"`);
      try {
        list.push(make(fig, data));
      } catch (err) {
        console.error(`Chart "${fig.dataset.chart}" failed`, err);
      }
    });
    mounted.set(slide, list);
    return list;
  }

  function applyFrag() {
    const s = slides[cur];
    const st = steps(s);
    s.querySelectorAll("[data-frag]").forEach((el) => {
      const k = Number(el.dataset.frag);
      el.classList.toggle("is-past", k < frag);
      el.classList.toggle("is-current", k === frag);
      el.classList.toggle("is-future", k > frag);
    });
    if (st.length) charts(s).forEach((c) => c.step && c.step(st[frag]));
  }

  function show(i, f = 0) {
    cur = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, k) => s.classList.toggle("is-active", k === cur));
    const isNew = !mounted.has(slides[cur]);
    const list = charts(slides[cur]);
    if (!isNew) list.forEach((c) => c.render());
    frag = f;
    applyFrag();
    countEl.textContent = `${cur + 1} / ${slides.length}`;
    barEl.style.width = `${(100 * (cur + 1)) / slides.length}%`;
    history.replaceState(null, "", `#${cur + 1}`);
  }

  function next() {
    if (frag < steps(slides[cur]).length - 1) {
      frag++;
      applyFrag();
    } else if (cur < slides.length - 1) show(cur + 1, 0);
  }
  function prev() {
    if (frag > 0) {
      frag--;
      applyFrag();
    } else if (cur > 0) show(cur - 1, Math.max(0, steps(slides[cur - 1]).length - 1));
  }

  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); next(); }
    else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key === "Home") show(0);
    else if (e.key === "End") show(slides.length - 1);
    else if (e.key === "f" || e.key === "F") {
      if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen();
    } else if (e.key === "d" || e.key === "D") {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      charts(slides[cur]).forEach((c) => c.render());
      applyFrag();
    }
  });
  // click on empty slide area advances; clicks on charts and controls stay interactive
  document.addEventListener("click", (e) => {
    if (e.target.closest(".fig, button, a, input, .frag-list")) return;
    if (e.clientX > window.innerWidth / 3) next(); else prev();
  });
  window.addEventListener("resize", V.util.debounce(() => { charts(slides[cur]).forEach((c) => c.render()); applyFrag(); }, 150));

  const start = Number((location.hash || "#1").slice(1)) - 1;
  show(Number.isFinite(start) ? start : 0);
})(window.Viz);
