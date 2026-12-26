"use client";

import { useState } from "react";
import { state } from "@/lib/strands/state";
import { useStage } from "../Stage";
import css from "./Home.module.scss";

export function Zoom() {
  const { live } = useStage();
  const [zoom, setZoom] = useState(false);
  const toggle = () => {
    Object.assign(state, { zoom: !zoom });
    setZoom(!zoom);
    document.querySelector<HTMLElement>('[data-scene="query"]')?.toggleAttribute("data-zoomed", !zoom);
    live?.strands.reshape("cost");
    live?.strands.bring("cost");
  };
  return (
    <div className={css.zoom} data-zoom={zoom || undefined}>
      <button type="button" className="button" aria-pressed={zoom} onClick={toggle}>Zoom in on the small ones</button>
      <p role="status">{zoom ? "Full width is now 547 ms, showing the times after." : "Full width is 9,226.7 ms."}</p>
    </div>
  );
}
