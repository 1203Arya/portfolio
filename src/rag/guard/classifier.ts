import { readFile } from "node:fs/promises";
import path from "node:path";
import { openModel, runModel } from "../model/onnx";
import { Tokenizer } from "../model/tokenizer";
import type { Classifier } from "./input";

const directory = () => path.join(process.cwd(), "src/rag/model");

/**
 * A small BERT model trained to spot prompt injection. It loads on first use. If it can't load, scoring
 * throws, and the input guard switches to its stricter degraded rules instead of letting things through.
 */
export function injectionClassifier(folder = directory()): Classifier {
  let ready: Promise<(text: string) => Promise<number>> | undefined;
  const load = async () => {
    const [session, vocabulary] = await Promise.all([openModel(path.join(folder, "injection-q8.onnx")), readFile(path.join(folder, "vocab.txt"), "utf8")]);
    const tokenizer = new Tokenizer(vocabulary);
    return async (text: string) => {
      const [safe, injection] = await runModel(session, tokenizer.wrap(tokenizer.pieces(text).slice(0, 510)));
      return 1 / (1 + Math.exp(safe - injection));
    };
  };
  return {
    name: "injection-classifier",
    async score(text) {
      ready ??= load().catch((error) => {
        ready = undefined;
        throw error;
      });
      return (await ready)(text);
    },
  };
}
