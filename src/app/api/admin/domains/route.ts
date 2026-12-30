import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const addDomainSchema = z.object({
  action: z.literal("add_domain"),
  restaurantId: z.string().uuid(),
  domainType: z.enum(["subdomain", "custom_domain"]),
  hostname: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/,
      "Enter a valid hostname (e.g., menu.mycafe.com)."
    ),
  sslExpiresAt: z.string().trim().optional().nullable(),
  domainExpiresAt: z.string().trim().optional().nullable(),
});

const updateWhiteLabelSchema = z.object({
  action: z.literal("update_whitelabel"),
  restaurantId: z.string().uuid(),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color (e.g. #ea580c)."),
  logoUrl: z.string().trim().max(300).optional().nullable(),
  whiteLabelEnabled: z.boolean(),
  customBrandName: z.string().trim().max(100).optional().nullable(),
  themeMode: z.enum(["light", "dark", "warm", "modern"]).default("light"),
});

const updateDomainStatusSchema = z.object({
  action: z.literal("update_domain_status"),
  domainId: z.string().uuid(),
  sslStatus: z.enum(["pending", "active", "expired", "failed"]),
  status: z.enum(["pending", "active", "disabled"]),
  dnsVerified: z.boolean().optional(),
});

const postSchema = z.discriminatedUnion("action", [
  addDomainSchema,
  updateWhiteLabelSchema,
  updateDomainStatusSchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [domainsRes, restRes] = await Promise.all([
    admin
      .from("restaurant_domains")
      .select("*, restaurants ( id, name, restaurant_code, slug )")
      .order("created_at", { ascending: false }),
    admin
      .from("restaurants")
      .select(
        `
        id, restaurant_code, name, slug, primary_color, logo_url,
        restaurant_settings ( white_label_enabled, custom_brand_name, theme_mode )
      `
      )
      .order("name", { ascending: true }),
  ]);

  const brandingList = (restRes.data || []).map((r) => {
    const s = Array.isArray(r.restaurant_settings)
      ? r.restaurant_settings[0]
      : r.restaurant_settings;
    return {
      restaurantId: r.id,
      restaurantCode: r.restaurant_code || "REST",
      name: r.name,
      slug: r.slug,
      primaryColor: r.primary_color || "#ea580c",
      logoUrl: r.logo_url || "",
      whiteLabelEnabled: Boolean(s?.white_label_enabled),
      customBrandName: s?.custom_brand_name || "",
      themeMode: (s?.theme_mode as "light" | "dark" | "warm" | "modern") || "light",
    };
  });

  return NextResponse.json({
    ok: true,
    domains: domainsRes.data || [],
    brandingList,
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid domain request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const ip = getClientIpFromHeaders(request.headers);

    if (d.action === "add_domain") {
      const isSub = d.domainType === "subdomain";
      const { data, error } = await admin
        .from("restaurant_domains")
        .insert({
          restaurant_id: d.restaurantId,
          domain_type: d.domainType,
          hostname: d.hostname,
          dns_verified: isSub,
          dns_verified_at: isSub ? new Date().toISOString() : null,
          ssl_status: isSub ? "active" : "pending",
          ssl_expires_at: d.sslExpiresAt || null,
          domain_expires_at: d.domainExpiresAt || null,
          status: isSub ? "active" : "pending",
        })
        .select("*")
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await writeAuditLog({
        restaurantId: d.restaurantId,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "domain.added",
        entityType: "restaurant_domain",
        entityId: data.id,
        metadata: { hostname: d.hostname, type: d.domainType },
        ipAddress: ip,
      });

      return NextResponse.json({ ok: true, domain: data }, { status: 201 });
    }

    if (d.action === "update_domain_status") {
      const patch: Record<string, unknown> = {
        ssl_status: d.sslStatus,
        status: d.status,
        updated_at: new Date().toISOString(),
      };
      if (d.dnsVerified !== undefined) {
        patch.dns_verified = d.dnsVerified;
        patch.dns_verified_at = d.dnsVerified ? new Date().toISOString() : null;
      }

      const { data, error } = await admin
        .from("restaurant_domains")
        .update(patch)
        .eq("id", d.domainId)
        .select("id, restaurant_id, hostname")
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: data.restaurant_id,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "domain.status_updated",
        entityType: "restaurant_domain",
        entityId: data.id,
        metadata: patch,
        ipAddress: ip,
      });

      return NextResponse.json({ ok: true });
    }

    // update_whitelabel
    await Promise.all([
      admin
        .from("restaurants")
        .update({
          primary_color: d.primaryColor,
          logo_url: d.logoUrl || null,
        })
        .eq("id", d.restaurantId),
      admin
        .from("restaurant_settings")
        .update({
          white_label_enabled: d.whiteLabelEnabled,
          custom_brand_name: d.customBrandName || null,
          theme_mode: d.themeMode,
        })
        .eq("restaurant_id", d.restaurantId),
    ]);

    await writeAuditLog({
      restaurantId: d.restaurantId,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "whitelabel.updated",
      entityType: "restaurant",
      entityId: d.restaurantId,
      metadata: {
        primaryColor: d.primaryColor,
        whiteLabelEnabled: d.whiteLabelEnabled,
        themeMode: d.themeMode,
      },
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Domains API error:", err);
    return NextResponse.json({ error: "Domain update failed." }, { status: 500 });
  }
}
