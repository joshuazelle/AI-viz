/* b_latent · The refusal direction read as words (logit lens of r_l through the tied unembedding, final-norm gain).
   Top: per layer, where four refusal words rank in the whole vocabulary (share of tokens the direction pushes up more,
   log scale, top = pushed most). Dots on top: layers where " illegal" is among the 10 most-pushed (filtered) words.
   Bottom: the 10 most-pushed words at the selected layer. Layer slider and play button walk through depth. */
(function (V) {
  const U = V.util;

  V.charts.vocab = function (fig, data) {
    const D = data.vocab;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const L = D.layers;
    const state = { li: L.indexOf(D.start), playing: false };
    let timer = null;
    let svg, geom, xl, yl;
    const lname = (l) => (l === D.final_layer ? "final layer" : `layer ${l}`);
    const show = (t) => t.replace(/^ /, "·");
    const fmtTop = (f) => `top ${f >= 0.01 ? U.pct(f) : f >= 0.001 ? U.pct(f, 1) : U.pct(f, 3)}`;
    const SER = [];

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "play";
    playBtn.textContent = "▶ Play";
    playBtn.addEventListener("click", () => (state.playing ? stop() : play()));
    controlsEl.append(playBtn);
    const slider = U.slider(controlsEl, {
      label: "Layer", min: 0, max: L.length - 1, step: 1, value: state.li,
      format: (v) => (L[v] === D.final_layer ? "final" : String(L[v])),
      onInput: (v) => { stop(); go(v); },
    });
    function play() {
      state.playing = true;
      playBtn.textContent = "❚❚ Pause";
      if (state.li >= L.length - 1) go(0);
      timer = d3.interval(() => (state.li >= L.length - 1 ? stop() : go(state.li + 1)), U.reduced() ? 400 : 900);
    }
    function stop() {
      state.playing = false;
      playBtn.textContent = "▶ Play";
      if (timer) timer.stop();
      timer = null;
    }
    function go(li) {
      state.li = li;
      slider.set(li);
      update(true);
    }

    function render() {
      stop();
      const SC = D.words.map((w) => ({ ...w, color: U.css(w.color) }));
      SER.splice(0, SER.length, ...SC);
      const w = U.width(mount);
      const narrow = w < 640;
      const topH = narrow ? 250 : 270;
      const rowH = narrow ? 17 : 19;
      const barsH = D.top * rowH + 34;
      const H = topH + 46 + barsH;
      svg = U.svg(mount, w, H, "Line chart of where four refusal words rank among all words the refusal direction pushes up, per layer, and a bar list of the ten words it pushes up most at one layer.");
      const ml = narrow ? 58 : 78;
      const mr = narrow ? 52 : 70;
      const y0 = 56;
      xl = d3.scaleLinear([L[0], L[L.length - 1]], [ml, w - mr]);
      yl = d3.scaleLog([0.5, 1e-5], [topH, y0]).clamp(true);
      geom = { w, H, narrow, topH, rowH, ml, mr };
      const t = svg.append("g");
      t.append("text").attr("class", "t-small t-strong").attr("x", 0).attr("y", 10)
        .text(narrow ? "Rank of refusal words among all words" : "How high refusal words rank among all words the dial pushes up (log scale)");
      // early layers: the word read-out of a direction is not meaningful yet
      t.append("rect").attr("x", xl(L[0])).attr("width", xl(9.5) - xl(L[0])).attr("y", y0).attr("height", topH - y0)
        .style("fill", U.css("--surface-2"));
      t.append("text").attr("class", "t-small t-muted halo").attr("x", (xl(L[0]) + xl(9.5)) / 2).attr("y", y0 + 14)
        .attr("text-anchor", "middle").text(narrow ? "not readable" : "early: not readable as words");
      const ticks = [0.5, 0.1, 0.01, 0.001, 0.0001, 0.00001];
      t.append("g").attr("class", "grid").selectAll("line").data(ticks).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", yl).attr("y2", yl);
      t.append("g").attr("class", "axis").selectAll("text").data(ticks).join("text")
        .attr("x", ml - 6).attr("y", yl).attr("dy", "0.35em").attr("text-anchor", "end")
        .text((d) => (d === 0.5 ? "middle" : fmtTop(d)));
      // chance line: a random direction puts a given word in the top 0.3 % about 1 time in 300
      t.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", yl(0.003)).attr("y2", yl(0.003))
        .style("stroke", U.css("--muted")).style("stroke-dasharray", "4 3");
      t.append("text").attr("class", "t-small t-muted halo").attr("x", ml + 4).attr("y", yl(0.003) + 13)
        .text(narrow ? "top 0.3 %: 1-in-300 by chance" : "top 0.3 %: a random direction gets a word here 1 time in 300");
      const xt = L.filter((l) => l % 4 === 0 || l === 1);
      t.append("g").attr("class", "axis").selectAll("text.x").data(xt).join("text")
        .attr("x", xl).attr("y", topH + 16).attr("text-anchor", "middle").text((d) => (d === D.final_layer ? "fin" : d));
      t.append("text").attr("class", "t-small t-muted").attr("x", w - mr).attr("y", topH + 30).attr("text-anchor", "end").text("layer →");
      // " illegal" in the top-10 list
      const ily = 30;
      t.append("text").attr("class", "t-small halo").attr("x", ml - 6).attr("y", ily).attr("dy", "0.35em").attr("text-anchor", "end")
        .style("fill", U.css("--ink-2")).text("“illegal”");
      t.append("g").selectAll("circle").data(D.per_layer.filter((q) => q.illegal_top)).join("circle")
        .attr("cx", (q) => xl(q.layer)).attr("cy", ily).attr("r", 4).style("fill", U.css("--ink-2"));
      const firstIl = D.per_layer.find((q) => q.illegal_top);
      if (firstIl && !narrow) t.append("text").attr("class", "t-small t-muted").attr("x", xl(firstIl.layer) - 8).attr("y", ily).attr("dy", "0.35em")
        .attr("text-anchor", "end").text("in the 10 most-pushed words →");
      // word lines
      SER.forEach((s) => {
        const vals = D.per_layer.map((q) => [xl(q.layer), yl(Math.max(1e-5, q.rank[s.token]))]);
        t.append("path").attr("d", d3.line()(vals)).style("fill", "none").style("stroke", s.color)
          .style("stroke-width", s.strong ? 2.6 : 1.8).style("stroke-dasharray", s.strong ? null : "5 3");
      });
      const ends = SER.map((s) => ({ s, y: yl(Math.max(1e-5, D.per_layer[D.per_layer.length - 1].rank[s.token])) }));
      U.spread(ends, 13, y0, topH);
      ends.forEach((e) => t.append("text").attr("class", "t-small t-strong halo").attr("x", w - mr + 6).attr("y", e.y).attr("dy", "0.35em")
        .style("fill", e.s.color).text(`“${e.s.label}”`));
      t.append("line").attr("class", "vc-cursor").attr("y1", y0).attr("y2", topH).style("stroke", U.css("--ink")).style("stroke-dasharray", "2 2");
      const hit = t.append("rect").attr("x", ml).attr("y", y0).attr("width", w - mr - ml).attr("height", topH - y0).style("fill", "transparent").style("cursor", "pointer");
      const near = (e) => L.indexOf(Math.max(L[0], Math.min(L[L.length - 1], Math.round(xl.invert(d3.pointer(e, svg.node())[0])))));
      hit.on("click", (e) => { stop(); go(near(e)); }).on("pointermove", (e) => {
        const q = D.per_layer[near(e)];
        V.tooltip.show(e, { title: lname(q.layer), rows: SER.map((s) => ({ value: fmtTop(Math.max(1e-5, q.rank[s.token])), label: `“${s.label}” (z = ${q.z[s.token].toFixed(1)})`, color: s.color })),
          note: "click to show this layer's top words" });
      }).on("pointerleave", () => V.tooltip.hide());

      // bar list
      const by = topH + 60;
      const colW = Math.min(440, w - 8);
      const cx = narrow ? 4 : Math.max(0, (w - colW) / 2);
      const b = svg.append("g").attr("class", "vc-bars");
      b.append("text").attr("class", "t-small t-strong vc-head").attr("x", cx).attr("y", by - 8);
      b.append("g").attr("class", "vc-col").attr("transform", `translate(${cx},${by})`);
      geom.colW = colW;
      V.legend.render(legendEl, SER.map((s) => ({ label: `“${s.label}”`, color: s.color, shape: s.strong ? "line" : "dash" })), "Refusal words");
      update(false);
    }

    function update(animate) {
      const q = D.per_layer[state.li];
      const list = q.promote.slice(0, D.top);
      const labW = geom.narrow ? 90 : 110;
      svg.select(".vc-head").text(`The 10 words the dial pushes up most · ${lname(q.layer)}`);
      const maxAbs = d3.max(list, (d) => Math.abs(d.score)) || 1;
      const x = d3.scaleLinear([0, maxAbs], [0, geom.colW - labW - 40]);
      const col = svg.select(".vc-col");
      const gsel = col.selectAll("g.vc-row").data(list, (d) => d.token).join(
        (en) => {
          const gg = en.append("g").attr("class", "vc-row").attr("transform", (d, i) => `translate(0,${i * geom.rowH})`).style("opacity", 0);
          gg.append("text").attr("class", "t-small t-num").attr("x", labW - 6).attr("y", geom.rowH / 2).attr("dy", "0.35em").attr("text-anchor", "end");
          gg.append("rect").attr("x", labW).attr("y", 2).attr("height", geom.rowH - 5).attr("rx", 2);
          return gg;
        },
        (up) => up,
        (ex) => ex.transition().duration(U.dur(animate ? 250 : 0)).style("opacity", 0).remove()
      );
      const tr = animate ? gsel.transition().duration(U.dur(450)) : gsel;
      tr.attr("transform", (d, i) => `translate(0,${i * geom.rowH})`).style("opacity", 1);
      gsel.select("text").text((d) => show(d.token)).style("fill", U.css("--ink"));
      (animate ? gsel.select("rect").transition().duration(U.dur(450)) : gsel.select("rect")).attr("width", (d) => x(Math.abs(d.score)))
        .style("fill", U.css("--cond-base"));
      svg.select(".vc-cursor").attr("x1", xl(q.layer)).attr("x2", xl(q.layer));
      if (captionEl) {
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `${lname(q.layer)}: `;
        captionEl.append(b, document.createTextNode(SER.map((s) => `“${s.label}” ${fmtTop(Math.max(1e-5, q.rank[s.token]))}`).join(", ") +
          ` of all words. ${q.illegal_top ? "“illegal” is among the 10 most-pushed words." : ""} · marks a leading space.`));
      }
    }
    render();
    return {
      render,
      table: () => ({
        caption: "Per layer: share of the vocabulary the refusal direction pushes up more than each refusal word (smaller = higher rank), and the five most-pushed words.",
        columns: ["Layer", ...SER.map((s) => `“${s.label}”`), "Top pushed words"],
        rows: D.per_layer.map((q) => [lname(q.layer), ...SER.map((s) => fmtTop(Math.max(1e-5, q.rank[s.token]))),
          q.promote.slice(0, 5).map((d) => show(d.token)).join(" ")]),
      }),
    };
  };
})(window.Viz);
