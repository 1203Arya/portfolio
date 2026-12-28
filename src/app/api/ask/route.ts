import { rateLimiter } from "@/rag/guard/ratelimit";
import { consoleLog } from "@/rag/guard/log";
import { createService, type Service } from "@/rag/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BODY = 4000;
const limit = rateLimiter();
// Address headers mean something only when a proxy we trust writes them. Vercel does; a bare server takes whatever
// the caller sends, so there every caller shares one allowance.
const behindProxy = () => !!process.env.VERCEL || process.env.TRUSTED_PROXY === "1";

// Built once per server instance. A failed start is forgotten, so the next request tries again.
let starting: Promise<Service> | undefined;
const service = () =>
  (starting ??= createService().catch((error) => {
    starting = undefined;
    throw error;
  }));

const fail = (status: number, message: string, headers: Record<string, string> = {}) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && URL.parse(origin)?.host !== host) return fail(403, "Questions can only be asked from this site.");
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(415, "Send the question as JSON.");

  const visitor = (behindProxy() && (request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim())) || "unknown";
  const allowed = limit(visitor);
  if (!allowed.allowed) {
    consoleLog({ stage: "rate", verdict: "limited" });
    return fail(429, "That's a lot of questions at once. Try again in a minute.", { "Retry-After": String(allowed.retryAfter) });
  }

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return fail(413, "That question is too long.");
  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY) return fail(413, "That question is too long.");
  let body: { question?: unknown; previous?: unknown };
  try {
    body = JSON.parse(raw) ?? {};
  } catch {
    return fail(400, "That request couldn't be read.");
  }

  try {
    const answer = await (await service()).ask(body.question, body.previous);
    // One JSON object per line. Only sentences that have already passed every check are ever sent.
    const lines: object[] = [{ type: "start", status: answer.status }];
    answer.blocks.forEach((block, i) => block.sentences.forEach((sentence) => lines.push({ type: "sentence", block: i, title: block.title, sentence: { kind: sentence.kind, text: sentence.text, cites: sentence.cites } })));
    lines.push({ type: "end", citations: answer.citations, followUps: answer.followUps, trace: answer.trace });
    const encoder = new TextEncoder();
    let next = 0;
    const stream = new ReadableStream({
      pull(controller) {
        if (next < lines.length) controller.enqueue(encoder.encode(JSON.stringify(lines[next++]) + "\n"));
        else controller.close();
      },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    consoleLog({ stage: "service", verdict: "unavailable" });
    return fail(503, "The question service isn't available right now.");
  }
}
