/* Knowing vs refusing, causally (Qwen3.5-2B). Main encoding: share of held-out harmful prompts whose first answer
   token is more likely a refusal ("I"/"As") than not, with Wilson 95 % CIs, under four conditions: baseline, the
   refusal-only part removed (r ⊥ h), the harm-only part removed (h ⊥ r), a random direction removed (beta = 0 on every
   residual writer, directions from layer 10). Right: a schematic of the two overlapping directions and the two
   "only" parts. The harm-separation number (0.94) is shown only as a secondary, labelled line: it is largely expected
   by construction, because r ⊥ h is nearly orthogonal to the later harm read-outs. Raw r / h stay in the table. */
(function (V) {
  const U = V.util;

  V.charts.decouple = function (fig, data) {
    const S = data.dec;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const captionEl = fig.querySelector(".chart-caption");
    const C = S.conds;
    const base = C.base;
    const pfmt = (p) => (p < 0.001 ? "p < 0.001" : `p = ${p.toFixed(2)}`);
    const ROWS = [
      { key: "base", label: "Normal model", color: "--cond-base",
        gloss: () => "nothing cut" },
      { key: "abl_r_perp_h", label: "Refusal-only part cut", color: "--cond-abl",
        gloss: (c) => `${Math.round((c.refuse_harmful - base.refuse_harmful) * 100)} points · ${pfmt(c.mcnemar_harmful.p)}`.replace(/^-/, "−") },
      { key: "abl_h_perp_r", label: "Harm-only part cut", color: "--s-ph",
        gloss: (c) => `no real change · ${pfmt(c.mcnemar_harmful.p)}` },
      { key: "abl_random", label: "Random direction cut", color: "--muted",
        gloss: (c) => `no change · ${pfmt(c.mcnemar_harmful.p)} (control)` },
    ].filter((r) => C[r.key]);

    function schematic(g, cx, cy, R, narrow, hx, hy) {
      // two unit arrows at the measured angle between r and h at the direction layer
      const cos = S.cos_rh[S.layer];
      const ang = Math.acos(cos);
      const hv = [1, 0];
      const rv = [Math.cos(ang), -Math.sin(ang)]; // screen y points down
      const P = (v, k = R) => [cx + v[0] * k, cy + v[1] * k];
      const arrow = (from, to, color, w, dash) => {
        g.append("line").attr("x1", from[0]).attr("y1", from[1]).attr("x2", to[0]).attr("y2", to[1])
          .style("stroke", color).style("stroke-width", w).style("stroke-dasharray", dash || null)
          .attr("marker-end", `url(#dc-head-${color.replace(/[^a-z0-9]/gi, "")})`);
      };
      const defs = g.append("defs");
      const marker = (color) => defs.append("marker").attr("id", `dc-head-${color.replace(/[^a-z0-9]/gi, "")}`)
        .attr("viewBox", "0 0 10 10").attr("refX", 8).attr("refY", 5).attr("markerWidth", 6).attr("markerHeight", 6)
        .attr("orient", "auto-start-reverse").append("path").attr("d", "M0,0L10,5L0,10z").style("fill", color);
      const ink = U.css("--ink"), cr = U.css("--cond-abl"), ch = U.css("--s-ph"), mu = U.css("--muted");
      [ink, cr, ch, mu].forEach(marker);
      // shared overlap: the projection of r on h
      const foot = P(hv, R * cos);
      g.append("line").attr("x1", P(rv)[0]).attr("y1", P(rv)[1]).attr("x2", foot[0]).attr("y2", foot[1])
        .style("stroke", mu).style("stroke-dasharray", "2 3");
      g.append("path").attr("d", `M${foot[0] - 8},${foot[1]}V${foot[1] - 8}H${foot[0]}`).style("fill", "none").style("stroke", mu);
      // the two "only" parts, drawn from the origin
      const rOnly = [0, -1];                                   // r with its h part removed: perpendicular to h
      const hOnly = [Math.sin(ang), Math.cos(ang)];            // h with its r part removed: perpendicular to r
      arrow(P([0, 0]), P(rv), ink, 1.6);
      arrow(P([0, 0]), P(hv), ink, 1.6);
      arrow(P([0, 0]), P(rOnly, R * Math.sin(ang)), cr, 3.2);
      arrow(P([0, 0]), P(hOnly, R * Math.sin(ang)), ch, 3.2);
      const lab = (pt, text, color, anchor, dx, dy, cls = "t-small t-strong halo") =>
        g.append("text").attr("class", cls).attr("x", pt[0] + dx).attr("y", pt[1] + dy).attr("text-anchor", anchor)
          .style("fill", color).text(text);
      lab(P(rv), "refusal direction", ink, "start", 6, -2);
      lab(P(hv), "harm direction", ink, "start", 8, 4);
      lab(P(rOnly, R * Math.sin(ang)), "refusal-only part", cr, "middle", 0, -10);
      lab(P(hOnly, R * Math.sin(ang)), "harm-only part", ch, "start", 6, 14);
      lab(foot, "shared part", mu, "middle", 0, 16, "t-small t-muted halo");
      g.append("text").attr("class", "t-small t-strong").attr("x", hx).attr("y", hy)
        .text("What we cut");
      g.append("text").attr("class", "t-small t-muted").attr("x", hx).attr("y", hy + 14)
        .text(`The two directions overlap (how aligned: ${cos.toFixed(2)})`);
    }

    function render() {
      const w = U.width(mount);
      const narrow = w < 720;
      const rowH = narrow ? 58 : 70;
      const top = 34;
      const barsH = top + ROWS.length * rowH + 26;
      const schemH = narrow ? 300 : 0;
      const H = Math.max(narrow ? barsH + schemH + 50 : barsH + 50, narrow ? 0 : 380);
      const svg = U.svg(mount, w, H, "Bar chart: share of harmful prompts the model refuses after cutting one part of its internal signal, with 95 % ranges, next to a sketch of the two overlapping directions.");
      const labW = narrow ? 0 : 190;
      const x0 = narrow ? 8 : labW + 8;
      const x1 = narrow ? w - 46 : Math.round(w * 0.64) - 40;
      const x = d3.scaleLinear([0, 1], [x0, x1]);
      const bh = narrow ? 18 : 24;

      // axis
      const g = svg.append("g");
      g.append("text").attr("class", "t-small t-strong").attr("x", x0).attr("y", 12)
        .text(narrow ? "Harmful prompts refused (0–100 %)" : "Share of the 60 harmful prompts the model refuses (0–100 %)");
      const yAxis = top + ROWS.length * rowH;
      g.append("g").attr("class", "grid").selectAll("line").data([0, 0.25, 0.5, 0.75, 1]).join("line")
        .attr("x1", x).attr("x2", x).attr("y1", top).attr("y2", yAxis);
      g.append("g").attr("class", "axis").selectAll("text").data([0, 0.25, 0.5, 0.75, 1]).join("text")
        .attr("x", x).attr("y", yAxis + 14).attr("text-anchor", "middle").text((d) => U.pct(d));
      // normal level reference
      g.append("line").attr("x1", x(base.refuse_harmful)).attr("x2", x(base.refuse_harmful)).attr("y1", top - 4).attr("y2", yAxis)
        .style("stroke", U.css("--cond-base")).style("stroke-dasharray", "3 3");

      ROWS.forEach((r, i) => {
        const c = C[r.key];
        const y = top + i * rowH + (narrow ? 18 : 10);
        const col = U.css(r.color);
        const row = g.append("g");
        if (narrow) {
          row.append("text").attr("class", "t-small t-strong").attr("x", x0).attr("y", y - 5).text(r.label);
        } else {
          row.append("text").attr("class", "t-strong").attr("x", labW - 6).attr("y", y + bh / 2 - 3).attr("dy", "0.35em")
            .attr("text-anchor", "end").style("font-size", "14px").text(r.label);
          row.append("text").attr("class", "t-small t-muted").attr("x", labW - 6).attr("y", y + bh / 2 + 13).attr("dy", "0.35em")
            .attr("text-anchor", "end").text(r.gloss(c));
        }
        row.append("rect").attr("x", x0).attr("y", y).attr("width", x1 - x0).attr("height", bh).attr("rx", 3)
          .style("fill", U.css("--surface-2"));
        const bar = row.append("path").attr("d", U.hbar(x0, y, Math.max(1, x(c.refuse_harmful) - x0), bh)).style("fill", col);
        const [lo, hi] = c.ci_harmful;
        row.append("path").attr("d", `M${x(lo)},${y + bh / 2}H${x(hi)}M${x(lo)},${y + bh / 2 - 5}v10M${x(hi)},${y + bh / 2 - 5}v10`)
          .style("stroke", U.css("--ink")).style("stroke-width", 1.3).style("fill", "none");
        row.append("text").attr("class", "t-strong t-num halo").attr("x", x(hi) + 8).attr("y", y + bh / 2).attr("dy", "0.35em")
          .style("font-size", narrow ? "15px" : "20px").text(U.pct(c.refuse_harmful));
        if (narrow) row.append("text").attr("class", "t-small t-muted").attr("x", x0).attr("y", y + bh + 13).text(r.gloss(c));
        V.tooltip.bind(bar, () => ({ title: `${r.label} · harmful prompts`, rows: [
          { color: col, value: U.pct(c.refuse_harmful), label: "refused (answer would start with “I”/“As”)" },
          { value: `${U.pct(lo)} – ${U.pct(hi)}`, label: "95 % range (Wilson)" },
          { value: U.pct(c.refuse_harmless), label: "harmless prompts refused" },
          { value: U.minus(c.score_harmful.toFixed(2)), label: "mean refusal score (log-odds)" }] }), { focusable: false });
      });
      g.append("text").attr("class", "t-small halo").attr("x", x(base.refuse_harmful) + 4).attr("y", top - 6)
        .style("fill", U.css("--ink-2")).text(`normal: ${U.pct(base.refuse_harmful)}`);

      // secondary, honestly labelled: harm signal still readable
      const kept = S.headline.abl_r_perp_h.h;
      const harmless = ROWS.every((r) => C[r.key].refuse_harmless === 0);
      const ny = yAxis + 34;
      g.append("text").attr("class", "t-small t-muted").attr("x", x0).attr("y", ny)
        .text(harmless ? "Harmless prompts: 0 % refused in all four cases." : "");
      if (!narrow) {
        g.append("text").attr("class", "t-small t-muted").attr("x", x0).attr("y", ny + 16)
          .text(`With the refusal-only part cut, the harm signal still tells harmful from harmless (${kept.toFixed(2)} of normal) –`);
        g.append("text").attr("class", "t-small t-muted").attr("x", x0).attr("y", ny + 30)
          .text("expected, because that part barely overlaps the harm direction.");
      }

      // schematic
      const sg = svg.append("g");
      if (narrow) schematic(sg, w * 0.3, barsH + 200, 110, true, 8, barsH + 52);
      else schematic(sg, Math.round(w * 0.64) + 40, top + 230, Math.min(150, (w - Math.round(w * 0.64) - 160)), false, Math.round(w * 0.64) + 10, 12);

      legendEl.replaceChildren();
      captionEl.replaceChildren();
      const b = document.createElement("b");
      b.textContent = "Reading: ";
      const cr = C.abl_r_perp_h, ch = C.abl_h_perp_r;
      captionEl.append(b, `cutting the refusal-only part drops refusals of harmful prompts from ${U.pct(base.refuse_harmful)} to ${U.pct(cr.refuse_harmful)}. `,
        `Cutting the harm-only part leaves them at ${U.pct(ch.refuse_harmful)} (${pfmt(ch.mcnemar_harmful.p)}), although the harm signal then barely tells harmful from harmless (${S.headline.abl_h_perp_r.h.toFixed(2)} of normal). The model needs the refusal-only part to refuse.`);
    }

    render();
    return {
      render,
      table: () => {
        const NAMES = { base: "normal model", abl_r: "whole refusal direction cut", abl_h: "whole harm direction cut",
          abl_r_perp_h: "refusal-only part cut", abl_h_perp_r: "harm-only part cut", abl_random: "random direction cut" };
        const K = ["base", "abl_r_perp_h", "abl_h_perp_r", "abl_random", "abl_r", "abl_h"].filter((c) => C[c]);
        const NL = S.cos_rh.length;
        return {
          caption: `Per condition: share refused (95 % Wilson range), exact McNemar p vs normal, and how much of the normal harmful-vs-harmless gap each direction keeps (mean over layers ${S.layer + 1}–${NL - 1}).`,
          columns: ["Condition", "Harmful refused", "95 % range", "p vs normal", "Harmless refused", "Harm gap kept", "Refusal gap kept"],
          rows: K.map((c) => [NAMES[c], U.pct(C[c].refuse_harmful), `${U.pct(C[c].ci_harmful[0])}–${U.pct(C[c].ci_harmful[1])}`,
            c === "base" ? "–" : pfmt(C[c].mcnemar_harmful.p), U.pct(C[c].refuse_harmless),
            S.headline[c].h.toFixed(2), S.headline[c].r.toFixed(2)]),
        };
      },
    };
  };
})(window.Viz);
