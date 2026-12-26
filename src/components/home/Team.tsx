"use client";

import { useState, type ReactNode } from "react";
import { state } from "@/lib/strands/state";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

const people = [
  { name: "Sayed Al Amaan Zaidi", part: "Set up the app." },
  { name: "3utkarsh", part: "Built the registrations API." },
  { name: "Aryaman", part: "Redesigned the web pages, built My registrations, and wrote the code connecting the website to the registrations API." },
  { name: "ayanahmad77", part: "Built the event page that uses that connecting code." },
];

export function Team({ children }: { children: ReactNode }) {
  const { live } = useStage();
  const [focus, setFocus] = useState<number | null>(null);
  const show = (i: number | null) => {
    setFocus(i);
    Object.assign(state, { person: i });
    live?.strands.reshape("team", 0.5);
  };
  return (
    <>
      <div className={css.teamStage} data-stage="">{children}</div>
      <ul className={css.people} onPointerLeave={(e) => e.pointerType === "mouse" && show(null)}>
        {people.map((p, i) => (
          <li key={p.name} data-on={focus === i || (focus === null && i === 2) || undefined}>
            <button type="button" aria-describedby={`part-${i}`} onPointerEnter={(e) => e.pointerType === "mouse" && show(i)} onFocus={() => show(i)} onBlur={() => show(null)}>{p.name}</button>
            <p id={`part-${i}`}>{p.part}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
