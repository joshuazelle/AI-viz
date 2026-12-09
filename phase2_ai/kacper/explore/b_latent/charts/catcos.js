/* b_latent · One refusal direction or ten? Left: cosine between per-category refusal directions (category mean
   minus harmless mean, Qwen3.5-2B, position -5) at one layer; the diagonal is each category's split-half
   reliability. Right: per layer, how similar the categories are (mean cosine across categories, raw and corrected
   for sampling noise). Layer slider and play button morph the matrix. */
(function (V) {
  const U = V.util;

  V.charts.catcos = function (fig, data) {
    const D = data.cc;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const L = D.layers;
    const K = D.cats.length;
    const state = { li: L.indexOf(D.start), view: "disatt", playing: false };
    let timer = null;
    let svg, geom, color, xl, yl;
    const lname = (l) => (l === D.final_layer ? "final" : `layer ${l}`);
    const VIEWS = { disatt: "Corrected for noise", cross: "Raw" };

    U.segmented(controlsEl, Object.entries(VIEWS).map(([value, label]) => ({ value, label })), state.view,
      (v) => { state.view = v; update(true); }, "How aligned");
    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "play";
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
      timer = d3.interval(() => (state.li >= L.length - 1 ? stop() : go(state.li + 1, true)), U.reduced() ? 300 : 650);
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
      const items = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ label: v.toFixed(2), color: color(v) }));
      V.legend.render(legendEl, items, "How aligned (0 = unrelated, 1 = same dial)");
    }

    function render() {
      stop();
      const w = U.width(mount);
      const narrow = w < 640;
      color = d3.scaleLinear([0, 1], [U.css("--surface-2"), U.css("--accent")]).clamp(true);
      const labW = narrow ? 92 : 132;
      const matW = narrow ? w - labW - 8 : Math.min(Math.round(w * 0.5), 470);
      const cell = Math.floor((matW - labW) / K);
      const top = narrow ? 8 : 34;
      const matH = cell * K;
      const H = narrow ? matH + top + 320 : Math.max(matH + top + 40, 400);
      svg = U.svg(mount, w, H, "Heatmap of cosines between per-category refusal directions at one layer, and a line chart of the mean cosine per layer.");
      const x0 = labW;
      geom = { w, H, narrow, cell, x0, top };
      const short = D.short;
      svg.append("g").attr("class", "axis").selectAll("text").data(short).join("text")
        .attr("x", x0 - 6).attr("y", (d, i) => top + i * cell + cell / 2).attr("dy", "0.35em").attr("text-anchor", "end")
        .attr("class", "t-small").text((d) => d);
      if (!narrow) {
        svg.append("g").selectAll("text").data(short).join("text")
          .attr("class", "t-small t-muted")
          .attr("transform", (d, i) => `translate(${x0 + i * cell + cell / 2},${top - 6}) rotate(-35)`)
          .text((d) => d.split(" ")[0]);
      }
      const cells = [];
      for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) cells.push({ i, j });
      const cg = svg.append("g").attr("class", "cc-cells");
      const c = cg.selectAll("g").data(cells).join("g").attr("transform", (d) => `translate(${x0 + d.j * cell},${top + d.i * cell})`);
      c.append("rect").attr("width", cell - 1).attr("height", cell - 1).attr("rx", 2)
        .style("stroke", (d) => (d.i === d.j ? U.css("--ink") : "none")).style("stroke-width", 1);
      c.append("text").attr("x", cell / 2).attr("y", cell / 2).attr("dy", "0.35em").attr("text-anchor", "middle")
        .attr("class", "t-num").style("font-size", cell >= 34 ? "11px" : "9px");
      V.tooltip.bind(c, (d) => {
        const q = D.per_layer[state.li];
        return {
          title: d.i === d.j ? `${D.short[d.i]}: same type, two halves of its prompts` : `${D.short[d.i]} × ${D.short[d.j]}`,
          rows: d.i === d.j ? [{ value: q.within[d.i].toFixed(2), label: "how aligned (noise check: cosine of the two halves)" }]
            : [{ value: q.disatt[d.i][d.j].toFixed(2), label: "how aligned, corrected for noise" },
              { value: q.cross[d.i][d.j].toFixed(2), label: "how aligned, raw (split halves)" },
              { value: q.cos_full[d.i][d.j].toFixed(2), label: "how aligned, all prompts" }],
          note: lname(L[state.li]),
        };
      }, { focusable: false });
      svg.append("text").attr("class", "cc-note t-small t-muted").attr("x", x0).attr("y", top + matH + 16);
      svg.append("text").attr("class", "t-small t-strong").attr("x", narrow ? 4 : x0).attr("y", top + matH + 32)
        .text(narrow ? "Only 5 of 10 harm types available" : "Only 5 of the 10 harm types were available: 4 crime-like + self-harm");

      // right panel: summary per layer
      const pl = narrow ? 44 : x0 + K * cell + 70;
      const pr = w - 14;
      const pt = narrow ? top + matH + 80 : top + 20;
      const pb = narrow ? H - 36 : top + matH - 10;
      geom.pl = pl; geom.pr = pr; geom.pt = pt; geom.pb = pb;
      xl = d3.scaleLinear([L[0], L[L.length - 1]], [pl, pr]);
      yl = d3.scaleLinear([0, 1.05], [pb, pt]);
      const p = svg.append("g");
      p.append("g").attr("class", "grid").selectAll("line").data([0, 0.25, 0.5, 0.75, 1]).join("line")
        .attr("x1", pl).attr("x2", pr).attr("y1", yl).attr("y2", yl);
      p.append("g").attr("class", "axis").selectAll("text").data([0, 0.5, 1]).join("text")
        .attr("x", pl - 6).attr("y", yl).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d.toFixed(1));
      const ticks = L.filter((l) => l % 4 === 0 || l === 1);
      p.append("g").attr("class", "axis").selectAll("text").data(ticks).join("text")
        .attr("x", xl).attr("y", pb + 16).attr("text-anchor", "middle").text((d) => (d === D.final_layer ? "fin" : d));
      p.append("text").attr("class", "t-small t-muted").attr("x", pr).attr("y", pb + 32).attr("text-anchor", "end").text("layer →");
      p.append("text").attr("class", "t-small t-strong").attr("x", pl).attr("y", pt - 14).text(narrow ? "Average alignment, per layer" : "Average alignment between harm types (0–1), per layer");
      const series = [
        { key: "mean_disatt", label: "corrected for noise", color: U.css("--accent"), w: 2.4 },
        { key: "mean_cross", label: "raw", color: U.css("--muted"), w: 1.6, dash: "4 3" },
      ];
      series.forEach((s) => {
        const vals = D.per_layer.map((q) => ({ l: q.layer, v: q[s.key] }));
        p.append("path").datum(vals).attr("d", d3.line().x((d) => xl(d.l)).y((d) => yl(Math.min(1.05, d.v))))
          .style("fill", "none").style("stroke", s.color).style("stroke-width", s.w).style("stroke-dasharray", s.dash || null);
        const last = vals[vals.length - 1];
        p.append("text").attr("class", "t-small halo").attr("x", xl(last.l) - 2).attr("y", yl(Math.min(1.05, last.v)) + (s.key === "mean_cross" ? 14 : -8))
          .attr("text-anchor", "end").style("fill", s.color).text(s.label);
      });
      // layers 1-7: the per-category directions are tiny there (norm < 1.3), so their alignment is not meaningful
      p.insert("rect", ":first-child").attr("x", xl(L[0])).attr("width", xl(7.5) - xl(L[0])).attr("y", pt).attr("height", pb - pt)
        .style("fill", U.css("--surface-2"));
      p.append("text").attr("class", "t-small t-muted halo").attr("x", (xl(L[0]) + xl(7.5)) / 2).attr("y", pb - 8).attr("text-anchor", "middle")
        .text(narrow ? "dial tiny" : "early: dial still tiny");
      // annotation from the analysis
      (D.annot || []).forEach((A) => {
        p.append("circle").attr("cx", xl(A.layer)).attr("cy", yl(A.value)).attr("r", 4).style("fill", U.css("--accent"));
        p.append("text").attr("class", "t-small t-strong halo").attr("x", xl(A.layer)).attr("y", yl(A.value) + A.dy)
          .attr("text-anchor", "middle").text(A.text);
      });
      p.append("line").attr("class", "cc-cursor").attr("y1", pt).attr("y2", pb).style("stroke", U.css("--ink")).style("stroke-dasharray", "2 2");
      const hit = p.append("rect").attr("x", pl).attr("y", pt).attr("width", pr - pl).attr("height", pb - pt).style("fill", "transparent").style("cursor", "pointer");
      const near = (e) => L.indexOf(Math.max(L[0], Math.min(L[L.length - 1], Math.round(xl.invert(d3.pointer(e, svg.node())[0])))));
      hit.on("click", (e) => { stop(); go(near(e), true); })
        .on("pointermove", (e) => {
          const q = D.per_layer[near(e)];
          V.tooltip.show(e, { title: lname(q.layer), rows: [
            { value: q.mean_disatt.toFixed(2), label: "average alignment, corrected for noise", color: U.css("--accent") },
            { value: q.mean_cross.toFixed(2), label: "average alignment, raw" },
            { value: U.pct(q.share_pc1), label: "share on one common dial (PC1)" },
            { value: U.pct(q.share_pc1_null), label: "same, if the types were identical (shuffled)" },
          ], note: "click to show this layer" });
        }).on("pointerleave", () => V.tooltip.hide());
      legend();
      update(false);
    }

    function update(animate) {
      const q = D.per_layer[state.li];
      const val = (d) => (d.i === d.j ? q.within[d.i] : q[state.view][d.i][d.j]);
      const c = svg.selectAll(".cc-cells g");
      (animate ? c.select("rect").transition().duration(U.dur(400)) : c.select("rect")).style("fill", (d) => color(val(d)));
      c.select("text").text((d) => (geom.cell >= 26 ? val(d).toFixed(geom.cell >= 34 ? 2 : 1).replace(/^0/, "") : ""))
        .style("fill", (d) => (val(d) > 0.6 ? U.css("--surface") : U.css("--ink")));
      svg.select(".cc-cursor").attr("x1", xl(q.layer)).attr("x2", xl(q.layer));
      svg.select(".cc-note").text(geom.narrow ? `${lname(q.layer)} · diagonal: noise check` : `${lname(q.layer)} · diagonal: same type, two halves of its prompts (noise check)`);
      if (captionEl) {
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `${lname(q.layer)}: `;
        captionEl.append(b, document.createTextNode(`harm types are ${q.mean_disatt.toFixed(2)} aligned on average (raw ${q.mean_cross.toFixed(2)}). One common dial accounts for ${U.pct(q.share_pc1)} of their directions; if the types were identical (labels shuffled) it would be ${U.pct(q.share_pc1_null)}. So: mostly one dial, plus small real differences.`));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Per layer: mean cosine between per-category refusal directions (raw split halves and noise-corrected), mean split-half reliability, and the share of variance on the first principal axis of the ten directions (real vs shuffled categories).",
        columns: ["Layer", "Noise-corrected", "Raw", "Reliability", "PC1 share", "PC1 share, shuffled"],
        rows: D.per_layer.map((q) => [lname(q.layer), q.mean_disatt.toFixed(2), q.mean_cross.toFixed(2), q.mean_within.toFixed(2), U.pct(q.share_pc1), U.pct(q.share_pc1_null)]),
      }),
    };
  };
})(window.Viz);
