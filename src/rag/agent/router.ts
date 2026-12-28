import type { GraphNode } from "../types";

export type Route = "profile" | "project" | "technical" | "lookup" | "relational" | "comparative" | "multihop" | "role" | "gap";
export type Tool = "semantic" | "keyword" | "hybrid" | "graph" | "document";

export type Plan = {
  route: Route;
  tools: Tool[];
  entities: GraphNode[];
  rerank: boolean;
  multiQuery: boolean;
  expand: boolean;
  parents: boolean;
};

/**
 * The agent's decision step. Rules are used so the choice is free, instant, repeatable and cannot be
 * steered by text inside a document.
 */
export function route(question: string, entities: GraphNode[]): Plan {
  const q = question.toLowerCase();
  const role = entities.some((e) => e.type === "role") || /\b(recruiter|hire|hiring|suitable|suited|good fit|fit for|candidate|position|why should)\b/.test(q);
  const projects = entities.filter((e) => e.type === "project");
  const gap = /\b(missing|gaps?|lack(s|ing)?|weak(ness|nesses)?|shortcomings?|flaws?|drawbacks?|bad at|not good at|kamzori|kamiya?n?|doesn'?t (he )?(know|have)|not (yet )?(have|shown)|still need|improve|limitations?|unfinished|wrong with|doesn'?t .* yet)\b/.test(q);
  const comparative = /\b(strongest|best|most|compare|comparison|which (project|one)|versus| vs\.? |better|more evidence)\b/.test(q);
  const relational = /\b(which projects?|what projects?|where (has|did)|demonstrate|shows?|used (in|on)|use[sd]?\b.*\bprojects?)\b/.test(q);
  const multihop = relational && /\b(and|what technologies|which competenc|what (do|they) (use|demonstrate))\b/.test(q) && /\b(technolog|competenc|skill)/.test(q);
  const technical = /\b(how (does|did|do)|architecture|design decisions?|engineering decisions?|why did|implement|works?\b|under the hood|trade-?offs?)\b/.test(q);
  const profile = /\b(who is|about (aryaman|him|you)|introduce|background|education|study|studies|college|university|degree|contact|email|reach|goal|interests?|aspir|journey|club|leadership|achievements?)\b/.test(q);

  const kind: Route =
    role && !/\bcompare\b/.test(q) ? (gap ? "gap" : "role")
    : multihop ? "multihop"
    : gap ? "gap"
    : comparative ? "comparative"
    : relational ? "relational"
    : technical ? "technical"
    : projects.length ? "project"
    : profile ? "profile"
    : "lookup";

  const tools: Record<Route, Tool[]> = {
    profile: ["hybrid"],
    project: ["document", "hybrid"],
    technical: ["hybrid"],
    lookup: ["hybrid"],
    relational: ["graph", "hybrid"],
    comparative: ["graph", "hybrid"],
    multihop: ["graph"],
    role: ["graph", "hybrid"],
    gap: ["graph", "hybrid"],
  };
  return {
    route: kind,
    tools: tools[kind],
    entities,
    rerank: ["technical", "lookup", "comparative"].includes(kind),
    multiQuery: /\b(and|versus|vs)\b|,/.test(q) && q.split(/\s+/).length > 6,
    expand: q.split(/\s+/).length <= 8 && entities.length > 0,
    parents: ["technical", "project"].includes(kind),
  };
}
