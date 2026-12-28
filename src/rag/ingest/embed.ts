import { Embedder, mean, WINDOW } from "../model/embedder";
import { context } from "./chunk";
import type { Claim, Passage } from "../types";

export async function embedPlain(embedder: Embedder, passages: Passage[]) {
  const out: Float32Array[] = [];
  for (const p of passages) out.push(await embedder.embed(p.text));
  return out;
}

export async function embedContextual(embedder: Embedder, passages: Passage[], claims: Map<string, Claim>) {
  const out: Float32Array[] = [];
  for (const p of passages) out.push(await embedder.embed(`${context(claims.get(p.claimIds[0])!)} ${p.text}`));
  return out;
}

/**
 * Late chunking: run the whole document through the model first, then average the token vectors that
 * fall inside each passage, so each passage vector has seen the text around it.
 */
export async function embedLate(embedder: Embedder, passages: Passage[], claims: Map<string, Claim>, window = WINDOW) {
  const documents = new Map<string, Claim[]>();
  for (const c of claims.values()) documents.set(c.documentId, [...(documents.get(c.documentId) ?? []), c]);
  const out: Float32Array[] = new Array(passages.length);
  for (const [documentId, members] of documents) {
    let text = `${members[0].documentTitle}.`;
    const spans = new Map<string, [number, number]>();
    for (const c of members) {
      spans.set(c.id, [text.length + 1, text.length + 1 + c.text.length]);
      text += ` ${c.text}`;
    }
    const { tokens, vectors } = await embedder.tokenVectors(text, window);
    for (const [index, p] of passages.entries()) {
      if (p.documentId !== documentId) continue;
      const ranges = p.claimIds.map((id) => spans.get(id)!);
      const inside = vectors.filter((_, i) => ranges.some(([from, to]) => tokens[i].start >= from && tokens[i].end <= to));
      out[index] = mean(inside);
    }
  }
  return out;
}
