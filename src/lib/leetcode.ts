/** Aryaman's public LeetCode counts, read from his profile and refreshed hourly. */
export const profileUrl = "https://leetcode.com/u/aryaman1203/";

export type Practice = { solved: number; topics: { name: string; count: number }[]; read: string };

const query = `query($u:String!){matchedUser(username:$u){submitStatsGlobal{acSubmissionNum{difficulty count}}
tagProblemCounts{advanced{tagName problemsSolved}intermediate{tagName problemsSolved}fundamental{tagName problemsSolved}}}}`;

type Count = { tagName: string; problemsSolved: number };

/** Anything that isn't plain names and whole numbers is dropped: this is text from another site. */
export function parsePractice(body: unknown, read = new Date()): Practice | null {
  const user = (body as { data?: { matchedUser?: { submitStatsGlobal?: { acSubmissionNum?: { difficulty: string; count: number }[] }; tagProblemCounts?: Record<string, Count[]> } | null } })?.data?.matchedUser;
  const solved = user?.submitStatsGlobal?.acSubmissionNum?.find((c) => c.difficulty === "All")?.count;
  if (!Number.isInteger(solved) || !solved) return null;
  const topics = Object.values(user!.tagProblemCounts ?? {})
    .flat()
    .filter((t) => Number.isInteger(t.problemsSolved) && t.problemsSolved > 0 && /^[A-Za-z0-9 ()&'-]{2,40}$/.test(t.tagName))
    .map((t) => ({ name: t.tagName, count: t.problemsSolved }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { solved, topics, read: read.toISOString().slice(0, 10) };
}

export async function readPractice(request: typeof fetch = fetch): Promise<Practice | null> {
  try {
    const response = await request("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json", Referer: "https://leetcode.com" },
      body: JSON.stringify({ query, variables: { u: "aryaman1203" } }),
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    return response.ok ? parsePractice(await response.json()) : null;
  } catch {
    return null;
  }
}
