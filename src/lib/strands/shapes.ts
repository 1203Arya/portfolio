import benchmarks from "../../../data/benchmarks.json" with { type: "json" };
import metro from "../../../data/metro.json" with { type: "json" };

/** Every scene gives each strand the same data, so any shape can blend into any other. */
export type Grid = { strands: number; points: number };
export type Rect = { x: number; y: number; w: number; h: number };
/** `stage` is the drawing area. `W` and `H` are the frame it sits in, in CSS pixels. */
export type Frame = { W: number; H: number; stage: Rect; phone: boolean };
export type Shape = {
  /** x, y, z, width */
  pos: Float32Array;
  /** opacity, trace (0.5 = only yellow underground), cost, delay */
  ink: Float32Array;
  view?: { x: number; y: number; scale: number };
};
type Point = { x: number; y: number; z?: number; w?: number; o?: number; trace?: number; cost?: number; delay?: number };

/** R19, the query that fell from 9,226.7 ms, is the strand that becomes the trace. */
export const TRACE = 18;

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
const between = (t: number, a: number, b: number) => ease((t - a) / (b - a));

function draw(grid: Grid, at: (i: number, t: number) => Point): Shape {
  const { strands, points } = grid;
  const pos = new Float32Array(strands * points * 4);
  const ink = new Float32Array(strands * points * 4);
  for (let i = 0; i < strands; i++) {
    for (let j = 0; j < points; j++) {
      const p = at(i, j / (points - 1));
      const k = (i * points + j) * 4;
      pos[k] = p.x;
      pos[k + 1] = p.y;
      pos[k + 2] = p.z ?? 0;
      pos[k + 3] = p.w ?? 1;
      ink[k] = p.o ?? 0.6;
      ink[k + 1] = p.trace ?? (i === TRACE ? 1 : 0);
      ink[k + 2] = p.cost ?? 0;
      ink[k + 3] = p.delay ?? 0;
    }
  }
  return { pos, ink };
}

/** Rank of strand `i` among `count` visible ones, with the trace placed at `traceRank`. */
function rank(i: number, count: number, traceRank: number) {
  if (i === TRACE) return traceRank;
  const r = (i < TRACE ? i : i - 1) % (count - 1);
  return r < traceRank ? r : r + 1;
}
const visible = (i: number, count: number) => i === TRACE || (i < TRACE ? i : i - 1) < count - 1;

/** Scene 1. `inkAt` returns how much of the name covers a point, from 0 to 1. */
export function name(grid: Grid, f: Frame, waterline: number, size: number, inkAt: (x: number, y: number) => number): Shape {
  const N = grid.strands;
  // Keep the strands close enough together to draw the letters.
  const band = Math.min(f.stage.h, size * 1.72);
  const top = f.stage.y + (f.stage.h - band) / 2;
  const gap = band / (N - 1);
  const split = 0.8;
  return draw(grid, (i, t) => {
    const u = i / (N - 1);
    const y0 = top + i * gap;
    const down = lerp(f.phone ? 0.91 : 0.86, f.phone ? 0.99 : 0.965, u) * f.W;
    const r = f.phone ? 16 : 56;
    const last = f.H + 40;
    const land = lerp(f.phone ? 0.86 : 0.77, f.phone ? 0.5 : 0.6, u) * f.W;
    if (t < split) {
      const x = lerp(-10, down - r, t / split);
      const ink = inkAt(x, y0);
      return { x, y: y0 - ink * gap * 0.3, w: 1 + ink * (gap * 0.8 - 1), o: lerp(0.42, 1, ink), trace: i === TRACE ? 0.5 : 0 };
    }
    const s = (t - split) / (1 - split);
    const turn = 0.16;
    if (s < turn) {
      const a = (s / turn) * (Math.PI / 2);
      return { x: down - r + Math.sin(a) * r, y: y0 + r - Math.cos(a) * r, w: 1, o: 0.42, trace: i === TRACE ? 0.5 : 0 };
    }
    const v = (s - turn) / (1 - turn);
    const y = lerp(y0 + r, last, v);
    const fall = ease((y - waterline + f.H * 0.06) / (last - waterline + f.H * 0.06));
    return {
      x: lerp(down, land, fall),
      y,
      w: i === TRACE ? lerp(1, 3.5, clamp((y - waterline + 30) / 60)) : 1,
      o: y > waterline ? (i === TRACE ? 1 : 0.6) : 0.42,
      trace: i === TRACE ? 0.5 : 0,
    };
  });
}

/** Scene 2. The strands hang as one slowly turning rope. */
export function fall(grid: Grid, f: Frame): Shape {
  const { stage: s } = f;
  const cx = s.x + s.w * 0.5;
  return draw(grid, (i, t) => {
    const a = (rank(i, grid.strands, 0) / grid.strands) * TAU;
    const turn = a + t * Math.PI * 1.9 + 0.5;
    const waist = 0.16 + 0.84 * Math.pow(Math.abs(Math.cos(t * Math.PI * 1.25 + 0.35)), 1.4);
    const depth = Math.sin(turn);
    return {
      x: cx + Math.sin(t * 3.4 + 0.4) * s.w * 0.1 + Math.cos(turn) * s.w * 0.36 * waist,
      y: lerp(-60, f.H + 60, t),
      w: i === TRACE ? 4 : 1 + 0.5 * (depth + 1),
      o: i === TRACE ? 1 : lerp(0.22, 0.85, (depth + 1) / 2),
      delay: 1 - t,
    };
  });
}

/** Scene 3. All 30 benchmark queries on one linear scale, in milliseconds. */
export const queries = benchmarks.queries;
export const longest = Math.max(...queries.map((q) => q.before));
export const longestAfter = Math.max(...queries.map((q) => q.after));
const SLOWER = new Set(["W04", "R25"]);
export const queryY = (f: Frame, id: string) => f.stage.y + ((queries.findIndex((q) => q.id === id) + 0.5) / queries.length) * f.stage.h;

export function bars(grid: Grid, f: Frame, step: "before" | "after" | "cost" | "zoom"): Shape {
  const { stage: s } = f;
  const scale = step === "zoom" ? longestAfter : longest;
  return draw(grid, (i, t) => {
    const q = queries[i];
    if (!q) {
      const axis = i === queries.length;
      // Where the slow query used to reach.
      if (i === queries.length + 1) return { x: lerp(s.x, s.x + s.w, t), y: queryY(f, "R19"), w: 1.2, o: step === "before" || step === "zoom" ? 0 : 0.6 };
      return { x: s.x - 6, y: lerp(s.y, s.y + s.h, t), w: 1, o: axis ? 0.45 : 0 };
    }
    const slower = SLOWER.has(q.id);
    const ms = step === "before" || (step === "after" && slower) ? q.before : q.after;
    const trace = i === TRACE;
    // Marks are never narrower than 2 px, so the short ones can be seen at all.
    const len = Math.max(2, (ms / scale) * s.w);
    const mark = clamp(8 - len, 0, 6);
    return {
      x: s.x + len * t,
      y: s.y + ((i + 0.5) / queries.length) * s.h,
      w: (trace ? 4 : 2) + mark,
      o: trace ? 1 : 0.85,
      cost: slower && (step === "cost" || step === "zoom") ? 1 : 0,
      delay: trace ? 0 : 0.4,
    };
  });
}

/** Scene 4. The strands stop at the phone until there is an answer. */
export type Answer = "wait" | "both" | "approve" | "deny";
export function gate(grid: Grid, f: Frame, answer: Answer, box: Rect): Shape {
  const count = Math.min(22, grid.strands);
  const { stage: s } = f;
  const pass = answer === "approve" ? count : answer === "deny" ? 0 : Math.round(count * 0.55);
  const mid = box.x + box.w / 2;
  return draw(grid, (i, t) => {
    const r = rank(i, count, 5);
    const u = r / (count - 1);
    const seen = visible(i, count);
    const trace = i === TRACE;
    const base: Partial<Point> = { w: trace ? 4 : 1.1, o: seen ? (trace ? 1 : 0.62) : 0, delay: t * 0.8 };
    const inY = lerp(s.y + s.h * 0.3, s.y + s.h * 0.74, u) + Math.sin(u * 3 + 1) * 8;
    const boxY = lerp(box.y + box.h * 0.2, box.y + box.h * 0.62, u);
    const left = (v: number): Point => ({
      x: lerp(-20, box.x + 6, v),
      y: lerp(inY, boxY, between(v, 0.35, 1)) + Math.sin(v * 5 + u * 1.4) * 9 * (1 - v),
      ...base,
    });
    if (answer === "wait") return left(t);
    if (t < 0.45) return left(t / 0.45);
    if (t < 0.52) return { x: lerp(box.x + 6, box.x + box.w - 6, (t - 0.45) / 0.07), y: boxY, ...base };
    const v = (t - 0.52) / 0.48;
    if (r < pass) {
      const k = pass > 1 ? r / (pass - 1) : 0;
      const outY = answer === "approve" ? lerp(s.y + s.h * 0.02, s.y + s.h * 0.92, k) : lerp(s.y - s.h * 0.02, s.y + s.h * 0.24, k);
      return { x: lerp(box.x + box.w - 6, f.W + 20, v), y: lerp(boxY, outY, between(v, 0, 0.75)), ...base };
    }
    const k = (r - pass) / Math.max(1, count - pass - 1);
    const reach = (f.phone ? 0.2 : 0.13) * f.W * (0.65 + 0.35 * Math.sin(k * 9 + 1) ** 2);
    const outY = lerp(s.y + s.h * 0.66, s.y + s.h * 0.98, k);
    const end = v > 0.9;
    return {
      x: lerp(box.x + box.w - 6, mid + box.w / 2 + reach, 1 - (1 - v) ** 1.6),
      y: lerp(boxY, outY, between(v, 0.02, 1)),
      ...base,
      w: end ? 4 : base.w,
      cost: end ? 1 : 0,
    };
  });
}

/** Scene 5. Twelve lines in 3D, from the smoothed drawing copy in data/metro.json. */
export type Station = { name: string; line: string; x: number; y: number; z: number };
const lines = [...metro].sort((a, b) => (a.code === "YL" ? -1 : b.code === "YL" ? 1 : 0));
const LEVEL = 0.05;
export const stations: Station[] = lines.flatMap((l) =>
  l.stations.map(([n, x, z, level]) => ({ name: n as string, line: l.name, x: x as number, y: (level as number) * LEVEL, z: z as number })),
);
export function network(grid: Grid, f: Frame): Shape {
  const per = Math.max(1, Math.floor(Math.min(48, grid.strands) / lines.length));
  const scale = Math.min(f.stage.w * (f.phone ? 0.7 : 0.56), f.stage.h * (f.phone ? 0.62 : 0.8));
  const shape = draw(grid, (i, t) => {
    const r = rank(i, grid.strands, 0);
    const l = lines[r % lines.length];
    const lane = Math.floor(r / lines.length);
    const seen = lane < per;
    const at = t * (l.stations.length - 1);
    const a = Math.min(l.stations.length - 2, Math.floor(at));
    const [, ax, az, al] = l.stations[a] as [string, number, number, number];
    const [, bx, bz, bl] = l.stations[a + 1] as [string, number, number, number];
    const k = at - a;
    const stop = Math.max(0, 1 - (Math.min(k, 1 - k) * l.stations.length) / 9);
    const yellow = l.code === "YL";
    const main = lane === 0;
    const spread = (lane - (per - 1) / 2) * 2.4;
    return {
      x: lerp(ax, bx, k) * scale + spread,
      y: lerp(al, bl, k) * LEVEL * scale + spread * 0.7,
      z: lerp(az, bz, k) * scale + spread,
      w: main ? (yellow ? 4 : 1.8) + stop * (f.phone ? 2 : yellow ? 4 : 3) : 1,
      o: seen ? (yellow ? 1 : main ? 0.85 : 0.34) : 0,
      trace: yellow && seen ? 1 : 0,
      delay: r / grid.strands,
    };
  });
  shape.view = { x: f.stage.x + f.stage.w * 0.5, y: f.stage.y + f.stage.h * (f.phone ? 0.42 : 0.38), scale };
  return shape;
}

/** Scene 6. Four bundles, one for each person. The third is Aryaman's. */
export const OWN = 2;
export function weave(grid: Grid, f: Frame, focus: number | null = null, down = false, end: [number, number] = [0.2, 0.8]): Shape {
  const per = Math.floor(Math.min(44, grid.strands) / 4);
  const { stage: s } = f;
  const middle = [2, 0, 3, 1];
  const across = down ? s.w : s.h;
  return draw(grid, (i, t) => {
    const r = rank(i, per * 4, OWN * per + Math.floor(per / 2));
    const seen = visible(i, per * 4);
    const g = Math.floor(r / per);
    const k = (r % per) - (per - 1) / 2;
    const start = g / 3;
    const swap = lerp(0.2, 0.8, middle[g] / 3);
    const lane = t < 0.62 ? lerp(start * 0.86 + 0.07, swap, between(t, 0.2, 0.62)) : lerp(swap, lerp(end[0], end[1], start), between(t, 0.62, 1));
    const pinch = 1 - 0.55 * Math.sin(clamp((t - 0.15) / 0.85) * Math.PI);
    const c = lane * across + k * (f.phone ? 2.6 : 3.4) * pinch + Math.sin(t * 6 + g) * across * 0.012;
    const own = g === OWN;
    const on = focus === null ? own : focus === g;
    const trace = i === TRACE;
    const w = trace ? 5 : own ? 1.9 : 1.4;
    const o = !seen ? 0 : trace ? (focus === null || on ? 1 : 0.5) : on ? 0.95 : focus === null ? 0.34 : 0.16;
    return down
      ? { x: s.x + c, y: lerp(s.y, s.y + s.h + 8, t), w, o, delay: g / 4 }
      : { x: lerp(s.x, s.x + s.w + 8, t), y: s.y + c, w, o, delay: g / 4 };
  });
}

/** Scene 7. Thin rules between the statements, with the trace beside the open one. */
export function rules(grid: Grid, f: Frame, ys: number[], open: number): Shape {
  const staff = Math.min(13, grid.strands);
  return draw(grid, (i, t) => {
    const r = rank(i, grid.strands, Math.floor(staff / 2));
    const trace = i === TRACE;
    if (r < staff) {
      const k = r - Math.floor(staff / 2);
      const y = open < 0 ? ys[ys.length - 1] : ys[open];
      const flare = 1 + 1.1 * Math.sin(t * Math.PI * 2 + 0.6) ** 2;
      return { x: lerp(0, f.W, t), y: y + k * 2.6 * flare + Math.sin(t * 7) * 2.5, w: trace ? 4 : 1, o: trace ? 1 : 0.5, delay: t };
    }
    const q = r - staff;
    return { x: lerp(f.stage.x, f.stage.x + f.stage.w, t), y: ys[q % ys.length], w: 1, o: q < ys.length ? 0.5 : 0, delay: t };
  });
}

/** Scene 8. A spine with strands leaving it for each entry. The trace runs the full length. */
export function branches(grid: Grid, f: Frame, spine: number, entries: { x: number; y: number }[]): Shape {
  const N = grid.strands;
  const n = entries.length;
  // How far the bundle reaches up past the first entry.
  const above = f.phone ? 0 : 260;
  return draw(grid, (i, t) => {
    if (i === TRACE) return { x: spine, y: lerp(-above, f.H, t), w: 5, o: 1 };
    const r = rank(i, N, 0) - 1;
    const e = r % n;
    const depth = Math.floor(r / n);
    const to = entries[e];
    const side = Math.sign(to.x - spine) || 1;
    // Strands for later entries stay closest to the spine, so the bundle thins from the outside.
    const later = entries.filter((o, k) => k > e && (Math.sign(o.x - spine) || 1) === side).length;
    const lane = spine + side * (f.phone ? 5 + (later * 6.2 + depth) * 0.75 : 8 + (later * 7.6 + depth) * 3);
    const bend = Math.min(70, Math.abs(to.x - lane) * 0.9);
    const y1 = to.y + depth * 3;
    const run = Math.abs(to.x - lane);
    const total = y1 + above + run;
    const d = t * total;
    const corner = y1 + above - bend;
    if (d < corner) return { x: lane, y: d - above, w: 1, o: 0.42 };
    const v = clamp((d - corner) / (total - corner));
    const a = ease(v);
    return { x: lerp(lane, to.x, v ** 1.7), y: lerp(y1 - bend, y1, 1 - (1 - a) ** 2.2), w: 1, o: 0.55 };
  });
}

/** Scene 9. Every strand gathers into one line under the email address. */
export function gather(grid: Grid, f: Frame, line: { x: number; y: number; w: number }): Shape {
  const N = grid.strands;
  const end = line.x + line.w;
  return draw(grid, (i, t) => {
    const u = rank(i, N, Math.floor(N / 2)) / (N - 1);
    const from = f.phone ? lerp(0.45, 1.15, u) * f.W : lerp(0.52, 1.12, u) * f.W;
    const trace = i === TRACE;
    const w = trace ? 5 : 1.1;
    const turn = 0.66;
    if (t < turn) {
      const v = t / turn;
      const k = 1 - v;
      const swing = f.phone ? f.W * 0.1 : f.W * 0.14;
      // Cubic Bezier from the top edge into the right-hand end of the line.
      const x = k ** 3 * from + 3 * k * k * v * (from + 30) + 3 * k * v * v * (end + swing) + v ** 3 * end;
      const y = k ** 3 * -60 + 3 * k * k * v * (line.y * 0.55) + 3 * k * v * v * line.y + v ** 3 * line.y;
      return { x, y, w, o: trace ? 1 : 0.5, delay: 1 - t };
    }
    return { x: lerp(end, line.x, (t - turn) / (1 - turn)), y: line.y, w: trace ? 5 : 1.4, o: trace ? 1 : 0.4, delay: 1 - t };
  });
}

/** The 404 page. One strand has come loose. */
export function loose(grid: Grid, f: Frame): Shape {
  const { stage: s } = f;
  return draw(grid, (i, t) => {
    const u = rank(i, grid.strands, Math.floor(grid.strands / 2)) / (grid.strands - 1);
    if (i !== TRACE) return { x: lerp(-10, f.W + 10, t), y: s.y + u * s.h, w: 1, o: 0.4 };
    const loop = between(t, 0.35, 0.65);
    const a = loop * TAU;
    return {
      x: lerp(-10, f.W * 0.8, t) + Math.sin(a) * s.h * 0.35,
      y: s.y + s.h / 2 - (1 - Math.cos(a)) * s.h * 0.3 + between(t, 0.7, 1) * s.h * 0.8,
      w: 5,
      o: 1,
    };
  });
}
