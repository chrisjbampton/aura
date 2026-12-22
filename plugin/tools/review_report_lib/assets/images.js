// Responsibility: image viewing: zoom and backdrop controls, tag filter, before/after slider, frame playback
// and the lightbox.
function press(button) {
  for (const other of button.parentElement.querySelectorAll("button")) other.setAttribute("aria-pressed", other === button);
}
function applyZoom(section, zoom) {
  for (const image of $$("img.zoom", section)) {
    const scale = Number(image.dataset.base) * zoom;
    image.width = Math.max(1, Math.round(image.dataset.w * scale));
    image.height = Math.max(1, Math.round(image.dataset.h * scale));
  }
}
for (const section of $$("section.type-grid")) applyZoom(section, 2);
for (const section of $$("section.type-compare, section.type-gallery, section.type-grid")) {
  const first = section.querySelector("[data-bg][aria-pressed=true]");
  if (first) section.classList.replace("bg-dark", "bg-" + first.dataset.bg);
}

document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const section = button.closest("section");
  const data = button.dataset;
  if (data.zoom) { press(button); applyZoom(section, Number(data.zoom)); }
  else if (data.bg) {
    press(button);
    section.classList.remove("bg-dark", "bg-light", "bg-checker");
    section.classList.add("bg-" + data.bg);
  } else if (data.filter !== undefined) {
    press(button);
    for (const figure of $$(".gallery figure", section)) {
      figure.hidden = data.filter !== "" && !figure.dataset.tags.includes("|" + data.filter + "|");
    }
  } else if (data.view) {
    press(button);
    for (const node of $$(".slider", section)) node.hidden = data.view !== "slider";
    for (const node of $$(".side", section)) node.hidden = data.view !== "side";
  } else if (button.classList.contains("play")) togglePlay(button);
});

document.addEventListener("input", event => {
  if (event.target.type === "range") event.target.closest(".overlay").style.setProperty("--p", event.target.value);
});

const players = new Map();
function togglePlay(button) {
  const cell = button.closest("td");
  const view = cell.querySelector("img.frame-view");
  const frames = button.dataset.frames.split(",");
  const stop = () => {
    clearInterval(players.get(button));
    players.delete(button);
    button.textContent = "Play";
    button.setAttribute("aria-pressed", "false");
  };
  if (players.has(button)) return stop();
  let index = 0;
  const start = () => {
    clearInterval(players.get(button));
    const fps = Math.min(60, Math.max(1, Number(cell.querySelector(".fps").value) || 6));
    players.set(button, setInterval(() => { index = (index + 1) % frames.length; view.src = ASSETS[frames[index]]; }, 1000 / fps));
  };
  button.textContent = "Stop";
  button.setAttribute("aria-pressed", "true");
  cell.querySelector(".fps").onchange = () => { if (players.has(button)) start(); };
  start();
}

const box = document.body.appendChild(document.createElement("dialog"));
box.className = "lightbox bg-dark";
box.setAttribute("aria-label", "Image viewer");
box.innerHTML = '<div class="lb-bar"><button type="button" data-step="-1">&#8592; Previous</button>' +
  '<button type="button" data-step="1">Next &#8594;</button><span class="lb-count"></span>' +
  '<span class="spacer"></span><button type="button" data-size="-1" aria-label="Smaller">&#8722;</button>' +
  '<span class="lb-scale"></span><button type="button" data-size="1" aria-label="Larger">+</button>' +
  '<button type="button" data-back>Backdrop</button><button type="button" data-close>Close (Esc)</button></div>' +
  '<div class="lb-stage stage"><img class="px" alt=""></div><div class="lb-caption"></div>';
const shown = box.querySelector("img");
let group = [], at = 0, scale = 1;

function size(value) {
  scale = value;
  shown.width = Math.max(1, Math.round(shown.dataset.w * scale));
  shown.height = Math.max(1, Math.round(shown.dataset.h * scale));
  box.querySelector(".lb-scale").textContent = (Math.round(scale * 100) / 100) + "x";
}
function show(index) {
  at = (index + group.length) % group.length;
  const source = group[at];
  shown.src = ASSETS[source.dataset.a];
  shown.alt = source.alt;
  shown.dataset.w = source.dataset.w;
  shown.dataset.h = source.dataset.h;
  const fit = Math.min((innerWidth - 60) / source.dataset.w, (innerHeight - 170) / source.dataset.h);
  size(fit >= 1 ? Math.min(32, Math.floor(fit)) : fit);
  box.querySelector(".lb-caption").textContent = source.dataset.caption + "  (" + source.dataset.w + "x" + source.dataset.h + ")";
  box.querySelector(".lb-count").textContent = (at + 1) + " / " + group.length;
}
function open(image) {
  group = $$('img.zoomable[data-group="' + image.dataset.group + '"]').filter(i => !i.closest("figure[hidden]"));
  const section = image.closest("section");
  const backdrop = ["light", "checker"].find(name => section.classList.contains("bg-" + name)) || "dark";
  box.className = "lightbox bg-" + backdrop;
  box.showModal();
  show(group.indexOf(image));
}
document.addEventListener("click", event => {
  if (event.target.matches("img.zoomable")) { event.stopPropagation(); open(event.target); }
}, true);
document.addEventListener("keydown", event => {
  if (box.open) {
    if (event.key === "ArrowLeft") { event.preventDefault(); show(at - 1); }
    if (event.key === "ArrowRight") { event.preventDefault(); show(at + 1); }
  } else if ((event.key === "Enter" || event.key === " ") && event.target.matches("img.zoomable")) {
    event.preventDefault();
    open(event.target);
  }
});
box.addEventListener("click", event => {
  const data = event.target.dataset;
  if (data.step) show(at + Number(data.step));
  else if (data.size) size(Number(data.size) > 0 ? Math.min(32, scale * 2) : Math.max(0.1, scale / 2));
  else if (data.back !== undefined) {
    const order = ["dark", "light", "checker"];
    const now = order.findIndex(name => box.classList.contains("bg-" + name));
    box.className = "lightbox bg-" + order[(now + 1) % 3];
  } else if (data.close !== undefined || event.target.matches(".lb-stage")) box.close();
});
