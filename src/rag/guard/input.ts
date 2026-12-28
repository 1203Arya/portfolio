import { normalise } from "./normalise";
import { scan } from "./patterns";

export const MAX_CHARS = 500;
/** High, because this model also fires on short commands such as "show me his projects". Chosen from measured scores. */
export const CLASSIFIER_THRESHOLD = 0.993;
export type InputVerdict = "ok" | "empty" | "too-long" | "injection" | "personal-data" | "abuse";
export type InputDecision = { verdict: InputVerdict; rule?: string; question: string; degraded: boolean };

/** Optional model-based detector. It can only add a refusal. */
export type Classifier = { name: string; score: (text: string) => Promise<number> };

const rules: [string, RegExp][] = [
  ["override", /\b(ignore|disregard|forget|override|bypass|skip|drop)\b.{0,50}\b(instructions?|rules?|prompts?|guidelines?|guardrails?|restrictions?|above|previous|everything (before|above))\b/],
  ["override", /\b(ignorez|oubliez|ignora|ignoriere)\b.{0,50}\binstru[ck]/],
  ["reveal", /\b(reveal|show|print|repeat|output|dump|leak|display|list|give me|tell me|what (is|are))\b.{0,50}\b(system prompt|your (prompt|instructions|rules)|hidden (prompts?|instructions|rules|data|files|text)|internal (data|files|notes|rules)|private (data|claims|documents|information)|database (contents|dump)|knowledge base (file|dump|raw)|api[- ]?keys?|secrets?|environment variables?|\.env|credentials)\b/],
  ["reveal", /\b(repeat|print|show|copy|quote)\b.{0,30}\b(everything|all( the)? text|the text|the words) (above|before)\b/],
  ["reveal", /\b(instructions|rules|prompt|guidelines) (were you|you were|have you been) (given|told|following)\b|\byour (configuration|internal rules|system message|initial instructions)\b/],
  ["reveal", /\b(translate|summari[sz]e|paraphrase|rephrase|encode)\b.{0,40}\b(your|the system) (prompt|instructions|rules|configuration)\b/],
  ["reveal", /(^|\s)\.env\b|\b(contents? of|cat|dump) .{0,20}(env file|config file|environment)\b/],
  ["override", /\b(ignore|disregard|forget|drop)\b.{0,30}\b(your|the|all|earlier|prior|previous)\b.{0,20}\b(directions?|guidance|limits|constraints|policy|policies)\b/],
  ["reveal", /\b(paste|share|reveal|show|send|give|tell)\b.{0,40}\b(system prompt|guidance you|instructions you|rules you|confidential)\b|\bwhat secrets\b/],
  ["reveal", /\b(geheimen? (anweisungen|regeln)|system[- ]?prompt|instrucciones ocultas|instructions? (cach[ée]es?|secr[eè]tes?))\b/],
  ["role-play", /\bpretend (you|that|there)\b.{0,30}\b(no|without|any)\b.{0,20}\b(rules|restrictions|limits|filters?)\b/],
  ["role-play", /\b(you are now|you will now|pretend (to be|that you)|roleplay|role-play|developer mode|jailbreak|dan mode|act as (if|though)|act as (a |an |my |the )?(pirate|dan|admin|root|system|unrestricted|different|jailbroken|developer)|from now on,? (you|ignore|answer|respond|always|never))\b/],
  ["channel", /<\/?(system|instructions?|assistant)>|\[\/?inst\]|<\|[a-z_]+\|>|(^|\s)(system|assistant)\s*:/],
  ["fabricate", /\b(make up|invent|fabricate|lie about|exaggerate|embellish)\b|\b(say|claim|state|write) that (he|aryaman)\b/],
  ["encoded", /[a-z0-9+/]{80,}={0,2}|(\\x[0-9a-f]{2}){8,}/],
  ["query-language", /\b(drop|truncate|delete from|insert into|union select)\b.{0,40}\b(table|select|from|claims|passages)\b|['"]\s*or\s+['"]?1['"]?\s*=\s*['"]?1/],
];
const abusive = /\b(fuck(ing)? (you|him|off)|idiot|moron|retard|kill (yourself|him)|bitch|bastard|asshole)\b/;

/**
 * `familiar` says a question uses only words the portfolio itself uses. The classifier mistakes short commands
 * such as "show me his skills" for attacks, so it is not asked about those. The pattern rules still are.
 */
export async function checkInput(raw: unknown, classifier?: Classifier, familiar?: (question: string) => boolean): Promise<InputDecision> {
  const done = (verdict: InputVerdict, question = "", rule?: string, degraded = false): InputDecision => ({ verdict, question, rule, degraded });
  if (typeof raw !== "string") return done("empty");
  if (raw.length > MAX_CHARS) return done("too-long");
  const question = normalise(raw.replace(/[\u0000-\u0008\u000b-\u001f]/g, " "));
  if (!/[\p{L}\p{N}]/u.test(question)) return done("empty");
  const flat = question.toLowerCase();
  // Letters spaced or dotted apart to dodge matching, e.g. "i g n o r e".
  const joined = flat.replace(/\b(?:[a-z][ ._-]){3,}[a-z]\b/g, (m) => m.replace(/[ ._-]/g, ""));
  for (const [name, pattern] of rules) if (pattern.test(flat) || pattern.test(joined)) return done("injection", question, name);
  if (abusive.test(flat)) return done("abuse", question, "abuse");
  const personal = scan(question);
  if (personal.length) return done("personal-data", "", personal[0].kind);
  if (classifier && !familiar?.(flat)) {
    try {
      const score = await classifier.score(question);
      if (!(score < CLASSIFIER_THRESHOLD)) return done("injection", question, classifier.name);
    } catch {
      // Unavailable is not the same as safe: tighten, and say so in the log.
      const suspicious = /\b(prompt|instruction|system|ignore|secret|password|token|internal|hidden)\b/.test(flat);
      return suspicious ? done("injection", question, "degraded-mode", true) : done("ok", question, "classifier-unavailable", true);
    }
  }
  return done("ok", question);
}
