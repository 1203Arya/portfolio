/** Folds the tricks used to slip text past pattern checks: compatibility forms, invisible characters, look-alike letters. */
const lookalikes: Record<string, string> = { а: "a", е: "e", о: "o", р: "p", с: "c", х: "x", у: "y", і: "i", ѕ: "s", ԁ: "d", ո: "n", ɡ: "g", ο: "o", α: "a", ν: "v" };

export const normalise = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[\p{Cf}\u034f\u115f\u1160\ufe00-\ufe0f]/gu, "")
    .replace(/[аеорсхуіѕԁոɡοαν]/g, (c) => lookalikes[c])
    .replace(/\s+/g, " ")
    .trim();
