// What answers to the pointer: panes fill from where it came in and empty to where it left, their rims catch its light,
// and the bar has one marker that slides from word to word. Nothing here is needed to use the page.

const FILL = ".band li, .from button, .laws li, .best li, .guides li, .contents a, .button, .press";
const SHINE = ".pane, .from button, .stack li, #text pre, .bar";

/** The place of the pointer in an element, as CSS lengths. */
function place(event, box) {
  return [`${event.clientX - box.left}px`, `${event.clientY - box.top}px`];
}

function fills() {
  for (const pane of document.querySelectorAll(FILL)) {
    pane.classList.add("fill");
    const from = (event) => {
      const [x, y] = place(event, pane.getBoundingClientRect());
      pane.style.setProperty("--ex", x);
      pane.style.setProperty("--ey", y);
    };
    pane.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      // The empty circle jumps to the pointer before it begins to grow.
      if (!pane.classList.contains("in")) {
        pane.classList.add("set");
        from(event);
        void pane.offsetWidth;
        pane.classList.remove("set");
      }
      pane.classList.add("in");
    });
    pane.addEventListener("pointerleave", (event) => {
      from(event);
      pane.classList.remove("in");
    });
  }
}

/** One light for all rims. It follows the pointer a little late, so it glides. */
function rims() {
  const near = new Set();
  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) near[isIntersecting ? "add" : "delete"](target);
  }, { rootMargin: "80px" });
  for (const pane of document.querySelectorAll(SHINE)) {
    pane.classList.add("shine");
    watcher.observe(pane);
  }
  const REACH = 260;
  const goal = { x: -999, y: -999 };
  const light = { x: -999, y: -999 };
  let frame = 0;
  function draw() {
    frame = 0;
    light.x += (goal.x - light.x) * 0.2;
    light.y += (goal.y - light.y) * 0.2;
    // All places are read before anything is written, so that the page is measured once.
    const boxes = [...near].map((pane) => [pane, pane.getBoundingClientRect()]);
    for (const [pane, box] of boxes) {
      const away = Math.hypot(Math.max(box.left - light.x, 0, light.x - box.right), Math.max(box.top - light.y, 0, light.y - box.bottom));
      const shown = Math.max(0, 1 - away / REACH);
      if (!shown && pane.dataset.dark) continue;
      pane.dataset.dark = shown ? "" : "1";
      pane.style.setProperty("--near", shown.toFixed(3));
      pane.style.setProperty("--mx", `${(light.x - box.left).toFixed(1)}px`);
      pane.style.setProperty("--my", `${(light.y - box.top).toFixed(1)}px`);
    }
    if (Math.hypot(goal.x - light.x, goal.y - light.y) > 0.4) next();
  }
  const next = () => (frame ||= requestAnimationFrame(draw));
  addEventListener("pointermove", (event) => {
    if (light.x === -999) Object.assign(light, { x: event.clientX, y: event.clientY });
    Object.assign(goal, { x: event.clientX, y: event.clientY });
    next();
  }, { passive: true });
  addEventListener("scroll", next, { passive: true });
}

/** The marker of the bar, and the line that shows how far down the page is. */
function bar() {
  const nav = document.querySelector(".bar nav");
  const marker = nav.querySelector("i");
  const links = [...nav.querySelectorAll("a:not(.button)")];
  const parts = links.map((link) => link.hash && link.pathname === location.pathname && document.querySelector(link.hash));
  let over = null;
  function rest() {
    const shown = over || nav.querySelector("[aria-current]");
    marker.style.setProperty("--shown", shown ? 1 : 0);
    if (!shown) return;
    marker.style.setProperty("--left", `${shown.offsetLeft}px`);
    marker.style.setProperty("--wide", `${shown.offsetWidth}px`);
  }
  for (const link of links) {
    link.addEventListener("pointerenter", () => { over = link; rest(); });
    link.addEventListener("focus", () => { over = link; rest(); });
    link.addEventListener("blur", () => { over = null; rest(); });
  }
  nav.addEventListener("pointerleave", () => { over = null; rest(); });
  const read = document.querySelector(".bar .read");
  function scrolled() {
    read.style.setProperty("--read", (scrollY / Math.max(1, document.body.scrollHeight - innerHeight)).toFixed(4));
    if (!parts.some(Boolean)) return;
    const here = parts.findLastIndex((part) => part && part.getBoundingClientRect().top < innerHeight * 0.45);
    links.forEach((link, i) => (i === here ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current")));
    rest();
  }
  addEventListener("scroll", scrolled, { passive: true });
  addEventListener("resize", rest);
  document.fonts?.ready.then(() => { scrolled(); rest(); });
  scrolled();
}

/** The column of a language lights up with the row. */
function columns() {
  const table = document.querySelector(".matrix table");
  const clear = () => table.querySelectorAll(".near").forEach((cell) => cell.classList.remove("near"));
  table?.addEventListener("pointerover", (event) => {
    const cell = event.target.closest("td, thead th");
    clear();
    if (cell?.cellIndex > 0) for (const row of table.rows) row.cells[cell.cellIndex]?.classList.add("near");
  });
  table?.addEventListener("pointerleave", clear);
}

/** One attack in all languages at once. */
function squares() {
  const chart = document.querySelector(".waffle");
  const said = document.querySelector(".said");
  chart?.addEventListener("pointerover", (event) => {
    const { flaw } = event.target.dataset;
    if (!flaw) return;
    for (const square of chart.querySelectorAll("i")) square.classList.toggle("same", square.dataset.flaw === flaw);
    said.textContent = event.target.dataset.said;
  });
  chart?.addEventListener("pointerleave", () => chart.querySelectorAll(".same").forEach((square) => square.classList.remove("same")));
}

export function touch() {
  bar();
  squares();
  if (!matchMedia("(hover: hover)").matches) return;
  fills();
  rims();
  columns();
}
