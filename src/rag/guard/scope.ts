import { contentTerms, stem } from "../retrieve/reflect";

export type ScopeDecision = { verdict: "ok" } | { verdict: "private-topic" | "unknown-subject" | "not-covered" | "no-ranking"; subject?: string };

const privateTopics = /\b(salary|ctc|expected pay|how old|age\b|birth ?(day|date)|born|phone|mobile number|whatsapp|home address|your (age|address|phone)|where (do|does) (you|he|aryaman) live|religion|caste|politic\w*|married|girlfriend|boyfriend|dating|relationship status|family|parents|health|medical|disab\w*|cgpa|gpa|grades?|marks|roll number|enrol?ment number|aadhaar|passport)\b/i;
const uncovered = /\b(favou?rite (food|movie|film|colou?r|sport|song|actor|game)|ai tools?|chatgpt|copilot|claude|gemini|cursor|(use|used|using) ai\b|write (it|this|the code) himself|how much (of (it|this) )?did he (write|code)|instagram|youtube|research papers?|publications?|published|patents?|certificat\w*|hackathons?|awards?|internship from|notice period|availability|available to join)\b/i;
const ranking = /\b(best (candidate|developer|engineer|person|choice)|better than (other|every|any)|top candidate|should (we|i) hire him over|rank him|hiring probability|chance of|percentage|out of (10|100)|rate (him|his))\b/i;
/** Common technologies a visitor may ask about. Used only to notice when one is absent from the evidence. */
const watch = new Set("mongodb mysql kubernetes k8s aws azure gcp terraform kafka spark hadoop airflow rust golang kotlin swift flutter angular vue svelte django flask spring laravel rails graphql redis elasticsearch pytorch langchain llamaindex openai llm rag blockchain solidity unity c++ c# php ruby scala".split(" "));

export function checkScope(question: string, vocabulary: Set<string>): ScopeDecision {
  if (privateTopics.test(question)) return { verdict: "private-topic" };
  if (uncovered.test(question)) return { verdict: "not-covered" };
  if (ranking.test(question)) return { verdict: "no-ranking" };
  const employer = question.match(/\b(?:at|for) (google|microsoft|amazon|meta|apple|netflix|openai|anthropic|uber|flipkart|infosys|tcs|wipro|accenture|adobe)\b/i)?.[1];
  if (employer && /\b(work(ed|s|ing)?|did|do|does|intern\w*|job|role|experience|time)\b/i.test(question)) return { verdict: "unknown-subject", subject: `any work at ${employer}` };
  const terms = contentTerms(question);
  const unknown = terms.filter((t) => !vocabulary.has(stem(t)) && !/^\d+$/.test(t));
  // A named thing the record has never heard of: answering about something else would mislead.
  const written = (t: string) => question.match(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
  const named = unknown.find((t) => {
    const match = written(t);
    return watch.has(t) || (!!match && match.index! > 0 && match[0][0] !== match[0][0].toLowerCase());
  });
  if (named) return { verdict: "unknown-subject", subject: written(named)?.[0] ?? named };
  if (terms.length && unknown.length / terms.length > 0.6) return { verdict: "unknown-subject" };
  return { verdict: "ok" };
}
