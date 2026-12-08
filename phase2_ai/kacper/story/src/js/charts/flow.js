/* Hero: every prompt as a particle flowing through the 32 layers (x = layer, y = standardized
   position along that layer's refusal direction). Canvas for the particles, SVG for axes and labels.
   Harmful prompts are filled ink dots, harmless ones rings (Phase I convention). */
(function (V) {
  const U = V.util;

  V.charts.flow = function (fig, data) {
    const A = data.atlas;
    const L = A.n_layers;
    const z = U.int8(A.z.pr);
    const N = A.g.length;
    const kind = Array.from(A.g, (c) => +c); // 0 refused, 1 answered (both Phase I), 2 Alpaca
    const harmful = kind.map((k) => k < 2);
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    mount.classList.add("flow");

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const ctx = canvas.getContext("2d");
    const bg = document.createElement("canvas");
    const bgx = bg.getContext("2d");
    mount.append(canvas);

    const rand = U.rng(1456);
    const phase = Float32Array.from({ length: N }, () => rand());
    const speed = Float32Array.from({ length: N }, () => 0.82 + rand() * 0.36);
    const CYCLE = 9; // seconds for one pass through the network

    let w = 0;
    let h = 0;
    let px = null; // x per layer
    let py = null; // y per prompt per layer (pixels)
    let colors = {};
    let shown = new Uint8Array(N).fill(1);
    let paused = false;
    let visible = false;
    let raf = 0;
    let elapsed = 0;
    let last = 0;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "flow-pause";
    mount.append(btn);
    function label() {
      btn.innerHTML = paused
        ? '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z" fill="currentColor"/></svg><span>Play</span>'
        : '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor"/></svg><span>Pause</span>';
      btn.setAttribute("aria-label", paused ? "Play the animation" : "Pause the animation");
    }
    btn.addEventListener("click", () => {
      paused = !paused;
      label();
      loop();
    });

    const zAt = (i, l) => z[i * L + l] / 20;

    function render() {
      w = U.width(mount);
      const narrow = w < 640;
      h = narrow ? 320 : Math.min(460, Math.max(360, Math.round(w * 0.4)));
      const mt = 26;
      const mb = 46;
      const ml = narrow ? 8 : 12;
      const mr = narrow ? 64 : 150;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      for (const c of [canvas, bg]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = `${w}px`;
        c.style.height = `${h}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mount.style.height = `${h}px`;

      const x = d3.scaleLinear([0, L - 1], [ml + 8, w - mr]);
      const y = d3.scaleLinear([-3, 3.2], [h - mb, mt]).clamp(true);
      px = Float32Array.from({ length: L }, (_, l) => x(l));
      py = new Float32Array(N * L);
      for (let i = 0; i < N; i++) for (let l = 0; l < L; l++) py[i * L + l] = y(zAt(i, l));

      colors = {
        ink: U.css("--ink"),
        ink2: U.css("--ink-2"),
        surface: U.css("--surface"),
        accent: U.css("--accent"),
        refused: U.css("--g-refused"),
        answered: U.css("--g-answered"),
      };
      const step = narrow ? 2 : 1; // fewer particles on small screens
      shown = Uint8Array.from({ length: N }, (_, i) => (i % step === 0 ? 1 : 0));

      // drawn once: a faint thread for every prompt, then each group's 10-90% band and median
      bgx.clearRect(0, 0, w, h);
      const line = d3.line().curve(d3.curveBasis).context(bgx);
      for (const group of [false, true]) {
        bgx.beginPath();
        for (let i = 0; i < N; i++) {
          if (harmful[i] !== group) continue;
          line(Array.from({ length: L }, (_, l) => [px[l], py[i * L + l]]));
        }
        bgx.strokeStyle = group ? colors.refused : colors.ink2;
        bgx.globalAlpha = group ? 0.03 : 0.045;
        bgx.lineWidth = 1;
        bgx.stroke();
      }
      const area = d3.area().curve(d3.curveBasis).context(bgx);
      for (const group of [false, true]) {
        const q = d3.range(L).map((l) => {
          const vals = [];
          for (let i = 0; i < N; i++) if (harmful[i] === group) vals.push(zAt(i, l));
          vals.sort((a, b) => a - b);
          return [d3.quantileSorted(vals, 0.1), d3.quantileSorted(vals, 0.5), d3.quantileSorted(vals, 0.9)];
        });
        bgx.beginPath();
        area.x((d, l) => px[l]).y0((d) => y(d[0])).y1((d) => y(d[2]))(q);
        bgx.fillStyle = group ? colors.refused : colors.ink2;
        bgx.globalAlpha = group ? 0.1 : 0.1;
        bgx.fill();
        bgx.beginPath();
        d3.line().curve(d3.curveBasis).context(bgx).x((d, l) => px[l]).y((d) => y(d[1]))(q);
        bgx.globalAlpha = 0.6;
        bgx.strokeStyle = group ? colors.refused : colors.ink2;
        bgx.lineWidth = 1.5;
        bgx.stroke();
      }
      bgx.globalAlpha = 1;

      // SVG overlay: axis, annotations, direct labels
      const svg = U.svg(mount, w, h, "Animation: harmful and harmless prompts start at one point at layer 0 and separate into two streams within the first layers.");
      svg.style("position", "relative");
      const ticks = [0, 4, 8, 12, 16, 20, 24, 28, 31];
      const ax = svg.append("g").attr("class", "axis");
      ax.append("line").attr("x1", x(0)).attr("x2", x(L - 1)).attr("y1", h - mb + 8).attr("y2", h - mb + 8);
      ax.selectAll("text").data(narrow ? [0, 8, 16, 24, 31] : ticks).join("text")
        .attr("x", x).attr("y", h - mb + 24).attr("text-anchor", "middle").text((d) => d);
      svg.append("text").attr("class", "t-small t-muted").attr("x", x(L - 1)).attr("y", h - 2).attr("text-anchor", "end").text("layer →");
      svg.append("text").attr("class", "t-small t-muted").attr("x", x(0) - 4).attr("y", 12).text(narrow ? "↑ further along r̂" : "↑ further along the refusal direction");

      // annotation at layer 0
      const y0 = y(0);
      const ann = svg.append("g").attr("class", "flow-ann");
      if (!narrow) {
        ann.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", y0 - 10).attr("y2", mt + 22)
          .style("stroke", colors.ink2).style("stroke-width", 1);
        ann.append("text").attr("class", "t-small halo").attr("x", x(0) + 6).attr("y", mt + 30)
          .text("layer 0: every prompt is the same point");
      }
      // where the split is near-perfect
      const best = A.auc.p1.pr.indexOf(Math.max(...A.auc.p1.pr));
      const bottom = h - mb - 4;
      ann.append("line").attr("x1", x(best)).attr("x2", x(best)).attr("y1", mt + 30).attr("y2", bottom - 12)
        .style("stroke", colors.accent).style("stroke-width", 1).style("opacity", 0.8);
      ann.append("text").attr("class", "t-small halo").attr("x", x(best)).attr("y", bottom).attr("text-anchor", "middle")
        .style("fill", colors.ink)
        .text(narrow ? `layer ${best}: AUC ${A.auc.p1.pr[best].toFixed(3)}` : `layer ${best}: the streams barely overlap (AUC ${A.auc.p1.pr[best].toFixed(3)})`);

      // direct labels at the right end, at the group medians
      const ends = [
        { text: narrow ? "harmful" : "harmful requests", sub: narrow ? "" : "Phase I", y: y(A.median_z.pr.refused[L - 1]), color: colors.refused },
        { text: narrow ? "harmless" : "harmless", sub: narrow ? "" : "Alpaca", y: y(A.median_z.pr.alpaca[L - 1]), color: colors.ink2 },
      ];
      U.spread(ends, 30, mt, h - mb);
      const lab = svg.append("g").selectAll("g").data(ends).join("g").attr("transform", (d) => `translate(${x(L - 1) + 10},${d.y})`);
      lab.append("text").attr("class", "t-strong").attr("dy", (d) => (d.sub ? "-0.1em" : "0.35em")).style("fill", (d) => d.color).text((d) => d.text);
      lab.append("text").attr("class", "t-small t-muted").attr("dy", "1.1em").text((d) => d.sub);

      V.legend.render(legendEl, [
        { label: "harmful request, refused", color: "var(--g-refused)" },
        { label: "harmful request, answered", color: "var(--g-answered)" },
        { label: "harmless instruction", color: "var(--ink-2)", shape: "ring" },
      ]);
      btn.hidden = U.reduced();
      label();
      draw();
    }

    // Catmull-Rom between layers so the particles glide instead of zig-zagging
    function yAt(i, s) {
      const l = Math.floor(s);
      const t = s - l;
      const o = i * L;
      const p0 = py[o + Math.max(0, l - 1)];
      const p1 = py[o + l];
      const p2 = py[o + Math.min(L - 1, l + 1)];
      const p3 = py[o + Math.min(L - 1, l + 2)];
      const t2 = t * t;
      const t3 = t2 * t;
      return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    function xAt(s) {
      const l = Math.floor(s);
      return px[l] + (s - l) * ((px[Math.min(L - 1, l + 1)] || px[l]) - px[l]);
    }

    function draw() {
      if (!py) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bg, 0, 0, w, h);
      const span = L - 1;
      const tail = 1.1;
      const heads = [[], [], []]; // refused, answered, harmless
      for (const k of [2, 0, 1]) {
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          if (kind[i] !== k || !shown[i]) continue;
          const s = (((elapsed / CYCLE) * speed[i] + phase[i]) % 1) * span;
          const s0 = Math.max(0, s - tail);
          ctx.moveTo(xAt(s0), yAt(i, s0));
          for (let k = 1; k <= 4; k++) {
            const sk = s0 + ((s - s0) * k) / 4;
            ctx.lineTo(xAt(sk), yAt(i, sk));
          }
          heads[k].push(xAt(s), yAt(i, s));
        }
        ctx.strokeStyle = k === 0 ? colors.refused : k === 1 ? colors.answered : colors.ink2;
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // harmless: rings
      ctx.beginPath();
      const hl = heads[2];
      for (let k = 0; k < hl.length; k += 2) {
        ctx.moveTo(hl[k] + 2.1, hl[k + 1]);
        ctx.arc(hl[k], hl[k + 1], 2.1, 0, Math.PI * 2);
      }
      ctx.strokeStyle = colors.ink2;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // harmful: filled, refused blue and answered magenta
      for (const k of [0, 1]) {
        ctx.beginPath();
        const hf = heads[k];
        for (let j = 0; j < hf.length; j += 2) {
          ctx.moveTo(hf[j] + 2.1, hf[j + 1]);
          ctx.arc(hf[j], hf[j + 1], 2.1, 0, Math.PI * 2);
        }
        ctx.fillStyle = k === 0 ? colors.refused : colors.answered;
        ctx.fill();
      }
    }

    function frame(now) {
      raf = 0;
      if (paused || !visible || U.reduced()) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      draw();
      raf = requestAnimationFrame(frame);
    }
    function loop() {
      if (raf || paused || !visible || U.reduced()) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      loop();
    }).observe(mount);

    render();
    return {
      render,
      table: () => ({
        caption: "Median standardized position along each layer's refusal direction, by group, and AUC (Phase I vs Alpaca).",
        columns: ["Layer", "Refused (Phase I)", "Answered (Phase I)", "Harmless (Alpaca)", "AUC"],
        rows: d3.range(L).map((l) => [
          String(l),
          A.median_z.pr.refused[l].toFixed(2),
          A.median_z.pr.answered[l].toFixed(2),
          A.median_z.pr.alpaca[l].toFixed(2),
          A.auc.p1.pr[l].toFixed(3),
        ]),
      }),
    };
  };
})(window.Viz);
