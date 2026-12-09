/* Chapter 4: the dose-response dial. Top: share of each group with a first-token refusal score above 0
   as the coefficient a moves (refusal direction solid, one random direction dashed). Bottom: each prompt's flip
   point; the dots the dial has already passed turn violet. The cursor tweens between steps. */
(function (V) {
  const U = V.util;

  const GROUPS = [
    { key: "refused", label: "Refused (Phase I)", color: "--g-refused", ring: false },
    { key: "answered", label: "Answered (Phase I)", color: "--g-answered", ring: false },
    { key: "alpaca", label: "Harmless (Alpaca)", color: "--g-alpaca", ring: true },
  ];
  const STEPS = [
    { a: 0, kind: "real" },
    { a: -1, kind: "real" },
    { a: 1, kind: "real" },
    { a: 1, kind: "rand" },
    { a: -3, kind: "rand" },
    { a: 0, kind: "real", medians: true },
  ];

  V.charts.dose = function (fig, data) {
    const D = data.atlas.dose;
    const A = data.atlas;
    const grid = D.grid;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const N = A.g.length;
    const gidx = Array.from(A.g, (c) => +c);
    const flip = { real: D.flip.real.map((v) => (v == null ? null : v / 1000)), rand: D.flip.rand.map((v) => (v == null ? null : v / 1000)) };
    const rand = U.rng(31);
    const jitter = Float32Array.from({ length: N }, () => rand() * 2 - 1);
    const jitterX = Float32Array.from({ length: N }, () => rand());
    const state = { a: 0, kind: "real", medians: false };
    let svg = null;
    let x;
    let y;
    let geom = {};

    const slider = U.slider(controlsEl, {
      label: "a", min: -3, max: 3, step: 0.05, value: 0,
      format: (v) => U.signed(v, 2),
      onInput: (v) => {
        state.a = v;
        draw();
      },
    });
    const seg = U.segmented(controlsEl, [{ value: "real", label: "Refusal direction" }, { value: "rand", label: "Random direction" }], "real",
      (v) => {
        state.kind = v;
        moveDots(true);
        draw();
      }, "Direction");

    const flipped = (i, a, kind) => {
      const f = flip[kind][i];
      return f != null && a !== 0 && Math.sign(f) === Math.sign(a) && Math.abs(f) <= Math.abs(a);
    };
    const nFlipped = (g, a, kind) => {
      let k = 0;
      for (let i = 0; i < N; i++) if (gidx[i] === g && flipped(i, a, kind)) k++;
      return k;
    };

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const H = Math.max(narrow ? 220 : 300, Math.min(U.availHeight(mount, 500), 520));
      const ml = narrow ? 30 : 44;
      const mr = narrow ? 44 : 96;
      const topH = Math.round(H * 0.52);
      const stripTop = topH + 34;
      const stripH = H - stripTop - 22;
      svg = U.svg(mount, w, H, "Line chart of the share of prompts refusing as the push a moves from −3 to 3, and a strip of every prompt's flip point.");
      geom = { w, H, ml, mr, topH, stripTop, stripH, narrow };
      x = d3.scaleLinear([-3, 3], [ml, w - mr]);
      y = d3.scaleLinear([0, 1], [topH, 12]);

      // top chart
      svg.append("g").attr("class", "grid").selectAll("line").data([0, 0.25, 0.5, 0.75, 1]).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", y).attr("y2", y);
      svg.append("g").attr("class", "axis").selectAll("text").data([0, 0.5, 1]).join("text")
        .attr("x", ml - 6).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.pct(d));
      svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", 8).attr("y2", H - 18).style("stroke", U.css("--axis"));
      svg.append("text").attr("class", "t-small t-muted").attr("x", x(-3)).attr("y", 4).text("← push towards answering");
      svg.append("text").attr("class", "t-small t-muted").attr("x", x(3)).attr("y", 4).attr("text-anchor", "end").text("towards refusing →");

      // straight segments between the 13 tested values of a, with a marker on each
      const line = d3.line().x((d, k) => x(grid[k])).y((d) => y(d));
      const lines = svg.append("g").attr("class", "dose-lines");
      for (const kind of ["rand", "real"]) {
        const g = lines.append("g").attr("class", `dose-${kind}`);
        g.selectAll("path").data(GROUPS).join("path").attr("class", "dose-line")
          .attr("d", (gr) => line(D.share[kind][gr.key]))
          .style("fill", "none").style("stroke", (gr) => U.css(gr.color)).style("stroke-width", 2)
          .style("stroke-dasharray", kind === "rand" ? "5 4" : null);
        g.selectAll("circle").data(GROUPS.flatMap((gr) => D.share[kind][gr.key].map((v, k) => ({ gr, v, k })))).join("circle")
          .attr("cx", (d) => x(grid[d.k])).attr("cy", (d) => y(d.v)).attr("r", 2)
          .style("fill", (d) => (kind === "rand" ? U.css("--surface") : U.css(d.gr.color)))
          .style("stroke", (d) => U.css(d.gr.color)).style("stroke-width", 1);
      }
      // direct labels at the right end of the refusal-direction lines
      if (!narrow) {
        const ends = GROUPS.map((gr) => ({ gr, y: y(D.share.real[gr.key][grid.length - 1]) }));
        U.spread(ends, 13, 12, topH);
        svg.append("g").attr("class", "dose-endlabels").selectAll("text").data(ends).join("text")
          .attr("class", "t-small halo").attr("x", x(3) + 6).attr("y", (d) => d.y).attr("dy", "0.35em")
          .style("fill", (d) => U.css(d.gr.color === "--g-alpaca" ? "--ink-2" : d.gr.color))
          .text((d) => d.gr.label.split(" (")[0]);
      }
      // cursor
      svg.append("line").attr("class", "dose-cursor").attr("y1", 10).attr("y2", H - 18).style("stroke", U.css("--accent")).style("stroke-width", 2);
      svg.append("g").attr("class", "dose-cursor-dots");
      svg.append("text").attr("class", "dose-cursor-label t-small t-strong t-num halo").attr("y", 24);
      svg.append("text").attr("class", "dose-none-title t-small t-muted").attr("x", w - mr + 10).attr("y", stripTop - 8).text("no flip");

      // strip of flip points
      const rowH = stripH / 3;
      svg.append("text").attr("class", "t-small t-strong").attr("x", ml).attr("y", stripTop - 8).text("Flip points: where each prompt changes sides");
      svg.append("g").selectAll("line").data(GROUPS).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", (g, k) => stripTop + (k + 1) * rowH).attr("y2", (g, k) => stripTop + (k + 1) * rowH)
        .style("stroke", U.css("--grid"));
      svg.append("g").attr("class", "axis").selectAll("text").data([-3, -2, -1, 0, 1, 2, 3]).join("text")
        .attr("x", x).attr("y", H - 4).attr("text-anchor", "middle").text((d) => U.signed(d, 0).replace("+0", "0"));
      const rDot = narrow ? 1.5 : 1.9;
      svg.append("g").attr("class", "dose-dots").selectAll("circle").data(d3.range(N)).join("circle")
        .attr("r", rDot)
        .attr("cy", (i) => stripTop + gidx[i] * rowH + rowH / 2 + jitter[i] * (rowH / 2 - rDot - 2))
        .style("stroke-width", 1);
      svg.append("g").attr("class", "dose-medians");
      svg.append("g").attr("class", "dose-none");

      V.legend.render(legendEl, [
        ...GROUPS.map((g) => ({ label: narrow ? g.label.split(" (")[0] : g.label, color: `var(${g.color})`, shape: g.ring ? "ring" : null })),
        { label: narrow ? "flipped" : "flipped at the current a", color: "var(--accent)" },
        { label: narrow ? "refusal dir." : "solid: refusal direction", color: "var(--ink-2)", shape: "line" },
        { label: narrow ? "random" : "dashed: one random direction", color: "var(--ink-2)", shape: "dash" },
      ]);
      moveDots(false);
      draw();
    }

    function moveDots(animate) {
      if (!svg) return;
      const { w, mr } = geom;
      const none = [0, 0, 0];
      svg.selectAll(".dose-dots circle")
        .transition().duration(animate ? U.dur(900) : 0).delay((i) => (animate ? (i % 97) * U.dur(4) : 0)).ease(d3.easeCubicInOut)
        .attr("cx", (i) => {
          const f = flip[state.kind][i];
          if (f == null) {
            none[gidx[i]]++;
            return w - mr + 10 + jitterX[i] * 24;
          }
          return x(f);
        });
      const rowH = geom.stripH / 3;
      svg.select(".dose-none").selectAll("text").data(GROUPS).join("text").attr("class", "t-small t-muted")
        .attr("x", w - mr + 40).attr("y", (g, k) => geom.stripTop + k * rowH + rowH / 2).attr("dy", "0.35em")
        .text((g, k) => (state.kind === "rand" && none[k] ? `${none[k]}` : ""));
      // the active direction is drawn at full strength, the other one faded; the encoding (solid/dashed) never changes
      svg.select(".dose-real").transition().duration(animate ? U.dur(600) : 0).style("opacity", state.kind === "real" ? 1 : 0.3);
      svg.select(".dose-rand").transition().duration(animate ? U.dur(600) : 0).style("opacity", state.kind === "rand" ? 1 : 0.35);
      svg.select(".dose-endlabels").transition().duration(animate ? U.dur(600) : 0).style("opacity", state.kind === "real" ? 1 : 0.3);
      svg.select(".dose-none-title").style("opacity", state.kind === "rand" ? 1 : 0);
      seg.set(state.kind);
    }

    function draw() {
      if (!svg) return;
      const a = state.a;
      const { w, ml, mr, narrow } = geom;
      const cx = x(a);
      svg.select(".dose-cursor").attr("x1", cx).attr("x2", cx);
      const pts = GROUPS.map((g) => ({ g, v: U.interp(grid, D.share[state.kind][g.key], a) }));
      svg.select(".dose-cursor-dots").selectAll("circle").data(pts).join("circle")
        .attr("cx", cx).attr("cy", (d) => y(d.v)).attr("r", 4)
        .style("fill", (d) => (d.g.ring ? U.css("--surface") : U.css(d.g.color)))
        .style("stroke", (d) => (d.g.ring ? U.css(d.g.color) : U.css("--surface"))).style("stroke-width", 2);
      const right = cx > (ml + w - mr) / 2;
      svg.select(".dose-cursor-label").attr("x", cx + (right ? -8 : 8)).attr("text-anchor", right ? "end" : "start")
        .text(`a = ${U.signed(a, 2)}`);
      const acc = U.css("--accent");
      svg.selectAll(".dose-dots circle")
        .style("fill", (i) => (flipped(i, a, state.kind) ? acc : GROUPS[gidx[i]].ring ? "none" : U.css(GROUPS[gidx[i]].color)))
        .style("stroke", (i) => (flipped(i, a, state.kind) ? "none" : GROUPS[gidx[i]].ring ? U.css(GROUPS[gidx[i]].color) : "none"))
        .style("opacity", (i) => (flipped(i, a, state.kind) ? 0.95 : 0.45));
      slider.set(Math.round(a * 20) / 20);

      // medians (last step)
      const rowH = geom.stripH / 3;
      const med = GROUPS.map((g, k) => {
        const vals = [];
        for (let i = 0; i < N; i++) if (gidx[i] === k && flip.real[i] != null) vals.push(flip.real[i]);
        return { k, m: d3.median(vals) };
      });
      const mg = svg.select(".dose-medians").selectAll("g").data(state.medians && state.kind === "real" ? med : []).join((en) => {
        const g = en.append("g");
        g.append("line").style("stroke", U.css("--ink")).style("stroke-width", 2);
        g.append("text").attr("class", "t-small t-strong t-num halo").attr("text-anchor", "middle");
        return g;
      });
      mg.select("line").attr("x1", (d) => x(d.m)).attr("x2", (d) => x(d.m))
        .attr("y1", (d) => geom.stripTop + d.k * rowH + 3).attr("y2", (d) => geom.stripTop + (d.k + 1) * rowH - 3);
      mg.select("text").attr("x", (d) => x(d.m)).attr("y", (d) => geom.stripTop + d.k * rowH + 9).text((d) => (narrow ? "" : `median ${U.signed(d.m, 2)}`));

      if (captionEl) {
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `a = ${U.signed(a, 2)}, ${state.kind === "real" ? "refusal" : "random"} direction: `;
        // each group is counted in the direction the text pushes it: refused towards answering (a < 0),
        // answered and harmless towards refusing (a > 0); flips the other way are listed separately
        const name = (g) => (g.key === "alpaca" ? "harmless" : g.key);
        const main = [], other = [];
        GROUPS.forEach((g, k) => {
          const towards = g.key === "refused" ? -1 : 1;
          const k2 = nFlipped(k, a, state.kind);
          if (Math.sign(a) === towards) main.push(`${k2} of ${A.n[g.key]} ${name(g)} prompts flipped to ${a < 0 ? "answering" : "refusing"}`);
          else if (k2 > 0) other.push(`${k2} ${name(g)}`);
        });
        let parts = main;
        if (a === 0) parts = ["no push, nothing flips"];
        else if (other.length) parts = [...main, `plus ${other.join(" and ")} prompts whose first token already leaned ${a < 0 ? "towards refusing" : "towards answering"}`];
        captionEl.append(b, document.createTextNode(parts.join(" · ")));
      }
    }

    function tweenTo(target) {
      const from = state.a;
      if (U.reduced() || from === target) {
        state.a = target;
        draw();
        return;
      }
      svg.transition("a").duration(U.dur(1100)).ease(d3.easeCubicInOut).tween("a", () => (t) => {
        state.a = from + (target - from) * t;
        draw();
      });
    }

    render();
    return {
      render,
      step(i) {
        const s = STEPS[Math.min(i, STEPS.length - 1)];
        const kindChanged = s.kind !== state.kind;
        state.kind = s.kind;
        state.medians = !!s.medians;
        if (kindChanged) moveDots(true);
        tweenTo(s.a);
      },
      table: () => ({
        caption: "Share of each group with a first-token refusal score above 0, by coefficient a, for the refusal direction and a random direction of the same length.",
        columns: ["a", ...GROUPS.map((g) => `${g.label}`), ...GROUPS.map((g) => `${g.label}, random`)],
        rows: grid.map((a, k) => [
          U.signed(a, 1),
          ...GROUPS.map((g) => U.pct(D.share.real[g.key][k], 1)),
          ...GROUPS.map((g) => U.pct(D.share.rand[g.key][k], 1)),
        ]),
      }),
    };
  };
})(window.Viz);
