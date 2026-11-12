// Wave lines: a field of horizontal ink lines that ripple like contour lines and bulge away from the pointer.
// Written from a description of the behaviour (docs/research/peabodyhouse-engine-notes.md), not from anyone's source.
// Canvas 2D, pure TypeScript, no DOM except the canvas it is given.

const SPACING = 10; // px between lines
const STEP = 6; // px between samples along a line
const MOUSE_RADIUS = 60; // px, both across and along
const MOUSE_PUSH = 12.5; // px
const CHASE = 0.2; // how fast a line follows its target offset, per frame
const DECAY = 0.9; // how fast the target fades back, per frame
const SLEEP = 0.05; // px: under this everywhere, stop drawing

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return hash(xi, yi) * (1 - u) * (1 - v) + hash(xi + 1, yi) * u * (1 - v) + hash(xi, yi + 1) * (1 - u) * v + hash(xi + 1, yi + 1) * u * v;
}
function fbm(x: number, y: number): number {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < 2; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}
/** Domain-warped noise in 0..1: the swirling shape the lines take. */
function warped(x: number, y: number): number {
  const qx = fbm(x, y), qy = fbm(x + 5.2, y + 1.3);
  const rx = fbm(x + 1.35 * qx + 1.7, y + 1.35 * qy + 9.2), ry = fbm(x + 1.35 * qx + 8.3, y + 1.35 * qy + 2.8);
  return fbm(x + 0.9 * rx, y + 0.9 * ry);
}

export interface WaveOptions {
  seed?: [number, number];
  /** Strength of the swirl as a multiple of the line spacing. Default 20. */
  amplitude?: number;
  /** Where the lines are flat: "top" fades the swirl in from the top edge, "both" is full strength everywhere. */
  fade?: "top" | "both";
  color?: string;
}

export interface WaveField {
  /** Pointer position in CSS px relative to the canvas, or null when it has left. */
  pointer(x: number, y: number): void;
  setColor(c: string): void;
  setPaused(p: boolean): void;
  setVisible(v: boolean): void;
  destroy(): void;
}

export function createWaveField(canvas: HTMLCanvasElement, opts: WaveOptions = {}): WaveField {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { pointer() {}, setColor() {}, setPaused() {}, setVisible() {}, destroy() {} };
  const g = ctx;
  const seed = opts.seed ?? [885.1, 357.3];
  const amplitude = (opts.amplitude ?? 20) * SPACING;
  let color = opts.color ?? "#1e1914";
  let w = 0, h = 0, dpr = 1;
  let rows = 0, cols = 0;
  let base: Float32Array = new Float32Array(0); // resting y of every sample, rows x cols
  let offset: Float32Array = new Float32Array(0); // current pointer push per line
  let target: Float32Array = new Float32Array(0);
  let px = -9999, py = 0, pxSmooth = -9999;
  let raf = 0, visible = true, paused = false, dirty = true;
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function build() {
    rows = Math.max(12, Math.round(h / SPACING) + 1);
    cols = Math.max(2, Math.ceil(w / STEP) + 1);
    base = new Float32Array(rows * cols);
    offset = new Float32Array(rows);
    target = new Float32Array(rows);
    const cos = Math.cos(0.45), sin = Math.sin(0.45);
    const minGap = SPACING * 0.5;
    for (let c = 0; c < cols; c++) {
      const x = c * STEP;
      let prev = -Infinity;
      for (let r = 0; r < rows; r++) {
        const y = r * SPACING;
        const nx = (x * cos + y * sin) / 470 + seed[0];
        const ny = (y * cos - x * sin) / 1000 + seed[1];
        const n = (warped(nx, ny) - 0.5) * 2;
        // the swirl is calm at the very top and bottom so the field meets its frame cleanly
        const t = r / (rows - 1);
        const edge = opts.fade === "both" ? 1 : Math.min(1, t / 0.12) * Math.min(1, (1 - t) / 0.08);
        let yy = y + n * amplitude * edge * (0.4 + 0.9 * t);
        yy = Math.max(yy, prev + minGap); // lines never touch or cross
        prev = yy;
        base[r * cols + c] = yy;
      }
    }
    dirty = true;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nw = Math.round(rect.width), nh = Math.round(rect.height);
    if (nw === 0 || nh === 0 || (nw === w && nh === h)) return;
    w = nw;
    h = nh;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    build();
    schedule();
  }

  function aim() {
    if (px < 0 || px > w || py < 0 || py > h || !cols) return;
    const c = Math.min(cols - 1, Math.max(0, Math.round(px / STEP)));
    for (let r = 0; r < rows; r++) {
      const d = base[r * cols + c]! - py;
      target[r] = Math.sign(d) * MOUSE_PUSH * Math.exp(-(d * d) / (MOUSE_RADIUS * MOUSE_RADIUS));
    }
  }

  function settled(): boolean {
    for (let r = 0; r < rows; r++) if (Math.abs(target[r]!) > SLEEP || Math.abs(offset[r]!) > SLEEP) return false;
    return true;
  }

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.strokeStyle = color;
    g.lineCap = "round";
    g.lineJoin = "round";
    const sig2 = MOUSE_RADIUS * MOUSE_RADIUS;
    for (let r = 0; r < rows; r++) {
      // thinner on steep flanks, like a pen that lifts where the line climbs
      g.lineWidth = 1.5;
      g.beginPath();
      for (let c = 0; c < cols; c++) {
        const x = c * STEP;
        const dx = x - pxSmooth;
        const y = base[r * cols + c]! + offset[r]! * Math.exp(-(dx * dx) / sig2);
        if (c === 0) g.moveTo(x, y);
        else {
          const px0 = (c - 1) * STEP;
          const dx0 = px0 - pxSmooth;
          const y0 = base[r * cols + c - 1]! + offset[r]! * Math.exp(-(dx0 * dx0) / sig2);
          g.quadraticCurveTo(px0, y0, (px0 + x) / 2, (y0 + y) / 2);
        }
      }
      g.stroke();
    }
    dirty = false;
  }

  function frame() {
    raf = 0;
    if (!visible || paused || document.hidden) return;
    pxSmooth += (px - pxSmooth) * 0.35;
    if (pxSmooth < -9000) pxSmooth = px;
    aim();
    for (let r = 0; r < rows; r++) {
      offset[r] = offset[r]! + (target[r]! - offset[r]!) * CHASE;
      target[r] = target[r]! * DECAY;
    }
    draw();
    if (!settled()) raf = requestAnimationFrame(frame);
  }
  function schedule() {
    if (raf || !visible || paused) return;
    if (reduced) {
      if (dirty) draw();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  draw();

  return {
    pointer(x, y) {
      if (reduced) return;
      px = x;
      py = y;
      schedule();
    },
    setColor(c) {
      color = c;
      draw();
    },
    setPaused(p) {
      paused = p;
      if (!p) schedule();
    },
    setVisible(v) {
      visible = v;
      if (v) {
        if (dirty) draw();
        schedule();
      }
    },
    destroy() {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    },
  };
}
