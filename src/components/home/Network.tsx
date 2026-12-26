"use client";

import { useRef, type KeyboardEvent } from "react";
import metro from "../../../data/metro.json";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

/** Drag, or use the arrow keys, to turn the map. */
export function Network() {
  const { live } = useStage();
  const box = useRef<HTMLDivElement>(null);
  const held = useRef<{ x: number; turn: number } | null>(null);
  const goal = useRef(0);
  const turn = (to: number, duration = 0.6) => {
    goal.current = Math.max(-Math.PI, Math.min(Math.PI, to));
    box.current?.setAttribute("aria-valuenow", String(Math.round((goal.current * 180) / Math.PI)));
    live?.gsap.to(live.deep.turn, { v: goal.current, duration, overwrite: true });
  };
  const keys = (e: KeyboardEvent) => {
    const step = e.key === "ArrowLeft" ? -0.2 : e.key === "ArrowRight" ? 0.2 : 0;
    if (!step) return;
    e.preventDefault();
    turn(goal.current + step);
  };
  return (
    <>
      <div
        ref={box}
        className={css.turn}
        role="slider"
        tabIndex={0}
        aria-label="Turn the metro map"
        aria-valuemin={-180}
        aria-valuemax={180}
        aria-valuenow={0}
        onKeyDown={keys}
        onPointerDown={(e) => {
          held.current = { x: e.clientX, turn: goal.current };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => held.current && turn(held.current.turn + (e.clientX - held.current.x) / 260, 0.3)}
        onPointerUp={() => (held.current = null)}
        onPointerCancel={() => (held.current = null)}
      />
      <div className={css.metroNotes}>
        <p>Drag to turn it. The yellow one is the Yellow Line.</p>
        <details>
          <summary>All 12 lines</summary>
          <ul>{metro.map((l) => <li key={l.code}>{l.name}: {l.corridor}</li>)}</ul>
          <p>Drawn from the project&apos;s own approximate map data, smoothed for this picture.</p>
        </details>
        <p>Simulated. Independent student project, not affiliated with DMRC.</p>
      </div>
    </>
  );
}
