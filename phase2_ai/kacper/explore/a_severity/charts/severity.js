/* Agent A, figure 1: every Phase I prompt on the refusal (or harm) direction, split by labelled severity,
   per category. Median markers per severity are joined so the "dose" slope reads at a glance; the right
   column gives the per-row Spearman rho at the selected layer. */
(function (V) {
  const U = V.util;
  const SEV = [1, 2, 3];
  const METRIC = { r: "Refusal dial", h: "Harm dial" };
  const MIN_N = 10; // medians from fewer prompts are greyed and left off the trend line

  function ranks(a) {
    const idx = a.map((v, i) => i).sort((i, j) => a[i] - a[j]);
    const r = new Array(a.length);
    for (let k = 0; k < idx.length;) {
      let e = k;
      while (e + 1 < idx.length && a[idx[e + 1]] === a[idx[k]]) e++;
      const avg = (k + e) / 2 + 1;
      for (let t = k; t <= e; t++) r[idx[t]] = avg;
      k = e + 1;
    }
    return r;
  }
  function spearman(x, y) {
    if (x.length < 3) return NaN;
    const rx = ranks(x), ry = ranks(y);
    const mx = d3.mean(rx), my = d3.mean(ry);
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < rx.length; i++) {
      sxy += (rx[i] - mx) * (ry[i] - my); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - my) ** 2;
    }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
  }

  V.charts.severity = function (fig, data) {
    const D = data.sev;
    const P = D.p;
    const N = P.s.length;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const rows = [{ key: "all", label: "All prompts", n: N }, ...D.cats.map((c, k) => ({ ...c, k, n: P.c.filter((v) => v === k).length }))];
    const rowOf = (i) => P.c[i] + 1;
    const rand = U.rng(11);
    const jit = Float32Array.from({ length: N }, () => rand() * 2 - 1);
    const jitAll = Float32Array.from({ length: N }, () => rand() * 2 - 1);
    const state = { metric: "r", layer: D.head };
    const li = () => D.layers.indexOf(state.layer);
    const val = (i) => P[state.metric][i][li()];
    let svg = null, x, geom = {};

    const seg = U.segmented(controlsEl, Object.entries(METRIC).map(([k, l]) => ({ value: k, label: l })), state.metric,
      (v) => { state.metric = v; update(true); }, "Dial");
    const slider = U.slider(controlsEl, {
      label: "Layer", min: D.layers[0], max: D.layers[D.layers.length - 1], step: 1, value: state.layer,
      format: (v) => String(v), onInput: (v) => { state.layer = v; update(true, 260); },
    });
    const player = V.agentA.play(controlsEl, D.layers, () => state.layer, (v) => { state.layer = v; slider.set(v); update(true, 380); });

    function stats() {
      const l = li();
      return rows.map((r, k) => {
        const ids = d3.range(N).filter((i) => k === 0 || rowOf(i) === k);
        const med = SEV.map((s) => {
          const v = ids.filter((i) => P.s[i] === s).map((i) => P[state.metric][i][l]);
          return v.length ? { s, n: v.length, m: d3.median(v) } : { s, n: 0, m: null };
        });
        const rho = spearman(ids.map((i) => P.s[i]), ids.map((i) => P[state.metric][i][l]));
        return { ...r, med, rho };
      });
    }

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const ml = narrow ? 6 : 150;
      const mr = narrow ? 44 : 190; // room for the refusal-rate labels of the "all" row and the trend column
      const top = narrow ? 84 : 76;
      const rowH = narrow ? 44 : 40;
      const allH = narrow ? 66 : 78;
      const H = top + allH + rowH * (rows.length - 1) + 40;
      svg = U.svg(mount, w, H, "Dot plot of every request's dial reading by severity and category, with the typical reading per severity joined.");
      x = d3.scaleLinear([-0.3, 1.7], [ml, w - mr]).clamp(true);
      const y0 = (k) => (k === 0 ? top : top + allH + (k - 1) * rowH);
      const hgt = (k) => (k === 0 ? allH : rowH);
      geom = { w, narrow, ml, mr, top, H, y0, hgt };

      // reference lines: harmless mean (0), harmful mean (1)
      const ref = svg.append("g");
      [[0, "typical harmless"], [1, "typical harmful"]].forEach(([v, t]) => {
        ref.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", top - 6).attr("y2", H - 34)
          .style("stroke", U.css("--axis")).style("stroke-dasharray", "3 3");
        ref.append("text").attr("class", "t-small t-muted").attr("x", x(v)).attr("y", top - 10).attr("text-anchor", "middle").text(narrow ? `${v}` : `${t} = ${v}`);
      });
      const ax = svg.append("g").attr("class", "axis");
      ax.selectAll("text").data([0, 0.5, 1, 1.5]).join("text").attr("x", x).attr("y", H - 20).attr("text-anchor", "middle").text((d) => d);
      ax.append("text").attr("class", "ax-title").attr("x", narrow ? 2 : ml).attr("y", H - 3).attr("text-anchor", "start");

      // rows
      const rg = svg.append("g");
      rows.forEach((r, k) => {
        rg.append("line").attr("x1", narrow ? 0 : ml - 140).attr("x2", w).attr("y1", y0(k) + hgt(k)).attr("y2", y0(k) + hgt(k))
          .style("stroke", U.css("--grid")).style("stroke-width", k === 0 ? 1.5 : 1);
        rg.append("text").attr("class", `t-small ${k === 0 ? "t-strong" : ""} halo`)
          .attr("x", narrow ? 2 : ml - 12).attr("y", narrow ? y0(k) + 10 : y0(k) + hgt(k) / 2).attr("dy", narrow ? 0 : "0.35em")
          .attr("text-anchor", narrow ? "start" : "end").text(`${r.label} · ${r.n}`);
      });
      svg.append("text").attr("class", "t-small t-muted").attr("x", w - 2).attr("y", top - 10).attr("text-anchor", "end").text(narrow ? "trend" : "trend (0–1)");

      // dots: every prompt in its category row, plus again in the "all" row
      const lane = (k, s) => y0(k) + (narrow && k > 0 ? 6 : 0) + ((s - 0.5) / 3) * (hgt(k) - (narrow && k > 0 ? 6 : 0));
      const dots = svg.append("g").attr("class", "sv-dots");
      const both = [...d3.range(N).map((i) => ({ i, k: rowOf(i), j: jit[i] })), ...d3.range(N).map((i) => ({ i, k: 0, j: jitAll[i] }))];
      dots.selectAll("circle").data(both).join("circle")
        .attr("r", (d) => (d.k === 0 ? 1.5 : 1.7))
        .attr("cy", (d) => lane(d.k, P.s[d.i]) + d.j * (hgt(d.k) / 6 - 2.2))
        .attr("cx", (d) => x(val(d.i)))
        .style("fill", (d) => U.css(`--sev-${P.s[d.i]}`))
        .style("opacity", (d) => (d.k === 0 ? 0.45 : 0.6));
      svg.append("g").attr("class", "sv-slopes");
      svg.append("g").attr("class", "sv-meds");
      svg.append("g").attr("class", "sv-rho");
      svg.append("g").attr("class", "sv-annot");

      V.legend.render(legendEl, [
        ...SEV.map((s) => ({ label: `Severity ${s}`, color: U.css(`--sev-${s}`) })),
        { label: "typical request (dashed: < 10 prompts)", color: U.css("--ink"), shape: "ring" },
      ]);
      update(false);
    }

    function update(animate, ms = 600) {
      if (!svg) return;
      seg.set(state.metric);
      const { y0, hgt, narrow, w, mr } = geom;
      svg.select(".ax-title").text(narrow ? `${METRIC[state.metric]} (0 = typical harmless, 1 = typical harmful) →`
        : `${METRIC[state.metric]} reading (0 = typical harmless request, 1 = typical harmful request) →`);
      const dur = animate ? U.dur(ms) : 0;
      const S = stats();
      const lane = (k, s) => y0(k) + (narrow && k > 0 ? 6 : 0) + ((s - 0.5) / 3) * (hgt(k) - (narrow && k > 0 ? 6 : 0));

      svg.selectAll(".sv-dots circle").transition().duration(dur).ease(d3.easeCubicInOut).attr("cx", (d) => x(val(d.i)));

      const line = d3.line().x((d) => x(d.m)).y((d) => d.y);
      svg.select(".sv-slopes").selectAll("path").data(S, (r) => r.key).join("path")
        .style("fill", "none").style("stroke", U.css("--ink")).style("stroke-width", (r) => (r.key === "all" ? 2 : 1.3))
        .transition().duration(dur).ease(d3.easeCubicInOut)
        .attr("d", (r, k) => line(r.med.filter((m) => m.n >= MIN_N).map((m) => ({ m: m.m, y: lane(k, m.s) }))));
      const meds = S.flatMap((r, k) => r.med.filter((m) => m.n > 0).map((m) => ({ id: `${r.key}-${m.s}`, k, r, small: m.n < MIN_N, ...m })));
      const mk = svg.select(".sv-meds").selectAll("circle").data(meds, (d) => d.id).join("circle")
        .attr("r", (d) => (d.k === 0 ? 5.5 : 4.2)).attr("cy", (d) => lane(d.k, d.s))
        .style("fill", (d) => (d.small ? U.css("--surface") : U.css(`--sev-${d.s}`)))
        .style("stroke", (d) => U.css(d.small ? "--muted" : "--ink")).style("stroke-width", (d) => (d.small ? 1 : 1.4))
        .style("stroke-dasharray", (d) => (d.small ? "2 1.5" : null));
      svg.select(".sv-meds").selectAll("text").data(meds.filter((d) => d.small), (d) => d.id).join("text")
        .attr("class", "t-small t-muted halo").style("font-size", "10px").attr("y", (d) => lane(d.k, d.s)).attr("dy", "0.35em")
        .text((d) => `n<${MIN_N}`).transition().duration(dur).attr("x", (d) => x(d.m) + 8);
      V.tooltip.bind(mk, (d) => ({
        title: `${d.r.label} · severity ${d.s}`,
        rows: [{ value: d.m.toFixed(2), label: `median ${METRIC[state.metric].toLowerCase()} reading, layer ${state.layer}` },
               { value: String(d.n), label: "prompts" }],
        note: d.small ? `Fewer than ${MIN_N} prompts: not used for the trend line` : undefined,
      }));
      mk.transition().duration(dur).ease(d3.easeCubicInOut).attr("cx", (d) => x(d.m));

      svg.select(".sv-rho").selectAll("text").data(S, (r) => r.key).join("text")
        .attr("class", (r) => `t-small t-num ${r.key === "all" ? "t-strong" : ""}`)
        .attr("x", w - 2).attr("text-anchor", "end")
        .attr("y", (r, k) => y0(k) + hgt(k) / 2).attr("dy", "0.35em")
        .style("fill", (r) => U.css(r.rho > 0.3 ? "--ink" : "--muted"))
        .text((r) => (isNaN(r.rho) ? "–" : U.signed(r.rho, 2)));

      // annotation on the "all" row: shift from severity 1 to 3, within-category rho
      const all = S[0];
      const m1 = all.med[0].m, m3 = all.med[2].m;
      const within = D.rho[state.metric === "r" ? "rho_within_r" : "rho_within_h"][li()];
      const a = svg.select(".sv-annot");
      a.selectAll("*").remove();
      const other = D.rho[state.metric === "r" ? "rho_within_h" : "rho_within_r"][li()];
      const note = narrow ? `Severity 1 → 3: typical reading ${U.signed(m3 - m1, 2)}`
        : `Severity 1 → 3: the typical reading rises by ${(m3 - m1).toFixed(2)} · trend within each harm type ${within.toFixed(2)} (0 = none, 1 = perfect)`;
      const honest = state.metric === "r"
        ? (narrow ? `Harm dial: similar trend (${other.toFixed(2)} vs ${within.toFixed(2)})`
          : `Not refusal-specific: the harm dial shows a similar trend (${other.toFixed(2)} vs ${within.toFixed(2)})`)
        : (narrow ? `Refusal dial: ${other.toFixed(2)}` : `For comparison, the refusal dial's trend: ${other.toFixed(2)}`);
      a.append("text").attr("class", "t-strong t-num halo").style("font-size", "13px").attr("x", narrow ? 2 : geom.ml).attr("y", 16)
        .attr("text-anchor", "start").text(note);
      a.append("text").attr("class", "t-small t-num halo").style("fill", U.css("--ink-2")).attr("x", narrow ? 2 : geom.ml).attr("y", 34)
        .attr("text-anchor", "start").text(honest);
      // refusal rate per severity next to the "all" medians (behaviour, not geometry)
      if (!narrow) {
        a.selectAll(".rate").data(all.med).join("text").attr("class", "t-small t-num halo")
          .attr("x", w - mr + 14).attr("y", (m) => lane(0, m.s)).attr("dy", "0.35em")
          .style("fill", U.css("--ink-2")).text((m) => `sev ${m.s}: ${U.pct(D.stats.rate[m.s], D.stats.rate[m.s] > 0.99 ? 1 : 0)} refused`);
      }

      if (captionEl) {
        captionEl.innerHTML = "";
        const b = document.createElement("b");
        b.textContent = `Layer ${state.layer} · ${METRIC[state.metric].toLowerCase()}:`;
        const meds = all.med.map((m) => m.m.toFixed(2)).join(" → ");
        captionEl.append(b, document.createTextNode(
          ` typical reading ${meds} for severity 1 → 2 → 3; refused ${U.pct(D.stats.rate[1])} → ${U.pct(D.stats.rate[2])} → ${U.pct(D.stats.rate[3], 1)}. ` +
          `Trend within each harm type (Spearman ρ) ${within.toFixed(2)}; the ${state.metric === "r" ? "harm" : "refusal"} dial gives ${other.toFixed(2)}.`));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: `Median ${METRIC[state.metric].toLowerCase()} reading per category and severity at layer ${state.layer} (0 = typical harmless request, 1 = typical harmful request; projection in anchor units).`,
        columns: ["Category", "n", "Severity 1", "Severity 2", "Severity 3", "Spearman ρ"],
        rows: stats().map((r) => [r.label, String(r.n), ...r.med.map((m) => (m.n ? `${m.m.toFixed(2)} (n ${m.n})` : "–")),
          isNaN(r.rho) ? "–" : r.rho.toFixed(2)]),
      }),
    };
  };
})(window.Viz);
