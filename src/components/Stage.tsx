"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Live } from "@/lib/live";
import type { Page } from "@/lib/strands/engine";

type Value = { live: Live | null; motion: boolean; setMotion: (on: boolean) => void; go: (href: string) => void };
const Context = createContext<Value | null>(null);

export function useStage() {
  const value = useContext(Context);
  if (!value) throw new Error("useStage needs <Stage>");
  return value;
}

const root = () => document.documentElement;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
function apply(on: boolean) {
  root().dataset.motion = on ? "on" : "off";
  listeners.forEach((f) => f());
}

export function Stage({ children }: { children: ReactNode }) {
  const motion = useSyncExternalStore(subscribe, () => root().dataset.motion === "on", () => false);
  const [live, setLive] = useState<Live | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const path = usePathname();
  const before = useRef(path);

  // Follow the system setting until the visitor has chosen for themselves.
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      if (!stored()) apply(!query.matches);
    };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    if (!motion || !canvas.current) return;
    let current: Live | null = null;
    let cancelled = false;
    // A WebGL context can't be reused once it is released, so each start gets a new canvas.
    const el = document.createElement("canvas");
    el.className = "strands";
    canvas.current.append(el);
    const begin = async () => {
      try {
        const { start } = await import("@/lib/live");
        if (cancelled) return;
        current = await start(el);
        if (cancelled) current.stop();
        else setLive(current);
      } catch {
        // No WebGL here, so show the finished still page.
        if (!cancelled) apply(false);
      }
    };
    const id = requestAnimationFrame(() => setTimeout(begin, 0));
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
      delete root().dataset.strands;
      setLive(null);
      // Let scenes undo their timelines before the engine goes.
      queueMicrotask(() => {
        current?.stop();
        el.remove();
      });
    };
  }, [motion]);

  useLayoutEffect(() => {
    if (before.current === path) return;
    before.current = path;
    delete root().dataset.leaving;
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
    // Going back returns to where the visitor left the page, whatever the address says.
    const y = history.state?.leftAt;
    if (y === undefined) return;
    const id = requestAnimationFrame(() => {
      window.scrollTo(0, y);
      live?.lenis?.scrollTo(y, { immediate: true, force: true });
    });
    return () => cancelAnimationFrame(id);
  }, [path, live]);

  const setMotion = useCallback((on: boolean) => {
    try {
      localStorage.setItem("motion", on ? "on" : "off");
    } catch {}
    apply(on);
  }, []);

  const go = useCallback(
    (href: string) => {
      const url = new URL(href, location.href);
      if (url.pathname === location.pathname) {
        const target = url.hash ? document.querySelector<HTMLElement>(url.hash) : document.body;
        if (!target) return;
        history.pushState(null, "", url.hash || url.pathname);
        if (live?.lenis) live.lenis.scrollTo(target, { duration: 1.6, easing: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2) });
        else if (live) {
          // Touch screens scroll natively, so this follows the target while images above it load.
          const from = window.scrollY;
          const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
          const way = { v: 0 };
          const move = live.gsap.to(way, {
            v: 1,
            duration: 1.2,
            ease: "strand",
            onUpdate: () => window.scrollTo(0, from + (target.getBoundingClientRect().top + window.scrollY - margin - from) * way.v),
          });
          window.addEventListener("touchstart", () => move.kill(), { once: true, passive: true });
        } else target.scrollIntoView();
        const heading = target.querySelector<HTMLElement>("h1, h2");
        heading?.setAttribute("tabindex", "-1");
        heading?.focus({ preventScroll: true });
        return;
      }
      history.replaceState({ ...history.state, leftAt: window.scrollY }, "");
      if (!live) return router.push(href);
      root().dataset.leaving = "";
      live.gsap.to(live.strands.line, { v: 1, duration: 0.42, ease: "strand", overwrite: true, onComplete: () => router.push(href) });
    },
    [live, router],
  );

  return (
    <Context value={{ live, motion, setMotion, go }}>
      <div ref={canvas} aria-hidden="true" />
      {children}
    </Context>
  );
}

function stored() {
  try {
    return localStorage.getItem("motion");
  } catch {
    return null;
  }
}

/** Run animation code while motion is on. Everything GSAP makes in it is undone on cleanup. */
export function useLive(run: (live: Live) => void | (() => void)) {
  const { live } = useStage();
  const latest = useRef(run);
  useLayoutEffect(() => {
    latest.current = run;
  });
  useLayoutEffect(() => {
    if (!live) return;
    let done: void | (() => void);
    const context = live.gsap.context(() => {
      done = latest.current(live);
    });
    return () => {
      done?.();
      context.revert();
    };
  }, [live]);
}

/** Hand a page's drawings to the shared canvas. */
export function useStrands(page: () => Page) {
  useLive((live) => {
    const { strands, gsap, lenis } = live;
    const p = page();
    // Parts of the layout depend on this, so set it before anything is measured.
    root().dataset.strands = "on";
    lenis?.resize();
    strands.setPage(p);
    if (live.seen) {
      strands.reveal.v = 1;
      lenis?.scrollTo(window.scrollY, { immediate: true, force: true });
      gsap.fromTo(strands.line, { v: 1 }, { v: 0, duration: 0.48, ease: "strand", overwrite: true });
    }
    live.seen = true;
    return () => strands.setPage(null);
  });
}
