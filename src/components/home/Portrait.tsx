"use client";

import Image from "next/image";
import { useRef } from "react";
import { portrait } from "@/lib/portrait";
import { useLive } from "../Stage";
import css from "./Home.module.scss";

/** The photo, developing out of the dark. Without motion it is a finished picture. */
export function Portrait() {
  const place = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);

  useLive(({ gsap, ScrollTrigger, seen }) => {
    const box = place.current!;
    const canvas = document.createElement("canvas");
    layer.current!.append(canvas);
    let drawing: Awaited<ReturnType<typeof portrait>> | undefined;
    let over = false;
    const context = gsap.context(() => {});
    const tick = (time: number) => drawing?.draw(time);

    portrait(canvas, "/images/me/portrait-light.webp", () => box.getBoundingClientRect())
      .then((made) => {
        if (over) return made.stop();
        drawing = made;
        const { state } = made;
        context.add(() => {
          gsap.timeline({ defaults: { ease: "power2.inOut" }, timeScale: seen ? 2 : 1 } as gsap.TimelineVars)
            .to(state, { sweep: 1, duration: 1.7 }, 0)
            .to(state, { develop: 1, duration: 2.1 }, 0.25);
          const scroll = { trigger: '[data-scene="hero"]', start: "top top", scrub: true };
          gsap.to(state, { away: 1, ease: "none", scrollTrigger: { ...scroll, start: "10% top", end: "bottom 5%" } });
          // It hangs back a little as the page leaves.
          gsap.to(state, { y: () => innerHeight * 0.22, ease: "none", scrollTrigger: { ...scroll, end: "bottom top", invalidateOnRefresh: true } });
          ScrollTrigger.refresh();
        });
        if (matchMedia("(pointer: fine)").matches) {
          const x = gsap.quickTo(state, "x", { duration: 1.1, ease: "power3.out" });
          const sway = gsap.quickTo(state, "sway", { duration: 1.1, ease: "power3.out" });
          move = (e) => {
            const at = e.clientX / innerWidth - 0.5;
            x(at * -16);
            sway(at);
          };
          addEventListener("pointermove", move, { passive: true });
        }
        gsap.ticker.add(tick);
      })
      .catch(() => box.setAttribute("data-flat", ""));
    let move: ((e: PointerEvent) => void) | undefined;

    return () => {
      over = true;
      gsap.ticker.remove(tick);
      if (move) removeEventListener("pointermove", move);
      context.revert();
      drawing?.stop();
      canvas.remove();
      box.removeAttribute("data-flat");
    };
  });

  return (
    <>
      <div ref={layer} className={css.develop} aria-hidden="true" />
      <div className={css.stand}>
        <div ref={place} className={css.portrait}>
          <Image src="/images/me/portrait.webp" alt="Black and white portrait of Aryaman, looking to the left, with warm light along the hair and shoulder" fill sizes="(min-width: 701px) 90svh, 160vw" />
        </div>
      </div>
    </>
  );
}
