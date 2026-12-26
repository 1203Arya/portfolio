"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent, PointerEvent } from "react";
import { useStage } from "./Stage";

/** Which side the pointer came in from, so that the strand is drawn from there. */
export const fromSide = (e: PointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--from", e.clientX > r.left + r.width / 2 ? "100%" : "0%");
};

/** A link inside the site. It pulls the strands into a line before the page changes. */
export function Go({ href, onClick, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { go } = useStage();
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(href);
  };
  return <Link href={href} onClick={click} onPointerEnter={fromSide} {...rest} />;
}

export function Out({ href, children, className = "link ruled" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} className={className} onPointerEnter={fromSide} rel="noopener">
      {children}
    </a>
  );
}
