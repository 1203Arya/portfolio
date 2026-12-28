import { profileUrl, readPractice } from "@/lib/leetcode";
import { Out } from "../Go";
import css from "./Home.module.scss";

/** Left out entirely when the profile can't be read, so no stale or made-up number is ever shown. */
export async function Practice() {
  const p = await readPractice();
  if (!p) return null;
  return (
    <div className={css.practice} data-rise="">
      <h3>LeetCode practice</h3>
      <p>{p.solved} problems solved. Most practised topics:</p>
      <ul>{p.topics.slice(0, 8).map((t) => <li key={t.name}><span>{t.name}</span> <b>{t.count}</b></li>)}</ul>
      <Out href={profileUrl}>See the LeetCode profile</Out>
    </div>
  );
}
