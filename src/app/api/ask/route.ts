import { createHash } from "node:crypto";
import { readPractice } from "@/lib/leetcode";
import { asksPractice, practiceAnswer } from "@/rag/leetcode";
import { readBody } from "@/rag/guard/body";
import { rateLimiter } from "@/rag/guard/ratelimit";
import { consoleLog } from "@/rag/guard/log";
import { OFF_TOPIC, offTopic } from "@/rag/guard/topic";
import { createService, type Service } from "@/rag/service";
import { azureTranslator, fromEnglish, otherScript, toEnglish } from "@/rag/translate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY = 4000;
const ndjson = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const limit = rateLimiter();
const translate = azureTranslator();
const ENGLISH_ONLY = "I can only read questions in English, Hinglish and simple Hindi right now.";
// Address headers mean something only when a proxy we trust writes them. Vercel does; a bare server takes whatever
// the caller sends, so there every caller shares one allowance.
const behindProxy = () => !!process.env.VERCEL || process.env.TRUSTED_PROXY === "1";

const visitorAddress = (headers: Headers) => {
  // Behind a Lambda function URL the web adapter writes this header over anything the caller sent.
  if (process.env.AWS_FUNCTION_URL === "1") {
    try {
      return String(JSON.parse(headers.get("x-amzn-request-context") ?? "").http.sourceIp);
    } catch {
      return "unknown";
    }
  }
  return (behindProxy() && (headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim())) || "unknown";
};

// Built once per server instance. A failed start is forgotten, so the next request tries again.
let starting: Promise<Service> | undefined;
const service = () =>
  (starting ??= createService().catch((error) => {
    starting = undefined;
    throw error;
  }));

// The same question gets the same answer until the next deploy, so it is only worked out once per instance.
const answered = new Map<string, string>();

// Working out an answer keeps the processor busy, so past this many at once a new question is turned away
// straight away instead of joining a queue that makes every visitor, and every page on this server, wait.
const MAX_AT_ONCE = 10;
let working = 0;
let line: Promise<unknown> = Promise.resolve();

const fail = (status: number, message: string, headers: Record<string, string> = {}) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store", ...headers } });

const wake = async () => {
  const up = await service().then(() => true, () => false);
  if (!up) consoleLog({ stage: "service", verdict: "unavailable" });
  return new Response(null, { status: up ? 204 : 503, headers: { "Cache-Control": "no-store" } });
};

// For an uptime monitor, which can only fetch an address: it starts the service and asks nothing.
export const GET = wake;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && URL.parse(origin)?.host !== host) return fail(403, "Questions can only be asked from this site.");
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(415, "Send the question as JSON.");

  const visitor = visitorAddress(request.headers);
  const allowed = limit(visitor);
  if (!allowed.allowed) {
    consoleLog({ stage: "rate", verdict: "limited" });
    return fail(429, "That's a lot of questions at once. Try again in a minute.", { "Retry-After": String(allowed.retryAfter) });
  }

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return fail(413, "That question is too long.", { Connection: "close" });
  const raw = await readBody(request, MAX_BODY).catch(() => "");
  // The rest of the body was never read, so this connection can't carry another request.
  if (raw === undefined) return fail(413, "That question is too long.", { Connection: "close" });
  let body: { question?: unknown; previous?: unknown; cites?: unknown; warm?: unknown };
  try {
    body = JSON.parse(raw) ?? {};
  } catch {
    return fail(400, "That request couldn't be read.");
  }

  // Sent when the page opens, so the models are already loaded by the time a question is typed.
  if (body.warm === true) return wake();

  // Counts change as he practises, so these are read from the profile and never cached with the other answers.
  if (asksPractice(body.question)) {
    const practice = await readPractice();
    const found = practice && practiceAnswer(practice);
    const lines = [
      { type: "start", status: found ? "answered" : "abstained" },
      { type: "sentence", block: 0, sentence: found ? found.sentence : { kind: "gap", text: "I can't read his LeetCode profile right now. It's at leetcode.com/u/aryaman1203.", cites: [] } },
      { type: "end", citations: found ? [found.citation] : [], followUps: ["What has Aryaman built?", "Why consider him for a backend role?"] },
    ];
    return new Response(lines.map((l) => JSON.stringify(l) + "\n").join(""), { headers: ndjson });
  }

  // Other languages are put into English first; English goes straight on.
  const asked = await toEnglish(translate, body.question, body.previous);
  const inTheirs = (texts: string[]) => fromEnglish(translate, texts, asked.language);

  // Answered before the service is touched: nothing is loaded or searched for an unrelated question.
  if (offTopic(asked.question, asked.previous)) {
    consoleLog({ stage: "scope", verdict: "off-topic" });
    const unreadable = !translate && typeof asked.question === "string" && otherScript(asked.question);
    const [text, ...followUps] = await inTheirs([unreadable ? ENGLISH_ONLY : OFF_TOPIC, "What has Aryaman built?", "Why consider him for a backend role?", "Which project shows the most database work?"]);
    const lines = [
      { type: "start", status: "abstained" },
      { type: "sentence", block: 0, sentence: { kind: "gap", text, cites: [] } },
      { type: "end", citations: [], followUps },
    ];
    return new Response(lines.map((l) => JSON.stringify(l) + "\n").join(""), { headers: ndjson });
  }

  const cites = Array.isArray(body.cites) ? body.cites.filter((c): c is string => typeof c === "string" && /^[A-Z]{2,5}-\d{3}$/.test(c)).slice(0, 30) : [];
  // Only a fingerprint of the question is kept, never its words.
  const key = typeof body.question === "string" && body.question.length <= 500 ? createHash("sha256").update(JSON.stringify([body.question.trim(), typeof body.previous === "string" ? body.previous.slice(0, 500) : null, cites])).digest("base64") : undefined;
  const before = key && answered.get(key);
  if (before) return new Response(before, { headers: ndjson });

  if (working >= MAX_AT_ONCE) {
    consoleLog({ stage: "service", verdict: "busy" });
    return fail(503, "Lots of people are asking right now. Please try again in a few seconds.", { "Retry-After": "5" });
  }
  working++;
  // One answer at a time. Answering doesn't pause, so without a break between answers nothing else would be served,
  // and requests that arrived together would never be counted against each other.
  const ahead = line;
  let leave!: () => void;
  line = new Promise<void>((resolve) => (leave = resolve));
  try {
    await ahead;
    await new Promise((resolve) => setImmediate(resolve));
    const answer = await (await service()).ask(asked.question, asked.previous, cites);
    leave(); // Translating is only waiting, so the next answer can start.
    const sentences = answer.blocks.flatMap((block, i) => block.sentences.map((sentence) => ({ block: i, title: block.title, sentence })));
    // Sentences, block titles and follow-ups travel together; the evidence itself stays as it was recorded.
    const source = [...sentences.map((s) => s.sentence.text), ...sentences.map((s) => s.title ?? "-"), ...answer.followUps];
    const said = await inTheirs(source);
    const n = sentences.length;
    // One JSON object per line. Only sentences that have already passed every check are ever sent.
    const lines: object[] = [{ type: "start", status: answer.status }];
    sentences.forEach(({ block, title, sentence }, i) => lines.push({ type: "sentence", block, title: title && said[n + i], sentence: { kind: sentence.kind, text: said[i], cites: sentence.cites } }));
    lines.push({ type: "end", citations: answer.citations, followUps: said.slice(2 * n), trace: answer.trace });
    const text = lines.map((l) => JSON.stringify(l) + "\n").join("");
    // Refusals are left out, so nothing a visitor should not have typed is held in memory. So is an answer
    // that should have been translated and wasn't, so that the next try can succeed.
    if (key && answer.status !== "refused" && (asked.language === "en" || said.some((t, i) => t !== source[i]))) {
      if (answered.size >= 200) answered.delete(answered.keys().next().value!);
      answered.set(key, text);
    }
    return new Response(text, { headers: ndjson });
  } catch {
    consoleLog({ stage: "service", verdict: "unavailable" });
    return fail(503, "The question service isn't available right now.");
  } finally {
    working--;
    leave();
  }
}
