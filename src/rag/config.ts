import type { Config } from "./types";

/** The baseline the benchmark compares against: fixed windows and vector search only. */
export const baseline: Config = {
  chunking: "fixed", contextual: false, late: false, dense: true, sparse: false, graph: false, rerank: false,
  expand: false, multiQuery: false, hierarchical: false, reflect: false, tuned: false, k: 6,
};

/** What the site runs. Choices follow the benchmark; see docs/rag/STRATEGY_IMPLEMENTATION_MATRIX.md. */
export const production: Config = {
  chunking: "claim", contextual: true, late: false, dense: true, sparse: true, graph: true, rerank: false,
  expand: true, multiQuery: true, hierarchical: true, reflect: true, tuned: false, k: 12,
};
