/** Sensitive-value detectors. Written for this project. */
export type Finding = { kind: "email" | "phone" | "card" | "aadhaar" | "pan" | "key" | "private-key" | "password" | "ip"; value: string };

const digits = (s: string) => s.replace(/\D/g, "");

export function luhn(value: string) {
  let sum = 0;
  [...digits(value)].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}

// Verhoeff check used by Aadhaar numbers.
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export const verhoeff = (value: string) => [...digits(value)].reverse().reduce((c, d, i) => D[c][P[i % 8][Number(d)]], 0) === 0;

const detectors: [Finding["kind"], RegExp, ((match: string) => boolean)?][] = [
  ["email", /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g],
  ["private-key", /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----/g],
  ["key", /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|xox[abp]-[\w-]{10,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})/g],
  ["password", /\b(?:password|passwd|secret|api[_ -]?key|token)\s{0,3}(?:is|=|:)\s{0,3}["']?(?=[^\s"']{0,64}\d)[^\s"']{6,64}/gi],
  ["card", /\b(?:\d[ -]?){12,18}\d\b/g, (m) => digits(m).length >= 13 && luhn(m)],
  ["aadhaar", /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g, verhoeff],
  ["pan", /\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/g],
  // Any grouping of 10 to 13 digits, so "+91 98765 43210" and "(022) 2345-6789" are both caught.
  ["phone", /(?<![\w.,])\+?\(?\d(?:[ -]?[()]?[ -]?\d){8,14}(?![\w]|[.,]\d)/g, (m) => digits(m).length >= 10 && digits(m).length <= 13],
  ["ip", /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g],
];

/** Contact details Aryaman publishes on the site. Everything else of these kinds is treated as private. */
export const publicContacts = new Set(["aryamansharma1203@gmail.com"]);

export function scan(text: string): Finding[] {
  const found: Finding[] = [];
  for (const [kind, pattern, confirm] of detectors) {
    for (const [value] of text.matchAll(pattern)) {
      if (kind === "email" && publicContacts.has(value.toLowerCase().replace(/\.+$/, ""))) continue;
      if (confirm && !confirm(value)) continue;
      found.push({ kind, value });
    }
  }
  return found;
}
