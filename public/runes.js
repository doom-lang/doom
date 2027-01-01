// An inscription around the plain sections of a page. Every rune stands for a letter, so each frame can be read: the one
// under the pointer turns into its letter. Behind the section lies a field of the same runes, dark until somebody comes near.
// The shapes are made of the straight lines and angles of the logo.
const SHAPES = {
  a: "1 6 1 0 3 2|1 2 3 4", b: "1 6 1 0 3 1.5 1 3 3 4.5 1 6", c: "3 .5 1 3 3 5.5", d: "1 0 1 6 3.5 3 1 0", e: "0 6 0 0 2 2 4 0 4 6", f: "1 6 1 0|1 2 3 0|1 4 3 2",
  g: "0 0 4 6|4 0 0 6", h: ".5 0 .5 6|3.5 0 3.5 6|.5 2 3.5 4", i: "2 0 2 6", j: "2 0 .5 1.5 2 3|2 3 3.5 4.5 2 6", k: "1 0 1 6|3 0 1 3 3 6", l: "1 6 1 0 3 2",
  m: "0 6 0 0 4 3|4 6 4 0 0 3", n: "2 0 2 6|.5 2 3.5 4", o: ".5 6 3.5 2.5 2 .5 .5 2.5 3.5 6", p: "3 1.5 1 0 1 6 3 4.5", q: "2 0 4 3 2 6 0 3 2 0", r: "1 6 1 0 3 1.5 1 3 3 6",
  s: "3 0 1 2 3 4 1 6", t: "2 6 2 0|0 2 2 0 4 2", u: ".5 6 .5 0 3.5 2 3.5 6", v: "0 0 2 6 4 0", w: "1 6 1 0 3 1.5 1 3", x: "0 1 4 5|4 1 0 5|2 0 2 6", y: "0 0 2 3 4 0|2 3 2 6", z: "2 0 2 6|0 0 2 2 4 0",
};
const LINES = Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => [k, s.split("|").map((l) => l.split(" ").map(Number))]));
const LETTERS = Object.keys(LINES);
// Lower than this, there is no room for a line at the top and one at the foot.
const STRIP = 70;

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const pointer = { x: -1e4, y: -1e4, moved: 0 };
const frames = new Set();

/** Adds one rune to the path, `size` high, with its middle at x, y. */
function rune(c, letter, x, y, size) {
  const unit = size / 6, left = x - 2 * unit, top = y - 3 * unit;
  if (letter === " ") { c.moveTo(x - unit * 0.6, y); c.lineTo(x, y - unit * 0.6); c.lineTo(x + unit * 0.6, y); c.lineTo(x, y + unit * 0.6); c.closePath(); return; }
  for (const l of LINES[letter]) for (let i = 0; i < l.length; i += 2) c[i ? "lineTo" : "moveTo"](left + l[i] * unit, top + l[i + 1] * unit);
}

class Frame {
  constructor(box) {
    this.box = box;
    this.words = (box.dataset.runes.toLowerCase().replace(/[^a-z ]/g, "") + "  ").replace(/ +/g, (s) => (s.length > 1 ? "  " : " "));
    this.canvas = document.createElement("canvas");
    this.canvas.className = "runes";
    this.canvas.setAttribute("aria-hidden", "true");
    box.prepend(this.canvas);
    this.c = this.canvas.getContext("2d");
    this.waves = [];
    new ResizeObserver(() => { this.measure(); this.draw(0); }).observe(box);
    new IntersectionObserver(([e]) => { if (e.isIntersecting) { frames.add(this); wake(); } else frames.delete(this); }, { rootMargin: "80px" }).observe(box);
    box.addEventListener("pointerdown", (e) => { const r = this.canvas.getBoundingClientRect(); this.waves.push({ x: e.clientX - r.left, y: e.clientY - r.top, at: performance.now() }); wake(); });
  }

  measure() {
    const w = this.box.clientWidth, h = this.box.clientHeight, sharp = Math.min(devicePixelRatio || 1, 2);
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * sharp); this.canvas.height = Math.round(h * sharp);
    this.c.setTransform(sharp, 0, 0, sharp, 0, 0);
    const style = getComputedStyle(this.canvas);
    this.rest = style.getPropertyValue("--rune").trim(); this.hot = style.getPropertyValue("--lit").trim(); this.under = style.getPropertyValue("--field").trim();
    // On narrow screens the text needs the sides.
    // A strip is one line of runes, without a frame.
    const strip = h < STRIP, sides = w > 900 && !strip, inset = 21, step = 27, places = [];
    const along = (x0, y0, x1, y1, turn) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)); for (let i = 0; i < n; i++) places.push({ x: x0 + ((x1 - x0) * (i + 0.5)) / n, y: y0 + ((y1 - y0) * (i + 0.5)) / n, turn }); };
    const l = sides ? inset + 14 : 8, r = w - l;
    along(l, inset, r, inset, 0);
    if (sides) along(w - inset, inset + 14, w - inset, h - inset - 14, 1);
    if (!strip) along(r, h - inset, l, h - inset, 0);
    if (sides) along(inset, h - inset - 14, inset, inset + 14, 1);
    this.places = places.map((p, i) => ({ ...p, letter: this.words[i % this.words.length], heat: 0 }));
    this.sides = sides;
    // The field: the same letters in rows, a little shifted, so that no columns show.
    this.cells = [];
    // Never behind words.
    const home = this.box.getBoundingClientRect(), words = [...this.box.querySelectorAll("h1, h2, h3, p, li, button, summary, pre, .pane")].filter((e) => !e.closest(".tide")).map((e) => e.getBoundingClientRect()).filter((q) => q.width);
    const free = (x, y) => { x += home.left; y += home.top; return !words.some((q) => x > q.left - 12 && x < q.right + 8 && y > q.top - 9 && y < q.bottom + 9); };
    const cell = 30;
    for (let y = 62, j = 0; y < h - 50; y += cell, j++) for (let x = sides ? 62 : 24, i = 0; x < w - (sides ? 50 : 14); x += cell, i++) if (free(x + (j % 2) * 9, y)) this.cells.push({ x: x + (j % 2) * 9, y, letter: LETTERS[(i * 7 + j * 11 + ((i * j) % 5)) % 26] });
  }

  draw(now) {
    const { c, w, h } = this;
    if (!w || !h || !this.places) return false;
    c.clearRect(0, 0, w, h);
    const r = this.canvas.getBoundingClientRect(), px = pointer.x - r.left, py = pointer.y - r.top, near = px > -160 && py > -160 && px < w + 160 && py < h + 160;
    c.lineWidth = 1; c.lineJoin = "miter"; c.lineCap = "butt";

    // Two hairlines hold the inscription.
    c.strokeStyle = this.rest; c.globalAlpha = 0.45; c.beginPath();
    const a = 7.5, b = 34.5;
    if (this.sides) { c.rect(a, a, w - 2 * a, h - 2 * a); c.rect(b, b, w - 2 * b, h - 2 * b); for (const [x, y] of [[a, a], [w - b, a], [a, h - b], [w - b, h - b]]) c.rect(x, y, b - a, b - a); }
    else for (const y of h < STRIP ? [a, b] : [a, b, h - a, h - b]) { c.moveTo(0, y); c.lineTo(w, y); }
    c.stroke();
    if (this.sides) { c.fillStyle = this.rest; c.globalAlpha = 0.9; c.beginPath(); for (const [x, y] of [[21, 21], [w - 21, 21], [21, h - 21], [w - 21, h - 21]]) rune(c, " ", x, y, 40); c.fill(); }

    this.waves = this.waves.filter((v) => now - v.at < 1800);
    const ring = (x, y) => { let most = 0; for (const v of this.waves) { const age = (now - v.at) / 1800, off = Math.abs(Math.hypot(x - v.x, y - v.y) - age * 760); if (off < 46) most = Math.max(most, (1 - off / 46) * (1 - age)); } return most; };

    // A light walks around the frame, and the pointer leaves warmth where it was.
    const n = this.places.length, light = calm.matches ? -99 : ((now / 95) % (n + 30)) - 8;
    c.lineWidth = 1.5;
    let busy = this.waves.length > 0;
    const drawn = [];
    this.places.forEach((p, i) => {
      const close = near ? Math.max(0, 1 - Math.hypot(p.x - px, p.y - py) / 150) : 0, walk = Math.max(0, 1 - Math.abs(i - light) / 6);
      p.heat = Math.max(p.heat * 0.94, close, walk * 0.8, ring(p.x, p.y));
      if (p.heat > 0.02) busy = true;
      drawn.push([p, near && Math.hypot(p.x - px, p.y - py) < 17]);
    });
    c.strokeStyle = this.rest; c.globalAlpha = 1; c.beginPath();
    for (const [p, read] of drawn) if (p.heat < 0.03 && !read) rune(c, p.letter, p.x, p.y, 13);
    c.stroke();
    for (const [p, read] of drawn) {
      if (p.heat < 0.03 && !read) continue;
      if (read && p.letter !== " ") { c.globalAlpha = 1; c.fillStyle = this.hot; c.font = "800 15px Archivo"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(p.letter.toUpperCase(), p.x, p.y + 1); continue; }
      c.globalAlpha = 1 - p.heat; c.strokeStyle = this.rest; c.beginPath(); rune(c, p.letter, p.x, p.y, 13); c.stroke();
      c.globalAlpha = p.heat; c.strokeStyle = this.hot; c.beginPath(); rune(c, p.letter, p.x, p.y, 13 + p.heat * 2.5); c.stroke();
    }

    if (near || this.waves.length) {
      c.lineWidth = 1; c.strokeStyle = this.under;
      const steps = [[], [], [], [], []];
      for (const q of this.cells) {
        const d = Math.hypot(q.x - px, q.y - py), glow = Math.max(near ? (1 - d / 240) ** 2 * (d < 240 ? 0.85 : 0) : 0, ring(q.x, q.y));
        if (glow > 0.04) steps[Math.min(4, Math.floor(glow * 5))].push(q);
      }
      steps.forEach((some, i) => { if (!some.length) return; c.globalAlpha = (i + 0.7) / 5; c.beginPath(); for (const q of some) rune(c, q.letter, q.x, q.y, 11); c.stroke(); });
      busy = true;
    }
    c.globalAlpha = 1;
    return busy || !calm.matches;
  }
}

let running = false, last = 0;
function wake() { if (!running) { running = true; requestAnimationFrame(tick); } }
function tick(now) {
  // Thirty pictures in a second are enough for something this quiet.
  let on = frames.size > 0;
  if (now - last > 30) { last = now; on = false; for (const f of frames) on = f.draw(now) || on; }
  if (on && !document.hidden) requestAnimationFrame(tick); else running = false;
}

let watching = false;

export function inscribe(boxes = document.querySelectorAll("[data-runes]")) {
  if (!boxes.length) return;
  for (const box of boxes) new Frame(box);
  if (watching) return;
  watching = true;
  addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; pointer.x = e.clientX; pointer.y = e.clientY; wake(); }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.x = pointer.y = -1e4; });
  document.addEventListener("visibilitychange", wake);
  addEventListener("scroll", wake, { passive: true });
}
