/**
 * Questions in other languages. A question is put into English, answered by the same pipeline with the same
 * checks, and only the finished sentences are put back. Off unless a translator key is set.
 */
import { scan } from "./guard/patterns";
import { inspectText } from "./guard/output";

export type Translate = (texts: string[], to: string) => Promise<{ language?: string; text: string }[]>;

// The free tier's two million characters a month, spread over its days.
const DAILY_CHARACTERS = 60_000;

/** Counts what goes to the paid translator, per server instance and UTC day, and refuses past the limit. */
function dailyBudget(limit: number, now: () => number) {
  let day = 0;
  let used = 0;
  return (characters: number) => {
    const today = Math.floor(now() / 86_400_000);
    if (today !== day) [day, used] = [today, 0];
    if (used + characters > limit) throw new Error("translator daily limit reached");
    used += characters;
  };
}

export function azureTranslator(env = process.env, request: typeof fetch = fetch, now = Date.now): Translate | undefined {
  const key = env.AZURE_TRANSLATOR_KEY;
  if (!key) return undefined;
  const region = env.AZURE_TRANSLATOR_REGION;
  const configured = Number(env.AZURE_TRANSLATOR_DAILY_CHARACTERS || DAILY_CHARACTERS);
  const spend = dailyBudget(Number.isFinite(configured) && configured >= 0 ? configured : DAILY_CHARACTERS, now);
  return async (texts, to) => {
    spend(texts.reduce((n, text) => n + text.length, 0));
    const response = await request(`https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&to=${encodeURIComponent(to)}`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": key, ...(region && { "Ocp-Apim-Subscription-Region": region }), "Content-Type": "application/json" },
      body: JSON.stringify(texts.map((Text) => ({ Text }))),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) throw new Error(`translator ${response.status}`);
    const out = (await response.json()) as { detectedLanguage?: { language: string }; translations: { text: string }[] }[];
    if (out.length !== texts.length) throw new Error("translator reply incomplete");
    return out.map((o) => ({ language: o.detectedLanguage?.language, text: o.translations[0].text }));
  };
}

// Common English words that Spanish, French, German or romanised Hindi don't share.
const english = /\b(the|what|which|how|why|who|where|when|does|did|is|are|has|have|his|he|you|your|about|with|and|show|tell|can|for|of)\b/i;

/** English is recognised here, without a call, so an English question costs no time. */
export const looksEnglish = (text: string) => /^[\x20-\x7E\u2018\u2019\u201C\u201D\u2013\u2014\s]*$/.test(text) && english.test(text);

export const otherScript = (text: string) => (text.match(/(?!\p{Script=Latin})\p{L}/gu)?.length ?? 0) > (text.match(/\p{Script=Latin}/gu)?.length ?? 0);

/** The question in English, and the language to answer in. Anything that goes wrong leaves it as typed. */
export async function toEnglish(translate: Translate | undefined, question: unknown, previous: unknown) {
  const same = { question, previous, language: "en" };
  if (!translate || typeof question !== "string" || !question.trim() || question.length > 500 || looksEnglish(question)) return same;
  // Personal details and secrets are never sent to an outside service.
  const before = typeof previous === "string" && previous.length <= 500 && !scan(previous).length ? previous : undefined;
  if (scan(question).length) return same;
  try {
    const [asked, earlier] = await translate(before ? [question, before] : [question], "en");
    return { question: asked.text, previous: earlier?.text ?? previous, language: asked.language ?? "en" };
  } catch {
    return same;
  }
}

const figures = (text: string) => (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, "")).sort().join(" ");

/** Puts finished sentences back into the visitor's language. A translation that changes a number or fails a check stays in English. */
export async function fromEnglish(translate: Translate | undefined, texts: string[], language: string) {
  if (!translate || language === "en" || !texts.length) return texts;
  try {
    const out = await translate(texts, language);
    return texts.map((text, i) => (figures(out[i].text) === figures(text) && !inspectText(out[i].text).length ? out[i].text : text));
  } catch {
    return texts;
  }
}
