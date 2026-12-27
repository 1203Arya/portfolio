"use client";

import Image from "next/image";
import { useRef } from "react";
import { portrait } from "@/lib/portrait";
import { useLive } from "../Stage";
import css from "./Home.module.scss";

const RATIO = 3640 / 3180;

/** The photo, developing out of the dark. Without motion it is a finished picture. */
export function Portrait() {
  const place = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);

  useLive(({ gsap, seen }) => {
    const box = place.current!;
    const canvas = document.createElement("canvas");
    layer.current!.append(canvas);
    let drawing: Awaited<ReturnType<typeof portrait>> | undefined;
    let over = false;
    const context = gsap.context(() => {});
    const tick = (time: number) => {
      if (!drawing) return;
      drawing.state.edge = path.end ? 0 : 1 - path.move;
      if (path.end) drawing.state.dim = innerWidth < 1000 ? 0.8 : 1;
      drawing.draw(time);
    };

    // It sits in the middle, between the two names, then moves to the right edge, where the photo itself ends, beside
    // "Every app has a surface", and returns at the end beside the email.
    const path = { move: 0, end: 0 };
    const stand = () => {
      const w = document.documentElement.clientWidth;
      const h = innerHeight;
      const wide = w >= 1000;
      const r = box.getBoundingClientRect();
      const width = wide ? (path.end ? Math.min(w * 0.58, h * 0.86 * RATIO) : Math.min(w * 0.4, h * 0.7 * RATIO)) : Math.min(w * (path.end ? 0.88 : 1), h * (path.end ? 0.37 : 0.62) * RATIO);
      const height = width / RATIO;
      const y = wide ? (path.end ? h * 0.93 - height : h * 0.5 - height / 2) : h * (path.end ? 0.02 : 0.05);
      const k = path.end || path.move;
      const from = r.y + scrollY;
      const now = r.width + (width - r.width) * k;
      return { x: r.x + (w + 8 - width - r.x) * k, y: from + (y - from) * k, width: now, height: now / RATIO };
    };

    portrait(canvas, "/images/me/seated-light.webp", stand)
      .then((made) => {
        if (over) return made.stop();
        drawing = made;
        const { state } = made;
        context.add(() => {
          gsap.timeline({ defaults: { ease: "power2.inOut" } })
            .to(state, { sweep: 1, duration: 1.7 }, 0)
            .to(state, { develop: 1, duration: 2.1 }, 0.25)
            .timeScale(seen ? 2.5 : 1);
          // The names part around it, then it moves over to face the next words.
          gsap.to(path, { move: 1, ease: "sine.inOut", scrollTrigger: { trigger: '[data-scene="hero"]', start: "30% top", end: "bottom 4%", scrub: true } });
          // It dims while words cross the face.
          const small = innerWidth < 1000;
          gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: '[data-scene="hero"]', start: "8% top", end: "bottom top", scrub: true } })
            .to(state, { dim: 0.42, duration: 0.35 })
            .to(state, { dim: small ? 0.75 : 1, duration: 0.3 }, 0.7);
          if (small) gsap.fromTo(state, { dim: 0.75 }, { dim: 0.34, ease: "none", immediateRender: false, scrollTrigger: { trigger: '[data-scene="under"]', start: "2% top", end: "14% top", scrub: true } });
          // The surface comes apart into what runs underneath.
          gsap.to(state, { away: 1, ease: "none", scrollTrigger: { trigger: '[data-scene="under"]', start: "22% top", end: "62% top", scrub: true } });
          // At the end the threads gather into it again.
          gsap.fromTo(state, { away: 1 }, { away: 0, ease: "none", immediateRender: false, scrollTrigger: { trigger: '[data-scene="contact"]', start: "top 75%", end: "top 5%", scrub: true, onUpdate: (t) => {
            path.end = t.progress > 0 ? 1 : 0;
          } } });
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
          <Image src="/images/me/seated-cut.webp" alt="Black and white portrait of Aryaman sitting on the ground in profile, looking down, with warm light along the hair and shoulder" fill loading="eager" fetchPriority="high" sizes="(min-width: 1000px) 60vw, 100vw" />
        </div>
      </div>
    </>
  );
}
