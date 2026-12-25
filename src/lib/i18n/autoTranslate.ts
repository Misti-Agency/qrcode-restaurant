import "server-only";
import type { SupportedLocale } from "@/types/database";

export interface TranslatedTriple {
  en: string;
  gu: string;
  hi: string;
}

const COMMON_TERMS: Record<string, TranslatedTriple> = {
  half: { en: "Half", gu: "હાફ", hi: "हाफ" },
  full: { en: "Full", gu: "ફૂલ", hi: "फुल" },
  regular: { en: "Regular", gu: "રેગ્યુલર", hi: "रेगुलर" },
  small: { en: "Small", gu: "સ્મોલ", hi: "स्मॉल" },
  medium: { en: "Medium", gu: "મીડિયમ", hi: "मीडियम" },
  large: { en: "Large", gu: "લાર્જ", hi: "लार्ज" },
  quarter: { en: "Quarter", gu: "ક્વાર્ટર", hi: "क्वार्टर" },
  "extra cheese": { en: "Extra Cheese", gu: "એક્સ્ટ્રા ચીઝ", hi: "एक्स्ट्रा चीज़" },
  "extra butter": { en: "Extra Butter", gu: "એક્સ્ટ્રા બટર", hi: "एक्स्ट्रा बटर" },
};

export function detectScriptLocale(text: string): SupportedLocale {
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return "en";
}

async function translateSingle(
  text: string,
  from: SupportedLocale,
  to: SupportedLocale
): Promise<string> {
  if (from === to) return text;

  const googleKey = process.env.GOOGLE_TRANSLATE_API_KEY;

  // Option 1: Official Google Cloud Translation API v2 (when configured for production)
  if (googleKey) {
    try {
      const res = await fetch(
        `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(googleKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            q: text,
            source: from,
            target: to,
            format: "text",
          }),
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const translated = json?.data?.translations?.[0]?.translatedText;
        if (typeof translated === "string" && translated.trim()) {
          return translated.trim();
        }
      }
    } catch {
      // Fall back gracefully
    }
  }

  // Option 2: Free MyMemory API (MVP dev fallback, safe timeout, never blocks saving)
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`;
    const res = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const json = await res.json();
      const translated = json?.responseData?.translatedText;
      if (
        json?.responseStatus === 200 &&
        typeof translated === "string" &&
        translated.trim() &&
        !translated.toUpperCase().includes("MYMEMORY WARNING") &&
        !translated.toUpperCase().includes("QUERY LENGTH LIMIT")
      ) {
        return translated.trim();
      }
    }
  } catch {
    // Graceful fallback to original text
  }

  return text;
}

export async function autoTranslateTriple(
  rawText: string | null | undefined
): Promise<TranslatedTriple | null> {
  const cleaned = (rawText || "").trim();
  if (!cleaned) return null;

  const dictHit = COMMON_TERMS[cleaned.toLowerCase()];
  if (dictHit) {
    return dictHit;
  }

  const sourceLang = detectScriptLocale(cleaned);
  const [en, gu, hi] = await Promise.all([
    translateSingle(cleaned, sourceLang, "en"),
    translateSingle(cleaned, sourceLang, "gu"),
    translateSingle(cleaned, sourceLang, "hi"),
  ]);

  return {
    en: en || cleaned,
    gu: gu || cleaned,
    hi: hi || cleaned,
  };
}
