import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { normalizeMatchKey } from "@/lib/menu/excelParser";

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB each
const MAX_BATCH_FILES = 60;

function detectSafeImageFormat(
  bytes: Uint8Array
): { ext: "jpg" | "png" | "webp"; mime: string } | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { ext: "png", mime: "image/png" };
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const formData = await request.formData();
    const rawFiles = formData.getAll("files");
    const files = rawFiles.filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Please select one or more dish photos to upload." },
        { status: 400 }
      );
    }

    if (files.length > MAX_BATCH_FILES) {
      return NextResponse.json(
        { error: `Maximum ${MAX_BATCH_FILES} photos allowed at once.` },
        { status: 400 }
      );
    }

    // Optional explicit filename -> dishId map from the just-completed Excel import
    const hintMap = new Map<string, string>();
    const hintsRaw = formData.get("photoHints");
    if (typeof hintsRaw === "string" && hintsRaw.trim()) {
      try {
        const parsedHints = JSON.parse(hintsRaw) as Array<{
          id: string;
          photoFileName: string | null;
        }>;
        if (Array.isArray(parsedHints)) {
          for (const h of parsedHints) {
            if (h.id && h.photoFileName) {
              hintMap.set(h.photoFileName.trim().toLowerCase(), h.id);
              hintMap.set(normalizeMatchKey(h.photoFileName), h.id);
            }
          }
        }
      } catch {
        // ignore bad hint JSON
      }
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    // Load all restaurant dishes to match by dish name too
    const { data: dishes } = await admin
      .from("menu_items")
      .select("id, name_en")
      .eq("restaurant_id", restaurantId);

    const dishById = new Map<string, string>();
    const dishIdByNameKey = new Map<string, string>();
    for (const d of dishes || []) {
      dishById.set(d.id, d.name_en);
      dishIdByNameKey.set(normalizeMatchKey(d.name_en), d.id);
    }

    const matched: Array<{ fileName: string; dishName: string; url: string }> = [];
    const unmatched: Array<{ fileName: string; reason: string }> = [];

    for (const file of files) {
      const fileLower = file.name.trim().toLowerCase();
      const fileKey = normalizeMatchKey(file.name);

      // 1. Try Excel Photo File Name hint, 2. Try Dish Name match
      const targetDishId =
        hintMap.get(fileLower) ||
        hintMap.get(fileKey) ||
        dishIdByNameKey.get(fileKey);

      if (!targetDishId || !dishById.has(targetDishId)) {
        unmatched.push({
          fileName: file.name,
          reason:
            "No matching dish found (rename photo to match Dish Name or Excel Photo File Name).",
        });
        continue;
      }

      if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
        unmatched.push({
          fileName: file.name,
          reason: "File larger than 2 MB.",
        });
        continue;
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      const detected = detectSafeImageFormat(bytes);
      if (!detected) {
        unmatched.push({
          fileName: file.name,
          reason: "Invalid format (only JPG, PNG, WebP allowed).",
        });
        continue;
      }

      const storagePath = `${restaurantId}/menu/${crypto.randomUUID()}.${detected.ext}`;
      const { error: uploadErr } = await admin.storage
        .from("menu-images")
        .upload(storagePath, bytes, {
          contentType: detected.mime,
          cacheControl: "31536000",
          upsert: false,
        });

      if (uploadErr) {
        unmatched.push({
          fileName: file.name,
          reason: uploadErr.message,
        });
        continue;
      }

      const { data: pubData } = admin.storage
        .from("menu-images")
        .getPublicUrl(storagePath);

      const { error: updErr } = await admin
        .from("menu_items")
        .update({ image_url: pubData.publicUrl })
        .eq("id", targetDishId)
        .eq("restaurant_id", restaurantId);

      if (updErr) {
        unmatched.push({
          fileName: file.name,
          reason: updErr.message,
        });
        continue;
      }

      matched.push({
        fileName: file.name,
        dishName: dishById.get(targetDishId) || "Dish",
        url: pubData.publicUrl,
      });
    }

    if (matched.length > 0) {
      await writeAuditLog({
        restaurantId,
        actorId: guard.auth.userId,
        actorRole: "owner",
        action: "menu.bulk_photos_uploaded",
        entityType: "menu_item",
        entityId: restaurantId,
        metadata: {
          matchedCount: matched.length,
          unmatchedCount: unmatched.length,
        },
        ipAddress: getClientIpFromHeaders(request.headers),
      });
    }

    return NextResponse.json({
      ok: true,
      matchedCount: matched.length,
      unmatchedCount: unmatched.length,
      matched,
      unmatched,
    });
  } catch (err) {
    console.error("Bulk photo upload error:", err);
    return NextResponse.json(
      { error: "Failed to process bulk photos." },
      { status: 500 }
    );
  }
}
