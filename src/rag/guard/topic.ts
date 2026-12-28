/**
 * The first thing asked of a question: is it about Aryaman at all? It needs no model, index or database,
 * so something unrelated is turned away at once, even while the service is still asleep.
 */
import graph from "../../../knowledge/graph.json";
import roles from "../../../knowledge/roles.json";
import { recruiterQuestion } from "./intent";
import { metaQuestion } from "../evidence";

export const OFF_TOPIC = "I can only answer questions about Aryaman Sharma and his work. Ask me about his projects, skills or studies.";

// Someone talking to or about him, in English or Hinglish.
const person = /\b(you|your|yours|yourself|he|him|his|aryaman|sharma|tum|tumhar\w*|aap\w*|u?ska|u?ske|u?ski|usne|unka|unke|unki|isne|inka|inke|inki)\b/i;
// Words a question about a portfolio uses without naming anyone.
const portfolio = /\b(projects?|portfolio|skills?|experience|education|stud(y|ies|ying)|college|university|degree|coursework|contact|email|reach|github|linkedin|resume|cv|roles?|hir(e|ing)|recruit\w*|candidate|internships?|jobs?|goals?|interests?|learning|achievements?|leadership|club|teamwork|strengths?|weakness\w*|gaps?|evidence|built|build(s|ing)?|code|coding|apps?|website|frontend|backend|full.?stack|software|engineer\w*|developer|databases?|indexes|queries|api|apis|server|testing|tests?|bugs?|problems?|deploy\w*|technolog\w*|tools?|languages?|frameworks?|model|accuracy|signalling|simulation|permissions?|trains?|passengers?|browser|laptop|registrations?|events?|films?|property|photos?|images?)\b/i;
const greeting = /^\s*(hi|hello|hey|namaste)( there)?[\s!.?]*$/i;
const followUp = /\b(it|its|that|this|there|those|these|them|they|more|why|how so)\b/i;

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const names = [...graph.nodes, ...roles.competencies, ...roles.roles].flatMap((n) => [n.name, ...n.aliases]).map((n) => n.toLowerCase());
const named = new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(escape).join("|")})($|[^\\p{L}\\p{N}])`, "iu");

const about = (text: string) => person.test(text) || portfolio.test(text) || named.test(text) || greeting.test(text);

/** Only a readable question can be judged; anything else is left to the input guard. */
export function offTopic(question: unknown, previous?: unknown) {
  if (typeof question !== "string" || !question.trim() || question.length > 500) return false;
  if (about(question) || recruiterQuestion(question) || metaQuestion(question)) return false;
  // "Why?" or "tell me more about that" leans on the question before it.
  return !(typeof previous === "string" && about(previous) && followUp.test(question));
}
