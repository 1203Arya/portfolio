import metro from "../../../data/metro.json";

/** Strands × points along each. Every shape fills x, y, z and how freely the point sways. */
export type Grid = { n: number; m: number; trace: (i: number) => boolean };
export type Shape = (g: Grid) => Float32Array;
type P = [x: number, y: number, z: number, sway: number];

const TAU = Math.PI * 2;
const rnd = (i: number, k = 0) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const between = (a: number, b: number, v: number) => ease(Math.max(0, Math.min(1, (v - a) / (b - a))));

const fill = (at: (i: number, t: number, g: Grid) => P): Shape => (g) => {
  const out = new Float32Array(g.n * g.m * 4);
  for (let i = 0; i < g.n; i++) for (let j = 0; j < g.m; j++) out.set(at(i, j / (g.m - 1), g), (i * g.m + j) * 4);
  return out;
};

/** The bell, its rings, the folded arms inside it and the long threads underneath. */
export const medusa = fill((i, t, g) => {
  const q = i / g.n;
  const dome = (u: number, a: number): [number, number, number] => {
    const lobes = 1 + 0.045 * Math.cos(a * 16) * between(0.72, 1, u);
    const r = Math.sin(u * 1.86) * (1 + 0.1 * between(0.8, 1, u)) * lobes;
    return [Math.cos(a) * r, Math.cos(u * 1.86) * 0.86 + 0.1, Math.sin(a) * r];
  };
  if (q < 0.15 && !g.trace(i)) {
    const u = 0.14 + 0.86 * Math.sqrt(q / 0.15);
    const [x, y, z] = dome(u, t * TAU);
    return [x, y, z, 0.02];
  }
  if (q < 0.36 && !g.trace(i)) {
    const a = Math.floor(rnd(i, 3) * 5) * (TAU / 5) + (rnd(i, 1) - 0.5) * 0.7;
    const long = 1.5 + rnd(i, 2) * 1.3;
    const r = 0.1 + 0.2 * Math.sin(t * 3) + 0.07 * Math.sin(t * 26 + rnd(i, 4) * 5);
    const twist = a + t * 1.7;
    return [Math.cos(twist) * r, 0.62 - t * long, Math.sin(twist) * r, 0.05 + t * 0.35];
  }
  const a = rnd(i, 5) * TAU;
  const split = 0.34;
  if (t < split) {
    const [x, y, z] = dome(0.03 + 0.97 * (t / split), a);
    return [x, y, z, 0.02];
  }
  const v = (t - split) / (1 - split);
  const [x, y, z] = dome(1, a);
  const long = g.trace(i) ? 4.6 : 0.7 + rnd(i, 6) ** 2.2 * 3.8;
  const pull = 1 - 0.42 * between(0, 0.9, v) + 0.1 * Math.sin(v * 7 + a * 3);
  return [x * pull, y - v * long, z * pull, 0.02 + v * 0.6];
});

/** A twisting column that runs out of the top and bottom of the screen. */
export const column = fill((i, t, g) => {
  const a = (i / g.n) * TAU;
  const y = mix(2.4, -2.4, t);
  const r = 0.16 + 0.62 * Math.pow(Math.abs(Math.sin(y * 0.85 + 0.5)), 1.4) * (0.55 + 0.45 * rnd(i, 1));
  const w = a + y * 1.35;
  return [Math.cos(w) * r, y, Math.sin(w) * r, 0.06];
});

/** Open water, seen from just above. */
export const water = fill((i, t, g) => {
  const d = i / (g.n - 1);
  return [mix(-3.4, 3.4, t), 0, mix(1.7, -3.2, d), 1];
});

const stream = (open: boolean) =>
  fill((i, t, g) => {
    const q = g.trace(i) ? 0.5 + (rnd(i, 9) - 0.5) * 0.12 : i / (g.n - 1);
    const lane = (q - 0.5) * 0.72;
    const deep = (rnd(i, 2) - 0.5) * 0.5;
    const x = mix(-2.9, 2.9, t);
    if (x < 0) {
      const far = between(0, -2.6, x);
      return [x, lane * (1 + far * 2.6) + Math.sin(x * 1.5 + i) * 0.03 * far, deep * (1 + far * 2.4), 0.02 + far * 0.12];
    }
    const far = x / 2.9;
    if (open) return [x, lane * (1 + ease(far) * 4.2), deep * (1 + far * 4), 0.02 + far * 0.2];
    // Turned away: each strand bends and drops.
    const stop = 0.12 + rnd(i, 4) * 0.55;
    const v = Math.min(1, x / stop);
    const drop = Math.max(0, far - stop / 2.9);
    return [v * stop + drop * (0.35 + rnd(i, 5) * 0.5), lane - v * v * 0.15 - drop * 2.6 * (0.6 + rnd(i, 6)), deep * (1 + far), 0.03 + drop * 0.2];
  });
export const approve = stream(true);
export const deny = stream(false);

/** The metro network from the project's own data, one bundle of strands to each line. */
export const network: Shape = (g) => {
  const lines = metro.map((l) => {
    const p = l.stations.map((s) => [s[1] as number, (s[3] as number) * 0.07, s[2] as number]);
    const run = [0];
    for (let k = 1; k < p.length; k++) run.push(run[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][2] - p[k - 1][2]));
    return { p, run, size: run[run.length - 1], yellow: l.code === "YL" };
  });
  const yellow = lines.find((l) => l.yellow)!;
  const rest = lines.filter((l) => !l.yellow);
  const total = rest.reduce((sum, l) => sum + l.size + 0.4, 0);
  const owner = (i: number) => {
    if (g.trace(i)) return yellow;
    let v = (i / g.n) * total;
    for (const l of rest) if ((v -= l.size + 0.4) <= 0) return l;
    return rest[rest.length - 1];
  };
  return fill((i, t) => {
    const l = owner(i);
    const d = t * l.size;
    let k = 1;
    while (k < l.run.length - 1 && l.run[k] < d) k++;
    const f = (d - l.run[k - 1]) / (l.run[k] - l.run[k - 1] || 1);
    const at = (c: number) => mix(l.p[k - 1][c], l.p[k][c], f);
    const a = rnd(i, 7) * TAU + t * 14;
    const r = 0.006 + 0.026 * rnd(i, 8);
    return [at(0) * 1.45 + Math.cos(a) * r, at(1) + Math.sin(a) * r, at(2) * 1.45 + Math.sin(a) * r, 0.006];
  })(g);
};

/** Four bundles, plaited together. */
export const braid = fill((i, t, g) => {
  const own = g.trace(i) ? 0 : i % 4;
  const x = mix(-3, 3, t);
  const phase = x * 1.5 + (own * TAU) / 4;
  const a = rnd(i, 1) * TAU + x * 2;
  const r = 0.13 * Math.sqrt(rnd(i, 2)) * (1 + 0.5 * Math.abs(x / 3));
  return [x, Math.sin(phase) * 0.46 + Math.cos(a) * r, Math.sin(phase * 2) * 0.3 + Math.sin(a) * r, 0.05];
});

/** A knot that never ends. */
export const knot = fill((i, t, g) => {
  const a = t * TAU;
  const q = (i / g.n) * TAU;
  const w = 0.26;
  const r = 0.78 + 0.3 * Math.cos(3 * a);
  const c = q + a * 2;
  const rr = r + Math.cos(c) * w;
  return [Math.cos(2 * a) * rr, Math.sin(2 * a) * rr, 0.42 * Math.sin(3 * a) + Math.sin(c) * w, 0.03];
});

/** A loose current for long reading sections. */
export const current = fill((i, t, g) => {
  const q = i / (g.n - 1) - 0.5;
  const x = mix(-3.2, 3.2, t);
  return [x, q * (0.5 + 0.9 * Math.pow(Math.sin(x * 0.7 + 1), 2)) + Math.sin(x * 1.1) * 0.3, q * Math.cos(x) * 1.4, 0.18];
});
