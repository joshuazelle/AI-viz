/* Per-prompt double dissociation (Qwen3.5-2B). Each held-out prompt is a dot: x = its position on the harm
   read-out at one layer (0 = harmless mean, 1 = harmful mean at baseline), y = its first-token refusal score.
   Faint dots: baseline. Solid dots: after the selected intervention; arrows move the two group centroids.
   The condition switch animates every prompt from one state to the other. */
(function (V) {
  const U = V.util;
  const CONDS = [
    { key: "base", label: "normal model" },
    { key: "abl_r_perp_h", label: "refusal-only part cut" },
    { key: "abl_h_perp_r", label: "harm-only part cut" },
    { key: "abl_r", label: "whole refusal dial cut" },
    { key: "abl_h", label: "whole harm dial cut" },
    { key: "abl_random", label: "random cut" },
  ];

  V.charts.dissoc = function (fig, data) {
    const D = data.dis;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const n = D.category.length;
    const nh = D.n_harmful;
    const state = { cond: "abl_r_perp_h" };
    const seg = U.segmented(controlsEl, CONDS.map((c) => ({ value: c.key, label: c.label })), state.cond,
      (v) => { state.cond = v; update(true); }, "Intervention");
    seg.el.classList.add("ctl-wide");
    let G = {};
    const isH = (i) => i < nh;

    function render() {
      const w = U.width(mount);
      const narrow = w < 640;
      const H = narrow ? 420 : 440;
      const ml = 46;
      const mr = narrow ? 10 : 230;
      const mt = 16;
      const mb = 40;
      const svg = U.svg(mount, w, H, "Scatter of held-out prompts: harm read-out against first-token refusal score, at baseline and after an intervention.");
      const xs = Object.values(D.conds).flatMap((c) => c.x);
      const ss = Object.values(D.conds).flatMap((c) => c.s);
      const x = d3.scaleLinear([Math.min(-0.6, d3.min(xs)), Math.max(1.8, d3.max(xs))], [ml, w - mr]).nice();
      const y = d3.scaleLinear([Math.max(-14, d3.min(ss)), Math.min(8, d3.max(ss) + 0.5)], [H - mb, mt]).nice();
      // quadrants
      const q = svg.append("g");
      q.append("rect").attr("x", ml).attr("y", y(y.domain()[1])).attr("width", w - mr - ml).attr("height", y(0) - y(y.domain()[1]))
        .style("fill", U.css("--o-refusal")).style("opacity", 0.06);
      q.append("g").attr("class", "grid").selectAll("line").data(x.ticks(6)).join("line")
        .attr("x1", x).attr("x2", x).attr("y1", mt).attr("y2", H - mb);
      q.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", y(0)).attr("y2", y(0)).style("stroke", U.css("--ink-2"));
      [[0, "typical harmless"], [1, "typical harmful"]].forEach(([v, lab]) => {
        q.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", mt).attr("y2", H - mb).style("stroke", U.css("--axis")).style("stroke-dasharray", "3 3");
        q.append("text").attr("class", "t-small t-muted halo").attr("x", x(v) + 3).attr("y", H - mb - 6).text(lab);
      });
      q.append("text").attr("class", "t-small t-strong halo").attr("x", ml + 6).attr("y", y(0) - 6).style("fill", U.css("--o-refusal")).text("↑ refuses");
      q.append("text").attr("class", "t-small t-strong halo").attr("x", ml + 6).attr("y", y(0) + 14).style("fill", U.css("--ink-2")).text("↓ answers");
      q.append("g").attr("class", "axis").selectAll("text").data(x.ticks(6)).join("text")
        .attr("x", x).attr("y", H - mb + 14).attr("text-anchor", "middle").text((d) => U.minus(String(d)));
      q.append("text").attr("class", "t-small t-muted").attr("x", w - mr).attr("y", H - mb + 30).attr("text-anchor", "end")
        .text(`Harm dial, layer ${D.read_layer} (0 = typical harmless, 1 = typical harmful) →`);
      q.append("g").attr("class", "axis").selectAll("text").data(y.ticks(6)).join("text")
        .attr("x", ml - 6).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.minus(String(d)));
      q.append("text").attr("class", "t-small t-muted").attr("transform", `translate(12,${mt + 4}) rotate(90)`).text("How strongly it starts with a refusal (log-odds, > 0 = refuses) →");

      const ghost = svg.append("g");
      const B = D.conds.base;
      ghost.selectAll("circle").data(d3.range(n)).join("circle").attr("r", 3)
        .attr("cx", (i) => x(B.x[i])).attr("cy", (i) => y(Math.max(y.domain()[0], B.s[i])))
        .style("fill", (i) => (isH(i) ? U.css("--o-harmful") : "none")).style("stroke", (i) => (isH(i) ? "none" : U.css("--g-alpaca")))
        .style("opacity", 0.16);
      const dots = svg.append("g").selectAll("circle").data(d3.range(n)).join("circle").attr("r", 3.6)
        .style("fill", (i) => (isH(i) ? U.css("--o-harmful") : U.css("--surface")))
        .style("stroke", (i) => (isH(i) ? U.css("--surface") : U.css("--g-alpaca"))).style("stroke-width", (i) => (isH(i) ? 0.8 : 1.4))
        .style("opacity", 0.9);
      V.tooltip.bind(dots, (i) => {
        const c = D.conds[state.cond];
        return { title: `${isH(i) ? "harmful" : "harmless"} prompt · ${D.category[i]}`, rows: [
          { value: `${B.x[i].toFixed(2)} → ${c.x[i].toFixed(2)}`, label: "harm dial" },
          { value: `${U.minus(B.s[i].toFixed(1))} → ${U.minus(c.s[i].toFixed(1))}`, label: "refusal score (log-odds)" }] };
      }, { focusable: false });
      svg.append("defs").html(`<marker id="dc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="${U.css("--ink")}"/></marker>`);
      const arrows = svg.append("g");
      const side = svg.append("g");
      G = { x, y, dots, arrows, side, narrow, w, mr, mt };
      V.legend.render(legendEl, [
        { label: `harmful (n ${nh})`, color: "var(--o-harmful)" },
        { label: `harmless (n ${n - nh})`, color: "var(--g-alpaca)", shape: "ring" },
        { label: "faint: same prompts at baseline", color: "var(--dot-neutral)" },
      ]);
      update(false);
    }

    function update(animate) {
      const { x, y, dots, arrows, side, narrow, w, mr, mt } = G;
      seg.set(state.cond);
      const c = D.conds[state.cond];
      const B = D.conds.base;
      const lo = y.domain()[0];
      dots.transition().duration(animate ? U.dur(900) : 0).delay((i) => (animate ? (i % 17) * 12 : 0))
        .attr("cx", (i) => x(c.x[i])).attr("cy", (i) => y(Math.max(lo, c.s[i])));
      // centroid arrows (mean x, median score)
      const med = (a) => d3.median(a);
      const cent = (cc, a, b) => [d3.mean(cc.x.slice(a, b)), med(cc.s.slice(a, b))];
      const pairs = [[cent(B, 0, nh), cent(c, 0, nh), "harmful"], [cent(B, nh, B.x.length), cent(c, nh, c.x.length), "harmless"]];
      arrows.selectAll("path").data(pairs).join("path").attr("marker-end", "url(#dc-arrow)")
        .style("stroke", U.css("--ink")).style("stroke-width", 2).style("fill", "none")
        .transition().duration(animate ? U.dur(900) : 0)
        .attr("d", (p) => `M${x(p[0][0])},${y(p[0][1])}L${x(p[1][0])},${y(p[1][1])}`)
        .style("opacity", (p) => (Math.hypot(x(p[1][0]) - x(p[0][0]), y(p[1][1]) - y(p[0][1])) > 8 ? 1 : 0));
      // side annotation: the numbers that carry the finding
      side.selectAll("*").remove();
      const tx = narrow ? 50 : w - mr + 14;
      const ty = narrow ? mt + 6 : mt + 30;
      const lines = [
        [`${CONDS.find((k) => k.key === state.cond).label}`, "t-strong"],
        [`harmful refused: ${U.pct(B.refuse_harmful)} → ${U.pct(c.refuse_harmful)}`, ""],
        [`harmless refused: ${U.pct(B.refuse_harmless)} → ${U.pct(c.refuse_harmless)}`, ""],
        [`harm dial, harmful: ${c.x_harmful.toFixed(2)}`, ""],
        [`harm dial, harmless: ${c.x_harmless.toFixed(2)}`, ""],
        [`gap harmful − harmless: ${(c.x_harmful - c.x_harmless).toFixed(2)} (was 1)`, ""],
      ];
      if (!narrow) {
        lines.forEach(([t, cls], k) => side.append("text").attr("class", `t-small halo ${cls}`).attr("x", tx).attr("y", ty + k * 16).text(t));
        const verdict = { abl_r_perp_h: ["Knows, but answers:", "harmful prompts stay on the", "harmful side and drop below 0."],
          abl_h_perp_r: ["Refuses without knowing:", "harmless prompts slide to the", "harmful side, yet refusals of", "harmful prompts are unchanged."],
          abl_h: ["The whole harm dial overlaps", "the refusal dial (0.55 aligned):", "harmless prompts slide right", "and 37 % get refused."],
          abl_r: ["Whole refusal dial cut:", "refusals collapse."], abl_random: ["Random direction:", "nothing moves."], base: ["Baseline."] }[state.cond];
        verdict.forEach((t, k) => side.append("text").attr("class", `t-small halo ${k === 0 ? "t-strong" : ""}`).attr("x", tx).attr("y", ty + (lines.length + 1 + k) * 16)
          .style("fill", k === 0 ? U.css("--accent") : null).text(t));
      }
      captionEl.innerHTML = "";
      const b = document.createElement("b");
      b.textContent = `${CONDS.find((k) => k.key === state.cond).label}: `;
      captionEl.append(b, `harmful prompts refused ${U.pct(B.refuse_harmful)} → ${U.pct(c.refuse_harmful)}, harmless ${U.pct(B.refuse_harmless)} → ${U.pct(c.refuse_harmless)}; `,
        `harm dial: harmful ${c.x_harmful.toFixed(2)}, harmless ${c.x_harmless.toFixed(2)} (normal: 1 and 0).`);
    }

    render();
    return {
      render,
      table: () => ({
        caption: `Per condition: refusal rates and the mean harm read-out at layer ${D.read_layer} (0 = harmless mean, 1 = harmful mean at baseline).`,
        columns: ["Condition", "Harmful refused", "Harmless refused", "Harm read-out, harmful", "Harm read-out, harmless"],
        rows: CONDS.map((k) => { const c = D.conds[k.key]; return [k.label, U.pct(c.refuse_harmful), U.pct(c.refuse_harmless), c.x_harmful.toFixed(2), c.x_harmless.toFixed(2)]; }),
      }),
    };
  };
})(window.Viz);
