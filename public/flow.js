// The diagram of where a value may go. Particles run from the chosen source through the machine; what the label
// forbids is stopped there. The table beside it says the same in words.

export function flow(figure) {
  const canvas = figure.querySelector("canvas");
  const pen = canvas.getContext("2d");
  const core = figure.querySelector(".gate");
  const sources = [...figure.querySelectorAll("[data-from]")];
  const sinks = [...figure.querySelectorAll("[data-to]")];
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let chosen = sources[0];
  let paths = [];
  let grains = [];
  let sparks = [];
  let seen = false;
  let frame = 0;
  let before = 0;

  const doomed = (sink) => sink.dataset.says?.startsWith("blocked");
  function choose(source) {
    chosen = source;
    const says = JSON.parse(source.dataset.from);
    for (const other of sources) other.setAttribute("aria-pressed", String(other === source));
    sinks.forEach((sink, i) => {
      sink.dataset.says = says[i];
      sink.querySelector("b").textContent = says[i];
      sink.classList.toggle("shut", says[i].startsWith("blocked"));
    });
    grains = [];
    measure();
  }
  /** Where things stand, in pixels of the drawing. */
  function measure() {
    const box = figure.getBoundingClientRect();
    const sharp = Math.min(2, devicePixelRatio);
    canvas.width = box.width * sharp;
    canvas.height = box.height * sharp;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    const spot = (element, side) => {
      const r = element.getBoundingClientRect();
      return side === "right" ? [r.right - box.left, r.top + r.height / 2 - box.top] : side === "left" ? [r.left - box.left, r.top + r.height / 2 - box.top] : [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
    };
    const flat = innerWidth < 832;
    const middle = spot(core);
    const size = core.offsetWidth / 2;
    const down = (element, end) => {
      const r = element.getBoundingClientRect();
      return [r.left + r.width / 2 - box.left, (end ? r.bottom : r.top) - box.top];
    };
    const from = flat ? down(chosen, true) : spot(chosen, "right");
    paths = sinks.map((sink) => ({ from, gate: middle, size, to: flat ? down(sink, false) : spot(sink, "left"), flat, shut: doomed(sink), sink }));
    next();
  }
  function curve([ax, ay], [bx, by], t, flat) {
    const s = t * t * (3 - 2 * t);
    return flat ? [ax + (bx - ax) * s, ay + (by - ay) * t] : [ax + (bx - ax) * t, ay + (by - ay) * s];
  }
  function line(a, b, flat, colour, width) {
    pen.beginPath();
    for (let i = 0; i <= 24; i++) pen[i ? "lineTo" : "moveTo"](...curve(a, b, i / 24, flat));
    pen.strokeStyle = colour;
    pen.lineWidth = width;
    pen.stroke();
  }
  function draw(now) {
    frame = 0;
    const passed = Math.min(0.05, (now - before) / 1000 || 0.016);
    before = now;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.globalCompositeOperation = "lighter";
    if (paths[0]) line(paths[0].from, paths[0].gate, paths[0].flat, "rgb(180 255 90 / .4)", 1.2);
    for (const path of paths) line(path.gate, path.to, path.flat, path.shut ? "rgb(60 140 70 / .25)" : "rgb(180 255 90 / .4)", path.shut ? 1 : 1.2);
    if (!still.matches && Math.random() < passed * 34 && paths.length) grains.push({ path: paths[Math.floor(Math.random() * paths.length)], t: 0, off: (Math.random() - 0.5) * 6, pace: 0.5 + Math.random() * 0.25 });
    grains = grains.filter((grain) => {
      grain.t += passed * grain.pace;
      const { path } = grain;
      const second = grain.t > 0.5;
      const [x, y] = second ? curve(path.gate, path.to, (grain.t - 0.5) * 2, path.flat) : curve(path.from, path.gate, grain.t * 2, path.flat);
      const away = Math.hypot(x - path.gate[0], y - path.gate[1]);
      if (path.shut && away < path.size) {
        // Stopped at the edge of the machine.
        for (let i = 0; i < 5; i++) sparks.push({ x, y, dx: -Math.random() * 90 - 10, dy: (Math.random() - 0.5) * 150, age: 0 });
        return false;
      }
      const glow = pen.createRadialGradient(x, y + grain.off, 0, x, y + grain.off, 5);
      glow.addColorStop(0, "#fbffe0");
      glow.addColorStop(0.3, "rgb(180 255 0 / .85)");
      glow.addColorStop(1, "rgb(90 230 40 / 0)");
      pen.fillStyle = glow;
      pen.fillRect(x - 5, y + grain.off - 5, 10, 10);
      if (grain.t >= 1) {
        path.sink.classList.add("fed");
        setTimeout(() => path.sink.classList.remove("fed"), 180);
      }
      return grain.t < 1;
    });
    sparks = sparks.filter((spark) => {
      spark.age += passed;
      spark.x += spark.dx * passed;
      spark.y += spark.dy * passed;
      pen.fillStyle = `rgb(230 255 150 / ${Math.max(0, 1 - spark.age * 1.8)})`;
      pen.fillRect(spark.x, spark.y, 2.4, 2.4);
      return spark.age < 0.55;
    });
    if (!still.matches) next();
  }
  function next() {
    if (!frame && seen && !document.hidden) frame = requestAnimationFrame(draw);
  }
  for (const source of sources) for (const kind of ["click", "pointerenter", "focus"]) source.addEventListener(kind, () => source !== chosen && choose(source));
  new ResizeObserver(measure).observe(figure);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    next();
  }).observe(figure);
  document.addEventListener("visibilitychange", next);
  choose(chosen);
}
