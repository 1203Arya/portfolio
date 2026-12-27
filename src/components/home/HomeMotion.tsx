"use client";

import type { Live } from "@/lib/live";
import { useDeep, useLive } from "../Stage";
import { reveal } from "../reveal";

const top = (q: string, at = 0) => () => {
  const r = document.querySelector(q)!.getBoundingClientRect();
  return r.top + scrollY + at * innerHeight;
};
/** The scroll position where a pinned scene has gone this far. */
const within = (name: string, t: number) => () => {
  const e = document.querySelector<HTMLElement>(`[data-pin="${name}"]`)!;
  return e.getBoundingClientRect().top + scrollY + (e.offsetHeight - innerHeight) * t;
};

export function HomeMotion() {
  useDeep(() => [
    { shape: "column", start: () => 0, end: top('[data-scene="under"]', 0.4), light: 0, wide: { size: 0.9, rise: 0.4 }, tall: { size: 0.7 } },
    { shape: "column", start: top('[data-scene="under"]', 0.95), end: top('[data-scene="under"]', 1), glints: 1.6, wide: { x: 0.52, size: 1.05, spin: 0.16, roll: 0.12 }, tall: { x: 0.45, size: 0.8 }, light: 0.95 },
    { shape: "water", start: within("query", 0), end: within("query", 1.1), waves: 1, wide: { y: -0.5, size: 1.35, tilt: 0.3 }, tall: { y: -0.35, size: 0.9 }, light: 0.8 },
    { shape: "approve", start: within("gate", 0), end: within("gate", 1), glints: 3.4, wide: { x: 0.02, y: -0.04, size: 1.12, tilt: 0.1 }, tall: { y: 0, size: 0.62 }, light: 1 },
    { shape: "network", start: within("metro", 0), end: within("metro", 1.05), glints: 2.4, wide: { x: 0.12, y: -0.12, size: 1.5, tilt: 0.72, spin: 0.05 }, tall: { x: 0, y: -0.05, size: 0.78 }, light: 1.3 },
    { shape: "braid", start: top('[data-scene="team"]', -0.1), end: top('[data-scene="team"]', 0.8), glints: 1.6, wide: { y: 0.1, size: 1.2, tilt: 0.2, roll: -0.08 }, tall: { y: 0.2, size: 0.8 }, light: 0.8 },
    { shape: "knot", start: top('[data-scene="how"]', -0.3), end: top('[data-scene="how"]', 0.4), glints: 1.4, wide: { x: 0.8, y: 0.16, size: 0.95, tilt: 0.35, spin: 0.14 }, tall: { x: 0.3, y: 0.1, size: 0.75 }, light: 0.3 },
    { shape: "current", start: top('[data-scene="journey"]', -0.1), end: top('[data-scene="contact"]', -0.95), glints: 2, wide: { y: -0.72, size: 1.25, tilt: 0.1 }, tall: { y: 0, size: 0.8, roll: 1.4 }, light: 0.5 },
    { shape: "column", start: top('[data-scene="contact"]', -0.1), end: () => 1e7, light: 0, wide: { x: 0.47, size: 1 }, tall: { size: 0.8 } },
  ]);

  useLive((live) => {
    const { gsap, ScrollTrigger, SplitText, deep } = live;
    const mm = gsap.matchMedia();
    const undo = reveal(live);

    // The introduction lights up word by word.
    document.querySelectorAll<HTMLElement>("[data-words]").forEach((el) => {
      SplitText.create(el, { type: "words", aria: "none", autoSplit: true, onSplit: (s) => gsap.fromTo(s.words, { opacity: 0.16 }, { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: el, start: "top 82%", end: "bottom 50%", scrub: 0.4 } }) });
    });
    // The two names stay level with the portrait for a while, then part to either side of it.
    gsap.timeline({ defaults: { ease: "none", duration: 1 }, scrollTrigger: { trigger: '[data-scene="hero"]', start: "top top", end: "85% top", scrub: true } })
      .to('[data-name="left"]', { y: () => innerHeight * 0.7, xPercent: -14 }, 0)
      .to('[data-name="right"]', { y: () => innerHeight * 0.76, xPercent: 14 }, 0)
      .to("[data-name]", { filter: "blur(12px)", opacity: 0, duration: 0.55, ease: "power1.in" }, 0.35);

    gsap.fromTo('[data-front] > :not(h1), [data-foot]', { opacity: 1 }, { opacity: 0, ease: "none", immediateRender: false, scrollTrigger: { trigger: '[data-scene="hero"]', start: "1% top", end: "11% top", scrub: true } });

    query(live);

    // The drawing steps back while there is something to read.
    const read = new Set<Element>();
    document.querySelectorAll(innerWidth < 1000 ? "[data-story], [data-story-tall]" : "[data-story]").forEach((el) => {
      ScrollTrigger.create({
        trigger: el,
        start: "top 75%",
        end: "bottom 45%",
        onToggle: (t) => {
          if (t.isActive) read.add(el);
          else read.delete(el);
          gsap.to(deep.hush, { v: read.size ? 0.3 : 1, duration: 0.9, overwrite: true });
        },
      });
    });

    // The phone turns to face you as it arrives.
    gsap.fromTo("[data-phone] > div", { rotateY: -46, rotateX: 18, y: 160, scale: 0.86 }, { rotateY: 0, rotateX: 0, y: 0, scale: 1, ease: "none", scrollTrigger: { trigger: '[data-pin="gate"]', start: "top 70%", end: "top top", scrub: 0.6 } });
    ScrollTrigger.create({ trigger: '[data-pin="gate"]', start: "top top", end: "bottom bottom", onLeave: () => deep.answer("approve"), onLeaveBack: () => deep.answer("approve") });

    // Time runs sideways where there is room for it.
    mm.add("(min-width: 1000px)", () => {
      const rail = document.querySelector<HTMLElement>("[data-rail]")!;
      const track = document.querySelector<HTMLElement>("[data-track]")!;
      const way = () => track.scrollWidth - innerWidth;
      const slide = gsap.to(track, { x: () => -way(), ease: "none", scrollTrigger: { trigger: rail, pin: true, start: "top top", end: () => `+=${way()}`, scrub: 0.5, invalidateOnRefresh: true } });
      document.querySelectorAll("[data-entry]").forEach((el) => {
        gsap.from(el, { opacity: 0.12, y: 60, filter: "blur(8px)", ease: "none", scrollTrigger: { trigger: el, containerAnimation: slide, start: "left 96%", end: "left 66%", scrub: true } });
      });
    });
    mm.add("(max-width: 999px)", () => {
      document.querySelectorAll("[data-entry]").forEach((el) => gsap.from(el, { opacity: 0, y: 40, scrollTrigger: { trigger: el, start: "top 88%", once: true } }));
    });
    return () => {
      deep.hush.v = 1;
      undo();
      mm.revert();
    };
  });
  return null;
}

/** 9,226.7 milliseconds come down to 6.3, and the water goes calm. */
function query({ gsap, deep }: Live) {
  const number = document.querySelector<HTMLElement>("[data-number]")!;
  const unit = document.querySelector<HTMLElement>("[data-unit]")!;
  const shown = { v: 9226.7 };
  const write = () => {
    number.textContent = shown.v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const done = shown.v < 6.35;
    number.toggleAttribute("data-done", done);
    unit.textContent = done ? "milliseconds, after" : shown.v > 9226 ? "milliseconds, before" : "milliseconds";
  };
  const line = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: '[data-pin="query"]', start: "top top", end: "bottom bottom", scrub: 0.5 } });
  line
    .fromTo(deep.energy, { v: 1.5 }, { v: 1.5, duration: 0.2 })
    .to(shown, { v: 6.3, duration: 0.45, ease: "power2.inOut", onUpdate: write }, 0.2)
    .to(deep.energy, { v: 0.12, duration: 0.45, ease: "power2.inOut" }, 0.2)
    .to("[data-bar]", { "--v": 1, duration: 0.45, ease: "power2.inOut" }, 0.2)
    .to('[data-bar="cost"] em', { opacity: 1, duration: 0.1, stagger: 0.05 }, 0.68)
    .to({}, { duration: 0.2 });
}
