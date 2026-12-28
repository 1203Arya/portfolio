import type { PGlite } from "@electric-sql/pglite";
import type { Variant } from "../ingest/build";
import type { Chunking } from "../ingest/chunk";
import type { Hit } from "../types";
import { literal } from "./db";

export type Filter = { subjects?: string[]; kinds?: string[] };
export type Search = { chunking: Chunking; variant: Variant; limit: number; filter?: Filter };

/** Every search carries the access filter. It is part of the SQL, not something a caller can forget. */
const where = `p.chunking = $1
  and not exists (select 1 from unnest(p.claim_ids) as x(id) left join claims c on c.id = x.id
                  where c.id is null or c.visibility <> 'public' or c.status not in ('VERIFIED','USER_CONFIRMED'))
  and ($2::text[] is null or p.subject = any($2))
  and ($3::text[] is null or exists (select 1 from claims c where c.id = any(p.claim_ids) and c.kind = any($3)))`;

const scope = (s: Search) => [s.chunking, s.filter?.subjects?.length ? s.filter.subjects : null, s.filter?.kinds?.length ? s.filter.kinds : null];

export async function dense(db: PGlite, query: Float32Array, search: Search): Promise<Hit[]> {
  const column = { plain: "plain", contextual: "contextual", late: "late" }[search.variant];
  const { rows } = await db.query<{ id: string; score: number }>(
    `select p.id, 1 - (p.${column} <=> $4) as score from passages p where ${where} order by p.${column} <=> $4, p.id limit $5`,
    [...scope(search), literal(query), search.limit],
  );
  return rows.map((r) => ({ passageId: r.id, score: r.score, via: "semantic" }));
}

/** Okapi BM25 over PostgreSQL's English lexemes. */
export async function sparse(db: PGlite, query: string, search: Search): Promise<Hit[]> {
  const contextual = search.variant !== "plain";
  const { rows } = await db.query<{ id: string; score: number }>(
    `with wanted as (select distinct lexeme as term from unnest(to_tsvector('english', $4))),
          corpus as (select count(*)::float as n, avg(length)::float as average
                     from (select distinct passage_id, length from terms where chunking = $1 and contextual = $6) d),
          df as (select t.term, count(*)::float as df from terms t join wanted w using (term)
                 where t.chunking = $1 and t.contextual = $6 group by t.term)
     select p.id, sum(ln(1 + (corpus.n - df.df + 0.5) / (df.df + 0.5)) * (t.tf * 2.2) / (t.tf + 1.2 * (0.25 + 0.75 * t.length / corpus.average))) as score
     from terms t
     join df using (term)
     cross join corpus
     join passages p on p.chunking = t.chunking and p.id = t.passage_id
     where t.contextual = $6 and ${where}
     group by p.id order by score desc, p.id limit $5`,
    [...scope(search), query, search.limit, contextual],
  );
  return rows.map((r) => ({ passageId: r.id, score: r.score, via: "keyword" }));
}

/** Reciprocal rank fusion: combines rankings whose scores can't be compared directly. */
export function fuse(rankings: Hit[][], limit: number, weights: number[] = []): Hit[] {
  const total = new Map<string, Hit>();
  rankings.forEach((ranking, r) => {
    ranking.forEach((hit, rank) => {
      const current = total.get(hit.passageId);
      const score = (weights[r] ?? 1) / (60 + rank + 1);
      if (!current) total.set(hit.passageId, { passageId: hit.passageId, score, via: hit.via });
      else {
        current.score += score;
        if (!current.via.split("+").includes(hit.via)) current.via += `+${hit.via}`;
      }
    });
  });
  return [...total.values()].sort((a, b) => b.score - a.score || a.passageId.localeCompare(b.passageId)).slice(0, limit);
}
