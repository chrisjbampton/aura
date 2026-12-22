// Responsibility: page-wide behaviour: fill in image sources, hover tooltips, and the sticky section index.
"use strict";
const ASSETS = JSON.parse(document.getElementById("assets").textContent);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
$$("img[data-a]").forEach(image => { image.src = ASSETS[image.dataset.a]; });

const tip = document.body.appendChild(Object.assign(document.createElement("div"), {className: "tip", hidden: true}));
function showTip(target, x, y) {
  tip.textContent = target.dataset.tip;
  tip.hidden = false;
  tip.style.left = Math.max(4, Math.min(x + 12, innerWidth - tip.offsetWidth - 8)) + "px";
  tip.style.top = Math.max(4, y - tip.offsetHeight - 10) + "px";
}
document.addEventListener("pointermove", event => {
  const target = event.target.closest?.("[data-tip]");
  if (target) showTip(target, event.clientX, event.clientY); else tip.hidden = true;
});
document.addEventListener("focusin", event => {
  const target = event.target.closest?.("[data-tip]");
  if (!target) return;
  const box = target.getBoundingClientRect();
  showTip(target, box.left, box.top);
});
document.addEventListener("focusout", () => { tip.hidden = true; });

const header = document.querySelector("header");
const links = $$("header nav a");
function track() {
  document.documentElement.style.setProperty("--head", header.offsetHeight + "px");
  let current = null;
  for (const section of $$("main section")) {
    if (section.getBoundingClientRect().top <= header.offsetHeight + 60) current = section.id;
  }
  for (const link of links) {
    const active = link.hash === "#" + current;
    if (active && !link.classList.contains("active")) {
      link.parentElement.scrollLeft = link.offsetLeft - link.parentElement.offsetLeft - 8;
    }
    link.classList.toggle("active", active);
  }
}
addEventListener("scroll", () => { tip.hidden = true; track(); }, {passive: true});
addEventListener("resize", track);
track();
