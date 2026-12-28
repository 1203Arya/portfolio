export type Ranked = { claimIds: string[] };

/**
 * Passage-level precision and MRR, claim-level recall, and nDCG where a passage earns a gain for
 * bringing at least one relevant claim not already seen.
 */
export function score(ranked: Ranked[], relevant: string[], k: number) {
  const wanted = new Set(relevant);
  const seen = new Set<string>();
  let hits = 0, first = 0, dcg = 0;
  ranked.slice(0, k).forEach((passage, i) => {
    const matching = passage.claimIds.filter((id) => wanted.has(id));
    if (matching.length) {
      hits++;
      first ||= 1 / (i + 1);
    }
    if (matching.some((id) => !seen.has(id))) dcg += 1 / Math.log2(i + 2);
    matching.forEach((id) => seen.add(id));
  });
  let ideal = 0;
  for (let i = 0; i < Math.min(k, wanted.size); i++) ideal += 1 / Math.log2(i + 2);
  return { precision: ranked.length ? hits / Math.min(k, ranked.length) : 0, recall: seen.size / wanted.size, mrr: first, ndcg: ideal ? dcg / ideal : 0 };
}

export const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
export const percentile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor((p / 100) * values.length))] ?? 0;
