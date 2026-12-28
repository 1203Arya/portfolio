import type { PGlite } from "@electric-sql/pglite";
import type { GraphNode, Relation } from "../types";

export type Step = { from: string; relation: Relation; to: string; claimIds: string[] };

const select = `select source as "from", relation, target as "to", claim_ids as "claimIds" from edges`;
const current = `valid_from <= to_char(now(), 'YYYY-MM') and (valid_to is null or valid_to >= to_char(now(), 'YYYY-MM'))`;

/** Named things found in a question, longest alias first so "desktop control" wins over shorter words. */
export function link(question: string, nodes: GraphNode[]): GraphNode[] {
  let text = ` ${question.toLowerCase().replace(/[^\p{L}\p{N}.+#/-]+/gu, " ").replace(/\.(?=\s|$)/g, "")} `;
  const found = new Map<string, GraphNode>();
  const aliases = nodes
    .filter((n) => n.type !== "claim" && n.type !== "source")
    .flatMap((node) => [node.name, ...node.aliases].map((alias) => ({ node, alias: alias.toLowerCase() })))
    .sort((a, b) => b.alias.length - a.alias.length);
  for (const { node, alias } of aliases) {
    if (["him", "he"].includes(alias)) continue;
    const at = text.indexOf(` ${alias} `);
    if (at === -1) continue;
    found.set(node.id, node);
    // A role name also contains competency words; blank it so "backend developer" isn't also read as "backend".
    text = text.replaceAll(` ${alias} `, " | ");
  }
  return [...found.values()];
}

export async function edgesFrom(db: PGlite, id: string, relations: Relation[]): Promise<Step[]> {
  return (await db.query<Step>(`${select} where source = $1 and relation = any($2) and ${current} order by target`, [id, relations])).rows;
}

export async function edgesTo(db: PGlite, id: string, relations: Relation[]): Promise<Step[]> {
  return (await db.query<Step>(`${select} where target = $1 and relation = any($2) and ${current} order by source`, [id, relations])).rows;
}

/** All edges within `depth` hops of the start nodes, following the given relations either way. */
export async function neighbourhood(db: PGlite, start: string[], relations: Relation[], depth = 2): Promise<Step[]> {
  const bounded = Math.min(Math.max(depth, 1), 4);
  const { rows } = await db.query<Step>(
    `with recursive walk(node, hops) as (
       select unnest($1::text[]), 0
       union
       select case when e.source = w.node then e.target else e.source end, w.hops + 1
       from walk w join edges e on (e.source = w.node or e.target = w.node)
       where w.hops < $3 and e.relation = any($2) and ${current}
     )
     ${select} where relation = any($2) and ${current}
       and source in (select node from walk where hops < $3) and target in (select node from walk)
     order by source, relation, target limit 200`,
    [start, relations, bounded],
  );
  return rows;
}
