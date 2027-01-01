// The live compiler of the landing page, and what moves on it. The page also reads well without this file.

import { wire } from "./copy.js";
import { colour, doom as coloured } from "./colour.js";
import { touch } from "./touch.js";
import { moved } from "./moved.js";

moved();

const $ = (selector) => document.querySelector(selector);

/** Does something once, when an element comes into view, or so much earlier. */
function near(element, then, before = "400px") {
  if (!element) return;
  new IntersectionObserver(([entry], watcher) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    then(element);
  }, { rootMargin: before }).observe(element);
}

wire();

// Tabs, with the arrow keys as people expect them.
for (const list of document.querySelectorAll("[role=tablist]")) {
  const tabs = [...list.querySelectorAll("[role=tab]")];
  const choose = (tab) => {
    for (const other of tabs) {
      other.setAttribute("aria-selected", String(other === tab));
      other.tabIndex = other === tab ? 0 : -1;
      document.getElementById(other.getAttribute("aria-controls")).hidden = other !== tab;
    }
    list.dispatchEvent(new CustomEvent("chosen", { detail: tab }));
  };
  list.addEventListener("click", (event) => {
    const tab = event.target.closest("[role=tab]");
    if (tab) choose(tab);
  });
  list.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length];
    choose(next);
    next.focus();
  });
}

/** Three windows, one behind the other. A button or a window brings itself to the front. */
function deck(stage) {
  const windows = [...stage.querySelectorAll("picture")];
  const buttons = [...document.querySelectorAll("[data-window]")];
  const front = (chosen) => {
    windows.forEach((w, i) => (w.dataset.at = (i - chosen + windows.length) % windows.length));
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === chosen)));
  };
  buttons.forEach((button, i) => button.addEventListener("click", () => {
    front(i);
    // On a telephone the buttons are below the windows.
    stage.scrollIntoView({ block: "nearest" });
  }));
  windows.forEach((window, i) => window.addEventListener("click", () => front(i)));
}

/** Plays the hand-written bytecode, one instruction at a time. The page shows its last step without this. */
function machine(rig) {
  const steps = [...rig.querySelectorAll(".tape li")];
  const stack = rig.querySelector(".stack");
  const end = stack.innerHTML;
  const values = [['"q"', "trusted"], ['"SELECT * FROM users"', "untrusted"], ["[ ]", "trusted"]];
  // What is on the stack after each instruction, newest first.
  const after = [[0], [1], [2, 1]];
  let timer;
  function play() {
    clearTimeout(timer);
    let at = 0;
    rig.classList.add("running");
    rig.classList.remove("doomed");
    stack.replaceChildren();
    const tick = () => {
      steps.forEach((step, i) => step.classList.toggle("now", i === at));
      if (at < after.length) {
        stack.replaceChildren(
          ...after[at].map((v) => {
            const item = element("li", values[v][1] === "untrusted" ? "foreign" : "");
            item.append(element("code", "", values[v][0]), element("b", "", values[v][1]));
            return item;
          }),
        );
        at++;
        timer = setTimeout(tick, 900);
      } else {
        stack.innerHTML = end;
        rig.classList.remove("running");
        rig.classList.add("doomed");
      }
    };
    timer = setTimeout(tick, 250);
  }
  rig.querySelector("#replay").addEventListener("click", play);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  new IntersectionObserver(([entry], watcher) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    play();
  }, { threshold: 0.5 }).observe(rig);
}

/** Loads the compiler and returns a function from source to answer. */
async function compiler() {
  const module = await WebAssembly.compileStreaming(fetch("doom.wasm"));
  let doom = (await WebAssembly.instantiate(module)).exports;
  return (source) => {
    try {
      doom.begin();
      for (const byte of new TextEncoder().encode(source)) doom.put(byte);
      const answer = new Uint8Array(doom.check());
      for (let i = 0; i < answer.length; i++) answer[i] = doom.get(i);
      return JSON.parse(new TextDecoder().decode(answer));
    } catch (problem) {
      // A trap leaves the instance unusable, so the next program gets a new one.
      doom = new WebAssembly.Instance(module).exports;
      throw problem;
    }
  };
}

function element(name, className, text) {
  const made = document.createElement(name);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
}

async function tryIt() {
  const code = $("#code");
  const paint = $("#paint");
  const verdict = $("#verdict");
  const attempts = await (await fetch("attempts.json")).json();
  let check;
  let last = "";
  let changed = false;

  function show(answer) {
    const marks = answer.ok ? answer.hardened : answer.findings;
    const lines = new Set(marks.map((m) => m.line));
    const kind = answer.ok ? "mended" : "wrong";
    paint.innerHTML = coloured(code.value)
      .map((line, i) => `<span class="line${lines.has(i + 1) ? ` ${kind}` : ""}">${line || " "}</span>`)
      .join("");

    const result = answer.ok ? "Sealed" : "Refused";
    const word = element("p", `word ${answer.ok ? "sealed" : "refused"}${result === last || !last ? "" : " cut"}`, result);
    word.dataset.word = result;
    if (!answer.ok && (result !== last || changed)) {
      // The blade falls: the light behind the page flares up once.
      flash();
      strike();
      const count = $("#count");
      count.textContent = Number(count.textContent) + 1;
      for (const ring of document.querySelectorAll(".sigil .ring")) {
        ring.animate([{ rotate: "0deg" }, { rotate: `${ring.matches(".a, .c") ? 150 : -210}deg` }], { duration: 1100, easing: "cubic-bezier(.1,.8,.2,1)", composite: "add" });
      }
    }
    changed = false;
    last = result;
    const said = answer.ok ? (marks.length ? "Repaired for you:" : "Nothing to repair.") : "It never runs.";
    const list = element("ul");
    for (const mark of marks) {
      const item = element("li");
      const line = element("a", "", `Line ${mark.line}`);
      line.href = "#code";
      line.dataset.line = mark.line;
      item.append(line, " ");
      if (mark.code) {
        const rule = element("a", "rule", mark.code);
        rule.href = `docs/errors#${mark.code.toLowerCase()}`;
        item.append(rule, " ");
      }
      item.append(mark.message);
      list.append(item);
    }
    const parts = [word, element("p", "", said), list];
    if (answer.needs) {
      const needs = answer.needs.map((n) => (n.params.length ? `${n.name}(${n.params.map((p) => `"${p}"`).join(", ")})` : n.name));
      parts.push(element("p", "", `It may use: ${needs.join(", ") || "nothing outside itself"}.`));
    }
    verdict.replaceChildren(...parts);
  }

  function run() {
    const known = attempts.find((a) => a.source === code.value);
    try {
      if (check) show(check(code.value));
      else if (known) show(known.answer);
    } catch {
      verdict.replaceChildren(element("p", "", "The compiler stopped at this program. That is a bug: please report it with the code."));
    }
  }

  let waiting;
  code.addEventListener("input", () => {
    // The colours follow at once, and the verdict when the typing pauses.
    for (const button of document.querySelectorAll("[data-attempt]")) button.setAttribute("aria-pressed", "false");
    paint.textContent = code.value + "\n";
    clearTimeout(waiting);
    waiting = setTimeout(run, 120);
  });
  for (const button of document.querySelectorAll("[data-attempt]")) {
    button.addEventListener("click", () => {
      for (const other of document.querySelectorAll("[data-attempt]")) other.setAttribute("aria-pressed", String(other === button));
      code.value = attempts[button.dataset.attempt].source;
      changed = true;
      run();
      // The line that matters may be further down than the editor shows.
      const paper = code.parentElement;
      const marked = paint.querySelector(".wrong, .mended");
      paper.scrollTo(0, marked ? marked.offsetTop - paper.clientHeight / 2 : 0);
    });
  }
  verdict.addEventListener("click", (event) => {
    const link = event.target.closest("[data-line]");
    if (!link) return;
    event.preventDefault();
    const lines = code.value.split("\n");
    const start = lines.slice(0, link.dataset.line - 1).join("\n").length + (link.dataset.line > 1 ? 1 : 0);
    code.focus();
    code.setSelectionRange(start, start + lines[link.dataset.line - 1].length);
  });

  run();
  try {
    check = await compiler();
    run();
  } catch {
    code.readOnly = true;
    $("#where").textContent = "The compiler did not load, so this shows its stored answers.";
  }
}

// Each gets its colours shortly before it is seen, also in a tab that is closed at first.
for (const block of document.querySelectorAll("code.doom, #install, #shell, #power")) near(block, colour, "900px");

if ($("#rig")) machine($("#rig"));
deck($(".deck"));

// The light and the stone are drawn by the graphics card, and what they need is loaded when the page can already be read.
let strike = () => {};
let flash = () => {};
const idle = window.requestIdleCallback ?? ((then) => setTimeout(then, 200));
addEventListener("load", () => idle(async () => {
  const [light, blade] = await Promise.all([import("./light.js"), import("./blade.js")]);
  flash = light.flash;
  light.shine($("#light"));
  strike = await blade.raise($(".spell"));
}), { once: true });

// The first word is shown in letters, the others in dots.
let show;
$("#words").addEventListener("chosen", async ({ detail }) => {
  const scene = Number(document.getElementById(detail.getAttribute("aria-controls")).dataset.scene);
  $("#carved").hidden = scene >= 0;
  $("#relic").hidden = scene < 0;
  if (scene < 0) return;
  show ??= import("./relic.js").then(({ relic }) => relic($("#relic")));
  (await show)(scene);
});

// The great lines are lit word by word as they come up the page.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const lines = [...document.querySelectorAll(".oath p")].map((line) => {
    line.innerHTML = line.innerHTML.replace(/[^\s<>]+(?![^<]*>)/g, "<i>$&</i>");
    return [line, [...line.querySelectorAll("i")]];
  });
  const light = () => {
    for (const [line, words] of lines) {
      const box = line.getBoundingClientRect();
      if (box.top > innerHeight || box.bottom < 0) continue;
      const come = (innerHeight * 0.88 - box.top) / (innerHeight * 0.42);
      words.forEach((word, i) => word.style.setProperty("--lit", Math.min(1, Math.max(0.12, come * (words.length + 2) - i)).toFixed(2)));
    }
  };
  addEventListener("scroll", light, { passive: true });
  light();
}
near($("#flow"), async (figure) => (await import("./flow.js")).flow(figure));
near($("#carved"), async (sheet) => (await import("./ascii.js")).carve(sheet));
for (const field of document.querySelectorAll(".tide")) near(field, async (sheet) => (await import("./ascii.js")).tide(sheet));
for (const box of document.querySelectorAll("[data-runes]")) near(box, async () => (await import("./runes.js")).inscribe([box]));
touch();

// The spell turns a little towards the pointer.
const spell = $(".spell");
if (spell && matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) {
  addEventListener("pointermove", (event) => {
    if (scrollY > innerHeight) return;
    spell.style.setProperty("--x", (event.clientX / innerWidth - 0.5).toFixed(3));
    spell.style.setProperty("--y", (event.clientY / innerHeight - 0.5).toFixed(3));
  }, { passive: true });
}

// The compiler is half a megabyte, so it comes only when its place does.
near($("#try"), tryIt, "0px");
