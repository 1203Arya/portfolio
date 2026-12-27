"use client";

import Image from "next/image";
import { useRef, type PointerEvent } from "react";
import { builds } from "@/content/site";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

/** The smaller projects. With a mouse, the picture follows the pointer along the row. */
export function Builds() {
  const { live } = useStage();
  const list = useRef<HTMLUListElement>(null);
  const move = (e: PointerEvent<HTMLLIElement>) => {
    const picture = e.currentTarget.querySelector("figure");
    if (!live || !picture || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    live.gsap.to(picture, { x: e.clientX - r.left - r.width * 0.5, y: (e.clientY - r.top - r.height / 2) * 0.5, rotate: Math.max(-6, Math.min(6, e.movementX * 0.25)), duration: 0.45, ease: "power3.out", overwrite: "auto" });
  };
  return (
    <ul ref={list} className={css.builds}>
      {builds.map((b) => (
        <li key={b.what} onPointerMove={move} data-rise="">
          <h3>{b.what}</h3>
          <p>{b.text}</p>
          <p className={css.meta}>{b.when}. {b.with}.</p>
          {b.shot && (
            <figure>
              <Image src={b.shot.src} alt={b.shot.alt} width={2880} height={1800} sizes="(min-width: 1000px) 420px, 92vw" />
              <figcaption>{b.shot.note}</figcaption>
            </figure>
          )}
        </li>
      ))}
    </ul>
  );
}
