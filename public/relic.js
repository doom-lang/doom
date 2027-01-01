// The pictures of the lexicon: small solid scenes, drawn in dots of one colour as old printers did it. Each word has
// its own. They turn towards the pointer, and one fades into the next through the dots.

const VERTEX = "#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }";
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size, aim; uniform float time, now, was, blend, dot_; out vec4 o;

mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float rod(vec3 p, float r, float h) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float hoop(vec3 p, float r, float w) { return length(vec2(length(p.xz) - r, p.y)) - w; }

// The judge: a pair of scales that has not decided yet.
float judge(vec3 p) {
  float d = min(rod(p - vec3(0, -.1, 0), .045, .95), rod(p - vec3(0, -1.05, 0), .42, .06));
  d = min(d, length(p - vec3(0, .92, 0)) - .1);
  float lean = sin(time * .9) * .2; vec3 q = p - vec3(0, .78, 0); q.xy *= turn(lean);
  d = min(d, box(q, vec3(.95, .035, .035)));
  for (float s = -1.; s < 2.; s += 2.) {
    vec3 e = p - vec3(s * .93 * cos(lean), .78 - s * .93 * sin(lean), 0);
    vec3 b = e + vec3(0, .82, 0); float bowl = max(abs(length(b - vec3(0, .12, 0)) - .4) - .02, b.y);
    d = min(d, bowl);
    for (float i = 0.; i < 3.; i++) { float a = i * 2.094; vec3 l = e; float t = clamp(-l.y / .82, 0., 1.); d = min(d, length(l - vec3(cos(a) * .38 * t, -.82 * t, sin(a) * .38 * t)) - .012); }
  }
  return d;
}
// The verdict: a stamp that comes down on a slab.
float verdict(vec3 p) {
  float beat = fract(time * .32), high = .75 * (1. - smoothstep(.36, .44, beat)) + .75 * smoothstep(.62, .95, beat);
  float d = box(p - vec3(0, -.95, 0), vec3(.95, .1, .7)) - .02;
  vec3 q = p - vec3(0, -.58 + high, 0);
  d = min(d, box(q, vec3(.55, .12, .4)) - .03); d = min(d, rod(q - vec3(0, .38, 0), .12, .3)); d = min(d, length(q - vec3(0, .82, 0)) - .24);
  float mark = box(p - vec3(0, -.84, 0), vec3(.4, .02, .28));
  return beat > .4 ? min(d, max(mark, -box(p - vec3(0, -.84, 0), vec3(.3, .1, .18)))) : d;
}
// Sealed: a medal with the blade on it.
float sealed(vec3 p) {
  p.xz *= turn(sin(time * .8) * .75); vec3 q = p.xzy; float d = rod(q, .95, .09) - .02;
  d = min(d, hoop(q - vec3(0, .1, 0), .82, .035)); d = min(d, hoop(q + vec3(0, .1, 0), .82, .035));
  float a = atan(p.y, p.x); d += .025 * smoothstep(.86, .95, length(p.xy)) * sin(a * 36.);
  vec2 m = p.xy; float stem = max(abs(m.x + .38) - .1, abs(m.y) - .5 + (m.x + .38) * .3);
  float outer = max(abs(m.y) * .72 + m.x * .72 - .46, -m.x - .2), inner = max(abs(m.y) * .72 + m.x * .72 - .2, -m.x - .1);
  outer = max(outer, abs(m.y) - .52 + max(-m.x + .08, 0.) * .45);
  float sign_ = min(stem, max(outer, -inner)); return min(d, max(sign_, abs(p.z) - .17));
}
// Doomed: the blade falls, and what was one thing is two.
float doomed(vec3 p) {
  float beat = fract(time * .3), fall = smoothstep(.3, .42, beat) - smoothstep(.75, 1., beat), split = smoothstep(.4, .62, beat) * (1. - smoothstep(.86, 1., beat));
  vec3 b = p - vec3(0, 1.15 - fall * 1.5, 0); float edge = max(box(b, vec3(.05 + .06 * clamp(b.y + .5, 0., 1.), .5, .85)), -(b.y + .5) - b.z * .32 + .05);
  float d = min(edge, box(b - vec3(0, .55, 0), vec3(.1, .07, .9)));
  for (float s = -1.; s < 2.; s += 2.) { vec3 q = p - vec3(s * (.36 + split * .3), -.62 - split * .1, 0); q.xy *= turn(s * split * .3); d = min(d, box(q, vec3(.34, .4, .52)) - .015); }
  return d;
}
// The Doomfile: a gate that opens as far as it says, and no further.
float gate(vec3 p) {
  vec3 q = p; q.y -= .1; float arch = max(box(p, vec3(1.02, 1.1, .16)), -max(min(box(p + vec3(0, .55, 0), vec3(.66, .75, 1.)), length(vec2(p.x, p.y - .2)) - .66), -1.));
  float up = .55 + .4 * sin(time * .6), bars = 9.; vec3 g = p - vec3(0, up, 0);
  vec3 c = g; c.x = mod(g.x + .11, .22) - .11; bars = max(rod(c, .028, 1.), abs(g.x) - .64);
  vec3 r = g; r.y = mod(g.y + .16, .32) - .16; bars = min(bars, max(box(r, vec3(.66, .025, .025)), abs(g.y) - .98));
  return min(arch, max(bars, max(-.98 - p.y, p.y - 1.)));
}
// Forged: it looks whole, until its layers slip.
float forged(vec3 p) {
  float layer = floor(p.y * 5.5), slip = step(.55, fract(sin(layer * 12.9 + floor(time * 1.6)) * 43758.5)) * smoothstep(0., .1, fract(time * 1.6)) * (1. - smoothstep(.6, .8, fract(time * 1.6)));
  p.x += slip * (fract(layer * .37) - .5) * .9; p.xz *= turn(time * .5);
  float d = max(abs(p.x) + abs(p.y) * .8 + abs(p.z) - .95, abs(length(p) - .9) - .5);
  return max(d * .5, .012 - abs(fract(p.y * 5.5) - .5) * .3 + .002);
}
float world(vec3 p, float k) { return k < .5 ? judge(p) : k < 1.5 ? verdict(p) : k < 2.5 ? sealed(p) : k < 3.5 ? doomed(p) : k < 4.5 ? gate(p) : forged(p); }
float light(vec2 uv, float k) {
  vec3 from = vec3(0, .15, 5.2), way = normalize(vec3(uv, -3.1)); mat2 a = turn(aim.x * .9 + .35), b = turn(aim.y * .5 + .16);
  from.yz *= b; way.yz *= b; from.xz *= a; way.xz *= a;
  float t = 2.5, d = 1.; for (int i = 0; i < 90; i++) { d = world(from + way * t, k); if (d < .0015 || t > 9.) break; t += d * .75; }
  if (t > 9. || d > .02) return -1.;
  vec3 p = from + way * t; vec2 e = vec2(.002, 0); vec3 n = normalize(vec3(world(p + e.xyy, k) - world(p - e.xyy, k), world(p + e.yxy, k) - world(p - e.yxy, k), world(p + e.yyx, k) - world(p - e.yyx, k)));
  vec3 sun = vec3(-.5, .8, .65); sun.yz *= b; sun.xz *= a; sun = normalize(sun);
  float shade = 0., s = .06; float open_ = 1.; for (int i = 0; i < 18; i++) { float h = world(p + n * .01 + sun * s, k); open_ = min(open_, 9. * h / s); s += clamp(h, .04, .2); if (open_ < .02) break; }
  shade = max(dot(n, sun), 0.) * clamp(open_, 0., 1.);
  return clamp(.07 + .8 * shade + .5 * pow(max(dot(reflect(way, n), sun), 0.), 24.) + .24 * pow(1. - abs(dot(n, way)), 2.), 0., 1.);
}
float bayer(vec2 c) { float v = 0., k = 1.; for (int i = 0; i < 3; i++) { vec2 b = mod(floor(c / exp2(float(2 - i))), 2.); v += (b.x == b.y ? (b.x > .5 ? 1. : 0.) : (b.x > .5 ? 2. : 3.)) * k; k *= 4.; } return (v + .5) / 64.; }
void main() {
  vec2 cell = floor(gl_FragCoord.xy / dot_), uv = ((cell + .5) * dot_ * 2. - size) / size.y;
  float edge = bayer(cell), k = bayer(cell.yx + 3.) < blend ? now : was, lit = light(uv * .9, k);
  vec2 in_ = fract(gl_FragCoord.xy / dot_);
  float on = step(edge, pow(max(lit, 0.), .85)) * step(0., lit) * step(max(in_.x, in_.y), .86);
  // A floor of thin dots, so that nothing floats in nothing.
  float ground = step(.97, bayer(cell + 1.)) * smoothstep(-.55, -1., uv.y) * step(lit, -.5) * step(max(in_.x, in_.y), .86) * .5;
  vec3 ink = mix(vec3(.35, .72, .16), vec3(.93, 1., .72), smoothstep(.15, .85, lit));
  float a = max(on, ground); o = vec4(ink * a, a);
}`;

/** Draws the scenes into `canvas` and returns a function that changes to another one. */
export function relic(canvas) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return () => {};
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return () => {};
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(["size", "aim", "time", "now", "was", "blend", "dot_"].map((name) => [name, gl.getUniformLocation(program, name)]));
  const goal = { x: 0, y: 0 };
  const aim = { x: 0, y: 0 };
  let [now, was, blend, began, seen, frame, last] = [0, 0, 1, 0, false, 0, 0];
  function draw(time) {
    frame = 0;
    if (!still.matches) next();
    // Dots look best when they do not hurry.
    if (time - last < 33) return;
    const passed = Math.min(0.1, (time - last) / 1000);
    last = time;
    blend = still.matches ? 1 : Math.min(1, blend + passed * 2.2);
    aim.x += (goal.x - aim.x) * 0.12;
    aim.y += (goal.y - aim.y) * 0.12;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform2f(at.aim, aim.x, aim.y);
    gl.uniform1f(at.time, still.matches ? 1.8 : (time - began) / 1000);
    gl.uniform1f(at.now, now);
    gl.uniform1f(at.was, was);
    gl.uniform1f(at.blend, blend);
    gl.uniform1f(at.dot_, 3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function next() {
    if (!frame && seen && !document.hidden && !canvas.hidden) frame = requestAnimationFrame(draw);
  }
  new ResizeObserver(() => {
    if (!canvas.clientWidth) return;
    // One dot is three pixels of the drawing, and the drawing has the size of the page.
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    last = 0;
    next();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    next();
  }).observe(canvas);
  document.addEventListener("visibilitychange", next);
  addEventListener("pointermove", (event) => {
    if (!seen) return;
    const box = canvas.getBoundingClientRect();
    goal.x = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / innerWidth * 1.6));
    goal.y = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / innerHeight));
  }, { passive: true });
  return (scene) => {
    if (scene === now) return next();
    [was, now, blend, began, last] = [now, scene, 0, performance.now(), 0];
    next();
  };
}
