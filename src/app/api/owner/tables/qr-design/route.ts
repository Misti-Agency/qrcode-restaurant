import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const qrDesignSchema = z.object({
  template: z.enum(["classic", "dark_gold", "minimal", "warm_cafe"]),
  centerMode: z.enum(["name", "logo", "none"]),
  centerText: z.string().trim().max(28).optional().default(""),
  logoUrl: z.string().url().nullable().optional(),
});

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function detectSafeImage(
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

// PATCH: Save Custom QR Template & Center Branding for all restaurant tables
export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = qrDesignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid QR design." },
        { status: 400 }
      );
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();
    const qrDesign = {
      template: parsed.data.template,
      centerMode: parsed.data.centerMode,
      centerText: parsed.data.centerText || "",
      logoUrl: parsed.data.logoUrl || null,
    };

    const { error } = await admin
      .from("restaurant_settings")
      .update({ qr_design: qrDesign })
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "table.qr_design_updated",
      entityType: "restaurant_settings",
      entityId: restaurantId,
      metadata: qrDesign,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, qrDesign });
  } catch (err) {
    console.error("Save QR design error:", err);
    return NextResponse.json(
      { error: "Failed to save QR design." },
      { status: 500 }
    );
  }
}

// POST: Upload Custom Logo for QR Center
export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select a logo image." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_LOGO_BYTES) {
      return NextResponse.json(
        { error: "Logo must be smaller than 2 MB." },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = detectSafeImage(bytes);
    if (!detected) {
      return NextResponse.json(
        { error: "Only JPG, PNG, or WebP logo images are allowed." },
        { status: 400 }
      );
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const storagePath = `${restaurantId}/qr-logo/${crypto.randomUUID()}.${detected.ext}`;
    const admin = createAdminSupabaseClient();

    const { error: uploadErr } = await admin.storage
      .from("menu-images")
      .upload(storagePath, bytes, {
        contentType: detected.mime,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 500 });
    }

    const { data: pubData } = admin.storage
      .from("menu-images")
      .getPublicUrl(storagePath);

    return NextResponse.json({ ok: true, url: pubData.publicUrl });
  } catch (err) {
    console.error("QR logo upload error:", err);
    return NextResponse.json(
      { error: "Failed to upload QR logo." },
      { status: 500 }
    );
  }
}
