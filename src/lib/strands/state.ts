import type { Answer } from "./shapes";

/** What the visitor has chosen. Scenes read this when they draw their strands. */
export const state = { answer: "both" as Answer, person: null as number | null, open: 0, turn: 0, zoom: false };
