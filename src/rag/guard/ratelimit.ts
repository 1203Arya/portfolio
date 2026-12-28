import { createHash, randomBytes } from "node:crypto";
import { isIPv6 } from "node:net";

/**
 * Who a limit counts. One home or server holds a whole IPv6 /64, so it could use a new address for every
 * request; all of them count as one visitor. An IPv4 address counts by itself, also when written as IPv6.
 */
export function visitorNetwork(address: string) {
  const bare = address.trim().toLowerCase().replace(/%.*$/, "");
  const v4 = bare.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  if (v4 || !isIPv6(bare)) return v4 ?? bare;
  const [head, tail] = bare.split("::");
  const groups = (part?: string) => (part ? part.split(":") : []);
  // An IPv4 ending takes the place of two groups.
  const width = groups(head).length + groups(tail).length + (bare.includes(".") ? 1 : 0);
  const full = tail === undefined ? groups(head) : [...groups(head), ...new Array<string>(8 - width).fill("0"), ...groups(tail)];
  return `${full.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/**
 * A sliding window per visitor, held in memory. Each server instance counts separately, so it slows
 * abuse down but is not a hard global limit.
 */
export function rateLimiter({ limit = 12, windowMs = 60_000, maxKeys = 5000 } = {}) {
  const salt = randomBytes(16);
  const seen = new Map<string, number[]>();
  return (address: string, now = Date.now()) => {
    const key = createHash("sha256").update(salt).update(visitorNetwork(address)).digest("base64");
    const recent = (seen.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) return { allowed: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000) };
    recent.push(now);
    if (seen.size >= maxKeys && !seen.has(key)) seen.delete(seen.keys().next().value!);
    seen.set(key, recent);
    return { allowed: true, retryAfter: 0 };
  };
}
