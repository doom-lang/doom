// What the documentation does beyond showing text. The pages read well without this file, and it loads the search, the filter
// and the ornaments only where and when they are used.

import { colour } from "./colour.js";
import { copies, wire } from "./copy.js";
import { touch } from "./touch.js";
import { moved } from "./moved.js";

moved();

const $ = (selector) => document.querySelector(selector);
const all = (selector) => document.querySelectorAll(selector);

/** Says something to a screen reader. */
const told = document.body.appendChild(Object.assign(document.createElement("p"), { className: "hide" }));
told.setAttribute("role", "status");

/** Colours a program, and gives it a copy button. Lines that are marked keep their mark. */
function dress(pre) {
  const code = pre.querySelector("code");
  const text = code.textContent;
  const marks = [...code.querySelectorAll(".was, .now")].map((line) => [line.className, line.textContent]);
  colour(code);
  if (marks.length) {
    const lines = code.innerHTML.split("\n");
    const plain = text.split("\n");
    let from = 0;
    for (const [look, line] of marks) {
      const at = plain.indexOf(line, from);
      lines[at] = `<span class="${look}">${lines[at]}</span>`;
      from = at + 1;
    }
    code.innerHTML = lines.join("\n");
  }
  if (pre.parentElement.classList.contains("code")) {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "copy", textContent: "Copy" });
    copies(button, () => text);
    pre.after(button);
  }
  // Only what scrolls needs a stop of the keyboard.
  if (pre.scrollWidth <= pre.clientWidth && pre.scrollHeight <= pre.clientHeight) pre.removeAttribute("tabindex");
}

/** A long page has a hundred programs, so each one is dressed when it comes near. */
function programs() {
  const waiting = new Set(all("pre:has(> code)"));
  const near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) once(target);
  }, { rootMargin: "600px" });
  const once = (pre) => {
    near.unobserve(pre);
    if (waiting.delete(pre)) dress(pre);
  };
  for (const pre of waiting) near.observe(pre);
}

/** A heading is a link to itself. A click also copies the address. */
function anchors() {
  document.addEventListener("click", async (event) => {
    const link = event.target.closest(".anchor");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    try {
      await navigator.clipboard.writeText(link.href);
    } catch {
      return;
    }
    link.classList.add("copied");
    told.textContent = "Link copied";
    setTimeout(() => {
      link.classList.remove("copied");
      told.textContent = "";
    }, 1600);
  });
}

/** Marks the heading that is being read in the list beside the text. */
function whereabouts() {
  const list = $(".here");
  if (!list) return;
  const links = [...list.querySelectorAll("a")];
  const heads = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  let shown = null;
  let frame = 0;
  const mark = () => {
    frame = 0;
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    // The headings are in order, so the place is found by halves.
    let low = 0, high = heads.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (heads[middle].getBoundingClientRect().top < 140) low = middle + 1;
      else high = middle;
    }
    const link = links[end ? links.length - 1 : low - 1] ?? null;
    if (link === shown) return;
    shown?.removeAttribute("aria-current");
    for (const item of list.querySelectorAll(".now")) item.classList.remove("now");
    shown = link;
    if (!link) return;
    link.setAttribute("aria-current", "location");
    for (let item = link.closest("li"); item; item = item.parentElement.closest("li")) item.classList.add("now");
    const top = link.offsetTop - list.offsetTop;
    if (list.scrollHeight > list.clientHeight && (top < list.scrollTop + 60 || top > list.scrollTop + list.clientHeight - 60)) list.scrollTop = top - list.clientHeight / 2;
  };
  addEventListener("scroll", () => (frame ||= requestAnimationFrame(mark)), { passive: true });
  mark();
}

/** The lists beside the text can be folded. Where there is room they are open, also for a screen reader. */
function unfold() {
  for (const [fold, width] of [[$(".contents .fold"), "52.01rem"], [$(".here .fold"), "72.01rem"]]) {
    if (!fold) continue;
    const wide = matchMedia(`(min-width: ${width})`);
    const fit = () => {
      fold.open = wide.matches;
      fold.firstElementChild.tabIndex = wide.matches ? -1 : 0;
    };
    wide.addEventListener("change", fit);
    fit();
  }
}

/** The search is a module of its own, and is fetched when somebody reaches for it. */
function seeking() {
  const load = () => import("./search.js");
  const field = $("[data-search]");
  const open = async () => (await load()).open();
  if (field) {
    // This page has the search in its text, so there is no dialog.
    const input = field.querySelector("input");
    const ready = load().then((search) => search.settle(field));
    ready.catch(() => {});
    $("#seek")?.addEventListener("click", () => input.focus());
  } else {
    $("#seek").addEventListener("click", open);
    for (const kind of ["pointerenter", "focus"]) $("#seek").addEventListener(kind, () => load().then((search) => search.fetched()), { once: true });
    if (new URLSearchParams(location.search).has("q")) open();
  }
  addEventListener("keydown", (event) => {
    const command = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k";
    const typing = event.target.closest("input, textarea, select, [contenteditable]");
    const slash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !typing;
    if (!command && !slash) return;
    event.preventDefault();
    if (field) field.querySelector("input").focus();
    else open();
  });
}

/** On the start page: a code leads to its explanation. */
$("#jump")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = new FormData(event.target).get("code").trim();
  const [, phase, number] = /^([bjr])(\d{1,3})$/i.exec(code) ?? [];
  location.href = phase ? `errors#${phase.toLowerCase()}${number.padStart(3, "0")}` : `errors?find=${encodeURIComponent(code)}`;
});

/** What is only there to be looked at comes last. */
function ornaments() {
  if ($("[data-runes]")) import("./runes.js").then((runes) => runes.inscribe());
  if ($(".tide")) import("./ascii.js").then(({ tide }) => all(".tide").forEach(tide));
}

if ($(".filter")) import("./filter.js").then((filter) => filter.start($(".filter")));
wire();
programs();
anchors();
unfold();
whereabouts();
seeking();
touch();
if (document.readyState === "complete") ornaments();
else addEventListener("load", ornaments);
