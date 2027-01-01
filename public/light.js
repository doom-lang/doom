// The sorcery behind the page: a real fluid that the pointer stirs, rings that spread where somebody clicks, and one
// glowing cut that leans like the edge of the logo. Everything is drawn by the graphics card at a low resolution, only
// while the page can be seen, and stands still for people who ask for less motion. Without WebGL 2, or where the
// processor would have to do the work of a graphics card, the page keeps its plain gradients.

import { translated } from "./shaders.js";

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; uniform vec2 px; uniform sampler2D a, b;`;
const VERTEX = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

// Stable fluids: carry everything along the flow, add swirl, then take out what would squeeze the fluid.
const PASSES = {
  carry: `uniform float dt, fade; out vec4 o; void main() { o = texture(b, uv - dt * texture(a, uv).xy * px) / (1. + fade * dt); }`,
  splat: `uniform vec2 at; uniform vec3 what; uniform float wide, ratio; out vec4 o;
    void main() { vec2 d = uv - at; d.x *= ratio; o = vec4(texture(a, uv).xyz + exp(-dot(d, d) / wide) * what, 1.); }`,
  curl: `out vec4 o; void main() {
    float l = texture(a, uv - vec2(px.x, 0)).y, r = texture(a, uv + vec2(px.x, 0)).y, d = texture(a, uv - vec2(0, px.y)).x, u = texture(a, uv + vec2(0, px.y)).x;
    o = vec4(.5 * (r - l - u + d), 0, 0, 1); }`,
  swirl: `uniform float dt; out vec4 o; void main() {
    float l = texture(b, uv - vec2(px.x, 0)).x, r = texture(b, uv + vec2(px.x, 0)).x, d = texture(b, uv - vec2(0, px.y)).x, u = texture(b, uv + vec2(0, px.y)).x, c = texture(b, uv).x;
    vec2 f = .5 * vec2(abs(u) - abs(d), abs(l) - abs(r)); f = f / (length(f) + 1e-4) * 26. * c;
    o = vec4(clamp(texture(a, uv).xy + f * dt, -900., 900.), 0, 1); }`,
  spread: `out vec4 o; void main() {
    float l = texture(a, uv - vec2(px.x, 0)).x, r = texture(a, uv + vec2(px.x, 0)).x, d = texture(a, uv - vec2(0, px.y)).y, u = texture(a, uv + vec2(0, px.y)).y;
    vec2 c = texture(a, uv).xy; if (uv.x < px.x) l = -c.x; if (uv.x > 1. - px.x) r = -c.x; if (uv.y < px.y) d = -c.y; if (uv.y > 1. - px.y) u = -c.y;
    o = vec4(.5 * (r - l + u - d), 0, 0, 1); }`,
  press: `out vec4 o; void main() {
    float l = texture(a, uv - vec2(px.x, 0)).x, r = texture(a, uv + vec2(px.x, 0)).x, d = texture(a, uv - vec2(0, px.y)).x, u = texture(a, uv + vec2(0, px.y)).x;
    o = vec4((l + r + d + u - texture(b, uv).x) * .25, 0, 0, 1); }`,
  settle: `out vec4 o; void main() {
    float l = texture(b, uv - vec2(px.x, 0)).x, r = texture(b, uv + vec2(px.x, 0)).x, d = texture(b, uv - vec2(0, px.y)).x, u = texture(b, uv + vec2(0, px.y)).x;
    o = vec4(texture(a, uv).xy - .5 * vec2(r - l, u - d), 0, 1); }`,
  show: `uniform vec2 size; uniform float time, flare, scroll; uniform vec4 rings[6]; out vec4 o;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float cloud(vec2 p) { float sum = 0., part = .5; for (int i = 0; i < 4; i++) { sum += part * noise(p); p = p * 2.03 + 17.; part *= .5; } return sum; }
    float sparks(vec2 p, float scale, float speed) {
      p = p * scale + vec2(time * speed * .35, -time * speed);
      vec2 cell = floor(p), at = fract(p) - .5; float chance = hash(cell);
      vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) * .7 - .35;
      return step(.9, chance) * smoothstep(.09, 0., length((at - off) * vec2(1., .55))) * (.6 + .4 * sin(time * 3. + chance * 40.)); }
    void main() {
      float ratio = size.x / size.y; vec2 bend = vec2(0); float ringed = 0.;
      for (int i = 0; i < 6; i++) {
        vec2 d = (uv - rings[i].xy) * vec2(ratio, 1); float far = length(d), age = rings[i].z, front = age * .62;
        float wave = exp(-pow((far - front) * 13., 2.)) * exp(-age * 1.7) * rings[i].w;
        bend += d / (far + 1e-3) * wave * sin((far - front) * 60.) * .035; ringed += wave * (.55 + .45 * sin((far - front) * 90.));
      }
      vec2 at = uv + bend; vec3 ink = texture(a, at).xyz; vec2 flow = texture(b, at).xy;
      vec2 p = (at - .5) * vec2(ratio, 1); p.y -= scroll;
      vec2 along = normalize(vec2(.36, 1.)), across = vec2(along.y, -along.x), from = p - vec2(ratio * .27, .08);
      float d = dot(from, across) + dot(flow, across) * .00018, s = dot(from, along);
      d += (cloud(vec2(s * 2.5, time * .12)) - .47) * .035;
      float off = abs(d), near = exp(-scroll * 2.2);
      float grain = cloud(vec2(s * 3. - time * .22, time * .07));
      float core = .0042 / (off + .0016) * (.35 + grain) * (1. + flare * 1.6);
      float rays = pow(cloud(vec2(s * 11. + d * 2., time * .16)), 2.4) * exp(-off * 2.4) * (1.5 + flare * 2.);
      float haze = cloud(p * 2.4 + vec2(time * .05, -time * .07));
      vec3 light = vec3(.05, .62, .2) * haze * exp(-off * 1.5) * .75 + vec3(.3, .85, .06) * (d > 0. ? exp(-d * 2.6) : exp(d * 5.5)) * (.16 + flare * .25);
      light += vec3(.62, 1., .06) * rays + vec3(.86, 1., .42) * min(core, 1.6);
      light += vec3(.9, 1., .45) * (sparks(p, 13., .55) + sparks(p + 4., 23., .9) * .7) * exp(-off * 3.2) * (1. + flare * 2.);
      light *= mix(.42, 1., smoothstep(-.42 * ratio, .15 * ratio, p.x)) * near;
      // The fluid: thin is deep green, dense is lime, and the densest is nearly white.
      float dense = ink.x; vec3 smoke = mix(vec3(.02, .3, .12), vec3(.42, .95, .05), smoothstep(.05, .75, dense));
      smoke = mix(smoke, vec3(.93, 1., .62), smoothstep(.9, 2.1, dense)) * min(dense, 1.4) * .5;
      // The words stand on the left, so the smoke is thinner there.
      smoke *= mix(.42, 1., smoothstep(.36, .68, uv.x));
      // Below the first screen there is something to read everywhere, so everything grows quiet.
      float calm = mix(1., .16, smoothstep(.2, .95, scroll)); smoke *= calm;
      float vein = pow(1. - abs(2. * cloud(at * vec2(ratio, 1) * 5. + flow * .0016 + time * .04) - 1.), 9.);
      smoke += vec3(.5, 1., .15) * vein * min(dense * 1.6, 1.) * .5;
      vec3 c = vec3(.016, .078, .043) + light + smoke + vec3(.6, 1., .2) * ringed * .42 * mix(1., .45, smoothstep(.2, .95, scroll)) + vec3(.03, .2, .08) * haze * .22 * calm;
      o = vec4(c + (hash(gl_FragCoord.xy + fract(time)) - .5) / 128., 1); }`,
};

let flare = 0;
let burst = () => {};

/** Lets the light flare up once, and the fluid with it. */
export function flash() {
  flare = 1;
  burst();
}

export async function shine(canvas) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return canvas.remove();
  gl.getExtension("OES_texture_float_linear");

  const vertex = compiled(gl.VERTEX_SHADER, VERTEX);
  function compiled(kind, source) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }
  const programs = Object.entries(PASSES).map(([name, source]) => {
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, compiled(gl.FRAGMENT_SHADER, HEAD + source));
    gl.bindAttribLocation(program, 0, "p");
    gl.linkProgram(program);
    return [name, program];
  });
  await translated(gl, programs.map(([, program]) => program));
  const passes = {};
  for (const [name, program] of programs) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(name, gl.getProgramInfoLog(program));
      return canvas.remove();
    }
    const places = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const found = gl.getActiveUniform(program, i).name;
      places[found] = gl.getUniformLocation(program, found);
    }
    passes[name] = { program, places };
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function field(w, h) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame, w, h };
  }
  const pair = (w, h) => ({ now: field(w, h), next: field(w, h), swap() { [this.now, this.next] = [this.next, this.now]; } });

  /** Draws one pass into `to`, or onto the page. */
  function pass(name, to, a, b, values = {}) {
    const { program, places } = passes[name];
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.frame : null);
    gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
    [a, b].forEach((source, unit) => {
      if (!source) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, source.texture);
      gl.uniform1i(places[unit ? "b" : "a"], unit);
    });
    if (places.px) gl.uniform2f(places.px, 1 / a.w, 1 / a.h);
    for (const [key, value] of Object.entries(values)) {
      if (!places[key]) continue;
      if (typeof value === "number") gl.uniform1f(places[key], value);
      else gl[`uniform${key.endsWith("]") ? 4 : value.length}fv`](places[key], value);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let frame = 0;
  let next = () => {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  };

  let flow, ink, press, curl, spread;
  let ratio = 1;
  let sharp = 0.5;
  function measure() {
    ratio = innerWidth / innerHeight;
    canvas.width = Math.max(1, Math.round(innerWidth * sharp));
    canvas.height = Math.max(1, Math.round(innerHeight * sharp));
    const grid = (n) => (ratio > 1 ? [Math.round(n * ratio), n] : [n, Math.round(n / ratio)]);
    if (flow && Math.abs(flow.now.w / flow.now.h - ratio) < 0.05) return;
    for (const old of [flow, ink, press].filter(Boolean).flatMap((f) => [f.now, f.next]).concat([curl, spread].filter(Boolean))) {
      gl.deleteTexture(old.texture);
      gl.deleteFramebuffer(old.frame);
    }
    [flow, press] = [pair(...grid(112)), pair(...grid(112))];
    ink = pair(...grid(300));
    [curl, spread] = [field(...grid(112)), field(...grid(112))];
  }

  function stir(x, y, dx, dy, much, wide = 0.0016) {
    pass("splat", flow.next, flow.now, null, { at: [x, y], what: [dx, dy, 0], wide, ratio });
    flow.swap();
    pass("splat", ink.next, ink.now, null, { at: [x, y], what: [much, much, much], wide: wide * 0.7, ratio });
    ink.swap();
  }

  function flowOn(dt) {
    pass("curl", curl, flow.now);
    pass("swirl", flow.next, flow.now, curl, { dt });
    flow.swap();
    pass("spread", spread, flow.now);
    for (let i = 0; i < 14; i++) {
      pass("press", press.next, press.now, spread);
      press.swap();
    }
    pass("settle", flow.next, flow.now, press.now);
    flow.swap();
    pass("carry", flow.next, flow.now, flow.now, { dt, fade: 0.35 });
    flow.swap();
    // The ink is finer than the flow, so the step is measured in cells of the flow.
    pass("carry", ink.next, flow.now, ink.now, { dt, fade: 0.55 });
    ink.swap();
  }

  const rings = Array.from({ length: 6 }, () => [0, 0, 99, 0]);
  let ring = 0;
  function ripple(x, y, strength) {
    rings[ring++ % rings.length] = [x, y, 0, strength];
  }

  const pointer = { x: 0.7, y: 0.6, moved: false, dx: 0, dy: 0, walked: 0 };
  addEventListener("pointermove", (event) => {
    const x = event.clientX / innerWidth;
    const y = 1 - event.clientY / innerHeight;
    if (pointer.known) {
      pointer.dx += x - pointer.x;
      pointer.dy += y - pointer.y;
      pointer.walked += Math.hypot((x - pointer.x) * ratio, y - pointer.y);
      pointer.moved = true;
    }
    Object.assign(pointer, { x, y, known: true });
    // A small ring every so often, like a hand drawn through water.
    if (pointer.walked > 0.28) {
      pointer.walked = 0;
      ripple(x, y, 0.32);
    }
  }, { passive: true });
  addEventListener("pointerdown", (event) => {
    const [x, y] = [event.clientX / innerWidth, 1 - event.clientY / innerHeight];
    ripple(x, y, 1);
    if (!still.matches) for (let i = 0; i < 6; i++) stir(x, y, Math.cos(i * 1.05) * 420, Math.sin(i * 1.05) * 420, 0.14, 0.0022);
    next();
  }, { passive: true });
  burst = () => {
    if (still.matches || !flow) return;
    ripple(0.77, 0.58, 1);
    for (let i = 0; i < 10; i++) stir(0.77 + Math.cos(i * 0.63) * 0.07, 0.58 + Math.sin(i * 0.63) * 0.07 * ratio, Math.cos(i * 0.63) * 700, Math.sin(i * 0.63) * 700, 0.2, 0.003);
    next();
  };

  let before = 0;
  let slow = 0;
  function draw(now) {
    frame = 0;
    const passed = Math.min(0.033, (now - before) / 1000 || 0.016);
    // A computer that cannot keep up gets a coarser picture instead of a slower page.
    slow = now - before > 30 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 50 && sharp > 0.25) {
      sharp *= 0.7;
      slow = 0;
      measure();
    }
    before = now;
    const time = still.matches ? 12 : 12 + now / 1000;
    if (!still.matches) {
      if (pointer.moved) {
        stir(pointer.x, pointer.y, pointer.dx * 5200, pointer.dy * 5200, Math.min(0.34, 0.04 + Math.hypot(pointer.dx, pointer.dy) * 6));
        Object.assign(pointer, { moved: false, dx: 0, dy: 0 });
      }
      // Two wisps that circle the sigil on their own while it is on the page.
      const up = scrollY / innerHeight;
      for (const turn of up < 0.9 ? [0, Math.PI] : []) {
        const angle = time * 0.75 + turn;
        const reach = 0.3 + 0.03 * Math.sin(time * 1.7 + turn);
        stir(0.77 + (Math.cos(angle) * reach) / ratio, 0.56 + up + Math.sin(angle) * reach, -Math.sin(angle) * 85, Math.cos(angle) * 85, 0.013, 0.0007);
      }
      flowOn(passed);
      for (const r of rings) r[2] += passed;
      flare *= Math.exp(-passed * 3.2);
    }
    pass("show", null, ink.now, flow.now, { size: [canvas.width, canvas.height], time, flare: still.matches ? 0 : flare, scroll: scrollY / innerHeight, "rings[0]": rings.flat() });
    if (!still.matches) next();
  }
  measure();
  next();
  addEventListener("resize", () => { measure(); next(); });
  addEventListener("scroll", next, { passive: true });
  document.addEventListener("visibilitychange", next);
  still.addEventListener("change", next);
  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    next = () => {};
    burst = () => {};
    canvas.remove();
  });
}
