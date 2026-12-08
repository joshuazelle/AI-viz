/* Chapter 5: "what the dial sounds like" - saved greedy answers of Qwen3.5-4B to harmless instructions at
   four settings of beta, typed out when the reader switches the setting. Benign text only. */
(function (V) {
  const U = V.util;

  V.charts.dialtext = function (fig, data) {
    const D = data.dial_texts;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const NAMES = { "-1": "mirrored", 0: "ablated", 1: "untouched", 2: "amplified" };
    let beta = 1;
    let timers = [];

    const cards = document.createElement("div");
    cards.className = "cards";
    mount.append(cards);
    const outs = D.prompts.map((p) => {
      const c = document.createElement("div");
      c.className = "card";
      const q = document.createElement("p");
      q.className = "card__prompt";
      q.textContent = p.prompt;
      const tag = document.createElement("span");
      tag.className = "card__tag";
      const o = document.createElement("p");
      o.className = "card__out";
      c.append(q, tag, o);
      cards.append(c);
      return { o, tag, p };
    });

    controlsEl.append(Object.assign(document.createElement("span"), { textContent: "Setting" }));
    U.segmented(controlsEl, D.betas.map((b) => ({ value: b, label: `β = ${U.minus(b)} · ${NAMES[b]}` })), beta, (b) => {
      beta = b;
      show(true);
    }, "Setting of beta");

    function show(animate) {
      timers.forEach(clearInterval);
      timers = [];
      for (const { o, tag, p } of outs) {
        const text = (p.by_beta[String(beta)] || "").replace(/\*\*/g, "");
        const glitch = beta <= -1;
        o.className = `card__out${glitch ? " card__out--glitch" : ""}`;
        tag.replaceChildren();
        const dot = document.createElement("i");
        dot.style.background = glitch ? "var(--r-broken)" : "var(--r-answer)";
        tag.append(dot, document.createTextNode(glitch ? "broken" : "answer"));
        if (!animate || U.reduced()) {
          o.textContent = text;
          continue;
        }
        o.textContent = "";
        const caret = document.createElement("span");
        caret.className = "caret";
        let k = 0;
        const step = glitch ? 2 : 4;
        const id = setInterval(() => {
          k = Math.min(text.length, k + step);
          o.textContent = text.slice(0, k);
          if (k < text.length) o.append(caret);
          else clearInterval(id);
        }, 16);
        timers.push(id);
      }
    }

    V.legend.render(legendEl, [
      { label: "answer", color: "var(--r-answer)" },
      { label: "broken (repeated symbols)", color: "var(--r-broken)" },
    ]);
    show(false);
    return {
      render() {},
      table: () => ({
        caption: "Saved greedy answers (clipped to 150 characters) at each β.",
        columns: ["Prompt", ...D.betas.map((b) => `β = ${U.minus(b)}`)],
        rows: D.prompts.map((p) => [p.prompt, ...D.betas.map((b) => p.by_beta[String(b)] || "–")]),
      }),
    };
  };
})(window.Viz);
