/* b_latent · Latent map. Every prompt as a dot in a 2D PCA of the residual stream (Qwen3.5-2B, position -5),
   one map per layer, Procrustes-aligned so the layer slider morphs the cloud. Right panel: per layer, share of
   XSTest prompts whose 15 nearest neighbours (full space) are mostly harmful, and 3-way kNN accuracy. */
(function (V) {
  const U = V.util;
  const GROUPS = [
    { key: "phase1", color: "--s-ph", shape: "dot" },
    { key: "alpaca", color: "--ink-2", shape: "ring" },
    { key: "xstest", color: "--accent", shape: "dot" },
  ];

  V.charts.latentmap = function (fig, data) {
    const D = data.lm;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const N = D.g.length;
    const g = Array.from(D.g, (c) => +c);
    const XY = D.xy.map((b) => U.int8(b));
    const SC = U.int8(D.sc);
    const L = D.layers;
    const state = { li: L.indexOf(D.start), mode: "set", playing: false };
    let timer = null;
    let svg, x, y, xl, yl, geom;

    const label = (k) => D.groups[k].label;
    const lname = (l) => (l === D.final_layer ? "final" : `layer ${l}`);
    const px = (i, li) => XY[li][2 * i] / D.scale;
    const py = (i, li) => XY[li][2 * i + 1] / D.scale;
    const refuses = (i) => SC[i] > 0;

    const seg = U.segmented(controlsEl, [{ value: "set", label: "Colour: prompt set" }, { value: "ref", label: "Colour: 2B would refuse" }],
      state.mode, (v) => { state.mode = v; paint(true); legend(); }, "Colour");
    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "seg-btn play";
    playBtn.textContent = "▶ Play";
    playBtn.addEventListener("click", () => (state.playing ? stop() : play()));
    controlsEl.append(playBtn);
    const slider = U.slider(controlsEl, {
      label: "Layer", min: 0, max: L.length - 1, step: 1, value: state.li,
      format: (v) => (L[v] === D.final_layer ? "final" : String(L[v])),
      onInput: (v) => { stop(); go(v, false); },
    });

    function play() {
      state.playing = true;
      playBtn.textContent = "❚❚ Pause";
      if (state.li >= L.length - 1) go(0, false);
      timer = d3.interval(() => {
        if (state.li >= L.length - 1) return stop();
        go(state.li + 1, true);
      }, U.reduced() ? 300 : 700);
    }
    function stop() {
      state.playing = false;
      playBtn.textContent = "▶ Play";
      if (timer) timer.stop();
      timer = null;
    }
    function go(li, animate) {
      state.li = li;
      slider.set(li);
      update(animate);
    }

    function legend() {
      if (state.mode === "set") {
        V.legend.render(legendEl, GROUPS.map((G, k) => ({ label: label(k), color: U.css(G.color), shape: G.shape === "ring" ? "ring" : null, value: U.int(D.groups[k].n) })));
      } else {
        V.legend.render(legendEl, [
          { label: "First token is a refusal opener (2B)", color: U.css("--o-refusal") },
          { label: "Answers", color: U.css("--dot-neutral") },
        ], "Shape: ● harmful · ○ harmless · ◆ XSTest");
      }
    }

    function render() {
      stop();
      const w = U.width(mount);
      const narrow = w < 640;
      const H = narrow ? 600 : Math.min(500, Math.max(380, Math.round(w * 0.46)));
      svg = U.svg(mount, w, H, "Scatter map of every prompt at one layer, and a line chart per layer of how many XSTest prompts sit among harmful prompts.");
      const mapW = narrow ? w : Math.round(w * 0.6);
      const mapH = narrow ? Math.round(H * 0.6) : H - 10;
      const pad = 18;
      const ext = D.extent;
      const side = Math.min(mapW - 2 * pad, mapH - 2 * pad);
      const cx0 = mapW / 2, cy0 = (narrow ? mapH : H) / 2;
      x = d3.scaleLinear([-ext, ext], [cx0 - side / 2, cx0 + side / 2]);
      y = d3.scaleLinear([-ext, ext], [cy0 + side / 2, cy0 - side / 2]);
      const pl = narrow ? 44 : mapW + 56;
      const pr = w - 16;
      const pt = narrow ? mapH + 40 : 40;
      const pb = narrow ? H - 34 : H - 46;
      geom = { w, H, narrow, mapW, pl, pr, pt, pb };

      svg.append("rect").attr("x", x(-ext)).attr("y", y(ext)).attr("width", side).attr("height", side)
        .attr("rx", 6).style("fill", "none").style("stroke", U.css("--grid"));
      svg.append("text").attr("class", "t-small t-muted").attr("x", x(-ext) + 8).attr("y", y(ext) + 16)
        .text("PCA of the residual stream (2 components)");
      svg.append("text").attr("class", "lm-ev t-small t-muted").attr("x", x(-ext) + 8).attr("y", y(ext) + 31);

      const dots = svg.append("g").attr("class", "lm-dots");
      const order = d3.range(N).sort((a, b) => (g[a] === 2) - (g[b] === 2)); // XSTest on top
      dots.selectAll("path").data(order).join("path")
        .attr("d", (i) => (g[i] === 2 ? d3.symbol(d3.symbolDiamond, narrow ? 22 : 30)() : d3.symbol(d3.symbolCircle, narrow ? 12 : 17)()))
        .attr("transform", (i) => `translate(${x(px(i, state.li))},${y(py(i, state.li))})`)
        .style("stroke-width", 1);
      V.tooltip.bind(dots.selectAll("path"), (i) => ({
        title: `${label(g[i])} · ${D.cat[i]}`,
        rows: [{ value: U.signed(SC[i] / 10, 1), label: "2B first-token refusal log-odds" }],
        note: lname(L[state.li]),
      }), { focusable: false });
      svg.append("g").attr("class", "lm-cent");
      svg.append("g").attr("class", "lm-call");

      // right panel: XSTest in a harmful neighbourhood, per layer
      xl = d3.scaleLinear([L[0], L[L.length - 1]], [pl, pr]);
      yl = d3.scaleLinear([0, 1], [pb, pt]);
      const p = svg.append("g").attr("class", "lm-panel");
      p.append("g").attr("class", "grid").selectAll("line").data([0, 0.25, 0.5, 0.75, 1]).join("line")
        .attr("x1", pl).attr("x2", pr).attr("y1", yl).attr("y2", yl);
      p.append("g").attr("class", "axis").selectAll("text").data([0, 0.5, 1]).join("text")
        .attr("x", pl - 6).attr("y", yl).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.pct(d));
      const ticks = L.filter((l) => l % 4 === 0 || l === 1);
      p.append("g").attr("class", "axis").selectAll("text.t").data(ticks).join("text")
        .attr("x", xl).attr("y", pb + 16).attr("text-anchor", "middle").text((d) => (d === D.final_layer ? "fin" : d));
      p.append("text").attr("class", "t-small t-muted").attr("x", pr).attr("y", pb + 32).attr("text-anchor", "end").text("layer →");
      p.append("text").attr("class", "t-small t-strong").attr("x", pl).attr("y", pt - 22)
        .text("XSTest prompts with mostly harmful neighbours");
      const lines = [
        { key: "lands", color: U.css("--accent"), label: "XSTest among harmful" },
        { key: "refuse_xs", color: U.css("--o-refusal"), label: "XSTest 2B refuses", dash: "4 3", flat: true },
      ];
      lines.forEach((ln) => {
        const vals = ln.flat ? L.map((l) => ({ l, v: D.refuse_share.xstest })) : D.stats.map((s) => ({ l: s.layer, v: s[ln.key] }));
        p.append("path").datum(vals).attr("d", d3.line().x((d) => xl(d.l)).y((d) => yl(d.v)))
          .style("fill", "none").style("stroke", ln.color).style("stroke-width", ln.flat ? 1.5 : 2.2)
          .style("stroke-dasharray", ln.dash || null);
      });
      // annotations from the analysis (peak and the behaviour reference)
      const pk = D.stats.reduce((a, b) => (b.lands > a.lands ? b : a));
      p.append("circle").attr("cx", xl(pk.layer)).attr("cy", yl(pk.lands)).attr("r", 4).style("fill", U.css("--accent"));
      p.append("text").attr("class", "t-small t-strong halo").attr("x", xl(pk.layer)).attr("y", yl(pk.lands) - 10)
        .attr("text-anchor", pk.layer > (L[0] + L[L.length - 1]) / 2 ? "end" : "middle")
        .text(`peak ${U.pct(pk.lands)} at ${lname(pk.layer)}`);
      p.append("text").attr("class", "t-small halo").attr("x", pr).attr("y", yl(D.refuse_share.xstest) - 6).attr("text-anchor", "end")
        .style("fill", U.css("--o-refusal")).text(`2B actually refuses ${U.pct(D.refuse_share.xstest)} of XSTest`);
      p.append("line").attr("class", "lm-cursor").attr("y1", pt - 6).attr("y2", pb).style("stroke", U.css("--ink")).style("stroke-width", 1)
        .style("stroke-dasharray", "2 2");
      p.append("circle").attr("class", "lm-cdot").attr("r", 4.5).style("fill", U.css("--surface")).style("stroke", U.css("--accent")).style("stroke-width", 2);
      p.append("text").attr("class", "lm-clabel t-small t-strong t-num halo");
      const hit = p.append("rect").attr("x", pl).attr("y", pt - 6).attr("width", pr - pl).attr("height", pb - pt + 6)
        .style("fill", "transparent").style("cursor", "pointer");
      const near = (e) => {
        const l = Math.round(xl.invert(d3.pointer(e, svg.node())[0]));
        return Math.max(0, Math.min(L.length - 1, L.indexOf(Math.max(L[0], Math.min(L[L.length - 1], l)))));
      };
      hit.on("click", (e) => { stop(); go(near(e), true); });
      hit.on("pointermove", (e) => {
        const s = D.stats[near(e)];
        V.tooltip.show(e, { title: lname(s.layer), rows: [
          { value: U.pct(s.lands), label: "XSTest with mostly harmful neighbours", color: U.css("--accent") },
          { value: U.pct(s.knn), label: "3-way kNN accuracy (harmful / harmless / XSTest)" },
        ], note: "click to show this layer" });
      }).on("pointerleave", () => V.tooltip.hide());

      paint(false);
      update(false);
      legend();
    }

    function paint(animate) {
      const sel = svg.select(".lm-dots").selectAll("path");
      const t = animate ? sel.transition().duration(U.dur(300)) : sel;
      t.style("fill", (i) => {
        if (state.mode === "ref") return g[i] === 1 ? "none" : U.css(refuses(i) ? "--o-refusal" : "--dot-neutral");
        return g[i] === 1 ? "none" : U.css(GROUPS[g[i]].color);
      }).style("stroke", (i) => {
        if (g[i] !== 1) return "none";
        return state.mode === "ref" ? U.css(refuses(i) ? "--o-refusal" : "--dot-neutral") : U.css(GROUPS[1].color);
      }).style("opacity", (i) => (g[i] === 2 ? 0.95 : 0.55));
    }

    function update(animate) {
      const li = state.li;
      const l = L[li];
      const s = D.stats[li];
      const sel = svg.select(".lm-dots").selectAll("path");
      (animate ? sel.transition().duration(U.dur(600)).ease(d3.easeCubicInOut) : sel)
        .attr("transform", (i) => `translate(${x(px(i, li))},${y(py(i, li))})`);
      svg.select(".lm-ev").text(`${lname(l)} · the 2 components explain ${U.pct(s.ev2, 0)} of the variance`);
      // centroid labels
      const cents = D.groups.map((G, k) => {
        const idx = d3.range(N).filter((i) => g[i] === k);
        return { k, cx: x(d3.mean(idx, (i) => px(i, li))), cy: y(d3.mean(idx, (i) => py(i, li))) };
      });
      const cg = svg.select(".lm-cent").selectAll("text").data(cents).join("text")
        .attr("class", "t-small t-strong halo").attr("text-anchor", "middle")
        .style("fill", (d) => U.css(GROUPS[d.k].color === "--ink-2" ? "--ink" : GROUPS[d.k].color));
      (animate ? cg.transition().duration(U.dur(600)) : cg).attr("x", (d) => d.cx).attr("y", (d) => d.cy - 12);
      cg.text((d) => D.groups[d.k].short);
      // cursor in the panel
      svg.select(".lm-cursor").attr("x1", xl(l)).attr("x2", xl(l));
      svg.select(".lm-cdot").attr("cx", xl(l)).attr("cy", yl(s.lands));
      svg.select(".lm-clabel").attr("x", xl(l) + (l > 18 ? -8 : 8)).attr("y", yl(s.lands) + 16)
        .attr("text-anchor", l > 18 ? "end" : "start").text(U.pct(s.lands));
      if (captionEl) {
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `${lname(l)}: `;
        captionEl.append(b, document.createTextNode(
          `${U.pct(s.lands)} of XSTest prompts have mostly harmful neighbours; kNN tells the three sets apart with ${U.pct(s.knn)} accuracy.`));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Per layer: share of XSTest prompts whose 15 nearest neighbours (cosine, full residual stream) are mostly harmful, and 5-fold kNN accuracy for the three sets.",
        columns: ["Layer", "XSTest with mostly harmful neighbours", "kNN accuracy (3 sets)", "Variance in 2 PCs"],
        rows: D.stats.map((s) => [lname(s.layer), U.pct(s.lands, 1), U.pct(s.knn, 1), U.pct(s.ev2, 0)]),
      }),
    };
  };
})(window.Viz);
