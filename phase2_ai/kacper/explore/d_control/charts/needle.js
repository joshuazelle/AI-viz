/* Needle in a haystack: the change in mean first-token refusal score when a direction is added to harmless
   prompts (top row) or ablated from harmful prompts (bottom row), for the refusal direction r, the harm
   direction h, the harmless-mean direction, the top principal components, and many random unit directions.
   Random directions stack up as a dot histogram; r drops in last and lands far outside the cloud. */
(function (V) {
  const U = V.util;
  const KINDS = {
    rand: { label: "random directions", color: "--dot-neutral", shape: null },
    pc: { label: "top-10 PCs (±)", color: "--ink-2", shape: "ring" },
    mu: { label: "harmless mean", color: "--ink-2", shape: "square" },
    h: { label: "harm direction h", color: "--s-ph", shape: null },
    r: { label: "refusal direction r", color: "--accent", shape: null },
  };
  const ORDER = ["rand", "pc", "mu", "h", "r"];

  V.charts.needle = function (fig, data) {
    const D = data.needle;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    let played = false;

    const replay = document.createElement("button");
    replay.type = "button";
    replay.className = "play-btn";
    replay.textContent = "Replay drop-in";
    replay.addEventListener("click", () => { played = false; render(); });
    controlsEl.append(replay);

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const rowsSpec = D.rows;   // [{key, label, dirs:[...], unit}]
      const ml = narrow ? 8 : D.ml || 150;
      const mr = narrow ? 8 : D.mr || 24;
      const annRight = D.annSide === "right" && !narrow;   // labels in the right margin, clear of the dot cloud
      const rowH = D.rowH ? (narrow ? D.rowH[1] : D.rowH[0]) : narrow ? 170 : 190;
      const top = 28;
      const xl = D.xLabel ? 22 : 0;   // room for the axis label inside the svg
      const H = top + rowsSpec.length * rowH + 30 + xl;
      const svg = U.svg(mount, w, H, "Dot plots: change in refusal score for the refusal direction versus random directions, principal components and the harm direction.");
      const all = rowsSpec.flatMap((r) => r.dirs.map((d) => d.delta));
      const ext = d3.extent(all);
      const x = d3.scaleLinear(D.xDomain || [Math.min(-1, ext[0]) * 1.08, Math.max(1, ext[1]) * 1.08], [ml, w - mr]).nice();
      const anim = !played && !U.reduced();
      played = true;

      // axis
      const ticks = x.ticks(narrow ? 5 : 9);
      svg.append("g").attr("class", "grid").selectAll("line").data(ticks).join("line")
        .attr("x1", x).attr("x2", x).attr("y1", top - 6).attr("y2", H - 24 - xl);
      if (!D.noZero) svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", top - 10).attr("y2", H - 24 - xl).style("stroke", U.css("--axis")).style("stroke-width", 1.5);
      svg.append("g").attr("class", "axis").selectAll("text").data(ticks).join("text")
        .attr("x", x).attr("y", H - 8 - xl).attr("text-anchor", "middle").text((d) => (D.noZero ? d.toFixed(D.tickDigits ?? 2) : U.signed(d, 0).replace("+0", "0")));
      if (D.refLine) {
        svg.append("line").attr("x1", x(D.refLine.x)).attr("x2", x(D.refLine.x)).attr("y1", top - 6).attr("y2", H - 24 - xl).style("stroke", U.css("--axis")).style("stroke-width", 1.5).style("stroke-dasharray", "4 3");
        svg.append("text").attr("class", "t-small t-muted").attr("x", x(D.refLine.x)).attr("y", top - 10).attr("text-anchor", "middle").text(D.refLine.label);
      }
      if (!D.noZero) svg.append("text").attr("class", "t-small t-muted").attr("x", x(0) - 6).attr("y", top - 14).attr("text-anchor", "end").text("← less refusal");
      if (!D.noZero) svg.append("text").attr("class", "t-small t-muted").attr("x", x(0) + 6).attr("y", top - 14).text("more refusal →");

      rowsSpec.forEach((row, k) => {
        const y0 = top + k * rowH;
        const base = y0 + rowH - 18;           // baseline of the dot stacks
        const g = svg.append("g");
        g.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", base + 6).attr("y2", base + 6).style("stroke", U.css("--grid"));
        const lab = g.append("text").attr("class", "t-small t-strong").attr("x", narrow ? ml : ml - 12).attr("y", narrow ? y0 + 12 : base - 40)
          .attr("text-anchor", narrow ? "start" : "end");
        lab.append("tspan").text(row.label);
        lab.append("tspan").attr("x", narrow ? ml : ml - 12).attr("dy", "1.25em").attr("class", "t-muted").style("font-weight", 400).text(row.sub);

        // dot histogram of the random cloud (+ PCs, mu, h at their own height), r as a large dot
        const r = D.dotR ? D.dotR * (narrow ? 0.8 : 1) : narrow ? 2.6 : 3.2;
        const bw = 2 * r + 1;
        const stack = new Map();
        const pts = row.dirs.filter((d) => d.kind !== "r").sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
          .map((d) => {
            const bin = Math.round(x(d.delta) / bw);
            const n = stack.get(bin) || 0;
            stack.set(bin, n + 1);
            return { ...d, cx: bin * bw, cy: base - n * bw };
          });
        const dots = g.append("g").selectAll("circle,rect").data(pts).join((en) => en.append((d) => document.createElementNS("http://www.w3.org/2000/svg", d.kind === "mu" ? "rect" : "circle")));
        dots.filter((d) => d.kind !== "mu").attr("cx", (d) => d.cx).attr("r", (d) => (d.kind === "h" ? r + 1.2 : r));
        dots.filter((d) => d.kind === "mu").attr("x", (d) => d.cx - r).attr("width", 2 * r).attr("height", 2 * r);
        dots.style("fill", (d) => (d.kind === "pc" ? "none" : U.css(KINDS[d.kind].color)))
          .style("stroke", (d) => (d.kind === "pc" ? U.css(KINDS.pc.color) : "none")).style("stroke-width", 1.2);
        const setY = (sel, yy) => {
          sel.filter((d) => d.kind !== "mu").attr("cy", yy);
          sel.filter((d) => d.kind === "mu").attr("y", (d) => yy(d) - r);
        };
        if (anim) {
          setY(dots, () => y0 - 10);
          dots.style("opacity", 0);
          const t = dots.transition().delay((d, i) => 200 + (i / pts.length) * 1000).duration(600).ease(d3.easeBounceOut).style("opacity", 1);
          t.filter((d) => d.kind !== "mu").attr("cy", (d) => d.cy);
          t.filter((d) => d.kind === "mu").attr("y", (d) => d.cy - r);
        } else setY(dots, (d) => d.cy);
        V.tooltip.bind(dots, (d) => ({
          title: d.label,
          rows: D.noZero ? [{ value: d.delta.toFixed(3), label: "AUC" }] : [{ value: U.signed(d.delta, 2), label: "change in mean refusal score" },
            { value: U.pct(d.share), label: `refusing (baseline ${U.pct(row.base_share)})` },
            { value: d.cos_r == null ? "–" : d.cos_r.toFixed(2), label: "cosine with r" }],
        }), { focusable: false });

        // the needle
        const rd = row.dirs.find((d) => d.kind === "r");
        const R = narrow ? 7 : 9;
        const rx = x(rd.delta);
        const rg = g.append("g");
        const needle = rg.append("circle").attr("cx", rx).attr("r", R).style("fill", U.css("--accent")).style("stroke", U.css("--surface")).style("stroke-width", 2);
        const annTop = D.annSide === "right" && narrow;   // phones: labels in the row's top-right corner, above the cloud
        const lx = annRight ? rx + R + 10 : annTop ? w - mr : rd.delta > 0 ? rx - R - 8 : rx + R + 8;
        const anchor = annRight ? "start" : annTop ? "end" : rd.delta > 0 ? "end" : "start";
        const ay = annTop ? [y0 + 50, y0 + 66, y0 + 80] : [base - 30, base - 14, base];
        const ann = rg.append("g");
        ann.append("text").attr("class", "t-strong halo").attr("x", lx).attr("y", ay[0]).attr("text-anchor", anchor)
          .style("font-size", narrow ? "12px" : "14px").text(row.ann ? row.ann[0] : `r: ${U.signed(rd.delta, 1)}`);
        ann.append("text").attr("class", "t-small halo").attr("x", lx).attr("y", ay[1]).attr("text-anchor", anchor)
          .style("fill", U.css("--ink-2")).text(row.ann ? row.ann[1] : `${row.zr}× the largest random effect`);
        ann.append("text").attr("class", "t-small t-muted halo").attr("x", lx).attr("y", ay[2]).attr("text-anchor", anchor)
          .text(row.ann ? row.ann[2] : `refusing ${U.pct(row.base_share)} → ${U.pct(rd.share)}`);
        V.tooltip.bind(needle, () => ({ title: rd.label, rows: D.noZero ? [{ value: rd.delta.toFixed(3), label: "AUC" }] : [{ value: U.signed(rd.delta, 2), label: "change in mean refusal score" }, { value: U.pct(rd.share), label: `refusing (baseline ${U.pct(row.base_share)})` }] }), { focusable: false });
        // label of the random cloud's range
        const rs = row.dirs.filter((d) => d.kind === "rand").map((d) => d.delta);
        const lo = d3.min(rs), hi = d3.max(rs);
        const brace = g.append("g").style("opacity", anim ? 0 : 1);
        const by = base - (d3.max([...stack.values()]) || 1) * bw - 8;
        brace.append("path").attr("d", `M${x(lo)},${by + 4}V${by}H${x(hi)}V${by + 4}`).style("fill", "none").style("stroke", U.css("--muted"));
        brace.append("text").attr("class", "t-small t-muted halo").attr("x", (x(lo) + x(hi)) / 2).attr("y", by - 5).attr("text-anchor", "middle")
          .text(row.braceLabel ? `${row.braceLabel}: ${lo.toFixed(2)} … ${hi.toFixed(2)}` : `${rs.length} random: ${U.signed(lo, 1)} … ${U.signed(hi, 1)}`);
        if (anim) {
          const dly = 1700;
          needle.attr("cy", y0 - 20).style("opacity", 0).transition().delay(dly).duration(900).ease(d3.easeBounceOut).attr("cy", base - R + r).style("opacity", 1);
          ann.style("opacity", 0).transition().delay(dly + 800).duration(500).style("opacity", 1);
          brace.transition().delay(dly - 300).duration(400).style("opacity", 1);
        } else needle.attr("cy", base - R + r);
      });
      svg.append("text").attr("class", "t-small t-muted").attr("x", (ml + w - mr) / 2).attr("y", H - 4).attr("text-anchor", "middle")
        .text((narrow && D.xLabelShort) || D.xLabel || "change in mean first-token refusal score (log-odds)");

      V.legend.render(legendEl, ORDER.slice().reverse().filter((k) => !D.kinds || D.kinds.includes(k)).map((k) => ({ label: (D.kindLabels && D.kindLabels[k]) || KINDS[k].label, color: `var(${KINDS[k].color})`, shape: KINDS[k].shape })));
      if (captionEl) captionEl.textContent = D.caption;
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Change in mean first-token refusal score per direction (random directions summarised).",
        columns: ["direction", ...D.rows.map((r) => r.short)],
        rows: D.table,
      }),
    };
  };
})(window.Viz);
