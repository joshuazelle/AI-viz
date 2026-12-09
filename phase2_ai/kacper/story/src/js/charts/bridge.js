/* Chapter 3 bridge: one figure, two views of the two arrows. "Overlap" (default) mounts the explore cosines chart
   (how aligned the refusal and harm arrows are, per layer); "Turning" mounts the explore rotation chart (how the
   refusal arrow drifts through the layers). Each view keeps its own title (its finding), subtitle and note from its
   explore meta (data.bridge). Views are mounted lazily, when first shown, so they measure a visible width. */
(function (V) {
  const VIEWS = [
    { value: "overlap", label: "Overlap", chart: "cosines", meta: "cosines" },
    { value: "turning", label: "Turning", chart: "rotation", meta: "rotation" },
  ];

  V.charts.bridge = function (fig, data) {
    const body = fig.querySelector(".fig__body");
    const titleEl = fig.querySelector(".fig__title");
    const subEl = fig.querySelector(".fig__sub");
    const noteEl = fig.querySelector(".fig__note");
    body.querySelectorAll(":scope > .legend, :scope > .chart").forEach((e) => e.remove());
    const toggle = document.createElement("div");
    toggle.className = "controls bridge-toggle";
    body.prepend(toggle);

    // one pane per view, each shaped like a figure body so the explore modules find their slots
    const panes = VIEWS.map((v) => {
      const el = document.createElement("div");
      el.className = "bridge-pane";
      el.hidden = true;
      el.innerHTML = '<div class="legend"></div><div class="chart"></div><p class="chart-caption" aria-live="polite"></p>';
      body.insertBefore(el, body.querySelector(".table-view"));
      return { v, el, chart: null, stale: false };
    });
    const state = { view: VIEWS[0].value };
    const active = () => panes.find((p) => p.v.value === state.view);

    function show() {
      const p = active();
      panes.forEach((q) => (q.el.hidden = q !== p));
      const m = data.bridge[p.v.meta];
      titleEl.textContent = m.title;
      if (subEl) subEl.textContent = m.sub;
      if (noteEl) noteEl.textContent = m.note;
      if (!p.chart) p.chart = V.charts[p.v.chart](p.el, data);
      else if (p.stale) p.chart.render();
      p.stale = false;
      // a caption slot the view does not fill would leave an empty gap
      const cap = p.el.querySelector(".chart-caption");
      cap.hidden = !cap.textContent;
      // an open inline table belongs to the previous view: close it
      const tv = fig.querySelector(".table-view");
      const btn = fig.querySelector(".table-toggle");
      if (tv && !tv.hidden && btn) btn.click();
    }

    V.util.segmented(toggle, VIEWS.map(({ value, label }) => ({ value, label })), state.view,
      (v) => { state.view = v; show(); }, "Show");
    show();

    return {
      render() {
        panes.forEach((p) => (p.stale = !!p.chart));
        const p = active();
        if (p.chart) { p.chart.render(); p.stale = false; }
      },
      table: () => active().chart.table(),
    };
  };
})(window.Viz);
