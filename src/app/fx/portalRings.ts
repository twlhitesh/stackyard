// The portal: thirty rings of words turning around a centre, drawn with WebGL2 (one instanced draw call).
//
// Behaviour studied on contentarchitecture.dev (see docs/research/contentarchitecture-notes.md): rings of glyphs that
// turn at their own speed, letters that melt into dots under the pointer, a hold that tightens and trembles the rings,
// and a release that sends a ripple out from the middle. The code, the words, the palette and the shaders here are
// written for Stackyard; nothing is copied.
//
// No DOM beyond the canvas it is given. The page decides what the gestures mean (see Portal.tsx).

const PHRASE = "ON MOUSEUP GO TO NEXT CARD.";
const DOT = PHRASE.indexOf(".");
const LETTERS = [...PHRASE].map((_, i) => i).filter((i) => i !== DOT);
const COLS = 8;
const ROWS = Math.ceil(PHRASE.length / COLS);
const CELL = 64;

const RINGS = 28;
const MAX_RIPPLES = 8;
const REF_PX = 1080; // glyph sizes are given for a 1080px stage and scale with the panel
const RIPPLE_S = 1.8;
const RIPPLE_REACH = 1.6;
const RIPPLE_WIDTH = 0.85;
const HOLD_S = 0.9; // how long a hold takes to charge
const ENTRANCE_FADE_S = 0.5;
const ENTRANCE_REACH = 1.5;

export type Phase = "idle" | "holding" | "charged";

export interface PortalHooks {
  /** the hold changed phase */
  onPhase?: (p: Phase) => void;
  /** how charged the hold is, 0..1, every frame it changes */
  onCharge?: (c: number) => void;
  /** the pointer was released: after a full hold this is the "go" signal */
  onRelease?: (charged: boolean) => void;
}

export interface Portal {
  play(): void; // start the entrance (rings appear from the middle outward)
  pointerMove(x: number, y: number): void;
  pointerEnter(x: number, y: number): void;
  pointerLeave(): void;
  pointerDown(): void;
  pointerUp(): void;
  pointerCancel(): void;
  /** scroll position in px, used for the slow zoom and for spinning the rings when the page moves fast */
  setScroll(px: number): void;
  /** zoom into the centre; resolves when done */
  dive(ms: number): Promise<void>;
  /** a ripple from the middle without a hold (a quick click) */
  ping(strength?: number): void;
  destroy(): void;
}

// ---------- small maths ----------
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
/** inverse of smoothstep on 0..1 */
const invSmooth = (y: number) => 0.5 - Math.sin(Math.asin(clamp(1 - 2 * y, -1, 1)) / 3);
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const wrapAngle = (a: number) => {
  const t = (a + Math.PI) % (Math.PI * 2);
  return (t < 0 ? t + Math.PI * 2 : t) - Math.PI;
};

// ---------- the rings ----------
interface RingSpec {
  radius: number;
  speed: number;
  size: number;
  count: number;
}

function buildRings(): { specs: RingSpec[]; data: Float32Array; count: number } {
  const rand = rng(0x57ac4a);
  const specs: RingSpec[] = [];
  let total = 0;
  for (let i = 0; i < RINGS; i++) {
    const a = i / (RINGS - 1);
    const radius = 0.06 + 1.39 * a;
    const size = 14 + 16 * a;
    const speed = (i % 2 === 0 ? 1 : -1) * (0.006 + (1 - a) * 0.029);
    const count = Math.max(8, Math.floor((2 * Math.PI * radius) / (0.6 * size * (2 / REF_PX))));
    specs.push({ radius, speed, size, count });
    total += count;
  }
  const data = new Float32Array(total * 6);
  let n = 0;
  specs.forEach((ring, ri) => {
    const a = ri / (RINGS - 1);
    // letters live in one arc of the ring; the rest of it is dots
    const bandCenter = rand() < 0.15 ? rand() * Math.PI * 2 : 0.25 + (rand() - 0.5) * 0.65 * Math.PI;
    const wide = rand() < 0.1 ? 0.05 + 0.15 * rand() : 0.25 + 0.35 * a + 0.3 * rand();
    const half = Math.min(0.98, wide) * Math.PI;
    const soft = Math.PI * (0.07 + 0.13 * rand());
    // the words run round the ring with one to three empty slots between repeats
    const isLetter = new Uint8Array(ring.count);
    const letter = new Uint16Array(ring.count);
    for (let i = 0; i < ring.count; ) {
      for (let k = 0; k < LETTERS.length && i < ring.count; k++, i++) {
        isLetter[i] = 1;
        letter[i] = LETTERS[k]!;
      }
      i += 1 + Math.floor(rand() * 3);
    }
    const start = rand() * Math.PI * 2;
    const step = (Math.PI * 2) / ring.count;
    for (let i = 0; i < ring.count; i++) {
      const theta = start + i * step;
      const d = Math.abs(wrapAngle(theta - bandCenter));
      const inBand = 1 - smooth(Math.max(0, half - soft), half + soft, d);
      const show = isLetter[i] === 1 && (inBand > 0.7 || (inBand >= 0.3 && rand() < inBand));
      data[n++] = ring.radius;
      data[n++] = theta;
      data[n++] = ring.speed;
      data[n++] = show ? ring.size * (0.85 + 0.15 * inBand) : 5;
      data[n++] = show ? letter[i]! : DOT;
      data[n++] = ri;
    }
  });
  return { specs, data, count: total };
}

// ---------- the atlas: every glyph the rings use, in one texture ----------
function drawAtlas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = COLS * CELL;
  c.height = ROWS * CELL;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `400 54px "Pixelify Sans", monospace`;
  for (let i = 0; i < PHRASE.length; i++) {
    const x = (i % COLS + 0.5) * CELL, y = (Math.floor(i / COLS) + 0.55) * CELL;
    if (i === DOT) {
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    } else g.fillText(PHRASE[i]!, x, y);
  }
  return c;
}

// ---------- shaders ----------
const VERT = `#version 300 es
precision highp float;

in vec2 aPos;
in vec2 aUv;
in vec4 aRing;   // radius, start angle, speed, size in px
in vec2 aGlyph;  // atlas index, ring number

uniform float uTime;
uniform vec2 uFit;
uniform float uPx;
uniform vec2 uAtlas;
uniform float uDot;
uniform vec2 uMouse;
uniform float uMouseGlow;
uniform float uMouseReach;
uniform float uEntranceAt;
uniform float uRippleAt[${MAX_RIPPLES}];
uniform float uRippleForce[${MAX_RIPPLES}];
uniform float uCharge[${RINGS}];
uniform float uGather[${RINGS}];
uniform float uTurn[${RINGS}];
uniform float uArrive[${RINGS}];

out vec2 vUv;
out float vAlpha;
out float vOuter;

void main() {
  int ri = int(aGlyph.y + 0.5);
  float radius = aRing.x;

  // the widest ripple wave that is passing this ring right now
  float wave = 0.0;
  for (int k = 0; k < ${MAX_RIPPLES}; k++) {
    float at = uRippleAt[k];
    if (at < 0.0) continue;
    float t = (uTime - at) / ${RIPPLE_S.toFixed(2)};
    if (t < 0.0 || t >= 1.0) continue;
    float front = smoothstep(0.0, 1.0, t) * ${RIPPLE_REACH.toFixed(2)};
    float bell = 1.0 - smoothstep(0.0, ${(RIPPLE_WIDTH / 2).toFixed(3)}, abs(radius - front));
    float life = smoothstep(0.0, 0.22, t) * (1.0 - smoothstep(0.78, 1.0, t));
    wave = max(wave, bell * life * uRippleForce[k]);
  }

  float charge = uCharge[ri];
  float r = radius * (1.0 - uGather[ri] * 0.12) + wave * 0.045;
  float a = aRing.y + uTime * aRing.z + uTurn[ri];
  float c = cos(a), s = sin(a);
  vec2 at = vec2(c, s) * r;

  // under the pointer, or under a wave, letters melt into dots
  float glow = (1.0 - smoothstep(0.0, uMouseReach, length(at - uMouse))) * uMouseGlow;
  float seed = aRing.y * 7.13 + radius * 13.97;
  float luck = fract(sin(seed * 12.9898) * 43758.5453);
  float melt = step(luck, max(glow * 2.5, wave));
  // while holding, a few letters flicker to dots and back
  float tick = floor(uTime * 9.0);
  melt = max(melt, step(fract(sin(seed * 91.7 + tick * 7.31) * 43758.5453), charge * 0.15));

  float glyph = mix(aGlyph.x, uDot, melt);
  float size = mix(aRing.w, 5.0, melt) * (1.0 + wave * 0.5) * uPx;

  // the glyph's baseline follows the ring, its top points at the centre
  vec2 turned = vec2(-aPos.x * s - aPos.y * c, aPos.x * c - aPos.y * s) * size;

  // a held ring trembles
  float shiver = fract(sin(aRing.y * 91.17 + radius * 47.91) * 24634.6345);
  vec2 tremble = vec2(sin(uTime * (38.0 + shiver * 14.0) + shiver * 271.0), cos(uTime * (34.0 + shiver * 17.0) + shiver * 113.0))
    * (charge * step(shiver, 0.18) * 0.002);

  gl_Position = vec4((at + turned + tremble) * uFit, 0.0, 1.0);

  float col = mod(glyph, uAtlas.x);
  float row = floor(glyph / uAtlas.x);
  vUv = vec2((col + aUv.x) / uAtlas.x, (row + 1.0 - aUv.y) / uAtlas.y);
  vOuter = clamp(radius, 0.0, 1.2);
  vAlpha = clamp((uTime - uEntranceAt - uArrive[ri]) / ${ENTRANCE_FADE_S.toFixed(2)}, 0.0, 1.0);
}
`;

const FRAG = `#version 300 es
precision mediump float;

uniform sampler2D tAtlas;
uniform vec3 uInk;
uniform vec3 uHot;
uniform float uHeat;
uniform float uFade;

in vec2 vUv;
in float vAlpha;
in float vOuter;
out vec4 outColor;

void main() {
  float cover = texture(tAtlas, vUv).a;
  float dim = mix(0.8, 1.0, smoothstep(0.0, 0.85, vOuter));
  outColor = vec4(mix(uInk, uHot, uHeat) * dim, cover * vAlpha * uFade);
}
`;

function hex(h: string): [number, number, number] {
  const n = parseInt(h.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export interface PortalOptions extends PortalHooks {
  background: string;
  ink: string;
  hot: string;
}

/** True when this browser can draw the portal. Checked once so the page can fall back to something static. */
export function portalSupported(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

export function createPortal(host: HTMLElement, o: PortalOptions): Portal | null {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const ctx = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!ctx) return null;
  const gl: WebGL2RenderingContext = ctx;
  host.appendChild(canvas);

  // ---- program ----
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("[portal] shader failed", gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs), gl.getProgramInfoLog(prog));
    canvas.remove();
    return null;
  }
  gl.useProgram(prog);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = {
    time: U("uTime"), fit: U("uFit"), px: U("uPx"), atlas: U("uAtlas"), dot: U("uDot"), mouse: U("uMouse"),
    glow: U("uMouseGlow"), reach: U("uMouseReach"), entrance: U("uEntranceAt"), rippleAt: U("uRippleAt[0]"),
    rippleForce: U("uRippleForce[0]"), charge: U("uCharge[0]"), gather: U("uGather[0]"), turn: U("uTurn[0]"),
    arrive: U("uArrive[0]"), ink: U("uInk"), hot: U("uHot"), heat: U("uHeat"), fade: U("uFade"), tex: U("tAtlas"),
  };

  // ---- geometry ----
  const { specs, data, count } = buildRings();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const quad = new Float32Array([-0.5, -0.5, 0, 0, 0.5, -0.5, 1, 0, -0.5, 0.5, 0, 1, -0.5, 0.5, 0, 1, 0.5, -0.5, 1, 0, 0.5, 0.5, 1, 1]);
  const qb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, qb);
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
  const attr = (name: string, size: number, stride: number, offset: number, divisor: number) => {
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(loc, divisor);
  };
  attr("aPos", 2, 16, 0, 0);
  attr("aUv", 2, 16, 8, 0);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  attr("aRing", 4, 24, 0, 1);
  // aGlyph starts after the four ring floats; its stride is the whole 6-float record
  {
    const loc = gl.getAttribLocation(prog, "aGlyph");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 24, 16);
    gl.vertexAttribDivisor(loc, 1);
  }

  // ---- atlas ----
  const tex = gl.createTexture();
  const upload = () => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  upload();
  let alive = true;
  void document.fonts.ready.then(() => {
    if (!alive) return;
    upload();
    draw();
  });

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const [br, bg, bb] = hex(o.background);
  gl.clearColor(br, bg, bb, 1);
  gl.uniform1i(u.tex, 0);
  gl.uniform2f(u.atlas, COLS, ROWS);
  gl.uniform1f(u.dot, DOT);
  gl.uniform3f(u.ink, ...hex(o.ink));
  gl.uniform3f(u.hot, ...hex(o.hot));

  // ---- state ----
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let w = 1, h = 1, dpr = 1;
  let fx = 1, fy = 1;
  let time = 0, last = performance.now(), raf = 0;
  let visible = true, tabVisible = !document.hidden, entranceAt = 1e9;
  const ripples: { at: number; force: number }[] = [];
  const mouse = new Float32Array([999, 999]);
  const mouseGoal = new Float32Array([999, 999]);
  let glow = 0, glowGoal = 0;
  let holding = false, charged = false, hold = 0, heat = 0;
  let lastReleaseAt = -1;
  const charge = new Float32Array(RINGS), gather = new Float32Array(RINGS);
  const turn = new Float32Array(RINGS), turnKick = new Float32Array(RINGS), turnOut = new Float32Array(RINGS), freeze = new Float32Array(RINGS);
  const arrive = new Float32Array(specs.map((s) => ENTRANCE_REACH * invSmooth(Math.min(1, s.radius / ENTRANCE_REACH))));
  let scrollPx = 0, scrollSpeed = 0, lastScroll = 0, scrollZoom = 0, scrollTwist = 0;
  let diveT = 0, diveGoal = 0, diveDone: (() => void) | null = null, diveMs = 600;
  const rippleAt = new Float32Array(MAX_RIPPLES).fill(-1), rippleForce = new Float32Array(MAX_RIPPLES);
  let lastCharge = -1;

  const resize = () => {
    const r = host.getBoundingClientRect();
    w = Math.max(1, r.width);
    h = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const aspect = w / h;
    // radius 1 is half of the longer side, so the same rings fit a tall panel and a wide one
    [fx, fy] = aspect >= 1 ? [1, aspect] : [1 / aspect, 1];
  };
  resize();

  const toDesign = (px: number, py: number): [number, number] => {
    const nx = (px / w) * 2 - 1, ny = -((py / h) * 2 - 1);
    const z = 1 + scrollZoom + diveT * 2.2;
    return [nx / (fx * z), ny / (fy * z)];
  };

  const phaseHook = (p: Phase) => o.onPhase?.(p);

  function draw() {
    const z = 1 + scrollZoom + diveT * 2.2;
    gl.uniform1f(u.time, time);
    gl.uniform2f(u.fit, fx * z, fy * z);
    gl.uniform1f(u.px, 2 / REF_PX);
    gl.uniform2f(u.mouse, mouse[0]!, mouse[1]!);
    gl.uniform1f(u.glow, glow);
    gl.uniform1f(u.reach, 0.35);
    gl.uniform1f(u.entrance, entranceAt);
    gl.uniform1fv(u.rippleAt, rippleAt);
    gl.uniform1fv(u.rippleForce, rippleForce);
    gl.uniform1fv(u.charge, charge);
    gl.uniform1fv(u.gather, gather);
    gl.uniform1fv(u.turn, turnOut);
    gl.uniform1fv(u.arrive, arrive);
    gl.uniform1f(u.heat, heat);
    gl.uniform1f(u.fade, 1 - scrollZoom * 0.35);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
  }

  function addRipple(force: number) {
    ripples.push({ at: time, force });
    while (ripples.length > MAX_RIPPLES) ripples.shift();
  }

  const running = () => visible && tabVisible && !reduced.matches;

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;

    while (ripples[0] && time - ripples[0].at >= RIPPLE_S) ripples.shift();
    for (let i = 0; i < MAX_RIPPLES; i++) {
      rippleAt[i] = ripples[i] ? ripples[i]!.at : -1;
      rippleForce[i] = ripples[i] ? ripples[i]!.force : 0;
    }

    // pointer follows with a little lag
    glow += (glowGoal - glow) * (1 - Math.exp(-6 * dt));
    const m = 1 - Math.exp(-14 * dt);
    mouse[0] = mouse[0]! + (mouseGoal[0]! - mouse[0]!) * m;
    mouse[1] = mouse[1]! + (mouseGoal[1]! - mouse[1]!) * m;

    // hold: charge climbs while pressed, falls away after
    if (holding) {
      hold = Math.min(1, hold + dt / HOLD_S);
      heat += (hold - heat) * (1 - Math.exp(-8 * dt));
      if (!charged && hold >= 1) {
        charged = true;
        phaseHook("charged");
      }
    } else {
      hold *= Math.exp(-10 * dt);
      heat *= Math.exp(-10 * dt);
    }
    const sinceRelease = time - lastReleaseAt;
    const waveOn = lastReleaseAt >= 0 && sinceRelease < RIPPLE_S;
    const waveAt = waveOn ? RIPPLE_REACH * smooth(0, 1, sinceRelease / RIPPLE_S) + 0.425 : Infinity;
    const settle = Math.exp(-10 * dt);

    // scroll: the page moving fast spins the rings
    const sv = Math.abs(scrollPx - lastScroll) / Math.max(dt, 0.001);
    lastScroll = scrollPx;
    scrollSpeed += (Math.min(40, sv / 90) - scrollSpeed) * (1 - Math.exp(-4 * dt));
    const sz = clamp(scrollPx / (innerHeight * 0.9), 0, 1);
    scrollZoom = sz * 0.6;
    scrollTwist = sz * 1.1;

    // the dive tween
    if (diveGoal > diveT) {
      diveT = Math.min(diveGoal, diveT + dt / (diveMs / 1000));
      if (diveT >= 1 && diveDone) {
        diveDone();
        diveDone = null;
      }
    }
    const dive = diveT * diveT;
    const diveTwist = dive * 1.6;

    for (let i = 0; i < RINGS; i++) {
      const sp = specs[i]!;
      // each ring charges a little after the one inside it, so the squeeze runs outward
      const own = smooth(0, 1, hold * 1.5 - (i / RINGS) * 0.5);
      charge[i] = holding || hold > 0.002 ? own : charge[i]! * settle;
      const g = smooth(0, 1, hold) * heat;
      gather[i] = holding ? gather[i]! + (g - gather[i]!) * (1 - Math.exp(-14 * dt)) : !waveOn || waveAt >= sp.radius ? gather[i]! * settle : gather[i]!;
      freeze[i] = freeze[i]! - charge[i]! * sp.speed * dt; // a held ring stops turning

      // a ripple pushes each ring round as its wave passes
      let push = 0;
      for (const r of ripples) {
        const t = (time - r.at) / RIPPLE_S;
        if (t < 0 || t >= 1) continue;
        const front = RIPPLE_REACH * smooth(0, 1, t);
        const bell = 1 - smooth(0, 0.425, Math.abs(sp.radius - front));
        push = Math.max(push, bell * smooth(0, 0.22, t) * (1 - smooth(0.78, 1, t)) * r.force);
      }
      const dir = Math.sign(sp.speed) || 1;
      turnKick[i] = turnKick[i]! + (0.55 * push * dir + sp.speed * scrollSpeed) * dt;
      turn[i] = turn[i]! + (turnKick[i]! - turn[i]!) * (1 - Math.exp(-3 * dt));
    }
    const twist = scrollTwist + diveTwist;
    for (let i = 0; i < RINGS; i++) turnOut[i] = turn[i]! + freeze[i]! + twist;
    draw();

    if (Math.abs(hold - lastCharge) > 0.004) {
      lastCharge = hold;
      o.onCharge?.(hold);
    }
    raf = running() ? requestAnimationFrame(frame) : 0;
  }

  const start = () => {
    if (!raf && running()) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const refresh = () => (running() ? start() : (stop(), draw()));

  const ro = new ResizeObserver(() => {
    resize();
    if (!raf) draw();
  });
  ro.observe(host);
  const io = new IntersectionObserver((es) => {
    visible = es[0]?.isIntersecting ?? true;
    refresh();
  });
  io.observe(host);
  const vis = () => {
    tabVisible = !document.hidden;
    refresh();
  };
  document.addEventListener("visibilitychange", vis);
  reduced.addEventListener("change", refresh);

  if (reduced.matches) {
    time = 3; // the finished picture, nothing moves
    entranceAt = 0;
  }
  draw();
  start();

  return {
    play() {
      if (entranceAt < 1e8) return;
      entranceAt = time;
      addRipple(0.9);
      start();
    },
    pointerEnter(x, y) {
      const [dx, dy] = toDesign(x, y);
      mouseGoal[0] = mouse[0] = dx;
      mouseGoal[1] = mouse[1] = dy;
      glowGoal = 1;
    },
    pointerMove(x, y) {
      const [dx, dy] = toDesign(x, y);
      mouseGoal[0] = dx;
      mouseGoal[1] = dy;
    },
    pointerLeave() {
      glowGoal = 0;
      this.pointerCancel();
    },
    pointerDown() {
      holding = true;
      charged = false;
      phaseHook("holding");
      start();
    },
    pointerUp() {
      if (!holding) return;
      holding = false;
      const wasCharged = charged;
      if (wasCharged) {
        lastReleaseAt = time;
        addRipple(0.7 + 0.6 * heat);
      } else addRipple(0.35 + 0.4 * hold);
      charged = false;
      phaseHook("idle");
      o.onRelease?.(wasCharged);
      start();
    },
    pointerCancel() {
      if (!holding) return;
      holding = false;
      charged = false;
      phaseHook("idle");
    },
    setScroll(px) {
      scrollPx = px;
      if (!raf) draw();
    },
    ping(strength = 0.6) {
      addRipple(strength);
      start();
    },
    dive(ms) {
      if (reduced.matches) return Promise.resolve();
      diveMs = ms;
      diveGoal = 1;
      start();
      return new Promise<void>((res) => (diveDone = res));
    },
    destroy() {
      alive = false;
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
      reduced.removeEventListener("change", refresh);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
