import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { WORLD_LANGUAGE_MAP } from "@/lib/i18n/worldLanguages";

const translateRequestSchema = z.object({
  targetLang: z.string().trim().min(2).max(10),
  texts: z.array(z.string().max(450)).min(1).max(120),
});

const PURE_MEASUREMENT_REGEX = /^\d+(?:\.\d+)?\s*(?:ml|l|g|gm|kg|pcs|pc)$/i;

function hashText(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 32);
}

async function translateFromEnglish(
  text: string,
  targetLang: string
): Promise<string> {
  if (PURE_MEASUREMENT_REGEX.test(text)) return text;

  const googleKey = process.env.GOOGLE_TRANSLATE_API_KEY;

  // Option 1: Official Google Cloud Translation API v2 (when configured)
  if (googleKey) {
    try {
      const res = await fetch(
        `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(googleKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            q: text,
            source: "en",
            target: targetLang,
            format: "text",
          }),
          signal: AbortSignal.timeout(4500),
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
      // fall through
    }
  }

  // Option 2: Free MyMemory API fallback (with safe timeout)
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${encodeURIComponent(targetLang)}`;
    const res = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(4000),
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
    // graceful fallback
  }

  return text;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = translateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid translation request." },
        { status: 400 }
      );
    }

    const { targetLang } = parsed.data;
    if (!WORLD_LANGUAGE_MAP.has(targetLang)) {
      return NextResponse.json(
        { error: "Unsupported language code." },
        { status: 400 }
      );
    }

    const uniqueTexts = Array.from(
      new Set(parsed.data.texts.map((t) => t.trim()).filter(Boolean))
    );

    if (targetLang === "en" || uniqueTexts.length === 0) {
      const identity: Record<string, string> = {};
      for (const t of uniqueTexts) identity[t] = t;
      return NextResponse.json({ ok: true, translations: identity });
    }

    const admin = createAdminSupabaseClient();
    const hashByText = new Map<string, string>();
    const hashes: string[] = [];

    for (const t of uniqueTexts) {
      const h = hashText(t);
      hashByText.set(t, h);
      hashes.push(h);
    }

    // 1. Check Supabase translation cache first (instant!)
    const { data: cachedRows } = await admin
      .from("menu_translation_cache")
      .select("source_hash, translated_text")
      .eq("target_lang", targetLang)
      .in("source_hash", hashes);

    const cachedByHash = new Map<string, string>();
    for (const row of cachedRows || []) {
      cachedByHash.set(row.source_hash, row.translated_text);
    }

    const translations: Record<string, string> = {};
    const missingTexts: string[] = [];

    for (const t of uniqueTexts) {
      const h = hashByText.get(t)!;
      const hit = cachedByHash.get(h);
      if (hit) {
        translations[t] = hit;
      } else {
        missingTexts.push(t);
      }
    }

    // 2. Translate only cache misses in small fast batches & persist to cache
    const rowsToCache: Array<{
      source_hash: string;
      target_lang: string;
      source_text: string;
      translated_text: string;
    }> = [];

    const batchSize = 8;
    for (let i = 0; i < missingTexts.length; i += batchSize) {
      const batch = missingTexts.slice(i, i + batchSize);
      const translatedBatch = await Promise.all(
        batch.map((txt) => translateFromEnglish(txt, targetLang))
      );

      for (let j = 0; j < batch.length; j++) {
        const src = batch[j];
        const tr = translatedBatch[j];
        translations[src] = tr;

        // Only cache real translations (avoid caching failed fallbacks)
        if (tr && tr !== src) {
          rowsToCache.push({
            source_hash: hashByText.get(src)!,
            target_lang: targetLang,
            source_text: src,
            translated_text: tr,
          });
        }
      }
    }

    if (rowsToCache.length > 0) {
      await admin
        .from("menu_translation_cache")
        .upsert(rowsToCache, { onConflict: "source_hash,target_lang" });
    }

    return NextResponse.json({ ok: true, translations });
  } catch (err) {
    console.error("Public translate-menu error:", err);
    return NextResponse.json(
      { error: "Translation service temporarily unavailable." },
      { status: 500 }
    );
  }
}
