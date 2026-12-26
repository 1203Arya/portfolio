"use client";

import type { Frame } from "@/lib/strands/shapes";
import * as shape from "@/lib/strands/shapes";
import { state } from "@/lib/strands/state";
import { useLive, useStrands } from "../Stage";

const find = <T extends HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!;
const scene = (name: string) => find(`[data-scene="${name}"]`);
const inside = (el: Element, anchor: Element) => {
  const [r, a] = [el.getBoundingClientRect(), anchor.getBoundingClientRect()];
  return { x: r.left, y: r.top - a.top, w: r.width, h: r.height };
};

/** Read the headline as it is set on the page, so the strands land exactly on it. */
function nameInk(f: Frame, anchor: HTMLElement) {
  const el = find("[data-name]");
  const style = getComputedStyle(el);
  const c = document.createElement("canvas");
  c.width = Math.ceil(f.W);
  c.height = Math.ceil(f.H);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  g.textBaseline = "alphabetic";
  const top = anchor.getBoundingClientRect().top;
  const text = el.firstChild as Text;
  const range = document.createRange();
  for (let i = 0; i < text.length; i++) {
    range.setStart(text, i);
    range.setEnd(text, i + 1);
    const r = range.getBoundingClientRect();
    g.fillText(text.data[i], r.left, r.top - top + g.measureText("A").fontBoundingBoxAscent);
  }
  const { data } = g.getImageData(0, 0, c.width, c.height);
  return (x: number, y: number) => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 1 || py < 0 || px >= c.width - 1 || py >= c.height) return 0;
    const at = (n: number) => data[(py * c.width + n) * 4 + 3];
    return (at(px - 1) + at(px) * 2 + at(px + 1)) / 1020;
  };
}

export function HomeMotion() {
  useStrands(() => {
    const hero = find("[data-hero]");
    const frame = (name: string) => find("[data-frame]", scene(name));
    const stage = (name: string) => find("[data-stage]", scene(name));
    const spine = find("[data-spine]");
    const list = find("[data-statements]");
    const contact = scene("contact");
    const query = (step: "before" | "after" | "cost") => ({
      key: step,
      anchor: frame("query"),
      stage: stage("query"),
      build: (g: shape.Grid, f: Frame) => shape.bars(g, f, step === "cost" && state.zoom ? "zoom" : step),
    });
    const gate = (key: string) => ({
      key,
      anchor: frame("gate"),
      stage: stage("gate"),
      wave: 2.5,
      flow: 0.8,
      build: (g: shape.Grid, f: Frame) => shape.gate(g, f, key === "gate" ? "wait" : state.answer, inside(find("[data-phone]"), frame("gate"))),
    });

    return {
      frames: [
        {
          key: "name",
          anchor: hero,
          stage: find("[data-field]"),
          wave: 2.4,
          build: (g, f) => shape.name(g, f, window.innerHeight * 0.68, parseFloat(getComputedStyle(find("[data-name]")).fontSize), nameInk(f, hero)),
        },
        { key: "fall", anchor: frame("under"), stage: stage("under"), wave: 7, flow: 0.7, build: shape.fall },
        query("before"),
        query("after"),
        query("cost"),
        gate("gate"),
        gate("gate-open"),
        { key: "metro", anchor: frame("metro"), stage: stage("metro"), flow: 1, turn: () => state.turn + drift(), build: shape.network },
        { key: "team", anchor: frame("team"), stage: stage("team"), wave: 2, build: (g, f) => {
          // Every bundle ends behind the screenshot.
          const app = inside(find("[data-shot] > div", find("[data-app]")), frame("team"));
          const share = (y: number) => (y - f.stage.y) / f.stage.h;
          return shape.weave(g, f, state.person, f.phone, f.phone ? undefined : [share(app.y + app.h * 0.14), share(app.y + app.h * 0.86)]);
        } },
        {
          key: "how",
          anchor: list,
          wave: 1.5,
          build: (g, f) => shape.rules(g, f, [...list.querySelectorAll("[data-row]")].map((r) => inside(r, list).y), state.open),
        },
        {
          key: "journey",
          anchor: spine,
          drawTo: 0.74,
          build: (g, f) => {
            const middle = f.phone ? f.stage.x + 16 : f.W / 2;
            const entries = [...spine.querySelectorAll("[data-entry]")].map((e) => {
              const r = inside(e, spine);
              return { x: f.phone ? r.x - 10 : r.x > middle ? r.x - 16 : r.x + r.w + 16, y: r.y + 14 };
            });
            return shape.branches(g, f, middle, entries);
          },
        },
        {
          key: "contact",
          anchor: contact,
          wave: 1.2,
          build: (g, f) => {
            const r = inside(find("[data-email]"), contact);
            return shape.gather(g, f, { x: r.x, y: r.y + r.h - 3, w: r.w });
          },
        },
      ],
      stops: (H) => {
        const top = (el: Element) => el.getBoundingClientRect().top + window.scrollY;
        /** Scroll position at share `t` of a pinned scene. Below 0 is before it pins. */
        const pin = (name: string, t: number) => {
          const el = find("[data-frame]", scene(name)).parentElement!;
          return t < 0 ? top(el) + t * H : top(el) + (el.offsetHeight - H) * t;
        };
        const end = document.documentElement.scrollHeight - H;
        const how = top(list);
        const way = top(spine);
        return [
          { y: H * 0.06, k: 0 },
          { y: pin("under", 0.45), k: 1 },
          { y: pin("under", 1), k: 1 },
          { y: pin("query", -0.05), k: 2 },
          { y: pin("query", 0.14), k: 2 },
          { y: pin("query", 0.56), k: 3 },
          { y: pin("query", 0.66), k: 3 },
          { y: pin("query", 0.86), k: 4 },
          { y: pin("query", 1) + H * 0.35, k: 4 },
          { y: pin("gate", -0.08), k: 5 },
          { y: pin("gate", 0.4), k: 5 },
          { y: pin("gate", 0.75), k: 6 },
          { y: pin("gate", 1) + H * 0.3, k: 6 },
          { y: pin("metro", 0.02), k: 7 },
          { y: pin("metro", 1) + H * 0.35, k: 7 },
          { y: pin("team", 0.02), k: 8 },
          { y: pin("team", 1) + H * 0.35, k: 8 },
          { y: how - H * 0.55, k: 9 },
          { y: how + list.offsetHeight - H * 0.4, k: 9 },
          { y: way - H * 0.4, k: 10 },
          { y: way + spine.offsetHeight - H * 0.7, k: 10 },
          { y: end - H * 0.04, k: 11 },
        ];
      },
    };
  });

  // The opening. The plain headline is there first, and the strands comb through it.
  useLive(({ gsap, strands }) => {
    const el = find("[data-name]");
    let first = true;
    try {
      first = !sessionStorage.getItem("opened");
      sessionStorage.setItem("opened", "1");
    } catch {}
    const wipe = (v: number) => {
      const r = el.getBoundingClientRect();
      const x = ((v * 1.35 - 0.2) / 0.8) * window.innerWidth * 0.83;
      el.style.setProperty("--wiped", `${Math.max(-5, ((x - r.left) / r.width) * 100)}%`);
    };
    const finish = () => {
      strands.reveal.v = 1;
      el.style.removeProperty("--wiped");
    };
    if (!first || window.scrollY > 20) return finish();
    wipe(0);
    strands.reveal.v = 0;
    const play = gsap.to(strands.reveal, { v: 1, duration: 1.4, ease: "power1.inOut", onUpdate: () => wipe(strands.reveal.v), onComplete: finish });
    const skip = () => play.progress(1);
    const events = ["wheel", "touchstart", "pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, skip, { once: true, passive: true }));
    return () => {
      events.forEach((e) => window.removeEventListener(e, skip));
      finish();
    };
  });

  useLive(({ gsap, ScrollTrigger, SplitText }) => {
    // 2. The cue gives way to the introduction once the page has gone under.
    gsap.from("[data-intro]", { autoAlpha: 0, y: 24, scrollTrigger: { trigger: "[data-intro]", start: "top 58%", toggleActions: "play none none reverse" } });

    gsap.to(".cue-out", { autoAlpha: 0, ease: "none", scrollTrigger: { trigger: scene("under"), start: "top 60%", end: "top 25%", scrub: true } });

    // 3. Width carries meaning: wide is slow, narrow is fast.
    const number = find("[data-number]");
    const unit = find("[data-unit]");
    const live = number.parentElement!;
    const time = { ms: 9226.7, width: 125 };
    const write = () => {
      number.textContent = time.ms.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      number.style.fontStretch = `${time.width}%`;
      const done = time.ms < 6.35;
      live.style.color = done ? "var(--trace)" : "";
      unit.textContent = done ? "milliseconds after. It was 9,226.7 before." : time.ms > 9226 ? "milliseconds before" : "milliseconds";
    };
    const pinned = find("[data-frame]", scene("query")).parentElement!;
    gsap.timeline({ scrollTrigger: { trigger: pinned, start: "top top", end: "bottom bottom", scrub: true }, defaults: { ease: "none" }, onUpdate: write })
      .to(time, { ms: 6.3, width: 62, duration: 0.42, ease: "power2.inOut" }, 0.14)
      .fromTo("[data-ghost]", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.06 }, 0.58)
      .fromTo("[data-slower]", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.08, stagger: 0.03 }, 0.78)
      .to({}, { duration: 0.01 }, 0.99);

    // 5. The map turns a little as the page moves.
    const metro = find("[data-frame]", scene("metro")).parentElement!;
    gsap.fromTo(sway, { v: -0.5 }, { v: 0.22, ease: "none", scrollTrigger: { trigger: metro, start: "top bottom", end: "bottom top", scrub: true } });

    // Text arrives once. Screenshots are uncovered from the side the strands come in.
    document.querySelectorAll<HTMLElement>("[data-lines]").forEach((el) => {
      SplitText.create(el, {
        type: "lines",
        aria: "auto",
        autoSplit: true,
        onSplit: (split) => gsap.from(split.lines, { y: 24, autoAlpha: 0, stagger: 0.07, duration: 0.7, scrollTrigger: { trigger: el, start: "top 88%", once: true } }),
      });
    });
    document.querySelectorAll<HTMLElement>("[data-strip] > :first-child, [data-entry]").forEach((el) => {
      // Opacity only, so that links can be reached with the keyboard before they appear.
      gsap.from(el.children, { y: 24, opacity: 0, stagger: 0.06, duration: 0.6, scrollTrigger: { trigger: el, start: "top 82%", once: true } });
    });
    document.querySelectorAll<HTMLElement>("[data-strip] [data-shot] > div, [data-app] [data-shot] > div").forEach((el) => {
      gsap.fromTo(el, { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.9, ease: "strand", scrollTrigger: { trigger: el, start: "top 75%", once: true } });
    });
    ScrollTrigger.refresh();
  });

  return null;
}

const sway = { v: 0 };
const drift = () => sway.v;
