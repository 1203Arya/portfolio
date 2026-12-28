import type { Claim, GraphEdge, GraphNode } from "../types";

export type TextPair = { question: string; claimIds: string[] };

/**
 * Training pairs built only from the verified graph and claims: the question names a relationship that
 * exists, and its evidence is the claims recorded for that relationship.
 */
export function trainingPairs(claims: Claim[], nodes: GraphNode[], edges: GraphEdge[]): TextPair[] {
  const known = new Set(claims.map((c) => c.id));
  const name = new Map(nodes.map((n) => [n.id, n.name]));
  const out: TextPair[] = [];
  const add = (question: string, ids: string[]) => {
    const claimIds = [...new Set(ids)].filter((id) => known.has(id));
    if (claimIds.length) out.push({ question, claimIds });
  };
  const group = (relation: GraphEdge["relation"], key: "from" | "to") => {
    const map = new Map<string, string[]>();
    for (const e of edges.filter((x) => x.relation === relation)) map.set(e[key], [...(map.get(e[key]) ?? []), ...e.claimIds]);
    return [...map];
  };
  for (const [tech, ids] of group("USES", "to")) add(`Where has he used ${name.get(tech)}?`, ids);
  for (const [project, ids] of group("USES", "from")) add(`Which technologies does ${name.get(project)} use?`, ids);
  for (const [skill, ids] of group("DEMONSTRATES", "to")) add(`What shows his ability in ${name.get(skill)?.toLowerCase()}?`, ids);
  for (const [project, ids] of group("IMPLEMENTED", "from")) add(`How does ${name.get(project)} work?`, ids);
  for (const [project, ids] of group("SOLVED", "from")) add(`What problems did he solve in ${name.get(project)}?`, ids);
  for (const [project, ids] of group("TESTED", "from")) add(`How was ${name.get(project)} tested?`, ids);
  for (const [project, ids] of group("BUILT", "to")) add(`What is ${name.get(project)}?`, ids);
  for (const c of claims.filter((c) => c.category === "limitation")) add(`What is missing from ${c.documentTitle}?`, claims.filter((x) => x.category === "limitation" && x.subject === c.subject).map((x) => x.id));
  return [...new Map(out.map((p) => [p.question, p])).values()];
}
