export type Grade = { sufficient: boolean; reason: "ok" | "no-results" | "weak-match" | "missing-terms"; similarity: number; coverage: number };

/** Thresholds come from the development questions in the benchmark, never from the test questions. */
export const thresholds = { similarity: 0.3, strong: 0.5, coverage: 0.34 };

const stop = new Set(
  ("a about am an and any anything are aryaman as at be been best but by can could did do does done evidence experience explain for from get give has have he her him his how i if in into is it its know knows list make me most my of on one or our out project projects role sharma should show skill skills so some tell than that the their them then there these they this those to us use used uses was way we were what when where which who whom why will with work worked works would you your built build making demonstrate demonstrates used strongest").split(" "),
);

export const contentTerms = (text: string) =>
  [...new Set(text.toLowerCase().replace(/['’]s\b/g, "").match(/[\p{L}\p{N}][\p{L}\p{N}+#.-]*[\p{L}\p{N}+#]|[\p{L}\p{N}]/gu) ?? [])].filter((t) => t.length > 1 && !stop.has(t));

export const stem = (t: string) => t.replace(/(ations|ation|ings|ing|ies|ers|er|ed|es|s)$/u, "").slice(0, 7) || t;

export function coverage(question: string, evidence: string[]) {
  const terms = contentTerms(question);
  if (!terms.length) return 1;
  const have = new Set(evidence.flatMap(contentTerms).map(stem));
  return terms.filter((t) => have.has(stem(t))).length / terms.length;
}

/** Self-reflection: is this evidence good enough to answer from? Anything that fails to grade counts as no. */
export function grade(question: string, results: { text: string; similarity: number }[]): Grade {
  if (!results.length) return { sufficient: false, reason: "no-results", similarity: 0, coverage: 0 };
  const similarity = Math.max(...results.map((r) => r.similarity));
  const covered = coverage(question, results.slice(0, 5).map((r) => r.text));
  if (!Number.isFinite(similarity) || similarity < thresholds.similarity) return { sufficient: false, reason: "weak-match", similarity, coverage: covered };
  if (covered < thresholds.coverage && similarity < thresholds.strong) return { sufficient: false, reason: "missing-terms", similarity, coverage: covered };
  return { sufficient: true, reason: "ok", similarity, coverage: covered };
}
