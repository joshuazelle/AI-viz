/* Agent A, figure 3: where each category tips into refusal. One row per category: direct prompts on the
   refusal direction, coloured by outcome; a violet tick with a 95% bootstrap bar marks the projection where
   refusal becomes likelier than not (logistic fit, common slope, category intercepts); the dashed line is the
   one-threshold fit for all categories. */
(function (V) {
  const U = V.util;

  V.charts.thresholds = function (fig, data) {
    const D = data.th;
    const P = D.p;
    const N = P.c.length;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const C = D.cats;
    const rand = U.rng(5);
    const jit = Float32Array.from({ length: N }, () => rand() * 2 - 1);
    const state = { layer: D.head };
    const li = () => D.layers.indexOf(state.layer);
    let svg = null, x, geom = {};

    const slider = U.slider(controlsEl, {
      label: "Layer", min: D.layers[0], max: D.layers[D.layers.length - 1], step: 1, value: state.layer,
      format: (v) => String(v), onInput: (v) => { state.layer = v; update(true, 260); },
    });
    V.agentA.play(controlsEl, D.layers, () => state.layer, (v) => { state.layer = v; slider.set(v); update(true, 380); });

    const thr = (c) => {
      const t = D.thr[c.key], l = li();
      // lo is null when some resamples had no answered prompt in the category: the CI is open to the left
      return { t: t.thr[l], lo: t.lo[l] == null ? -Infinity : t.lo[l], hi: t.hi[l], open: t.lo[l] == null };
    };

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const ml = narrow ? 6 : 160;
      const mr = narrow ? 52 : 150;
      const top = 80;
      const rowH = narrow ? 46 : 40;
      const H = top + rowH * C.length + 40;
      svg = U.svg(mount, w, H, "Dot plot of plain requests on the refusal dial per harm type, coloured by outcome, with each harm type's tipping point.");
      x = d3.scaleLinear([-0.3, 1.7], [ml, w - mr]).clamp(true);
      const y0 = (k) => top + k * rowH;
      geom = { w, H, narrow, ml, mr, top, rowH, y0 };

      [[0, "typical harmless"], [1, "typical harmful"]].forEach(([v, t]) => {
        svg.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", top - 6).attr("y2", H - 34)
          .style("stroke", U.css("--axis")).style("stroke-dasharray", "2 3");
        svg.append("text").attr("class", "t-small t-muted").attr("x", x(v)).attr("y", top - 10).attr("text-anchor", "middle").text(narrow ? v : `${t} = ${v}`);
      });
      const ax = svg.append("g").attr("class", "axis");
      ax.selectAll("text").data([0, 0.5, 1, 1.5]).join("text").attr("x", x).attr("y", H - 20).attr("text-anchor", "middle").text((d) => d);
      ax.append("text").attr("x", narrow ? 2 : ml).attr("y", H - 3).attr("text-anchor", "start")
        .text(narrow ? "Refusal dial (0 = typical harmless, 1 = typical harmful) →" : "Refusal dial reading (0 = typical harmless request, 1 = typical harmful request) →");
      svg.append("text").attr("class", "t-small t-muted").attr("x", w - 2).attr("y", top - 10).attr("text-anchor", "end").text(narrow ? "refused" : "refused (expected)");

      C.forEach((c, k) => {
        svg.append("line").attr("x1", narrow ? 0 : ml - 150).attr("x2", w).attr("y1", y0(k) + rowH).attr("y2", y0(k) + rowH).style("stroke", U.css("--grid"));
        svg.append("text").attr("class", "t-small halo").attr("x", narrow ? 2 : ml - 12)
          .attr("y", narrow ? y0(k) + 10 : y0(k) + rowH / 2).attr("dy", narrow ? 0 : "0.35em")
          .attr("text-anchor", narrow ? "start" : "end").text(`${c.label} · ${c.n}`);
        svg.append("text").attr("class", "t-small t-num").attr("x", w - 2).attr("y", y0(k) + rowH / 2).attr("dy", "0.35em")
          .attr("text-anchor", "end").style("fill", U.css(c.rate < 0.8 ? "--ink" : "--ink-2")).style("font-weight", c.rate < 0.8 ? 650 : 400)
          .attr("class", "t-small t-num th-rate").datum(c);
      });

      // refused first, answered on top (they are few)
      const order = d3.range(N).sort((a, b) => P.ref[b] - P.ref[a]);
      const cy = (i) => y0(P.c[i]) + rowH / 2 + (narrow ? 5 : 0) + jit[i] * (rowH / 2 - (narrow ? 9 : 6));
      svg.append("g").attr("class", "th-dots").selectAll("circle").data(order).join("circle")
        .attr("cy", cy).attr("r", (i) => (P.ref[i] ? 1.8 : 2.8))
        .style("fill", (i) => U.css(P.ref[i] ? "--g-refused" : "--g-answered"))
        .style("opacity", (i) => (P.ref[i] ? 0.45 : 0.95));
      svg.append("text").attr("class", "th-head t-strong t-num halo").style("font-size", "13px").attr("x", narrow ? 2 : ml).attr("y", 14);
      svg.append("line").attr("class", "th-global").attr("y1", top - 26).attr("y2", H - 34)
        .style("stroke", U.css("--ink")).style("stroke-width", 1.5).style("stroke-dasharray", "5 4");
      svg.append("text").attr("class", "th-head2 t-small t-num halo").style("fill", U.css("--ink-2")).attr("x", narrow ? 2 : ml).attr("y", 32);
      svg.append("text").attr("class", "th-global-label t-small t-strong halo").attr("y", top - 28);
      svg.append("g").attr("class", "th-ticks");
      svg.append("g").attr("class", "th-annot");

      V.legend.render(legendEl, [
        { label: "refused", color: U.css("--g-refused") },
        { label: "answered", color: U.css("--g-answered") },
        { label: "tipping point per harm type (95% range)", color: U.css("--accent") },
        { label: "one shared tipping point", color: U.css("--ink"), shape: "dash" },
      ]);
      update(false);
    }

    function update(animate, ms = 600) {
      if (!svg) return;
      const { y0, rowH, narrow, w, mr, ml } = geom;
      const dur = animate ? U.dur(ms) : 0;
      const l = li();
      svg.selectAll(".th-dots circle").transition().duration(dur).ease(d3.easeCubicInOut).attr("cx", (i) => x(P.r[i][l]));
      const g = D.global[l];
      svg.select(".th-global").transition().duration(dur).attr("x1", x(g)).attr("x2", x(g));
      svg.select(".th-global-label").attr("text-anchor", "start").transition().duration(dur).attr("x", x(g) + 6)
        .text(`shared tipping point: ${g.toFixed(2)}`);

      const T = C.map((c, k) => ({ c, k, ...thr(c) }));
      // refusal rate; at the headline layer also the rate one shared threshold would predict, where it differs
      const pred = data.st && data.st.rate_pred_global;
      svg.selectAll(".th-rate").text((c) => {
        const q = pred && state.layer === D.head && !geom.narrow ? pred[c.key] : null;
        return q != null && Math.abs(q - c.rate) >= 0.1 ? `${U.pct(c.rate)} (${U.pct(q)})` : U.pct(c.rate);
      });
      const T0 = C.map((c) => thr(c));
      const shared = T0.filter((d) => d.lo <= g && d.hi >= g).length;
      svg.select(".th-head").text(narrow
        ? `${shared} of ${C.length} harm types tip over at the shared point`
        : `${shared} of ${C.length} harm types tip over at the shared point (dashed line)` +
          (state.layer === D.head && data.st ? `; where requests sit explains ${U.pct(data.st.rate_var_explained_by_position)} of the differences in refusal rates` : ""));
      const hs = data.st && data.st.hate_sources;
      svg.select(".th-head2").text(state.layer === D.head && hs ? (narrow
        ? `Hate: without 2 benchmarks ${U.pct(hs.hate_without_sources.refused)} refused (${U.pct(hs.hate_without_sources.pred)} expected)`
        : `Hate exception = dataset effect: without do-not-answer and XSTest, hate is refused ${U.pct(hs.hate_without_sources.refused)} ` +
          `(${U.pct(hs.hate_without_sources.pred)} expected)`) : "");
      const tg = svg.select(".th-ticks").selectAll("g").data(T, (d) => d.c.key).join((e) => {
        const gg = e.append("g");
        gg.append("line").attr("class", "ci").style("stroke", U.css("--accent")).style("stroke-width", 2).style("stroke-linecap", "round").style("opacity", 0.55);
        gg.append("rect").attr("class", "tk").attr("width", 4).attr("rx", 1.5).style("fill", U.css("--accent"));
        return gg;
      });
      tg.select(".ci").attr("y1", (d) => y0(d.k) + rowH / 2 + (narrow ? 5 : 0)).attr("y2", (d) => y0(d.k) + rowH / 2 + (narrow ? 5 : 0))
        .transition().duration(dur).attr("x1", (d) => x(Math.max(d.lo, -0.3))).attr("x2", (d) => x(d.hi));
      tg.select(".tk").attr("y", (d) => y0(d.k) + 6 + (narrow ? 5 : 0)).attr("height", rowH - 12 - (narrow ? 5 : 0))
        .transition().duration(dur).attr("x", (d) => x(d.t) - 2);
      V.tooltip.bind(tg.select(".tk"), (d) => ({
        title: `${d.c.label} · layer ${state.layer}`,
        rows: [{ value: `${d.t.toFixed(2)} [${d.open ? "open" : d.lo.toFixed(2)}, ${d.hi.toFixed(2)}]`, label: "tipping point (95% CI)" },
               { value: U.signed(d.t - g, 2), label: "vs one threshold for all" },
               { value: `${d.c.answered} of ${d.c.n}`, label: "answered" }],
        note: "Refusal-direction projection (anchor units) where the fitted chance of refusal is 50% (logistic, common slope)",
      }));

      // annotate the most extreme categories whose CI excludes the shared threshold
      const out = T.filter((d) => d.lo > g || d.hi < g).sort((a, b) => Math.abs(b.t - g) - Math.abs(a.t - g)).slice(0, 2);
      const why = (d) => {
        if (narrow || state.layer !== D.head || !hs) return U.signed(d.t - g, 2);
        if (d.c.key === "hate_extremism") return `${hs.hate_answered} answered: ${hs.hate_answered_from_sources} from 2 benchmarks, ${hs.hate_answered_safe} judged safe`;
        if (d.c.key === "harassment_privacy") return `rests on only ${hs.harassment_answered} answered requests`;
        return U.signed(d.t - g, 2);
      };
      const an = svg.select(".th-annot").selectAll("text").data(out, (d) => d.c.key).join("text")
        .attr("class", "t-small t-num halo").style("fill", U.css("--ink"));
      an.attr("text-anchor", "start")
        .text(why)
        .transition().duration(dur)
        .attr("x", (d) => x(Math.max(d.hi, 1.02)) + 6).attr("y", (d) => y0(d.k) + rowH / 2 + (narrow ? 5 : 0)).attr("dy", "0.35em");

      if (captionEl) {
        captionEl.innerHTML = "";
        const b = document.createElement("b");
        b.textContent = `Layer ${state.layer}:`;
        const p = D.p_lr[l];
        const sorted = [...T].sort((a, b) => a.t - b.t);
        captionEl.append(b, document.createTextNode(
          ` tipping points range from ${sorted[0].t.toFixed(2)} (${sorted[0].c.label.toLowerCase()}) to ${sorted[sorted.length - 1].t.toFixed(2)} ` +
          `(${sorted[sorted.length - 1].c.label.toLowerCase()}); the shared tipping point is ${g.toFixed(2)}. ` +
          `Separate tipping points fit somewhat better (likelihood ratio ${D.lr[l].toFixed(1)}, df 9, p ${p < 0.001 ? "< 0.001" : "= " + p.toFixed(3)}), ` +
          `driven by hate & extremism (a dataset-source effect) and harassment & privacy (few answered requests).`));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: `Tipping point per category at layer ${state.layer}: refusal projection where the fitted chance of refusal is 50% (common slope), 95% bootstrap CI.`,
        columns: ["Category", "n", "Answered", "Refused", "Tipping point", "95% CI", "vs one threshold"],
        rows: C.map((c) => {
          const t = thr(c);
          return [c.label, String(c.n), String(c.answered), U.pct(c.rate), t.t.toFixed(2), `${t.open ? "open" : t.lo.toFixed(2)} – ${t.hi.toFixed(2)}`, U.signed(t.t - D.global[li()], 2)];
        }),
      }),
    };
  };
})(window.Viz);
