// Responsibility: behaviour of the data views: option detail expanders, sortable tables and diagram highlighting.
function toggleOption(card, open) {
  const section = card.closest("section");
  for (const other of $$(".card", section)) {
    const wanted = other === card && open;
    other.classList.toggle("open", wanted);
    other.querySelector(".more").setAttribute("aria-expanded", wanted);
    document.getElementById(other.dataset.detail).hidden = !wanted;
  }
}
document.addEventListener("click", event => {
  const card = event.target.closest(".card");
  if (card && !event.target.closest("a, img.zoomable")) {
    const open = !card.classList.contains("open");
    toggleOption(card, open);
    if (open) document.getElementById(card.dataset.detail).scrollIntoView({block: "nearest"});
  }
  const link = event.target.closest("a.choice");
  const target = link && document.querySelector(link.hash);
  if (target?.classList.contains("card")) toggleOption(target, true);
});

document.addEventListener("click", event => {
  const button = event.target.closest("button.sort");
  if (!button) return;
  const head = button.parentElement;
  const table = head.closest("table");
  const column = head.cellIndex;
  const direction = head.getAttribute("aria-sort") === "ascending" ? -1 : 1;
  for (const other of head.parentElement.cells) other.setAttribute("aria-sort", "none");
  head.setAttribute("aria-sort", direction === 1 ? "ascending" : "descending");
  const text = row => row.cells[column].textContent.trim();
  const rows = [...table.tBodies[0].rows].sort((a, b) =>
    direction * text(a).localeCompare(text(b), undefined, {numeric: true, sensitivity: "base"}));
  table.tBodies[0].append(...rows);
});

for (const diagram of $$("svg.diagram")) {
  let held = null;
  const light = id => {
    diagram.classList.toggle("lit", id !== null);
    const near = new Set([id]);
    for (const part of $$(".edge, .edge-label", diagram)) {
      const on = id !== null && (part.dataset.from === id || part.dataset.to === id);
      part.classList.toggle("on", on);
      if (on) near.add(part.dataset.from).add(part.dataset.to);
    }
    for (const node of $$(".node", diagram)) node.classList.toggle("on", near.has(node.dataset.id));
  };
  for (const node of $$(".node", diagram)) {
    node.addEventListener("pointerenter", () => light(node.dataset.id));
    node.addEventListener("pointerleave", () => light(held));
    node.addEventListener("focus", () => light(node.dataset.id));
    node.addEventListener("blur", () => light(held));
    node.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); node.dispatchEvent(new MouseEvent("click", {bubbles: true})); }
    });
  }
  diagram.addEventListener("click", event => {
    const node = event.target.closest(".node");
    held = node && held !== node.dataset.id ? node.dataset.id : null;
    light(held);
  });
}
