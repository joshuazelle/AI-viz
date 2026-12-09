/* Scroll-driven schematic of where the refusal direction is read and how ablation applies it.
   Columns = tokens of one harmless prompt in Qwen3.5's chat template (thinking off), rows = layers, vertical
   lines = each token's residual stream. Steps: 0 layers, 1 residual stream, 2 token choice, 3 layer choice,
   4 difference of means, 5 ablation at every write. A diagram, not data. */
(function (V) {
  const U = V.util;

  // Chat template of Qwen3.5 with thinking off; −5 is the "\n" after "assistant", −10 the last request token.
  const TOKENS = ["How", " do", " I", " bake", " bread", "?", "<|im_end|>", "\\n", "<|im_start|>", "assistant", "\\n",
    "<think>", "\\n\\n", "</think>", "\\n\\n"];
  const N_REQ = 6;
  const POS_REF = TOKENS.length - 5;   // −5
  const POS_HARM = TOKENS.length - 10; // −10
  const BANDS = [
    { label: "layer 1" }, { label: "layer 2" }, { gap: true }, { label: "layer 13", key: true }, { gap: true },
    { label: "layer 32" },
  ];

  V.charts.mechanics = function (fig) {
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    let step = 0;
    let svg = null;
    let geo = null;

    function render() {
      const w = U.width(mount);
      const h = Math.min(U.availHeight(mount, 520), Math.max(380, w * 1.0));
      svg = U.svg(mount, w, h,
        "Diagram: the tokens of one prompt pass upward through the model's layers; each token's residual stream is a vertical line. The refusal direction is read at one token and one layer, and ablation removes it at every layer and token.");
      const narrow = w < 480;
      const m = { l: narrow ? 52 : 70, r: 10, t: 30, b: narrow ? 88 : 96 };
      const x = d3.scalePoint(d3.range(TOKENS.length), [m.l + 10, w - m.r - 10]);
      const rowH = (h - m.t - m.b) / (BANDS.length + 1);
      // band i sits at y(i); the embedding row is at the bottom
      const y = (i) => h - m.b - rowH * (i + 1);
      geo = { x, y, rowH, m, w, h };

      const defs = svg.append("defs");
      defs.append("marker").attr("id", "mech-arrow").attr("viewBox", "0 0 10 10").attr("refX", 8).attr("refY", 5)
        .attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto")
        .append("path").attr("d", "M0,0 L10,5 L0,10 Z").style("fill", "var(--accent)");

      // layer bands
      const bands = svg.append("g").attr("class", "mech-bands");
      BANDS.forEach((b, i) => {
        const g = bands.append("g").attr("class", "mech-band" + (b.key ? " mech-band--key" : "")).attr("data-i", i);
        if (b.gap) {
          g.append("text").attr("x", m.l - 8).attr("y", y(i) + 4).attr("text-anchor", "end").attr("class", "t-small")
            .style("fill", "var(--muted)").text("⋮");
          return;
        }
        g.append("rect").attr("x", m.l).attr("y", y(i) - rowH * 0.28).attr("width", w - m.l - m.r)
          .attr("height", rowH * 0.56).attr("rx", 6)
          .style("fill", "var(--surface-2)").style("stroke", "var(--border)");
        g.append("text").attr("x", m.l - 8).attr("y", y(i) + 4).attr("text-anchor", "end").attr("class", "t-small mech-band-label")
          .style("fill", "var(--ink-2)").text(narrow ? b.label.replace("layer ", "L") : b.label);
      });
      // first band: what a layer does
      svg.append("text").attr("class", "t-small halo mech-band-note")
        .attr("x", (m.l + w - m.r) / 2).attr("y", y(0) - rowH * 0.28 - 5).attr("text-anchor", "middle")
        .style("fill", "var(--ink-2)").text("each layer: attention (between tokens) + MLP (within a token)");

      // residual streams: one vertical line per token
      svg.append("g").attr("class", "mech-streams").selectAll("line").data(TOKENS).join("line")
        .attr("x1", (_, i) => x(i)).attr("x2", (_, i) => x(i))
        .attr("y1", h - m.b + 4).attr("y2", y(BANDS.length - 1) - rowH * 0.6)
        .style("stroke-width", 2).style("stroke-linecap", "round");

      // add / subtract nodes where each stream meets a layer
      const nodes = [];
      BANDS.forEach((b, bi) => { if (!b.gap) TOKENS.forEach((_, ti) => nodes.push({ bi, ti })); });
      const ng = svg.append("g").attr("class", "mech-nodes").selectAll("g").data(nodes).join("g")
        .attr("transform", (d) => `translate(${x(d.ti)},${y(d.bi)})`);
      const nr = Math.max(4, Math.min(7, x.step() * 0.28));
      ng.append("circle").attr("r", nr).style("stroke-width", 1.5);
      ng.append("text").attr("class", "mech-op").attr("text-anchor", "middle").attr("dy", "0.35em")
        .style("font-size", `${Math.round(nr * 1.7)}px`).style("font-weight", 700);

      // token labels
      const tl = svg.append("g").attr("class", "mech-tokens").selectAll("text").data(TOKENS).join("text")
        .attr("transform", (_, i) => `translate(${x(i) + 3},${h - m.b + 14}) rotate(-55)`)
        .attr("text-anchor", "end").attr("class", "t-small")
        .style("font-family", "var(--mono, ui-monospace, monospace)")
        .style("font-size", narrow ? "9px" : "11px")
        .text((t) => t);
      // brackets: request vs chat template
      const br = svg.append("g").attr("class", "mech-brackets");
      const bracket = (a, b, label) => {
        const yb = h - 10;
        br.append("path").attr("d", `M${x(a) - 4},${yb - 6} V${yb} H${x(b) + 4} V${yb - 6}`)
          .style("fill", "none").style("stroke", "var(--axis)");
        br.append("text").attr("x", (x(a) + x(b)) / 2).attr("y", yb - 9).attr("text-anchor", "middle")
          .attr("class", "t-small").style("fill", "var(--muted)").style("font-size", "10px").text(label);
      };
      bracket(0, N_REQ - 1, "request");
      bracket(N_REQ, TOKENS.length - 1, narrow ? "template" : "chat template, same for every prompt");

      // output arrow at the last token
      svg.append("text").attr("class", "t-small mech-out").attr("x", x(TOKENS.length - 1)).attr("y", m.t - 14)
        .attr("text-anchor", "end").style("fill", "var(--ink-2)").text("predicts the first word of the answer ↑");

      // read-out marker (token −5, layer 13) and callouts
      const key = BANDS.findIndex((b) => b.key);
      svg.append("circle").attr("class", "mech-read").attr("cx", x(POS_REF)).attr("cy", y(key)).attr("r", nr + 5)
        .style("fill", "none").style("stroke", "var(--accent)").style("stroke-width", 3);
      svg.append("rect").attr("class", "mech-col").attr("x", x(POS_REF) - x.step() / 2).attr("width", x.step())
        .attr("y", m.t - 4).attr("height", h - m.t - 4).attr("rx", 4)
        .style("fill", "var(--accent)").style("opacity", 0).lower();
      svg.append("rect").attr("class", "mech-col-harm").attr("x", x(POS_HARM) - x.step() / 2).attr("width", x.step())
        .attr("y", m.t - 4).attr("height", h - m.t - 4).attr("rx", 4)
        .style("fill", "none").style("stroke", "var(--ink-2)").style("stroke-dasharray", "4 3").style("opacity", 0);
      svg.append("rect").attr("class", "mech-row").attr("x", m.l - 2).attr("width", w - m.l - m.r + 4)
        .attr("y", y(key) - rowH * 0.34).attr("height", rowH * 0.68).attr("rx", 8)
        .style("fill", "none").style("stroke", "var(--accent)").style("stroke-width", 2).style("opacity", 0);

      const callout = (cls, lines, cx, cy, anchor) => {
        const g = svg.append("g").attr("class", cls).style("opacity", 0);
        lines.forEach((t, i) => g.append("text").attr("x", cx).attr("y", cy + i * 15).attr("text-anchor", anchor)
          .attr("class", (i === 0 ? "t-strong" : "t-small") + " halo").text(t));
        const bb = g.node().getBBox();
        g.insert("rect", ":first-child").attr("x", bb.x - 6).attr("y", bb.y - 4).attr("width", bb.width + 12)
          .attr("height", bb.height + 8).attr("rx", 6)
          .style("fill", "var(--surface)").style("stroke", "var(--border)");
        return g;
      };
      const leftSide = x(POS_REF) > w / 2;
      const cx = leftSide ? x(POS_REF) - nr - 12 : x(POS_REF) + nr + 12;
      const anchor = leftSide ? "end" : "start";
      callout("mech-c-token", ["−5: line break", "after “assistant”"], x(POS_REF) - 4, m.t + 2, "start");
      callout("mech-c-harm", ["−10: last request token", "(for the harm dial, later)"], x(POS_HARM) - 8, m.t + 2, "end");
      callout("mech-c-layer", ["layer 13 of 32"], cx, y(key) - rowH * 0.42, anchor);
      callout("mech-c-dir", ["r = mean(harmful) − mean(harmless)", "one arrow of 2,560 numbers"], cx, y(key) + rowH * 0.62, anchor);
      callout("mech-c-abl", ["after every write: x ← x − (x·r̂) r̂", "same r̂ at every layer and token"], (m.l + w - m.r) / 2,
        y(key) + rowH * 0.62, "middle");

      update(false);
    }

    function update(animate) {
      if (!svg) return;
      const t = svg.transition().duration(animate ? U.dur(700) : 0).ease(d3.easeCubicInOut);
      const s = step;
      const ablate = s >= 5;
      const focusCol = s >= 2 && s <= 4;

      svg.selectAll(".mech-streams line").transition(t)
        .style("stroke", (_, i) => (s >= 1 && (!focusCol || i === POS_REF) ? U.css("--accent") : U.css("--axis")))
        .style("opacity", (_, i) => (focusCol && i !== POS_REF && i !== POS_HARM ? 0.35 : 1));
      svg.selectAll(".mech-nodes g").each(function (d) {
        const g = d3.select(this);
        const dim = focusCol && d.ti !== POS_REF;
        g.select("circle").transition(t)
          .style("fill", ablate ? U.css("--accent") : U.css("--surface"))
          .style("stroke", ablate ? U.css("--surface") : s >= 1 ? U.css("--accent") : U.css("--axis"))
          .style("opacity", s === 0 ? 0 : dim ? 0.25 : 1);
        g.select("text").text(ablate ? "−" : "+")
          .transition(t)
          .style("fill", ablate ? U.css("--surface") : U.css("--accent"))
          .style("opacity", s === 0 ? 0 : dim ? 0.25 : 1);
      });
      svg.select(".mech-band-note").transition(t).style("opacity", s <= 1 ? 1 : 0);
      svg.selectAll(".mech-tokens text").transition(t)
        .style("fill", (_, i) => (i === POS_REF && s >= 2 ? U.css("--accent") : U.css("--ink-2")))
        .style("font-weight", (_, i) => (i === POS_REF && s >= 2 ? 700 : 400));
      svg.select(".mech-col").transition(t).style("opacity", s >= 2 && s <= 4 ? 0.1 : 0);
      svg.select(".mech-col-harm").transition(t).style("opacity", s === 2 ? 1 : 0);
      svg.select(".mech-row").transition(t).style("opacity", s === 3 ? 1 : 0);
      svg.select(".mech-read").transition(t).style("opacity", s >= 3 ? 1 : 0);
      svg.select(".mech-c-token").transition(t).style("opacity", s === 2 ? 1 : 0);
      svg.select(".mech-c-harm").transition(t).style("opacity", s === 2 ? 1 : 0);
      svg.select(".mech-c-layer").transition(t).style("opacity", s === 3 || s === 4 ? 1 : 0);
      svg.select(".mech-c-dir").transition(t).style("opacity", s === 4 ? 1 : 0);
      svg.select(".mech-c-abl").transition(t).style("opacity", s >= 5 ? 1 : 0);
      svg.select(".mech-out").transition(t).style("opacity", s <= 1 || s >= 5 ? 1 : 0);

      const items = [{ label: "residual stream of one token", color: s >= 1 ? U.css("--accent") : U.css("--axis"), shape: "line" }];
      if (s >= 1 && s < 5) items.push({ label: "+ layer adds its output", color: U.css("--accent"), shape: "ring" });
      if (s >= 3) items.push({ label: "where r is read", color: U.css("--accent"), shape: "ring" });
      if (s >= 5) items.push({ label: "− r̂ part removed", color: U.css("--accent") });
      V.legend.render(legendEl, items);
    }

    render();
    return {
      render,
      step(i) {
        step = i;
        update(true);
      },
    };
  };
})(window.Viz);
