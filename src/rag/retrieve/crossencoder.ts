import { readFile } from "node:fs/promises";
import { openModel, runModel } from "../model/onnx";
import { Tokenizer } from "../model/tokenizer";
import type { Scorer } from "./rerank";

/** A model that reads the question and the passage together and scores how well one answers the other. */
export async function crossEncoder(model: string, vocabulary: string): Promise<Scorer> {
  const session = await openModel(model);
  const tokenizer = new Tokenizer(await readFile(vocabulary, "utf8"));
  return {
    name: "cross-encoder",
    async score(query, passages) {
      const first = tokenizer.wrap(tokenizer.pieces(query).slice(0, 200));
      const out: number[] = [];
      for (const passage of passages) {
        const second = tokenizer.wrap(tokenizer.pieces(passage.text).slice(0, 510 - first.length)).slice(1);
        out.push((await runModel(session, [...first, ...second], first.length))[0]);
      }
      return out;
    },
  };
}
