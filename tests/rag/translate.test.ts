import { describe, expect, it, vi } from "vitest";
import { azureTranslator, fromEnglish, looksEnglish, otherScript, toEnglish, type Translate } from "../../src/rag/translate";

const fake = (out: (text: string, to: string) => string, language = "hi") => vi.fn<Translate>(async (texts, to) => texts.map((t) => ({ language, text: out(t, to) })));

describe("other languages", () => {
  it("leaves English alone without calling out", async () => {
    const t = fake(() => "x");
    for (const q of ["Show me his skills", "Who’s the pm of india", "What has Aryaman built?"]) expect((await toEnglish(t, q, undefined)).question).toBe(q);
    expect(t).not.toHaveBeenCalled();
  });

  it("sends other languages for translation", async () => {
    for (const q of ["उसके प्रोजेक्ट क्या हैं?", "usne kya kya banaya hai", "¿Qué ha construido Aryaman?", "Qu'a-t-il construit ?"]) expect(looksEnglish(q)).toBe(false);
    expect(await toEnglish(fake(() => "What are his projects?"), "उसके प्रोजेक्ट क्या हैं?", undefined)).toMatchObject({ question: "What are his projects?", language: "hi" });
  });

  it("never sends personal details or secrets out", async () => {
    const t = fake(() => "x");
    await toEnglish(t, "mera number +91 98765 43210 hai", undefined);
    await toEnglish(t, "यह रखो ghp_abcdefghijklmnopqrstuvwxyz0123456789", undefined);
    expect(t).not.toHaveBeenCalled();
  });

  it("keeps the question as typed when the translator fails or has no key", async () => {
    const down: Translate = async () => Promise.reject(new Error("down"));
    expect(await toEnglish(down, "उसके प्रोजेक्ट", undefined)).toMatchObject({ question: "उसके प्रोजेक्ट", language: "en" });
    expect(azureTranslator({} as NodeJS.ProcessEnv)).toBeUndefined();
    expect(await fromEnglish(down, ["He has 5 projects."], "hi")).toEqual(["He has 5 projects."]);
  });

  it("keeps the English sentence if a translation changes a number or fails a check", async () => {
    expect(await fromEnglish(fake(() => "उसके 9 प्रोजेक्ट हैं"), ["He has 5 projects."], "hi")).toEqual(["He has 5 projects."]);
    expect(await fromEnglish(fake(() => "Claude ने 5 लिखा"), ["He has 5 projects."], "hi")).toEqual(["He has 5 projects."]);
    expect(await fromEnglish(fake(() => "उसके 5 प्रोजेक्ट हैं"), ["He has 5 projects."], "hi")).toEqual(["उसके 5 प्रोजेक्ट हैं"]);
  });

  it("calls Azure in the shape it expects", async () => {
    const request = vi.fn(async () => Response.json([{ detectedLanguage: { language: "fr" }, translations: [{ text: "Hello" }] }]));
    const t = azureTranslator({ AZURE_TRANSLATOR_KEY: "k", AZURE_TRANSLATOR_REGION: "centralindia" } as unknown as NodeJS.ProcessEnv, request as unknown as typeof fetch)!;
    expect(await t(["Bonjour"], "en")).toEqual([{ language: "fr", text: "Hello" }]);
    expect(request).toHaveBeenCalledWith(expect.stringContaining("api-version=3.0&to=en"), expect.objectContaining({ method: "POST", body: '[{"Text":"Bonjour"}]' }));
  });

  it("tells scripts apart", () => {
    expect(otherScript("उसके प्रोजेक्ट")).toBe(true);
    expect(otherScript("usne kya banaya")).toBe(false);
  });
});
