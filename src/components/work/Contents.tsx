"use client";

import { useEffect, useState } from "react";
import { Go } from "../Go";
import css from "./CaseStudy.module.scss";

export function Contents({ items }: { items: { id: string; title: string }[] }) {
  const [current, setCurrent] = useState(items[0].id);
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setCurrent(e.target.id)),
      { rootMargin: "-20% 0px -65% 0px" },
    );
    items.forEach(({ id }) => seen.observe(document.getElementById(id)!));
    return () => seen.disconnect();
  }, [items]);
  return (
    <nav className={css.contents} aria-label="On this page">
      <ul>
        {items.map(({ id, title }) => (
          <li key={id}><Go href={`#${id}`} className="link" aria-current={current === id ? "true" : undefined}>{title}</Go></li>
        ))}
      </ul>
    </nav>
  );
}
