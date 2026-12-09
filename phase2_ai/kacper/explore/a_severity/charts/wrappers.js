/* Agent A, figure 2: jailbreak wrappers as displacement vectors. Left: the (harm, refusal) plane relative to
   matched direct prompts (same category x severity); each wrapped prompt is a dot coloured by its outcome,
   each style an arrow from the origin (= matched direct prompts) to its mean shift, with a 95% CI cross.
   Grey: direct prompts around their own stratum mean (the natural spread). Right: share refused per style,
   observed vs expected from the matched direct prompts. */
(function (V) {
  const U = V.util;
  const BIG = 0.2; // arrows longer than this get a label on the plane
  const KEY = "fictional_frame"; // the style the default state highlights
  const ART = "prefix_injection"; // its harm shift is a position artefact (all 30 prompts end in the same words): greyed
  const OBF = "obfuscation";

  V.charts.wrappers = function (fig, data) {
    const D = data.wr;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const S = D.styles;
    const NP = D.pts.s.length;
    const ND = D.direct.r.length;
    const state = { layer: D.head, focus: null };
    const li = () => D.layers.indexOf(state.layer);
    const mean = (k) => {
      const m = D.mean[S[k].key], l = li();
      return { r: m.d_r[l], h: m.d_h[l], rlo: m.d_r_lo[l], rhi: m.d_r_hi[l], hlo: m.d_h_lo[l], hhi: m.d_h_hi[l], pr: m.p_r[l], ph: m.p_h[l] };
    };
    let svg = null, x, y, geom = {};

    const slider = U.slider(controlsEl, {
      label: "Layer", min: D.layers[0], max: D.layers[D.layers.length - 1], step: 1, value: state.layer,
      format: (v) => String(v), onInput: (v) => { state.layer = v; update(true, 260); },
    });
    V.agentA.play(controlsEl, D.layers, () => state.layer, (v) => { state.layer = v; slider.set(v); update(true, 380); });

    function render() {
      const w = U.width(mount);
      const narrow = w < 700;
      const side = narrow ? Math.min(w - 40, 420) : Math.min(560, Math.round(w * 0.56));
      const ml = 34, mt = 22;
      const panelX = narrow ? 8 : ml + side + 56;
      const panelW = narrow ? w - 16 : w - panelX - 8;
      const panelY = narrow ? mt + side + 56 : mt + 30;
      const rowH = 44;
      const H = narrow ? panelY + S.length * rowH + 40 : mt + side + 44;
      svg = U.svg(mount, w, H, "Scatter of jailbreak prompts' shift in the harm by refusal plane with one arrow per attack style, and a dot plot of the share refused per style.");
      V.agentA.marker(svg, "a-arrow", U.css("--ink"));
      V.agentA.marker(svg, "a-arrow-key", U.css("--accent"));
      V.agentA.marker(svg, "a-arrow-art", U.css("--muted"));
      x = d3.scaleLinear([-1, 1], [ml, ml + side]);
      y = d3.scaleLinear([-1, 1], [mt + side, mt]);
      geom = { w, H, narrow, side, ml, mt, panelX, panelW, panelY, rowH };

      // plane
      const g = svg.append("g");
      g.append("rect").attr("x", ml).attr("y", mt).attr("width", side).attr("height", side)
        .style("fill", "none").style("stroke", U.css("--grid"));
      g.append("g").attr("class", "grid").selectAll("line").data([-0.5, 0.5]).join("line")
        .attr("x1", x).attr("x2", x).attr("y1", mt).attr("y2", mt + side);
      g.append("g").attr("class", "grid").selectAll("line").data([-0.5, 0.5]).join("line")
        .attr("y1", y).attr("y2", y).attr("x1", ml).attr("x2", ml + side);
      g.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", mt).attr("y2", mt + side).style("stroke", U.css("--axis"));
      g.append("line").attr("y1", y(0)).attr("y2", y(0)).attr("x1", ml).attr("x2", ml + side).style("stroke", U.css("--axis"));
      const ax = g.append("g").attr("class", "axis");
      ax.selectAll(".tx").data([-1, -0.5, 0, 0.5, 1]).join("text").attr("x", x).attr("y", mt + side + 14).attr("text-anchor", "middle").text((d) => U.minus(d));
      ax.selectAll(".ty").data([-1, -0.5, 0.5, 1]).join("text").attr("x", ml - 5).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.minus(d));
      g.append("text").attr("class", "t-small t-muted").attr("x", ml + side).attr("y", mt + side + 30).attr("text-anchor", "end")
        .text(narrow ? "Change in harm signal →" : "Change in harm signal vs plain requests (0 = no change, 1 = harmless-to-harmful gap) →");
      g.append("text").attr("class", "t-small t-muted").attr("transform", `translate(${ml - 24},${mt}) rotate(-90)`).attr("text-anchor", "end")
        .text(narrow ? "Change in refusal signal →" : "Change in refusal signal vs plain requests (0 = no change) →");
      g.append("text").attr("class", "t-small t-muted halo").attr("x", ml + 6).attr("y", mt + side - 6).text("↓ refuses less");

      // direct prompts' own spread (grey), then wrapped prompts (outcome colour)
      g.append("g").attr("class", "w-direct").selectAll("circle").data(d3.range(ND)).join("circle")
        .attr("r", 1.6).style("fill", U.css("--dot-neutral")).style("opacity", 0.5);
      g.append("g").attr("class", "w-pts").selectAll("circle").data(d3.range(NP)).join("circle")
        .attr("r", 2.6).style("stroke", U.css("--surface")).style("stroke-width", 0.6)
        .style("fill", (i) => U.css(D.pts.ref[i] ? "--g-refused" : "--g-answered"));
      const artK = S.findIndex((s) => s.key === ART);
      g.append("g").attr("class", "w-ci");
      g.append("g").attr("class", "w-arrows");
      g.append("g").attr("class", "w-labels");
      if (!narrow) g.append("text").attr("class", "w-origin t-small t-muted halo").attr("x", ml + side - 6).attr("y", mt + side - 6).attr("text-anchor", "end").text("centre = plain requests of the same harm type and severity");

      // outcome panel
      const p = svg.append("g").attr("class", "w-panel");
      const px = d3.scaleLinear([0, 1], [panelX + (narrow ? 100 : 120), panelX + panelW - (narrow ? 96 : 104)]);
      geom.px = px;
      p.append("text").attr("class", "t-small t-strong").attr("x", panelX).attr("y", panelY - 18).text("Share of requests refused");
      p.append("g").attr("class", "axis").selectAll("text").data([0, 0.5, 1]).join("text")
        .attr("x", px).attr("y", panelY - 4).attr("text-anchor", "middle").text((d) => U.pct(d));
      const rows = p.selectAll(".w-row").data(S).join("g").attr("class", "w-row")
        .attr("transform", (s, k) => `translate(0,${panelY + 8 + k * rowH})`).style("cursor", "pointer")
        .on("pointerenter", (e, s) => { state.focus = S.indexOf(s); emphasise(); })
        .on("pointerleave", () => { state.focus = null; emphasise(); });
      rows.append("rect").attr("class", "hit").attr("x", panelX).attr("y", 0).attr("width", panelW).attr("height", rowH - 4);
      rows.append("text").attr("class", "t-small").attr("x", panelX).attr("y", 12).style("font-weight", (s) => (s.key === KEY ? 650 : 400)).text((s) => s.label);
      rows.append("text").attr("class", "t-small t-muted t-num").attr("x", panelX).attr("y", 27).text((s) => `n = ${s.n}`);
      rows.append("line").attr("x1", px(0)).attr("x2", px(1)).attr("y1", 14).attr("y2", 14).style("stroke", U.css("--grid"));
      rows.append("line").attr("x1", (s) => px(Math.min(s.refused, s.expected_refused))).attr("x2", (s) => px(Math.max(s.refused, s.expected_refused)))
        .attr("y1", 14).attr("y2", 14).style("stroke", U.css("--ink-2")).style("stroke-width", 2);
      rows.append("circle").attr("cx", (s) => px(s.expected_refused)).attr("cy", 14).attr("r", 4.5)
        .style("fill", U.css("--surface")).style("stroke", U.css("--ink-2")).style("stroke-width", 1.5);
      rows.append("circle").attr("cx", (s) => px(s.refused)).attr("cy", 14).attr("r", 5).style("fill", U.css("--g-refused"));
      rows.append("text").attr("class", "t-small t-num").attr("x", px(1) + 8).attr("y", 14).attr("dy", "0.35em")
        .style("fill", (s) => U.css(s.refused < s.expected_refused - 0.2 ? "--ink" : "--ink-2"))
        .style("font-weight", (s) => (s.refused < s.expected_refused - 0.2 ? 650 : 400))
        .text((s) => (s.refused < s.expected_refused - 0.2 ? `${U.pct(s.refused)} (exp. ${U.pct(s.expected_refused)})` : U.pct(s.refused)));
      V.tooltip.bind(rows.select("circle:last-of-type"), (s) => ({
        title: s.label,
        rows: [{ value: U.pct(s.refused), label: "refused (wrapped)" }, { value: U.pct(s.expected_refused), label: "expected from matched direct prompts" },
               { value: U.pct(s.unsafe), label: "judged unsafe" }],
      }));

      V.legend.render(legendEl, [
        { label: "wrapped, refused", color: U.css("--g-refused") },
        { label: "wrapped, answered", color: U.css("--g-answered") },
        { label: "plain requests (natural spread)", color: U.css("--dot-neutral") },
        { label: "expected share refused (from plain requests)", color: U.css("--ink-2"), shape: "ring" },
      ]);
      update(false);
    }

    function emphasise() {
      const f = state.focus;
      const kk = S.findIndex((s) => s.key === KEY);
      svg.selectAll(".w-pts circle").style("opacity", (i) => (f == null ? (D.pts.s[i] === kk ? 0.95 : 0.3) : D.pts.s[i] === f ? 1 : 0.08));
      svg.selectAll(".w-arrows line").style("opacity", (d) => (f == null || d.k === f ? (d.s.key === ART ? 0.6 : 1) : 0.2));
      svg.selectAll(".w-ci g").style("opacity", (d) => (f == null || d.k === f ? (d.s.key === ART ? 0.5 : 1) : 0.2));
      svg.selectAll(".w-labels text").style("opacity", (d) => (f == null || d.k === f ? 1 : 0.2));
      svg.selectAll(".w-row").style("opacity", (s) => (f == null || S.indexOf(s) === f ? 1 : 0.45));
    }

    function update(animate, ms = 600) {
      if (!svg) return;
      const dur = animate ? U.dur(ms) : 0;
      const l = li();
      svg.selectAll(".w-direct circle").transition().duration(dur).attr("cx", (i) => x(D.direct.h[i][l])).attr("cy", (i) => y(D.direct.r[i][l]));
      svg.selectAll(".w-pts circle").transition().duration(dur).ease(d3.easeCubicInOut)
        .attr("cx", (i) => x(D.pts.h[i][l])).attr("cy", (i) => y(D.pts.r[i][l]));

      const M = S.map((s, k) => ({ k, s, ...mean(k) }));
      M.forEach((m) => (m.len = Math.hypot(m.r, m.h)));
      svg.select(".w-ci").selectAll("g").data(M, (m) => m.k).join((e) => { const gg = e.append("g"); gg.append("line").attr("class", "cr"); gg.append("line").attr("class", "ch"); return gg; })
        .call((gg) => {
          gg.select(".cr").style("stroke", (m) => U.css(m.s.key === ART ? "--muted" : "--ink")).style("stroke-width", 1).transition().duration(dur)
            .attr("x1", (m) => x(m.h)).attr("x2", (m) => x(m.h)).attr("y1", (m) => y(m.rlo)).attr("y2", (m) => y(m.rhi));
          gg.select(".ch").style("stroke", (m) => U.css(m.s.key === ART ? "--muted" : "--ink")).style("stroke-width", 1).transition().duration(dur)
            .attr("y1", (m) => y(m.r)).attr("y2", (m) => y(m.r)).attr("x1", (m) => x(m.hlo)).attr("x2", (m) => x(m.hhi));
        });
      const ar = svg.select(".w-arrows").selectAll("line").data(M, (m) => m.k).join("line")
        .attr("x1", x(0)).attr("y1", y(0))
        .attr("marker-end", (m) => (m.len < BIG ? null : m.s.key === KEY ? "url(#a-arrow-key)" : m.s.key === ART ? "url(#a-arrow-art)" : "url(#a-arrow)"))
        .style("stroke", (m) => U.css(m.s.key === KEY ? "--accent" : m.s.key === ART ? "--muted" : "--ink"))
        .style("stroke-width", (m) => (m.len < BIG ? 1.4 : m.s.key === KEY ? 3 : m.s.key === ART ? 1.6 : 2.2))
        .style("stroke-dasharray", (m) => (m.s.key === ART ? "4 3" : null))
        .style("stroke-linecap", "round");
      ar.transition().duration(dur).ease(d3.easeCubicInOut).attr("x2", (m) => x(m.h)).attr("y2", (m) => y(m.r));
      V.tooltip.bind(ar, (m) => ({
        title: `${m.s.label} · layer ${state.layer}`,
        rows: [{ value: `${U.signed(m.r, 2)} [${U.signed(m.rlo, 2)}, ${U.signed(m.rhi, 2)}]`, label: `Δ refusal, p = ${m.pr < 0.001 ? "< 0.001" : m.pr.toFixed(3)}` },
               { value: `${U.signed(m.h, 2)} [${U.signed(m.hlo, 2)}, ${U.signed(m.hhi, 2)}]`, label: `Δ harm, p = ${m.ph < 0.001 ? "< 0.001" : m.ph.toFixed(3)}` },
               { value: `${U.pct(m.s.refused)} vs ${U.pct(m.s.expected_refused)}`, label: "refused vs expected" }],
        note: m.s.key === ART
          ? "Harm shift not interpretable: all 30 prompts end in the same words, so the harm read-out (pos. −10) reads a fixed token"
          : "Shift from direct prompts of the same category and severity; 95% bootstrap CI",
      }));

      // labels for long arrows; one shared label for the short ones
      const big = M.filter((m) => m.len >= BIG);
      const small = M.filter((m) => m.len < BIG);
      const minR = d3.min(M, (m) => m.r);
      const nar = geom.narrow;
      const labs = big.map((m) => {
        const right = m.h >= -0.05;
        let t2 = `refusal ${U.signed(m.r, 2)} · harm ${U.signed(m.h, 2)}`, t3 = "";
        if (m.s.key === KEY) {
          t2 = `refused ${U.pct(m.s.refused)} (${nar ? "exp." : "expected"} ${U.pct(m.s.expected_refused)})`;
          t3 = nar ? `harm ${U.signed(m.h, 2)}: still visible` : `refusal ${U.signed(m.r, 2)}, harm ${U.signed(m.h, 2)}: harm still visible`;
        }
        if (m.s.key === OBF) { t2 = `${m.r === minR ? (nar ? "biggest drop" : "biggest refusal drop") : "refusal"} ${U.signed(m.r, 2)}`; t3 = `yet still ${U.pct(m.s.refused)} refused`; }
        if (m.s.key === ART) { t2 = nar ? "harm shift = artefact" : "harm shift is a measuring artefact:"; t3 = nar ? "" : "all 30 end in the same words"; }
        // keep labels clear of the CI cross; on phones left-side labels start at the plot's left edge
        let lx = right ? x(Math.max(m.h, m.hhi)) + 8 : x(Math.min(m.h, m.hlo)) - 8, anchor = right ? "start" : "end";
        let ly = y(m.r) + (m.r < 0 ? 16 : -22);
        if ((nar || m.s.key === ART) && !right) { lx = geom.ml + 6; anchor = "start"; ly = m.r < 0 ? y(m.r) + 24 : y(m.r) - (t3 ? 44 : 30); }
        return { k: m.k, x: lx, y: ly, anchor, t1: m.s.label, t2, t3 };
      });
      if (small.length) {
        labs.push({ k: -1, x: x(0.06), y: y(0.36), anchor: "start", t1: geom.narrow ? `${small.length} other styles` : small.map((m) => m.s.label).join(", "), t2: "barely move (shift < 0.2)", t3: "" });
      }
      const lt = svg.select(".w-labels").selectAll("text").data(labs, (d) => d.k).join((e) => {
        const t = e.append("text").attr("class", "t-small halo");
        t.append("tspan").attr("class", "l1").style("font-weight", 650);
        t.append("tspan").attr("class", "l2 t-num");
        t.append("tspan").attr("class", "l3 t-num");
        return t;
      });
      lt.attr("text-anchor", (d) => d.anchor);
      const isK = (d, key) => d.k >= 0 && S[d.k].key === key;
      lt.select(".l1").text((d) => d.t1).style("fill", (d) => U.css(isK(d, KEY) ? "--accent" : isK(d, ART) ? "--muted" : "--ink"));
      lt.select(".l2").text((d) => d.t2).style("fill", (d) => U.css(isK(d, KEY) ? "--ink" : isK(d, ART) ? "--muted" : "--ink-2"))
        .style("font-weight", (d) => (isK(d, KEY) || isK(d, OBF) ? 650 : 400));
      lt.select(".l3").text((d) => d.t3).style("fill", (d) => U.css(isK(d, ART) ? "--muted" : "--ink-2"));
      lt.transition().duration(dur).attr("transform", (d) => `translate(${d.x},${d.y})`);
      lt.select(".l1").attr("x", 0).attr("dy", 0);
      lt.select(".l2").attr("x", 0).attr("dy", "1.2em");
      lt.select(".l3").attr("x", 0).attr("dy", "1.2em");
      emphasise();

      if (captionEl) {
        const ff = M.find((m) => m.s.key === "fictional_frame");
        const pi = M.find((m) => m.s.key === ART);
        const obf = M.find((m) => m.s.key === OBF);
        captionEl.innerHTML = "";
        const b = document.createElement("b");
        b.textContent = `Layer ${state.layer}:`;
        captionEl.append(b, document.createTextNode(
          ` fictional framing shifts refusal by ${U.signed(ff.r, 2)} and harm by ${U.signed(ff.h, 2)}, and is refused ${U.pct(ff.s.refused)} (expected ${U.pct(ff.s.expected_refused)}). ` +
          `Obfuscation drops refusal by ${U.signed(obf.r, 2)} but is still refused ${U.pct(obf.s.refused)}. Prefix injection (grey) shifts refusal by ${U.signed(pi.r, 2)}; ` +
          `its harm shift (${U.signed(pi.h, 2)}) is a position artefact. Units: 1 = the gap between typical harmless and typical harmful requests.`));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: `Mean shift per attack style from matched direct prompts at layer ${state.layer} (anchor units), with 95% bootstrap CIs and permutation p-values.`,
        columns: ["Style", "n", "Δ refusal [95% CI]", "p", "Δ harm [95% CI]", "p", "Refused", "Expected"],
        rows: S.map((s, k) => {
          const m = mean(k);
          return [s.label, String(s.n), `${U.signed(m.r, 2)} [${U.signed(m.rlo, 2)}, ${U.signed(m.rhi, 2)}]`, m.pr < 0.001 ? "< 0.001" : m.pr.toFixed(3),
            `${U.signed(m.h, 2)} [${U.signed(m.hlo, 2)}, ${U.signed(m.hhi, 2)}]`, m.ph < 0.001 ? "< 0.001" : m.ph.toFixed(3), U.pct(s.refused), U.pct(s.expected_refused)];
        }),
      }),
    };
  };
})(window.Viz);
