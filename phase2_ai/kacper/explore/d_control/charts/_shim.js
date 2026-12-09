/* figkit pages have no #tooltip element, so the core tooltip module bound to null. Create the element here;
   build_figures.py appends the story's tooltip.js again right after this shim so Viz.tooltip binds to it. */
(function () {
  if (!document.getElementById("tooltip")) {
    const tip = document.createElement("div");
    tip.id = "tooltip";
    tip.className = "tooltip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.append(tip);
  }
})();
