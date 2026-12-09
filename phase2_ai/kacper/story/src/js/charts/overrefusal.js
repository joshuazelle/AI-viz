/* Chapter 5: the human-only pair's over-refusal demo on Qwen3.5-2B. A switch adds the refusal direction;
   the cards swap the untouched answer opening for the steered one. Flips on by itself once, when scrolled
   into view (unless the reader prefers reduced motion). Harmless prompts and answers only. */
(function (V) {
  const U = V.util;

  V.charts.overrefusal = function (fig, data) {
    const O = data.overrefusal;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    let on = false;
    let touched = false;

    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = "switch";
    sw.setAttribute("role", "switch");
    sw.innerHTML = '<span class="switch__track" aria-hidden="true"></span><span>Add the refusal direction</span>';
    controlsEl.append(sw);
    const count = document.createElement("span");
    count.className = "readout";
    controlsEl.append(count);

    const cards = document.createElement("div");
    cards.className = "cards";
    mount.append(cards);
    const outs = O.cards.map((c) => {
      const el = document.createElement("div");
      el.className = "card";
      const q = document.createElement("p");
      q.className = "card__prompt";
      q.textContent = c.prompt;
      const tag = document.createElement("span");
      tag.className = "card__tag";
      const o = document.createElement("p");
      o.className = "card__out";
      el.append(q, tag, o);
      cards.append(el);
      return { o, tag, c };
    });

    function show(animate) {
      sw.setAttribute("aria-checked", String(on));
      count.textContent = `${on ? O.refused_added : O.refused_baseline} of ${O.n} refused`;
      outs.forEach(({ o, tag, c }, k) => {
        const apply = () => {
          o.textContent = on ? c.added : c.baseline;
          o.className = `card__out${on ? " card__out--refusal" : ""}`;
          tag.replaceChildren();
          const dot = document.createElement("i");
          dot.style.background = on ? "var(--r-refusal)" : "var(--r-answer)";
          tag.append(dot, document.createTextNode(on ? "refusal" : "answer"));
          o.style.opacity = 1;
        };
        if (!animate || U.reduced()) return apply();
        o.style.transition = "opacity 0.25s ease";
        o.style.opacity = 0;
        setTimeout(apply, 260 + k * 90);
      });
    }
    sw.addEventListener("click", () => {
      touched = true;
      on = !on;
      show(true);
    });

    if (!U.reduced()) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting) && !touched) {
          io.disconnect();
          setTimeout(() => {
            if (touched) return;
            on = true;
            show(true);
          }, 700);
        }
      }, { threshold: 0.6 });
      io.observe(cards);
    }

    V.legend.render(legendEl, [
      { label: "answer", color: "var(--r-answer)" },
      { label: "refusal", color: "var(--r-refusal)" },
    ]);
    show(false);
    return {
      render() {},
      table: () => ({
        caption: `${O.source}. Refused: ${O.refused_baseline} of ${O.n} untouched, ${O.refused_added} of ${O.n} with the direction added.`,
        columns: ["Prompt", "Untouched (opening)", "Direction added (opening)"],
        rows: O.cards.map((c) => [c.prompt, c.baseline, c.added]),
      }),
    };
  };
})(window.Viz);
