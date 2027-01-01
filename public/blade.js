// The blade of the logo as a cut stone in three dimensions. It follows the pointer and can be spun by hand. Until it
// runs, and where WebGL 2 is missing, the flat picture stays.

import { translated } from "./shaders.js";

const VERTEX = `#version 300 es
in vec3 place; in vec3 face; in vec3 edge;
uniform mat3 turn; uniform float ratio;
out vec3 normal, at, rim;
void main() {
  at = turn * place; normal = turn * face; rim = edge;
  float far = 3.4 - at.z;
  gl_Position = vec4(at.xy * 2.75 / vec2(ratio, 1.), -at.z * .2 * far, far);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 normal, at, rim; uniform float time, heat; out vec4 o;
// The room that the stone reflects: a bright window, a lime horizon, green depths, and slow bands of light.
vec3 room(vec3 r) {
  vec3 c = mix(vec3(.0, .10, .05), vec3(.03, .42, .16), smoothstep(-1., .15, r.y));
  c = mix(c, vec3(.62, 1., .02), smoothstep(-.12, .35, r.y) * smoothstep(1.1, .3, r.y));
  c += vec3(1., 1., .82) * smoothstep(.86, .97, dot(r, normalize(vec3(-.55, .62, .56)))) * 1.5;
  c += vec3(.85, 1., .5) * smoothstep(.93, .99, dot(r, normalize(vec3(.8, .25, .5)))) * .9;
  float band = sin(r.x * 5. + r.y * 9. + time * .9);
  return c + vec3(.55, 1., .1) * smoothstep(.82, 1., band) * .38;
}
void main() {
  vec3 n = normalize(normal), eye = normalize(vec3(0, 0, 3.4) - at);
  if (dot(n, eye) < 0.) n = -n;
  float grazing = pow(1. - max(dot(n, eye), 0.), 3.);
  vec3 c = room(reflect(-eye, n)) * (.62 + .6 * grazing);
  // Some light passes through and comes back split a little.
  vec3 in_r = refract(-eye, n, .7), in_g = refract(-eye, n, .66), in_b = refract(-eye, n, .62);
  c += vec3(room(-in_r).r, room(-in_g).g, room(-in_b).b) * vec3(.3, .42, .2);
  c += vec3(.5, 1., .1) * grazing * .7;
  vec3 wide = fwidth(rim); vec3 near = smoothstep(vec3(0.), wide * 1.8, rim);
  float line = 1. - min(min(near.x, near.y), near.z);
  c += vec3(.95, 1., .7) * line * .65 + vec3(.6, 1., .1) * heat * .7;
  o = vec4(c / (1. + c * .18), 1.);
}`;

/** The facets: triangles of place, direction and distance to the edges that should shine. */
function stone() {
  const [flat, high] = [5, 15];
  const out = [];
  const point = ([x, y], z) => [(x - 52) / 50, (50 - y) / 50, z / 50];
  function triangle(a, b, c, shine) {
    const u = b.map((v, i) => v - a[i]);
    const w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const long = Math.hypot(...n) || 1;
    // An edge inside a facet never comes near 0, so it stays dark.
    [a, b, c].forEach((p, i) => out.push(...p, ...n.map((v) => v / long), ...[0, 1, 2].map((k) => (i === k ? 1 : 0) + (shine[k] ? 0 : 1))));
  }
  function facet(corners) {
    if (corners.length === 3) return triangle(...corners, [1, 1, 1]);
    const [a, b, c, d] = corners;
    triangle(a, b, c, [1, 0, 1]);
    triangle(a, c, d, [1, 1, 0]);
  }
  function body(outline, facets, ridge) {
    for (const side of [1, -1]) {
      const at = (name) => (name in ridge ? point(ridge[name], side * high) : point(outline[name], side * flat));
      for (const names of facets) facet([...names].map(at));
    }
    const around = Object.values(outline);
    around.forEach((p, i) => {
      const q = around[(i + 1) % around.length];
      facet([point(p, flat), point(q, flat), point(q, -flat), point(p, -flat)]);
    });
  }
  body({ A: [4, 0], B: [24, 14], C: [24, 86], D: [4, 100] }, ["AxyD", "BCyx", "ABx", "CDy"], { x: [14, 14], y: [14, 86] });
  body(
    { A: [29, 17], B: [58, 0], C: [100, 50], D: [58, 100], E: [29, 83], J: [29, 62], I: [52, 72], H: [72, 50], G: [52, 28], F: [29, 38] },
    ["ABqp", "BCrq", "CDsr", "DEts", "FGqp", "GHrq", "HIsr", "IJts", "AFp", "EJt"],
    { p: [31, 27.5], q: [55, 14], r: [85, 50], s: [55, 86], t: [31, 72.5] },
  );
  return new Float32Array(out);
}

export async function raise(holder) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return () => {};
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  await translated(gl, [program]);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return () => {};
  }
  gl.useProgram(program);
  const points = stone();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  ["place", "face", "edge"].forEach((name, i) => {
    const place = gl.getAttribLocation(program, name);
    if (place < 0) return;
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 36, i * 12);
  });
  gl.enable(gl.DEPTH_TEST);
  const uniform = Object.fromEntries(["turn", "ratio", "time", "heat"].map((name) => [name, gl.getUniformLocation(program, name)]));

  const aim = { x: 0, y: 0 };
  const now = { x: -0.5, y: 0.1, spin: 0, speed: 0 };
  let heat = 0;
  let frame = 0;
  let seen = true;
  let before = 0;
  let drag = null;
  function draw(time) {
    frame = 0;
    const passed = Math.min(0.05, (time - before) / 1000 || 0.016);
    before = time;
    const t = still.matches ? 0 : time / 1000;
    now.x += (aim.x * 0.75 + Math.sin(t * 0.6) * 0.22 - now.x) * Math.min(1, passed * 5);
    now.y += (aim.y * 0.5 + Math.cos(t * 0.8) * 0.07 - now.y) * Math.min(1, passed * 5);
    now.spin += now.speed * passed;
    // It slows down, and comes to rest with its face to the front.
    if (!drag) {
      now.speed *= Math.exp(-passed * 1.6);
      const rest = Math.round(now.spin / (2 * Math.PI)) * 2 * Math.PI;
      if (Math.abs(now.speed) < 2.2) now.spin += (rest - now.spin) * Math.min(1, passed * 2.5);
    }
    heat *= Math.exp(-passed * 2.6);
    const [a, b] = [now.x + now.spin, now.y];
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    gl.uniformMatrix3fv(uniform.turn, false, [ca, sa * sb, -sa * cb, 0, cb, sb, sa, -ca * sb, ca * cb]);
    gl.uniform1f(uniform.ratio, canvas.width / canvas.height);
    gl.uniform1f(uniform.time, t);
    gl.uniform1f(uniform.heat, heat);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, points.length / 9);
    if (!still.matches) next();
  }
  function next() {
    if (!frame && seen && !document.hidden) frame = requestAnimationFrame(draw);
  }
  new ResizeObserver(() => {
    const sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * sharp));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * sharp));
    next();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    next();
  }).observe(canvas);
  document.addEventListener("visibilitychange", next);
  addEventListener("pointermove", (event) => {
    if (drag) {
      now.speed = ((event.clientX - drag) / canvas.clientWidth) * 90;
      now.spin += ((event.clientX - drag) / canvas.clientWidth) * 3;
      drag = event.clientX;
    }
    aim.x = event.clientX / innerWidth - 0.7;
    aim.y = event.clientY / innerHeight - 0.45;
  }, { passive: true });
  canvas.addEventListener("pointerdown", (event) => {
    drag = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  });
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, () => (drag = null));
  canvas.addEventListener("webglcontextlost", () => holder.classList.remove("cut"));
  holder.append(canvas);
  holder.classList.add("cut");
  next();
  /** The blade strikes: one fast turn, white hot. */
  return () => {
    if (still.matches) return;
    now.speed = 11;
    heat = 1;
    next();
  };
}
