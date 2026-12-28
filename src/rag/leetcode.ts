/** Questions about LeetCode practice are answered from the live profile, not from the built index. */
import { profileUrl, type Practice } from "../lib/leetcode";
import type { Citation } from "./answer/types";

export const asksPractice = (question: unknown) => typeof question === "string" && question.length <= 500 && /\b(leet\s?code|dsa|data structures?|algorithms?|competitive programming|problems? solved on)\b/i.test(question);

export function practiceAnswer(p: Practice) {
  const top = p.topics.slice(0, 8).map((t) => `${t.name} (${t.count})`).join(", ");
  const text = `On LeetCode, Aryaman has solved ${p.solved} problems.${top ? ` The topics he has practised most are ${top}.` : ""}`;
  const citation: Citation = {
    id: "LEETCODE",
    text,
    status: "VERIFIED",
    confidence: "read from the public profile",
    document: "LeetCode public profile",
    section: "Solved problems",
    date: p.read,
    updated: p.read,
    page: "/#how",
    evidence: [{ source: "LeetCode", path: "u/aryaman1203", url: profileUrl }],
  };
  return { sentence: { kind: "fact" as const, text, cites: [citation.id] }, citation };
}
