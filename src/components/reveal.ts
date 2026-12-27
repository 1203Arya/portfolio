import type { Live } from "@/lib/live";

/** The movements every page shares: headings come into focus, blocks rise, windows open and lean, buttons pull. */
export function reveal({ gsap, SplitText }: Live) {
  const off: (() => void)[] = [];
  const all = (q: string) => document.querySelectorAll<HTMLElement>(q);

  all("[data-blur]").forEach((el) => {
    SplitText.create(el, {
      type: "words",
      aria: "none",
      autoSplit: true,
      onSplit: (s) => gsap.from(s.words, { opacity: 0, filter: "blur(18px)", y: "0.45em", duration: 0.45, stagger: 0.06, scrollTrigger: { trigger: el, start: "top 84%", once: true } }),
    });
  });
  all("[data-rise]").forEach((el) => gsap.from(el, { opacity: 0, y: 56, duration: 0.45, scrollTrigger: { trigger: el, start: "top 88%", once: true } }));
  all(".label").forEach((el) => gsap.from(el, { opacity: 0, "--draw": 0, duration: 0.45, scrollTrigger: { trigger: el, start: "top 90%", once: true } }));

  all("[data-window]").forEach((el) => {
    const box = el.firstElementChild!;
    gsap.fromTo(box, { clipPath: "inset(14% 10% 14% 10%)", rotateX: 14 }, { clipPath: "inset(0% 0% 0% 0%)", rotateX: 0, ease: "none", scrollTrigger: { trigger: el, start: "top 96%", end: "top 40%", scrub: 0.5 } });
    gsap.fromTo(el.querySelector("img"), { scale: 1.14 }, { scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "top 25%", scrub: 0.5 } });
  });

  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return () => {};
  const listen = (el: HTMLElement, move: (x: number, y: number, r: DOMRect) => void, out: () => void) => {
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      move(e.clientX - r.left, e.clientY - r.top, r);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", out);
    off.push(() => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", out);
    });
  };
  all("[data-magnet]").forEach((el) => {
    const x = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3.out" });
    const y = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3.out" });
    listen(el, (px, py, r) => { x((px - r.width / 2) * 0.28); y((py - r.height / 2) * 0.4); }, () => { x(0); y(0); });
  });
  all("[data-tilt]").forEach((el) => {
    const inner = el.firstElementChild!;
    const mark = el.lastElementChild!;
    const turnX = gsap.quickTo(inner, "rotateX", { duration: 0.35, ease: "power3.out" });
    const turnY = gsap.quickTo(inner, "rotateY", { duration: 0.35, ease: "power3.out" });
    const x = gsap.quickTo(mark, "x", { duration: 0.35, ease: "power3.out" });
    const y = gsap.quickTo(mark, "y", { duration: 0.35, ease: "power3.out" });
    listen(el, (px, py, r) => { turnX((0.5 - py / r.height) * 7); turnY((px / r.width - 0.5) * 9); x(px); y(py); el.dataset.near = ""; el.style.setProperty("--x", `${px}px`); el.style.setProperty("--y", `${py}px`); }, () => { turnX(0); turnY(0); delete el.dataset.near; });
  });
  return () => off.forEach((f) => f());
}
