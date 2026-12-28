import type { Relation, Status } from "../types";

export type Sentence = {
  text: string;
  /** fact: restates cited claims. graph: states recorded relationships. assessment: computed from the evidence. gap: what the record doesn't show. */
  kind: "fact" | "graph" | "assessment" | "gap";
  cites: string[];
  edges?: [string, Relation, string][];
};
export type Block = { title?: string; sentences: Sentence[] };

export type Citation = {
  id: string;
  text: string;
  status: Status;
  confidence: string;
  document: string;
  section: string;
  date: string;
  updated: string;
  page: string;
  evidence: { source: string; path: string; url: string | null }[];
};

export type Trace = {
  route: string;
  tools: string[];
  strategies: string[];
  retries: number;
  passages: { id: string; via: string; score: number; claimIds: string[] }[];
  verification: { checked: number; removed: number };
  generator: "evidence" | "model";
  index: string;
  ms: number;
};

export type Answer = {
  status: "answered" | "abstained" | "refused";
  blocks: Block[];
  citations: Citation[];
  followUps: string[];
  trace: Trace;
};
