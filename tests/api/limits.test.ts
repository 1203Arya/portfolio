import { afterEach, describe, expect, it, vi } from "vitest";
import config from "../../next.config";
import { readBody } from "../../src/rag/guard/body";
import { rateLimiter, visitorNetwork } from "../../src/rag/guard/ratelimit";
import { parts } from "../../src/rag/service";
import { azureTranslator } from "../../src/rag/translate";

afterEach(() => vi.unstubAllEnvs());

/** A body with no declared length that counts how much of it was actually taken. */
function endless(chunk: number, chunks: number) {
  const state = { sent: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      if (state.sent >= chunks) return c.close();
      state.sent++;
      c.enqueue(new Uint8Array(chunk).fill(97));
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { state, request: new Request("http://localhost/api/ask", { method: "POST", body, duplex: "half" } as RequestInit) };
}

describe("request body limit", () => {
  it("stops reading an undeclared body as soon as it passes the limit", async () => {
    const { state, request } = endless(1000, 10_000);
    expect(await readBody(request, 4000)).toBeUndefined();
    expect(state.cancelled).toBe(true);
    expect(state.sent).toBeLessThan(10);
  });
  it("counts bytes, and accepts a body of exactly the limit", async () => {
    const send = (body: string) => readBody(new Request("http://localhost/", { method: "POST", body }), 9);
    expect(await send("abcdefghi")).toBe("abcdefghi");
    expect(await send("कखग")).toBe("कखग");
    expect(await send("कखगa")).toBeUndefined();
  });
  it("answers 413 from the route itself", async () => {
    const { POST } = await import("../../src/app/api/ask/route");
    const { state, request } = endless(1000, 10_000);
    request.headers.set("content-type", "application/json");
    const response = await POST(request);
    expect(response.status).toBe(413);
    // Otherwise a proxy could reuse the half-read connection for someone else's request.
    expect(response.headers.get("connection")).toBe("close");
    expect(state.sent).toBeLessThan(10);
  });
});

describe("rate limit identity", () => {
  it("counts a whole IPv6 /64 as one visitor", () => {
    const limit = rateLimiter();
    const allowed = Array.from({ length: 100 }, (_, i) => limit(`2001:db8:1:2::${i.toString(16)}`).allowed).filter(Boolean);
    expect(allowed).toHaveLength(12);
    expect(limit("2001:db8:1:3::1").allowed).toBe(true);
  });
  it.each([
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002::1", "2001:db8:1:2::/64"],
    ["::1", "0:0:0:0::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
    ["64:ff9b::192.0.2.1", "64:ff9b:0:0::/64"],
    ["::ffff:203.0.113.9", "203.0.113.9"],
    ["203.0.113.9", "203.0.113.9"],
    ["unknown", "unknown"],
  ])("reads %s as %s", (address, network) => expect(visitorNetwork(address)).toBe(network));
});

describe("translator budget", () => {
  const reply = (async (_: unknown, init: RequestInit) => Response.json((JSON.parse(init.body as string) as unknown[]).map(() => ({ translations: [{ text: "ok" }] })))) as typeof fetch;
  it("stops at the daily limit and starts again the next day", async () => {
    let now = Date.UTC(2026, 0, 1);
    const translate = azureTranslator({ AZURE_TRANSLATOR_KEY: "synthetic", AZURE_TRANSLATOR_DAILY_CHARACTERS: "10" } as unknown as NodeJS.ProcessEnv, reply, () => now)!;
    await translate(["12345678"], "en");
    await expect(translate(["123"], "en")).rejects.toThrow("daily limit");
    now += 86_400_000;
    await expect(translate(["123"], "en")).resolves.toHaveLength(1);
  });
});

describe("too many questions at once", () => {
  it("answers the first ones, turns the rest away at once, and recovers", async () => {
    vi.stubEnv("TRUSTED_PROXY", "1");
    vi.stubEnv("RAG_LOG", "off");
    const { POST } = await import("../../src/app/api/ask/route");
    let n = 0;
    const ask = () =>
      POST(new Request("http://localhost/api/ask", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": `198.51.100.${n++}` }, body: JSON.stringify({ question: `How does the property database index work, number ${n}?` }) }));
    const codes = (await Promise.all(Array.from({ length: 30 }, ask))).map((r) => r.status);
    expect(codes.filter((c) => c === 200)).toHaveLength(10);
    const refused = codes.filter((c) => c === 503);
    expect(refused).toHaveLength(20);
    expect((await ask()).status).toBe(200);
  });
});

describe("splitting a request", () => {
  it("is not slowed down by a long run of spaces", () => {
    const start = performance.now();
    parts(" ".repeat(500));
    expect(parts(`what is this?${" ".repeat(400)}how is it built?`)).toHaveLength(2);
    expect(performance.now() - start).toBeLessThan(25);
  });
});

describe("security headers", () => {
  it("covers every page and the API, and allows no framing or foreign scripts", async () => {
    const [{ source, headers }] = await config.headers!();
    const set = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    expect(source).toBe("/((?!_next/image).*)");
    expect(set["X-Frame-Options"]).toBe("DENY");
    expect(set["X-Content-Type-Options"]).toBe("nosniff");
    expect(set["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(set["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(set["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(set["Content-Security-Policy"]).not.toMatch(/unsafe-eval|https?:|\*/);
  });
});
