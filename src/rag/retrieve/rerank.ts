import { dot, normalise, type Embedder } from "../model/embedder";
import type { Hit } from "../types";

export type Scorer = { name: string; score: (query: string, passages: { id: string; text: string }[]) => Promise<number[]> };

const skip = new Set("a an the of to in on for and or is are was were be has have had he his him aryaman does do did what which how why who".split(" "));

/**
 * Late-interaction reranking (the ColBERT scoring rule): every question token is matched to its closest
 * passage token. It reuses the embedding model. A cross-encoder can be plugged in through `Scorer`.
 */
export function lateInteraction(embedder: Embedder): Scorer {
  const cache = new Map<string, Float32Array[]>();
  const tokens = async (text: string) => {
    const hit = cache.get(text);
    if (hit) return hit;
    const { tokens: spans, vectors } = await embedder.tokenVectors(text);
    const kept = vectors.filter((_, i) => !skip.has(text.slice(spans[i].start, spans[i].end).toLowerCase()) && /[\p{L}\p{N}]/u.test(text.slice(spans[i].start, spans[i].end))).map(normalise);
    if (cache.size > 600) cache.clear();
    cache.set(text, kept);
    return kept;
  };
  return {
    name: "late-interaction",
    async score(query, passages) {
      const q = await tokens(query);
      const out: number[] = [];
      for (const p of passages) {
        const d = await tokens(p.text);
        out.push(q.length && d.length ? q.reduce((sum, a) => sum + Math.max(...d.map((b) => dot(a, b))), 0) / q.length : 0);
      }
      return out;
    },
  };
}

/** Reorders the candidates it was given. It can't add or drop a passage, and ties keep the earlier order. */
export async function rerank(scorer: Scorer, query: string, hits: Hit[], text: (id: string) => string): Promise<Hit[]> {
  if (hits.length < 2) return hits;
  const scores = await scorer.score(query, hits.map((h) => ({ id: h.passageId, text: text(h.passageId) })));
  const reranked = hits.map((hit, i) => ({ hit, i, score: scores[i] })).sort((a, b) => b.score - a.score || a.i - b.i);
  // Blend with the first ranking so one odd token match cannot bury a strong candidate.
  const position = new Map(reranked.map((r, rank) => [r.hit.passageId, rank]));
  return hits
    .map((hit, first) => ({ hit, value: 1 / (10 + first) + 1.5 / (10 + position.get(hit.passageId)!) }))
    .sort((a, b) => b.value - a.value)
    .map(({ hit, value }) => ({ ...hit, score: value, via: `${hit.via}+rerank` }));
}
