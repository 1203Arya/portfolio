import { dot, normalise } from "../model/embedder";

export type Pair = { query: Float32Array; positives: number[] };
export type Adapter = { rank: number; down: number[][]; up: number[][] };

const random = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

const project = (a: Adapter, q: Float32Array) => a.down.map((row) => dot(row, q));
export function apply(a: Adapter, q: Float32Array) {
  const z = project(a, q);
  const out = Float32Array.from(q);
  for (let i = 0; i < out.length; i++) for (let r = 0; r < a.rank; r++) out[i] += a.up[i][r] * z[r];
  return normalise(out);
}

/**
 * Domain fine-tuning without retraining the model: a small low-rank correction applied to the question
 * vector, trained so each question moves towards its evidence and away from other passages.
 * Passage vectors stay as they are.
 */
export function train(pairs: Pair[], passages: Float32Array[], { rank = 8, epochs = 30, rate = 0.05, decay = 0.02, temperature = 0.07, seed = 7 } = {}): Adapter {
  const next = random(seed);
  const size = passages[0].length;
  const adapter: Adapter = {
    rank,
    down: Array.from({ length: rank }, () => Array.from({ length: size }, () => (next() - 0.5) * 0.1)),
    up: Array.from({ length: size }, () => new Array<number>(rank).fill(0)),
  };
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (const { query, positives } of pairs) {
      const z = project(adapter, query);
      const q = Float32Array.from(query);
      for (let i = 0; i < size; i++) for (let r = 0; r < rank; r++) q[i] += adapter.up[i][r] * z[r];
      const logits = passages.map((p) => dot(q, p) / temperature);
      const top = Math.max(...logits);
      const exp = logits.map((l) => Math.exp(l - top));
      const total = exp.reduce((a, b) => a + b, 0);
      // Gradient of the cross-entropy with respect to the corrected question vector.
      const gradient = new Float64Array(size);
      passages.forEach((p, j) => {
        const weight = (exp[j] / total - (positives.includes(j) ? 1 / positives.length : 0)) / temperature;
        if (Math.abs(weight) > 1e-4) for (let i = 0; i < size; i++) gradient[i] += weight * p[i];
      });
      const back = Array.from({ length: rank }, (_, r) => {
        let sum = 0;
        for (let i = 0; i < size; i++) sum += adapter.up[i][r] * gradient[i];
        return sum;
      });
      for (let i = 0; i < size; i++) for (let r = 0; r < rank; r++) adapter.up[i][r] -= rate * (gradient[i] * z[r] + decay * adapter.up[i][r]);
      for (let r = 0; r < rank; r++) for (let i = 0; i < size; i++) adapter.down[r][i] -= rate * (back[r] * query[i] + decay * adapter.down[r][i]);
    }
  }
  return adapter;
}
