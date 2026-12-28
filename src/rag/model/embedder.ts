import { readFile } from "node:fs/promises";
import path from "node:path";
import * as ort from "onnxruntime-web/wasm";
import { Tokenizer, type Token } from "./tokenizer";

/** The model was trained on 256 tokens. Longer input is split, never cut off. */
export const WINDOW = 256;
export const DIMENSIONS = 384;

export type TokenVectors = { tokens: Token[]; vectors: Float32Array[] };

export const normalise = (v: Float32Array) => {
  let sum = 0;
  for (const x of v) sum += x * x;
  const length = Math.sqrt(sum) || 1;
  return v.map((x) => x / length);
};

export const mean = (vectors: Float32Array[]) => {
  if (!vectors.length) throw new Error("Cannot pool zero token vectors");
  const out = new Float32Array(vectors[0].length);
  for (const v of vectors) for (let i = 0; i < out.length; i++) out[i] += v[i];
  return normalise(out);
};

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
};

const modelDirectory = () => path.join(process.cwd(), "src/rag/model");

export class Embedder {
  private readonly cache = new Map<string, Float32Array>();

  private constructor(
    private readonly session: ort.InferenceSession,
    readonly tokenizer: Tokenizer,
  ) {}

  static async load(directory = modelDirectory()) {
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error";
    const [model, vocabulary] = await Promise.all([
      readFile(path.join(directory, "minilm-q8.onnx")),
      readFile(path.join(directory, "vocab.txt"), "utf8"),
    ]);
    const session = await ort.InferenceSession.create(new Uint8Array(model));
    return new Embedder(session, new Tokenizer(vocabulary));
  }

  /** One forward pass over at most WINDOW tokens, special tokens included. */
  private async forward(tokens: Token[]): Promise<Float32Array[]> {
    if (tokens.length > WINDOW) throw new Error(`Window of ${tokens.length} tokens exceeds ${WINDOW}`);
    const shape = [1, tokens.length];
    const tensor = (values: bigint[]) => new ort.Tensor("int64", BigInt64Array.from(values), shape);
    const output = await this.session.run({
      input_ids: tensor(tokens.map((t) => BigInt(t.id))),
      attention_mask: tensor(tokens.map(() => 1n)),
      token_type_ids: tensor(tokens.map(() => 0n)),
    });
    const data = output.last_hidden_state.data as Float32Array;
    return tokens.map((_, i) => data.slice(i * DIMENSIONS, (i + 1) * DIMENSIONS));
  }

  /**
   * Token vectors for text of any length. Long text goes through overlapping windows and each token
   * keeps the vector from the window where it sits furthest from an edge.
   */
  async tokenVectors(text: string, window = WINDOW, overlap = 64): Promise<TokenVectors> {
    const pieces = this.tokenizer.pieces(text);
    const body = window - 2;
    if (body <= overlap) throw new Error("Window must be larger than the overlap");
    const vectors: Float32Array[] = new Array(pieces.length);
    const depth = new Array<number>(pieces.length).fill(-1);
    for (let start = 0; start < Math.max(pieces.length, 1); start += body - overlap) {
      const slice = pieces.slice(start, start + body);
      const output = await this.forward(this.tokenizer.wrap(slice));
      slice.forEach((_, i) => {
        const margin = Math.min(i, slice.length - 1 - i);
        if (margin > depth[start + i]) {
          depth[start + i] = margin;
          vectors[start + i] = output[i + 1];
        }
      });
      if (start + body >= pieces.length) break;
    }
    return { tokens: pieces, vectors };
  }

  async embed(text: string): Promise<Float32Array> {
    const cached = this.cache.get(text);
    if (cached) return cached;
    const pieces = this.tokenizer.pieces(text);
    if (!pieces.length) throw new Error("Nothing to embed");
    const parts: Float32Array[] = [];
    for (let start = 0; start < pieces.length; start += WINDOW - 2) {
      parts.push(mean(await this.forward(this.tokenizer.wrap(pieces.slice(start, start + WINDOW - 2)))));
    }
    const vector = parts.length === 1 ? parts[0] : mean(parts);
    if (this.cache.size > 500) this.cache.clear();
    this.cache.set(text, vector);
    return vector;
  }
}
