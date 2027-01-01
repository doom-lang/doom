// Pictures made of letters: the blade of the logo as a solid body that turns slowly, and water that lies between the
// sections. The pointer sends ripples through both.

const SHADES = " .,:;-~+=ox*#%@";
const [WIDE, HIGH] = [92, 46];
// The outline of the logo in a square of 100, see docs/assets/draw.py.
const SHAPES = [
  [[4, 0], [24, 14], [24, 86], [4, 100]],
  [[29, 17], [58, 0], [100, 50], [58, 100], [29, 83], [29, 62], [52, 72], [72, 50], [52, 28], [29, 38]],
];
const DEEP = 7;

function inside([x, y], shape) {
  let odd = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [[ax, ay], [bx, by]] = [shape[i], shape[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}

/** Points on the surface with the direction they face: x, y, z, nx, ny, nz. */
function surface() {
  const points = [];
  for (const shape of SHAPES) {
    for (let x = 0; x <= 100; x += 1.05) {
      for (let y = 0; y <= 100; y += 1.5) {
        // The faces rise towards the edge on the right, as in the logo.
        if (inside([x, y], shape)) for (const side of [-1, 1]) points.push(x - 50, y - 50, side * DEEP, x > 60 ? 0.45 : -0.25, y > 50 ? 0.35 : -0.35, side);
      }
    }
    shape.forEach(([ax, ay], i) => {
      const [bx, by] = shape[(i + 1) % shape.length];
      const long = Math.hypot(bx - ax, by - ay);
      for (let t = 0; t < 1; t += 1 / long) for (let z = -DEEP; z <= DEEP; z += 1.6) points.push(ax + (bx - ax) * t - 50, ay + (by - ay) * t - 50, z, (by - ay) / long, -(bx - ax) / long, 0);
    });
  }
  return new Float32Array(points);
}

export function carve(sheet) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const points = surface();
  const light = new Float32Array(WIDE * HIGH);
  const depth = new Float32Array(WIDE * HIGH);
  const waves = [];
  let seen = false;
  let frame = 0;
  let last = 0;

  function draw(now) {
    frame = 0;
    if (!still.matches) frame = requestAnimationFrame(draw);
    if (now - last < 40 && !still.matches) return;
    last = now;
    const time = now / 1000;
    const turn = still.matches ? 0.5 : Math.sin(time * 0.55) * 0.72;
    const nod = still.matches ? 0.12 : 0.16 * Math.sin(time * 0.8);
    const [ct, st, cn, sn] = [Math.cos(turn), Math.sin(turn), Math.cos(nod), Math.sin(nod)];
    light.fill(0);
    depth.fill(-1e9);
    for (let i = 0; i < points.length; i += 6) {
      const x = points[i] * ct + points[i + 2] * st;
      const z = points[i + 2] * ct - points[i] * st;
      const y = points[i + 1] * cn - z * sn;
      const near = z * cn + points[i + 1] * sn;
      const size = 210 / (210 - near);
      const column = Math.round(WIDE / 2 + x * size * 0.8);
      const row = Math.round(HIGH / 2 + y * size * 0.4);
      if (column < 0 || column >= WIDE || row < 0 || row >= HIGH) continue;
      const at = row * WIDE + column;
      if (near <= depth[at]) continue;
      depth[at] = near;
      const nx = points[i + 3] * ct + points[i + 5] * st;
      const nz = points[i + 5] * ct - points[i + 3] * st;
      light[at] = 0.16 + 0.84 * Math.max(0, (nx * -0.45 + points[i + 4] * -0.55 + nz * 0.75) / 1.12);
    }
    while (waves.length && time - waves[0].born > 2.4) waves.shift();
    let text = "";
    for (let row = 0; row < HIGH; row++) {
      for (let column = 0; column < WIDE; column++) {
        let [x, y, glow] = [column, row, 0];
        for (const wave of waves) {
          const [dx, dy, age] = [column - wave.x, (row - wave.y) * 2, time - wave.born];
          const far = Math.hypot(dx, dy) + 0.01;
          const push = Math.exp(-(((far - age * 34) / 5) ** 2)) * Math.exp(-age * 1.1) * wave.much;
          x += (dx / far) * push * 5;
          y += (dy / far) * push * 2.5;
          glow += push * 0.4;
        }
        const at = Math.round(y) * WIDE + Math.round(x);
        const lit = x >= 0 && x < WIDE && y >= 0 && y < HIGH ? light[at] || 0 : 0;
        // Around the body the air shimmers a little.
        const air = lit ? 0 : 0.1 * Math.max(0, Math.sin(column * 0.21 + time) * Math.sin(row * 0.37 - time * 0.7) - 0.45);
        text += SHADES[Math.min(SHADES.length - 1, Math.floor((lit + air + glow) * SHADES.length * 0.96))];
      }
      text += "\n";
    }
    sheet.textContent = text;
  }

  let walked = 0;
  function wave(event, much) {
    const box = sheet.getBoundingClientRect();
    waves.push({ x: ((event.clientX - box.left) / box.width) * WIDE, y: ((event.clientY - box.top) / box.height) * HIGH, born: performance.now() / 1000, much });
    if (waves.length > 8) waves.shift();
  }
  sheet.addEventListener("pointermove", (event) => {
    walked += Math.hypot(event.movementX, event.movementY);
    if (walked > 70) {
      walked = 0;
      wave(event, 0.55);
    }
  });
  sheet.addEventListener("pointerdown", (event) => wave(event, 1.3));
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    cancelAnimationFrame(frame);
    if (seen) frame = requestAnimationFrame(draw);
  }).observe(sheet);
}

/** Water made of letters. `data-rows` says how deep it is. */
export function tide(sheet) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const rows = Number(sheet.dataset.rows || 7);
  const drops = [];
  let columns = 0;
  let seen = false;
  let frame = 0;
  let last = 0;
  function measure() {
    const probe = document.createElement("span");
    probe.textContent = "0".repeat(50);
    sheet.replaceChildren(probe);
    columns = Math.min(320, Math.ceil(sheet.clientWidth / (probe.getBoundingClientRect().width / 50)));
    // Without this the measuring text could stay for a while.
    last = 0;
    draw(performance.now());
  }
  function draw(now) {
    cancelAnimationFrame(frame);
    if (!still.matches && seen) frame = requestAnimationFrame(draw);
    if (now - last < 45 && last && !still.matches) return;
    last = now;
    const time = still.matches ? 3 : now / 1000;
    while (drops.length && time - drops[0].born > 3) drops.shift();
    let text = "";
    for (let row = 0; row < rows; row++) {
      // Thin at the shores, dense in the middle.
      const deep = Math.sin((Math.PI * (row + 0.5)) / rows);
      for (let column = 0; column < columns; column++) {
        let high = Math.sin(column * 0.055 + time * 0.7 + row * 0.5) + Math.sin(column * 0.021 - time * 0.45 - row * 0.34) + 0.6 * Math.sin(column * 0.13 + row * 0.9 - time * 1.1);
        for (const drop of drops) {
          const far = Math.hypot(column - drop.x, (row - drop.y) * 2);
          const age = time - drop.born;
          high += Math.sin((far - age * 30) * 0.55) * Math.exp(-(((far - age * 30) / 9) ** 2)) * Math.exp(-age * 1.1) * 4.5 * drop.much;
        }
        const lit = Math.max(0, high / 2.6) * deep;
        text += SHADES[Math.min(SHADES.length - 1, Math.floor(lit * SHADES.length))];
      }
      text += "\n";
    }
    sheet.textContent = text;
  }
  let walked = 0;
  function drop(event, much) {
    const box = sheet.getBoundingClientRect();
    drops.push({ x: ((event.clientX - box.left) / box.width) * columns, y: ((event.clientY - box.top) / box.height) * rows, born: performance.now() / 1000, much });
    if (drops.length > 9) drops.shift();
  }
  const pool = sheet.closest("[data-pool]") || sheet;
  pool.addEventListener("pointermove", (event) => {
    walked += Math.hypot(event.movementX, event.movementY);
    if (walked > 60) {
      walked = 0;
      drop(event, 0.6);
    }
  }, { passive: true });
  pool.addEventListener("pointerdown", (event) => drop(event, 1.3), { passive: true });
  new ResizeObserver(measure).observe(sheet.parentElement);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) draw(performance.now());
  }).observe(sheet);
  document.fonts?.ready.then(measure);
}
