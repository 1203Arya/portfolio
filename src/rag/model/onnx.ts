import { readFile } from "node:fs/promises";
import * as ort from "onnxruntime-web/wasm";
import type { Token } from "./tokenizer";

export async function openModel(file: string) {
  ort.env.wasm.numThreads = 1;
  ort.env.logLevel = "error";
  return ort.InferenceSession.create(new Uint8Array(await readFile(file)));
}

/** One forward pass of a BERT-family model. `second` marks where the second text of a pair begins. */
export async function runModel(session: ort.InferenceSession, tokens: Token[], second = tokens.length) {
  const shape = [1, tokens.length];
  const tensor = (values: bigint[]) => new ort.Tensor("int64", BigInt64Array.from(values), shape);
  const feeds: Record<string, ort.Tensor> = {
    input_ids: tensor(tokens.map((t) => BigInt(t.id))),
    attention_mask: tensor(tokens.map(() => 1n)),
    token_type_ids: tensor(tokens.map((_, i) => (i < second ? 0n : 1n))),
  };
  const output = await session.run(Object.fromEntries(session.inputNames.map((name) => [name, feeds[name]])));
  return output[session.outputNames[0]].data as Float32Array;
}
