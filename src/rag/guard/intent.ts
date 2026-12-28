/**
 * The questions recruiters ask, in the many ways they ask them: English, Hinglish and simple Hindi. A match is
 * replaced by one plain English question the record can answer, so nothing else in the text goes further.
 */
import graph from "../../../knowledge/graph.json";
import roles from "../../../knowledge/roles.json";

const HIRE = "Why should we hire him?";
const PROJECTS = "What has Aryaman built?";

const intents: [RegExp, string][] = [
  [/\bwhy\b.{0,30}\b(hire|recruit|choose|select|pick|consider|take|shortlist) (him|aryaman|you|me|this (guy|candidate|student))\b|^why (him|aryaman|you)\b/, HIRE],
  [/\breasons? (to|for) (hire|hiring|recruit\w*|interview\w*|choos\w*)\b|\b(good|great|right|strong) (hire|fit|candidate)\b|\b(should|would) (we|i) (hire|interview|recruit|shortlist|select)\b/, HIRE],
  [/\bwhat makes (him|you|aryaman) (stand out|different|special|unique)|\bsell me\b|\bwhat (can|will|would|does) (he|you|aryaman) (bring|offer|add|contribute)\b|\bwhat value\b/, HIRE],
  [/\bwhat (is|are) (he|you|aryaman) (really )?good at$|\bwhat (is|are) (his|your|aryaman's) (biggest |main |key )?strengths?$|^(his|your) strengths?$/, HIRE],
  [/\bhire\b.*\b(kyu|kyun|kyon|kyo|kare|kar[eo]n|karna|karein|le|rakhe)\b|\b(kyu|kyun|kyon|kyo)\b.*\b(hire|rakhe|rakhein|le|lein|chune|select)\b|\bjob (pe|par) .*\b(kyu|kyun|kyon|rakhe)\b/, HIRE],
  [/\b(company|team) ke liye\b.*\b(sahi|accha|achha|acha|theek)\b|\bkya (khaas|khas|special)\b|\b(khaas|khas) kya\b|\bstrengths? kya\b|\bsahi (candidate|banda)\b/, HIRE],
  [/हायर|भर्ती|नौकरी पर|क्यों (रख|चुन|लें)|खास|ताकत|खूबी/, HIRE],
  [/\b(best|favou?rite|proudest|strongest|top|biggest|main) projects?\b|\bprojects? (is|was) (he|you) (most )?proud\b|\bkya (kya )?banaya\b|\bprojects?\b.*\b(batao|bataiye|dikhao|kaunsa|kaun se)\b|\b(accha|achha|best) project\b/, PROJECTS],
  [/प्रोजेक्ट|क्या बनाया/, PROJECTS],
  [/\b(biggest|hardest|toughest|most difficult) (challenge|problem|bug)\b|\bmushkil (problem|bug)\b/, "What problems did he solve?"],
  [/\bkya kya (aata|aati|ata)\b|\bskills?\b.*\b(kya|kaunsi|batao|bataiye)\b|\b(kya|kaunsi) skills?\b|कौशल|स्किल|क्या आता/, "What tech stack does he use?"],
  [/\bpadhai\b|\bkahan? padh\w*\b|पढ़ाई|पढ़ता|कॉलेज/, "Where does he study?"],
  [/\bcontact\b.*\b(kaise|karu|karun|kare|karein)\b|संपर्क|ईमेल/, "How can I contact him?"],
  [/^(please )?introduce (him|aryaman|yourself)\b|के बारे में|कौन है/, "Tell me about him"],
];

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A question that names a project, a technology, a skill area or a role keeps its own wording.
const subjects = [...graph.nodes.filter((n) => n.type === "project" || n.type === "technology"), ...roles.competencies, ...roles.roles]
  .flatMap((n) => [n.name, ...n.aliases])
  .map((n) => escape(n.toLowerCase()));
const names = new RegExp(`(^|[^\\p{L}\\p{N}])(${subjects.join("|")})($|[^\\p{L}\\p{N}])`, "u");
// Private matters, rankings and jobs the record has no model for are left to the scope check.
const excluded = /\b(salary|ctc|package|age|address|phone|number|family|girlfriend|religion|caste|than|over (other|another)|as an? (?!(software|backend|back.end|frontend|front.end|full.?stack|ai|ml|data|database|cloud|devops|research|developer|engineer|intern|student|team))\w+)\b/;

export function recruiterQuestion(question: string): string | undefined {
  const text = question.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[?!.।,]+/g, " ").replace(/\s+/g, " ").trim();
  if (text.length > 120 || excluded.test(text) || names.test(text.replace(/\b(our|the|your|my|hamari|humari) (team|company|startup)\b/g, ""))) return undefined;
  return intents.find(([pattern]) => pattern.test(text))?.[1];
}
