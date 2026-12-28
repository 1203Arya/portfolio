/** BERT WordPiece tokenizer with character offsets, matching the Hugging Face reference for this model. */
export type Token = { id: number; start: number; end: number };

const CLS = "[CLS]";
const SEP = "[SEP]";
const UNK = "[UNK]";

const isWhitespace = (c: string) => /\s/u.test(c);
const isControl = (c: string) => !/[\t\n\r]/.test(c) && /[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/u.test(c);
// BERT treats every non-alphanumeric ASCII symbol as punctuation, not only Unicode \p{P}.
const isPunctuation = (c: string) => /[!-/:-@[-`{-~]/.test(c) || /\p{P}/u.test(c);
const isCjk = (c: string) => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{2fa1f}]/u.test(c);

type Word = { chars: string[]; spans: [number, number][] };

function words(text: string): Word[] {
  const out: Word[] = [];
  let current: Word = { chars: [], spans: [] };
  const flush = () => {
    if (current.chars.length) out.push(current);
    current = { chars: [], spans: [] };
  };
  let offset = 0;
  for (const raw of text) {
    const start = offset;
    offset += raw.length;
    const span: [number, number] = [start, offset];
    if (raw === "\u0000" || raw === "\ufffd" || isControl(raw)) continue;
    if (isWhitespace(raw)) {
      flush();
      continue;
    }
    // Lowercase, then strip accents (combining marks are dropped).
    for (const c of raw.toLowerCase().normalize("NFD")) {
      if (/\p{Mn}/u.test(c)) continue;
      if (isPunctuation(c) || isCjk(c)) {
        flush();
        out.push({ chars: [c], spans: [span] });
      } else {
        current.chars.push(c);
        current.spans.push(span);
      }
    }
  }
  flush();
  return out;
}

export class Tokenizer {
  private readonly ids = new Map<string, number>();

  constructor(vocabulary: string) {
    vocabulary.split("\n").forEach((token, id) => this.ids.set(token.replace(/\r$/, ""), id));
  }

  private id(token: string) {
    const id = this.ids.get(token);
    if (id === undefined) throw new Error(`Token missing from vocabulary: ${token}`);
    return id;
  }

  /** Content tokens, without the two special tokens. */
  pieces(text: string): Token[] {
    const out: Token[] = [];
    for (const { chars, spans } of words(text)) {
      const found: Token[] = [];
      let from = 0;
      let bad = chars.length > 100;
      while (!bad && from < chars.length) {
        let to = chars.length;
        let id: number | undefined;
        for (; to > from; to--) {
          id = this.ids.get((from ? "##" : "") + chars.slice(from, to).join(""));
          if (id !== undefined) break;
        }
        if (id === undefined) bad = true;
        else {
          found.push({ id, start: spans[from][0], end: spans[to - 1][1] });
          from = to;
        }
      }
      if (bad) out.push({ id: this.id(UNK), start: spans[0][0], end: spans[spans.length - 1][1] });
      else out.push(...found);
    }
    return out;
  }

  wrap(pieces: Token[]): Token[] {
    return [{ id: this.id(CLS), start: 0, end: 0 }, ...pieces, { id: this.id(SEP), start: 0, end: 0 }];
  }

  count(text: string) {
    return this.pieces(text).length + 2;
  }
}
