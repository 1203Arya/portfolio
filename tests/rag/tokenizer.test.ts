import { describe, expect, it, beforeAll } from "vitest";
import reference from "./tokenizer-reference.json";
import { Embedder, dot } from "../../src/rag/model/embedder";

let embedder: Embedder;
beforeAll(async () => {
  embedder = await Embedder.load();
});

describe("tokenizer", () => {
  it("matches the Hugging Face tokenizer, ids and offsets", () => {
    for (const { text, ids, offsets } of reference) {
      const tokens = embedder.tokenizer.wrap(embedder.tokenizer.pieces(text));
      expect(tokens.map((t) => t.id), text).toEqual(ids);
      // Python offsets count code points, JavaScript counts UTF-16 units; these cases have no astral characters.
      expect(tokens.map((t) => [t.start, t.end]), text).toEqual(offsets);
    }
  });
});

describe("embedder", () => {
  it("matches the Python runtime on the same model file", async () => {
    for (const { text, head } of reference) {
      const vector = await embedder.embed(text);
      // 8-bit kernels differ slightly between runtime versions, so each component is allowed 0.02.
      head.forEach((value, i) => expect(Math.abs(vector[i] - value)).toBeLessThan(0.02));
    }
  });

  it("returns unit vectors and ranks a related sentence first", async () => {
    const [q, near, far] = await Promise.all(
      ["database query tuning", "He added an index and rewrote a slow SQL query", "The film club needs chairs"].map((t) => embedder.embed(t)),
    );
    expect(dot(q, q)).toBeCloseTo(1, 5);
    expect(dot(q, near)).toBeGreaterThan(dot(q, far));
  });

  it("splits long text into windows without losing tokens", async () => {
    const text = "The simulation moves trains between stations. ".repeat(80);
    const { tokens, vectors } = await embedder.tokenVectors(text);
    expect(tokens.length).toBeGreaterThan(400);
    expect(vectors.filter(Boolean)).toHaveLength(tokens.length);
  });
});
