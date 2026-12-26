"use client";

import { Menu, X } from "lucide-react";
import { LazyMotion, domAnimation, m, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { menu, person } from "@/content/site";
import { Go } from "./Go";
import css from "./Header.module.scss";
import { MotionSwitch } from "./MotionSwitch";
import { useStage } from "./Stage";

export function Header() {
  const path = usePathname();
  const { motion } = useStage();
  const reduced = useReducedMotion();
  const bar = useRef<HTMLElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");

  useEffect(() => {
    let last = window.scrollY;
    let id = 0;
    const read = () => {
      id = 0;
      const y = window.scrollY;
      const el = bar.current!;
      if (Math.abs(y - last) > 6 || y < 80) {
        el.toggleAttribute("data-hidden", y > last && y > 80);
        last = y;
      }
      el.toggleAttribute("data-solid", y > 80);
      const under = [...document.querySelectorAll("main [data-under]")].some((s) => {
        const r = s.getBoundingClientRect();
        return r.top <= 40 && r.bottom > 40;
      });
      el.toggleAttribute("data-under", under);
      const room = document.documentElement.scrollHeight - window.innerHeight;
      thread.current!.style.transform = `scaleY(${room > 0 ? Math.min(1, y / room) : 0})`;
      let found = "";
      for (const s of document.querySelectorAll<HTMLElement>("main [data-menu]")) if (s.getBoundingClientRect().top < window.innerHeight * 0.5) found = s.dataset.menu!;
      setCurrent(found);
    };
    const queue = () => {
      id ||= requestAnimationFrame(read);
    };
    queue();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [path]);

  const show = () => {
    dialog.current?.showModal();
    setOpen(true);
  };
  const hide = (e: MouseEvent<HTMLElement>) => e.currentTarget.closest("dialog")?.close();
  const link = (item: (typeof menu)[number], inSheet = false) => (
    <Go key={item.href} href={item.href} className="link" onClick={inSheet ? hide : undefined} aria-current={current === item.label ? "true" : undefined}>
      {item.label}
    </Go>
  );

  return (
    <>
      <header ref={bar} className={css.bar}>
        <div className={css.inside}>
          <Go href="/" className={css.name}>{person.name}</Go>
          <nav aria-label="Main" className={css.nav}>
            {menu.map((item) => link(item))}
            <MotionSwitch />
          </nav>
          <button type="button" className={css.toggle} onClick={show} aria-haspopup="dialog">
            Menu <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className={css.thread} aria-hidden="true"><div ref={thread} /></div>
      <dialog ref={dialog} className={css.sheet} aria-label="Menu" onClose={() => setOpen(false)} data-under="" hidden={!open}>
        <button type="button" className={css.toggle} onClick={hide}>
          Close <X size={20} aria-hidden="true" />
        </button>
        <LazyMotion features={domAnimation} strict>
          <nav aria-label="Menu">
            {menu.map((item, i) => (
              <m.div key={item.href} initial={false} animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }} transition={motion && !reduced ? { duration: 0.5, delay: open ? 0.05 * i : 0, ease: [0.16, 1, 0.3, 1] } : { duration: 0 }}>
                {link(item, true)}
              </m.div>
            ))}
          </nav>
        </LazyMotion>
        <MotionSwitch />
      </dialog>
    </>
  );
}
