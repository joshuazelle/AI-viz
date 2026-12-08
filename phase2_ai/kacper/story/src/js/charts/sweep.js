/* Chapter 2 coda: two independent ways to find the deciding layer. Top: how well the refusal direction tells
   refused from answered Phase I requests, per layer (Atlas, read-out). Bottom: notebook 01's causal layer sweep,
   the mean first-token score after removing the layer's direction from harmful prompts and after adding it to
   harmless ones. Small multiples with a shared layer axis; each panel has its own y-axis. */
(function (V) {
  const U = V.util;

  V.charts.sweep = function (fig, data) {
    const A = data.atlas;
    const S = data.nb1.per_layer;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const auc = A.auc.ra.pr;
    const best = A.auc.ra.pr.indexOf(Math.max(...auc));
    const iAbl = S.ablate_harmful.indexOf(Math.min(...S.ablate_harmful));
    const iAdd = S.add_harmless.indexOf(Math.max(...S.add_harmless));
    const SERIES = [
      { key: "ablate_harmful", label: "harmful, direction removed", color: "--g-refused", ring: false, best: iAbl, better: "lower is stronger" },
      { key: "add_harmless", label: "harmless, direction added", color: "--ink-2", ring: true, best: iAdd, better: "higher is stronger" },
    ];

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const ml = narrow ? 34 : 48;
      const mr = narrow ? 10 : 150;
      const h1 = narrow ? 130 : 150;
      const gap = 44;
      const h2 = narrow ? 170 : 190;
      const T = 30; // room for the band label above the first panel title
      const H = T + h1 + gap + h2 + 34;
      const svg = U.svg(mount, w, H, "Two panels sharing a layer axis: the refused-versus-answered AUC per layer, and the mean first-token score per layer after removing or adding that layer's direction.");
      const x = d3.scaleLinear([0, 31], [ml, w - mr]);
      const y1 = d3.scaleLinear([0.5, 1], [T + h1, T]);
      const top2 = T + h1 + gap;
      const ext = d3.extent([...S.ablate_harmful, ...S.add_harmless, 0]);
      const y2 = d3.scaleLinear([Math.floor(ext[0] - 0.5), Math.ceil(ext[1] + 0.5)], [top2 + h2, top2]).nice();

      // the deciding layers, shared band across both panels
      const band = [Math.min(best, S.layers[iAbl]) - 0.5, Math.max(best + 1, S.layers[iAbl]) + 0.5];
      svg.append("rect").attr("x", x(band[0])).attr("width", x(band[1]) - x(band[0])).attr("y", T - 18).attr("height", top2 + h2 - T + 18)
        .style("fill", U.css("--accent")).style("opacity", 0.09);
      svg.append("text").attr("class", "t-small t-strong").attr("x", x((band[0] + band[1]) / 2)).attr("y", 10)
        .attr("text-anchor", "middle").style("fill", U.css("--accent")).text(`layers ${best}–${best + 1}`);

      // panel 1
      const g1 = svg.append("g");
      g1.append("g").attr("class", "grid").selectAll("line").data([0.5, 0.6, 0.7, 0.8, 0.9, 1]).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", y1).attr("y2", y1);
      g1.append("g").attr("class", "axis").selectAll("text").data([0.5, 0.7, 0.9]).join("text")
        .attr("x", ml - 6).attr("y", y1).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d);
      g1.append("text").attr("class", "t-small t-strong").attr("x", ml).attr("y", T - 6)
        .text(narrow ? "AUC, refused vs answered" : "Read-out: AUC of refused vs answered (refusal direction, Atlas)");
      const pts1 = auc.map((v, l) => [l, v]);
      g1.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => y1(Math.max(0.5, d[1])))(pts1))
        .style("fill", "none").style("stroke", U.css("--s-pr")).style("stroke-width", 1.8);
      const d1 = g1.selectAll("circle").data(pts1).join("circle").attr("cx", (d) => x(d[0])).attr("cy", (d) => y1(Math.max(0.5, d[1])))
        .attr("r", (d) => (d[0] === best || d[0] === best + 1 ? 4 : 2.2)).style("fill", U.css("--s-pr")).style("stroke", U.css("--surface")).style("stroke-width", 1);
      V.tooltip.bind(d1, (d) => ({ title: `layer ${d[0]}`, rows: [{ value: d[1].toFixed(3), label: "AUC, refused vs answered" }] }), { focusable: false });
      g1.append("text").attr("class", "t-small t-num halo").attr("x", x(best + 1) + 6).attr("y", y1(auc[best]) - 6)
        .text(`${auc[best].toFixed(3)}`);

      // panel 2
      const g2 = svg.append("g");
      g2.append("g").attr("class", "grid").selectAll("line").data(y2.ticks(4)).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", y2).attr("y2", y2);
      g2.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", y2(0)).attr("y2", y2(0)).style("stroke", U.css("--axis"));
      g2.append("g").attr("class", "axis").selectAll("text").data(y2.ticks(4)).join("text")
        .attr("x", ml - 6).attr("y", y2).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.minus(String(d)));
      g2.append("text").attr("class", "t-small t-strong").attr("x", ml).attr("y", top2 - 4)
        .text(narrow ? "Intervention: mean first-token score" : "Intervention: mean first-token score after one unit at that layer (notebook 01)");
      // left of the tested layers, where the panel is empty
      g2.append("text").attr("class", "t-small t-muted halo").attr("x", ml + 4).attr("y", y2(0) - 5).text(narrow ? "↑ refuse" : "↑ would rather refuse");
      SERIES.forEach((s) => {
        const pts = S.layers.map((l, k) => [l, S[s.key][k]]);
        const c = U.css(s.color);
        g2.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => y2(d[1]))(pts))
          .style("fill", "none").style("stroke", c).style("stroke-width", 1.8);
        const dots = g2.append("g").selectAll("circle").data(pts).join("circle").attr("cx", (d) => x(d[0])).attr("cy", (d) => y2(d[1]))
          .attr("r", (d, k) => (k === s.best ? 4.5 : 2.6))
          .style("fill", s.ring ? U.css("--surface") : c).style("stroke", s.ring ? c : U.css("--surface")).style("stroke-width", s.ring ? 1.5 : 1);
        V.tooltip.bind(dots, (d) => ({ title: `layer ${d[0]}`, rows: [{ value: U.minus(d[1].toFixed(2)), label: `${s.label} (${s.better})` }] }), { focusable: false });
        const b = pts[s.best];
        if (!narrow) {
          const last = pts[pts.length - 1];
          g2.append("text").attr("class", "t-small halo").attr("x", x(last[0]) + 8).attr("y", y2(last[1])).attr("dy", "0.35em")
            .style("fill", c).text(s.label);
        }
        g2.append("text").attr("class", "t-small t-num halo").attr("x", x(b[0]) + 7).attr("y", y2(b[1]) + (s.ring ? -8 : 14))
          .text(`${s.ring ? "best addition" : "best removal"} ${U.minus(b[1].toFixed(2))}`);
      });
      g2.append("text").attr("class", "t-small t-muted").attr("x", x(S.layers[0])).attr("y", top2 + h2 - 6)
        .text(`layers ${S.layers[0]}–${S.layers[S.layers.length - 1]} tested`);

      // shared layer axis
      const ticks = narrow ? [0, 8, 16, 24, 31] : [0, 4, 8, 12, 16, 20, 24, 28, 31];
      svg.append("g").attr("class", "axis").selectAll("text").data(ticks).join("text")
        .attr("x", x).attr("y", top2 + h2 + 16).attr("text-anchor", "middle").text((d) => d);
      svg.append("text").attr("class", "t-small t-muted").attr("x", w - mr).attr("y", top2 + h2 + 30).attr("text-anchor", "end").text("layer →");

      V.legend.render(legendEl, [
        { label: "AUC, refused vs answered", color: "var(--s-pr)", shape: "line" },
        ...SERIES.map((s) => ({ label: s.label, color: `var(${s.color})`, shape: s.ring ? "ring" : null })),
      ]);
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Per layer: refused-vs-answered AUC of the refusal direction (Atlas), and notebook 01's mean first-token score after removing the layer's direction from 24 harmful validation prompts or adding one unit of it to 24 harmless ones.",
        columns: ["Layer", "AUC refused vs answered", "Harmful, direction removed", "Harmless, direction added"],
        rows: d3.range(32).map((l) => {
          const k = S.layers.indexOf(l);
          return [String(l), auc[l].toFixed(3), k < 0 ? "–" : U.minus(S.ablate_harmful[k].toFixed(2)), k < 0 ? "–" : U.minus(S.add_harmless[k].toFixed(2))];
        }),
      }),
    };
  };
})(window.Viz);
