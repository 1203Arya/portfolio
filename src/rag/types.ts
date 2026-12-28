export const statuses = ["VERIFIED", "USER_CONFIRMED", "UNVERIFIED", "OUTDATED", "DISPUTED"] as const;
export type Status = (typeof statuses)[number];
/** Only these may be used as evidence for an answer. */
export const citable: readonly Status[] = ["VERIFIED", "USER_CONFIRMED"];
export type Visibility = "public" | "private";
export type Confidence = "high" | "medium" | "low";
export type Kind = "profile" | "independent" | "coursework" | "team" | "learning";

export type Source = {
  id: string;
  title: string;
  type: "repository" | "document" | "observation" | "confirmation";
  url: string | null;
  page: string | null;
  revision: string;
  collected: string;
};

export type Evidence = { source: string; path: string; contains?: string };

export type Claim = {
  id: string;
  text: string;
  category: string;
  status: Status;
  confidence: Confidence;
  visibility: Visibility;
  collected: string;
  updated: string;
  validFrom: string;
  validTo?: string;
  /** Claim ids this one disagrees with. */
  conflictsWith?: string[];
  evidence: Evidence[];
  documentId: string;
  documentTitle: string;
  sectionId: string;
  sectionTitle: string;
  subject: string;
  kind: Kind;
  date: string;
  page: string;
};

export type Passage = {
  id: string;
  documentId: string;
  parentId: string;
  claimIds: string[];
  /** Shown to people and used as evidence. */
  text: string;
  /** What gets embedded and searched. May carry document context. */
  indexText: string;
};

export type Parent = { id: string; documentId: string; title: string; subject: string; claimIds: string[] };

export type NodeType = "person" | "education" | "project" | "technology" | "skill" | "competency" | "role" | "claim" | "source";
export const relations = [
  "STUDIED", "BUILT", "CONTRIBUTED_TO", "USES", "DEMONSTRATES", "LEARNED", "SOLVED",
  "IMPLEMENTED", "TESTED", "SUPPORTS", "RELEVANT_TO", "SUPPORTED_BY", "VERIFIED_BY",
] as const;
export type Relation = (typeof relations)[number];
export type GraphNode = { id: string; type: NodeType; name: string; aliases: string[] };
export type GraphEdge = {
  from: string;
  to: string;
  relation: Relation;
  claimIds: string[];
  validFrom: string;
  validTo?: string;
};

export type Hit = { passageId: string; score: number; via: string };

export type Config = {
  chunking: "fixed" | "structured" | "claim";
  contextual: boolean;
  late: boolean;
  dense: boolean;
  sparse: boolean;
  graph: boolean;
  rerank: boolean;
  expand: boolean;
  multiQuery: boolean;
  hierarchical: boolean;
  reflect: boolean;
  tuned: boolean;
  k: number;
};
