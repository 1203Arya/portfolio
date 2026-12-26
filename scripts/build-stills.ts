/**
 * Draws the still version of each scene as SVG, from the same shapes the live
 * strands use. They show when motion is off, or without WebGL or JavaScript.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import * as shape from "../src/lib/strands/shapes.ts";

type Ink = "mist" | "petrol";
const colour = { mist: "#071c22", petrol: "#a9c2c0", trace: "#f2c230", cost: "#e5484d" };
const out = "public/stills";
mkdirSync(out, { recursive: true });

function project(s: shape.Shape, k: number) {
  const [x, y, z] = [s.pos[k], s.pos[k + 1], s.pos[k + 2]];
  if (!s.view) return [x, y, 1];
  const tilt = 0.62;
  const rot = 0.35;
  const c = Math.cos(rot);
  const n = Math.sin(rot);
  const px = x * c + z * n;
  const pz = -x * n + z * c;
  const depth = pz * Math.cos(tilt) + y * Math.sin(tilt);
  const p = 1500 / (1500 - depth);
  return [s.view.x + px * p, s.view.y + (pz * Math.sin(tilt) - y * Math.cos(tilt)) * p, p];
}

function save(name: string, on: Ink, w: number, h: number, s: shape.Shape, grid: shape.Grid) {
  const paths: string[] = [];
  const order = [...Array(grid.strands).keys()].filter((i) => i !== shape.TRACE).concat(shape.TRACE);
  for (const i of order) {
    // A strand is split wherever its colour or thickness changes.
    let d = "";
    let last = "";
    const flush = () => {
      if (d.includes("L")) paths.push(`<path d="${d}" ${last}/>`);
    };
    for (let j = 0; j < grid.points; j++) {
      const k = (i * grid.points + j) * 4;
      const o = s.ink[k];
      if (o < 0.02) continue;
      const [x, y, p] = project(s, k);
      const stroke = s.ink[k + 2] > 0.5 ? colour.cost : s.ink[k + 1] > 0.5 ? colour.trace : colour[on];
      const style = `stroke="${stroke}" stroke-width="${Math.round(s.pos[k + 3] * p * 2) / 2}" opacity="${Math.round(o * 10) / 10}"`;
      const at = `${x.toFixed(1)} ${y.toFixed(1)}`;
      if (style !== last) {
        if (d) d += `L${at}`;
        flush();
        d = `M${at}`;
        last = style;
      } else d += `L${at}`;
    }
    flush();
  }
  const file = `${out}/${name}.svg`;
  writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" fill="none"><style>path{vector-effect:non-scaling-stroke}</style>${paths.join("")}</svg>\n`);
}

for (const phone of [false, true]) {
  const W = phone ? 350 : 1296;
  const H = phone ? 380 : 480;
  const grid = { strands: phone ? 30 : 54, points: 72 };
  const fine = { ...grid, points: 160 };
  const f: shape.Frame = { W, H, stage: { x: 0, y: 0, w: W, h: H }, phone };
  const v = phone ? "-phone" : "";
  save(`fall${v}`, "petrol", W, H, shape.fall(grid, f), grid);
  save(`queries${v}`, "petrol", W, H, shape.bars({ ...grid, points: 2 }, { ...f, stage: { x: 7, y: 0, w: W - 7, h: H } }, "cost"), { ...grid, points: 2 });
  const pw = phone ? 120 : 230;
  save(`gate${v}`, "petrol", W, H, shape.gate(grid, f, "both", { x: (W - pw) / 2, y: 0, w: pw, h: H }), grid);
  save(`metro${v}`, "petrol", W, H, shape.network(fine, f), fine);
  save(`metro-mist${v}`, "mist", W, H, shape.network(fine, f), fine);
  save(`weave${v}`, "mist", phone ? W : 560, phone ? 160 : 520, shape.weave(grid, { ...f, stage: { x: 0, y: 0, w: phone ? W : 560, h: phone ? 160 : 520 } }, null, phone), grid);
  save(`queries-mist${v}`, "mist", W, H, shape.bars({ ...grid, points: 2 }, { ...f, stage: { x: 7, y: 0, w: W - 7, h: H } }, "before"), { ...grid, points: 2 });
  save(`gate-mist${v}`, "mist", W, H, shape.gate(grid, f, "both", { x: W / 2 - 2, y: H * 0.05, w: 4, h: H * 0.9 }), grid);
  save(`weave-wide${v}`, "mist", W, H, shape.weave(grid, f), grid);
  save(`gather${v}`, "mist", W, H, shape.gather(grid, f, { x: 0, y: H - 6, w: W * (phone ? 0.95 : 0.6) }), grid);
  save(`loose${v}`, "mist", W, H, shape.loose(grid, f), grid);
}
