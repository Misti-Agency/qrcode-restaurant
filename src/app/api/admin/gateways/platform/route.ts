import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import {
  decryptGatewaySecret,
  encryptGatewaySecret,
  maskSecretTail,
} from "@/lib/security/secretVault";

export const dynamic = "force-dynamic";

const savePlatformGatewaySchema = z.object({
  provider: z.enum(["stripe", "razorpay", "paypal", "adyen"]),
  isEnabled: z.boolean(),
  mode: z.enum(["test", "live"]),
  publicKey: z.string().trim().max(180).optional().nullable(),
  secretKey: z.string().trim().max(240).optional().nullable(),
  webhookSecret: z.string().trim().max(240).optional().nullable(),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("platform_payment_gateways")
    .select("*")
    .order("provider", { ascending: true });

  const sanitized = (data || []).map((g) => ({
    provider: g.provider,
    displayName: g.display_name,
    supportedRegions: g.supported_regions,
    isEnabled: g.is_enabled,
    mode: g.mode,
    publicKey: g.public_key || "",
    hasSecretKey: Boolean(g.secret_key_enc),
    maskedSecretKey: maskSecretTail(decryptGatewaySecret(g.secret_key_enc)),
    hasWebhookSecret: Boolean(g.webhook_secret_enc),
    maskedWebhookSecret: maskSecretTail(decryptGatewaySecret(g.webhook_secret_enc)),
    connectionStatus: g.connection_status,
    lastVerifiedAt: g.last_verified_at,
    updatedAt: g.updated_at,
  }));

  return NextResponse.json({ ok: true, gateways: sanitized });
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = savePlatformGatewaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid gateway configuration." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: existing } = await admin
      .from("platform_payment_gateways")
      .select("secret_key_enc, webhook_secret_enc")
      .eq("provider", d.provider)
      .maybeSingle();

    const hasSecretAfter = Boolean(
      (d.secretKey && d.secretKey.length > 0) || existing?.secret_key_enc
    );
    const hasPublicAfter = Boolean(d.publicKey && d.publicKey.length > 0);
    const nextStatus =
      hasPublicAfter && hasSecretAfter ? "configured" : "pending_credentials";

    const patch: Record<string, unknown> = {
      is_enabled: d.isEnabled,
      mode: d.mode,
      public_key: d.publicKey || null,
      connection_status: nextStatus,
      updated_by: guard.auth.userId,
      updated_at: new Date().toISOString(),
    };

    if (d.secretKey && d.secretKey.length > 0) {
      patch.secret_key_enc = encryptGatewaySecret(d.secretKey);
    }
    if (d.webhookSecret && d.webhookSecret.length > 0) {
      patch.webhook_secret_enc = encryptGatewaySecret(d.webhookSecret);
    }

    const { error } = await admin
      .from("platform_payment_gateways")
      .update(patch)
      .eq("provider", d.provider);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "platform_gateway.updated",
      entityType: "platform_payment_gateway",
      entityId: d.provider,
      metadata: {
        provider: d.provider,
        mode: d.mode,
        isEnabled: d.isEnabled,
        connectionStatus: nextStatus,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, connectionStatus: nextStatus });
  } catch (err) {
    console.error("Save platform gateway error:", err);
    return NextResponse.json(
      { error: "Failed to save Misti Agency subscription gateway." },
      { status: 500 }
    );
  }
}
