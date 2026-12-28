import { createHash, randomBytes } from "node:crypto";

/**
 * A sliding window per visitor, held in memory. Each server instance counts separately, so it slows
 * abuse down but is not a hard global limit.
 */
export function rateLimiter({ limit = 12, windowMs = 60_000, maxKeys = 5000 } = {}) {
  const salt = randomBytes(16);
  const seen = new Map<string, number[]>();
  return (address: string, now = Date.now()) => {
    const key = createHash("sha256").update(salt).update(address).digest("base64");
    const recent = (seen.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) return { allowed: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000) };
    recent.push(now);
    if (seen.size >= maxKeys && !seen.has(key)) seen.delete(seen.keys().next().value!);
    seen.set(key, recent);
    return { allowed: true, retryAfter: 0 };
  };
}
