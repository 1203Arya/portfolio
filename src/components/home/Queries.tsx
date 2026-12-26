"use client";

import { useState, type CSSProperties } from "react";
import data from "../../../data/benchmarks.json";
import css from "./Home.module.scss";

type Row = { id: string; before: number; after: number };
const rows = (Array.isArray(data) ? data : Object.values(data).find(Array.isArray)) as Row[];
const longest = Math.max(...rows.map((r) => r.before));
const slowest = Math.max(...rows.map((r) => r.after));
const notes: Record<string, string> = { W04: "This bulk update got slower: 65 ms to 547 ms", R25: "This read got slower: 46 ms to 87 ms" };

/** All 30 benchmark queries on one true scale, and the long one coming down. */
export function Queries() {
  const [near, setNear] = useState(false);
  return (
    <div className={css.query} data-near={near || undefined}>
      <h2 id="query-title" className="sr">One query, from 9,226.7 to 6.3 milliseconds</h2>
      <p className={css.number} aria-hidden="true"><b data-number="">9,226.7</b><span data-unit="">milliseconds, before</span></p>
      <p className={`${css.number} ${css.fixed}`} aria-hidden="true"><b data-done="">6.3</b><span>milliseconds, after</span></p>
      <div className={css.bars} aria-hidden="true">
        {rows.map((r) => (
          <i
            key={r.id}
            data-bar={r.before === longest ? "long" : r.id in notes ? "cost" : ""}
            data-after={r.after / longest}
            style={{ "--before": r.before / longest, "--after": r.after / longest, "--near": r.after / slowest } as CSSProperties}
          >
            {r.id in notes && <em>{notes[r.id]}</em>}
          </i>
        ))}
      </div>
      <div className={css.scale}>
        <button type="button" className="button" aria-pressed={near} onClick={() => setNear(!near)}>Zoom in on the small ones</button>
        <p role="status">{near ? "Full width is now 547 ms, showing the times after." : "All 30 benchmark queries on one scale. Full width is 9,226.7 ms."}</p>
      </div>
    </div>
  );
}
