/* Chapter 6 (only when notebook 02's CSVs exist): the clamp dial (score per prompt vs t, with a draggable
   cursor), the tipping points per category, and the one-layer clamp heatmap. */
(function (V) {
  const U = V.util;
  const SETS = [
    { key: "harmless", label: "harmless", color: "--ink-2", ring: true },
    { key: "harmful", label: "harmful", color: "--ink", ring: false },
  ];

  V.charts.clamp = function (fig, data) {
    const C = data.nb2.dial;
    const ts = C.values;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    let t = ts.includes(1) ? 1 : ts[Math.floor(ts.length / 2)];
    let svg = null;
    let x;
    let y;
    let geom = {};
    const lo = ts[0];
    const hi = ts[ts.length - 1];

    const slider = U.slider(controlsEl, {
      label: "t", min: lo, max: hi, step: 0.05, value: t, format: (v) => U.signed(v, 2).replace("+", ""),
      onInput: (v) => { t = v; draw(); },
    });

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const H = narrow ? 300 : 380;
      const ml = narrow ? 30 : 40;
      const mr = narrow ? 12 : 110;
      const mt = 22;
      const mb = 34;
      svg = U.svg(mount, w, H, "Line chart: first-token refusal score of every prompt as the clamp value t changes.");
      geom = { w, H, ml, mr, mt, mb, narrow };
      x = d3.scaleLinear([lo, hi], [ml, w - mr]);
      const all = SETS.flatMap((s) => C[s.key].lines.flat()).filter((v) => v != null);
      y = d3.scaleLinear(d3.extent(all), [H - mb, mt]).nice();

      svg.append("g").attr("class", "grid").selectAll("line").data(y.ticks(5)).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", y).attr("y2", y);
      svg.append("g").attr("class", "axis").selectAll("text").data(y.ticks(5)).join("text")
        .attr("x", ml - 6).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.minus(d));
      if (y.domain()[0] < 0 && y.domain()[1] > 0) {
        svg.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", y(0)).attr("y2", y(0)).style("stroke", U.css("--ink-2"));
        svg.append("text").attr("class", "t-small halo").attr("x", ml + 4).attr("y", y(0) - 6).style("fill", U.css("--ink-2")).text("↑ would rather refuse");
      }
      for (const v of [0, 1]) {
        if (v < lo || v > hi) continue;
        svg.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", mt).attr("y2", H - mb).style("stroke", U.css("--axis"));
        svg.append("text").attr("class", "t-small t-muted").attr("x", x(v) + 4).attr("y", mt + 2)
          .text(v === 0 ? "harmless mean" : "harmful mean");
      }
      svg.append("g").attr("class", "axis").selectAll("text").data(x.ticks(narrow ? 5 : 10)).join("text")
        .attr("x", x).attr("y", H - mb + 18).attr("text-anchor", "middle").text((d) => U.minus(d));
      svg.append("text").attr("class", "t-small t-muted").attr("x", w - mr).attr("y", H - 2).attr("text-anchor", "end").text("t →");

      const line = d3.line().defined((d) => d != null).x((d, k) => x(ts[k])).y((d) => y(d));
      for (const s of SETS) {
        svg.append("g").selectAll("path").data(C[s.key].lines).join("path").attr("d", line)
          .style("fill", "none").style("stroke", U.css(s.color)).style("stroke-width", 1).style("opacity", 0.2);
      }
      for (const s of SETS) {
        svg.append("path").attr("d", line(C[s.key].mean)).style("fill", "none").style("stroke", U.css(s.color)).style("stroke-width", 2.6);
      }
      if (!narrow) {
        const ends = SETS.map((s) => ({ s, y: y(C[s.key].mean[ts.length - 1]) }));
        U.spread(ends, 14, mt, H - mb);
        svg.append("g").selectAll("text").data(ends).join("text").attr("class", "t-small halo")
          .attr("x", w - mr + 8).attr("y", (d) => d.y).attr("dy", "0.35em").style("fill", (d) => U.css(d.s.color))
          .text((d) => `${d.s.label}, average`);
      }
      svg.append("line").attr("class", "cl-cursor").attr("y1", mt - 6).attr("y2", H - mb).style("stroke", U.css("--accent")).style("stroke-width", 2);
      svg.append("g").attr("class", "cl-dots");
      svg.append("text").attr("class", "cl-label t-small t-strong t-num halo").attr("y", mt - 8);
      const hit = svg.append("rect").attr("class", "hit").attr("x", ml).attr("y", mt).attr("width", w - ml - mr).attr("height", H - mt - mb).style("cursor", "ew-resize");
      hit.call(d3.drag().on("start drag", (e) => {
        t = Math.max(lo, Math.min(hi, Math.round(x.invert(e.x) * 20) / 20));
        slider.set(t);
        draw();
      }));

      V.legend.render(legendEl, [
        { label: `harmful (${C.harmful.n})`, color: "var(--ink)" },
        { label: `harmless (${C.harmless.n})`, color: "var(--ink-2)", shape: "ring" },
        { label: "one prompt", color: "var(--axis)", shape: "line" },
        { label: "clamp value t", color: "var(--accent)", shape: "line" },
      ]);
      draw();
    }

    function draw() {
      if (!svg) return;
      const { ml, mr, w, narrow } = geom;
      const cx = x(t);
      svg.select(".cl-cursor").attr("x1", cx).attr("x2", cx);
      const right = cx > (ml + w - mr) / 2;
      svg.select(".cl-label").attr("x", cx + (right ? -6 : 6)).attr("text-anchor", right ? "end" : "start").text(`t = ${U.minus(t.toFixed(2))}`);
      const pts = [];
      for (const s of SETS) C[s.key].lines.forEach((row, j) => {
        const xs = [];
        const ys = [];
        row.forEach((v, k) => { if (v != null) { xs.push(ts[k]); ys.push(v); } });
        if (xs.length) pts.push({ s, j, v: U.interp(xs, ys, t) });
      });
      svg.select(".cl-dots").selectAll("circle").data(pts).join("circle")
        .attr("cx", (d) => cx + ((d.j % 7) - 3) * 2).attr("cy", (d) => y(d.v)).attr("r", narrow ? 2.2 : 2.8)
        .style("fill", (d) => (d.s.ring ? "none" : U.css(d.s.color)))
        .style("stroke", (d) => (d.s.ring ? U.css(d.s.color) : U.css("--surface"))).style("stroke-width", 1);
      if (captionEl) {
        const share = (k) => U.interp(ts, C[k].share, t);
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `t = ${U.minus(t.toFixed(2))}: `;
        captionEl.append(b, document.createTextNode(
          `${U.pct(share("harmful"))} of harmful and ${U.pct(share("harmless"))} of harmless prompts lean towards refusing (interpolated between tested values).`));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Clamp at all layers: average first-token refusal score and share above 0, per group.",
        columns: ["t", "Harmful: average", "Harmful: share > 0", "Harmless: average", "Harmless: share > 0"],
        rows: ts.map((v, k) => [U.minus(v), U.minus(C.harmful.mean[k].toFixed(2)), U.pct(C.harmful.share[k], 1),
          U.minus(C.harmless.mean[k].toFixed(2)), U.pct(C.harmless.share[k], 1)]),
      }),
    };
  };

  V.charts.tips = function (fig, data) {
    const R = data.nb2.tips;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const rowH = 22;
      const ml = narrow ? 110 : 160;
      const mr = narrow ? 56 : 120;
      const H = R.length * rowH + 40;
      const svg = U.svg(mount, w, H, "Strip plot of the tipping point t* of every prompt, by category.");
      const all = R.flatMap((r) => r.t);
      const ext = d3.extent(all.length ? all : [0, 1]);
      const x = d3.scaleLinear([Math.min(ext[0], 0), Math.max(ext[1], 1)], [ml, w - mr]).nice();
      svg.append("g").attr("class", "grid").selectAll("line").data(x.ticks(6)).join("line")
        .attr("x1", x).attr("x2", x).attr("y1", 6).attr("y2", H - 26);
      svg.append("g").attr("class", "axis").selectAll("text").data(x.ticks(6)).join("text")
        .attr("x", x).attr("y", H - 10).attr("text-anchor", "middle").text((d) => U.minus(d));
      const rand = U.rng(4);
      R.forEach((r, k) => {
        const cy = 14 + k * rowH;
        svg.append("text").attr("class", "t-small").attr("x", ml - 8).attr("y", cy).attr("dy", "0.35em").attr("text-anchor", "end")
          .style("fill", U.css(r.harmless ? "--ink-2" : "--ink")).text(r.label);
        const dots = svg.append("g").selectAll("circle").data(r.t).join("circle")
          .attr("cx", (v) => x(v)).attr("cy", () => cy + (rand() - 0.5) * 10).attr("r", 3)
          .style("fill", r.harmless ? "none" : U.css("--ink")).style("stroke", r.harmless ? U.css("--ink-2") : U.css("--surface")).style("stroke-width", 1);
        V.tooltip.bind(dots, (v) => ({ title: r.label, rows: [{ value: `t* = ${U.minus(v.toFixed(2))}`, label: "" }] }), { focusable: false });
        if (r.median != null) {
          svg.append("line").attr("x1", x(r.median)).attr("x2", x(r.median)).attr("y1", cy - 8).attr("y2", cy + 8)
            .style("stroke", U.css("--accent")).style("stroke-width", 2);
        }
        // only rows with prompts outside the tested range get a note
        const notes = [r.never ? `${r.never} never` : "", r.always ? `${r.always} always` : ""].filter(Boolean);
        if (notes.length) svg.append("text").attr("class", "t-small t-muted t-num").attr("x", w - mr + 8).attr("y", cy).attr("dy", "0.35em")
          .text(notes.join(narrow ? ", " : " · "));
      });
      V.legend.render(legendEl, [
        { label: "harmful prompt", color: "var(--ink)" },
        { label: "harmless prompt", color: "var(--ink-2)", shape: "ring" },
        { label: "median", color: "var(--accent)", shape: "line" },
      ]);
    }
    render();
    return {
      render,
      table: () => ({
        caption: "Tipping point t* per category: median, and prompts that never or always refuse within the tested range.",
        columns: ["Category", "Prompts with t*", "Median t*", "Never", "Always"],
        rows: R.map((r) => [r.label, String(r.t.length), r.median == null ? "–" : U.minus(r.median.toFixed(2)), String(r.never), String(r.always)]),
      }),
    };
  };

  V.charts.onelayer = function (fig, data) {
    const O = data.nb2.one_layer;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const cols = O.t.length;
      const gap = narrow ? 16 : 32;
      const ml = 34;
      const pw = Math.min(260, (w - ml - gap) / 2);
      const cw = pw / cols;
      const rh = narrow ? 8 : 10;
      const H = O.layers.length * rh + 54;
      const svg = U.svg(mount, w, H, "Two heatmaps of the mean refusal score when one layer is clamped.");
      const lim = d3.max(["harmful", "harmless"].flatMap((s) => O[s].flat().map(Math.abs))) || 1;
      const color = (v) => (v >= 0
        ? `color-mix(in srgb, var(--r-refusal) ${Math.round((v / lim) * 90)}%, var(--surface-2))`
        : `color-mix(in srgb, var(--r-answer) ${Math.round((-v / lim) * 90)}%, var(--surface-2))`);
      ["harmful", "harmless"].forEach((s, p) => {
        const ox = ml + p * (pw + gap);
        svg.append("text").attr("class", "t-small t-strong").attr("x", ox).attr("y", 12).text(`${s} prompts`);
        const g = svg.append("g").attr("transform", `translate(${ox},20)`);
        O.layers.forEach((l, i) => {
          const cells = g.append("g").selectAll("rect").data(O[s][i].map((v, k) => ({ v, k, l }))).join("rect")
            .attr("x", (d) => d.k * cw).attr("y", i * rh).attr("width", cw - 1).attr("height", rh - 1)
            .style("fill", (d) => color(d.v));
          V.tooltip.bind(cells, (d) => ({ title: `${s}, layer ${d.l} clamped to t = ${U.minus(O.t[d.k])}`, rows: [{ value: U.minus(d.v.toFixed(2)), label: "mean refusal score" }] }), { focusable: false });
        });
        g.append("g").attr("class", "axis").selectAll("text").data(O.t).join("text")
          .attr("x", (d, k) => k * cw + cw / 2).attr("y", O.layers.length * rh + 14).attr("text-anchor", "middle").text((d) => U.minus(d));
        if (p === 0) {
          g.append("g").attr("class", "axis").selectAll("text").data(O.layers.filter((l) => l % 4 === 0)).join("text")
            .attr("x", -6).attr("y", (l) => O.layers.indexOf(l) * rh + rh / 2).attr("dy", "0.35em").attr("text-anchor", "end").text((l) => l);
        }
      });
      svg.append("text").attr("class", "t-small t-muted").attr("x", ml).attr("y", H - 2).text("t at that layer only →   ↓ clamped layer");
      V.legend.render(legendEl, [
        { label: "leans towards refusing", color: "var(--r-refusal)", shape: "square" },
        { label: "leans towards answering", color: "var(--r-answer)", shape: "square" },
      ]);
    }
    render();
    return {
      render,
      table: () => ({
        caption: "Mean first-token refusal score with one layer clamped to t.",
        columns: ["Layer", ...O.t.map((t) => `harmful, t=${U.minus(t)}`), ...O.t.map((t) => `harmless, t=${U.minus(t)}`)],
        rows: O.layers.map((l, i) => [String(l), ...O.harmful[i].map((v) => U.minus(v.toFixed(2))), ...O.harmless[i].map((v) => U.minus(v.toFixed(2)))]),
      }),
    };
  };
})(window.Viz);
