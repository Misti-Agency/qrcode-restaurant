import { NextResponse } from "next/server";
import dns from "node:dns/promises";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const domainId = String(body.domainId || "");
  if (!domainId) {
    return NextResponse.json({ error: "domainId is required." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: dom } = await admin
    .from("restaurant_domains")
    .select("*")
    .eq("id", domainId)
    .maybeSingle();

  if (!dom) {
    return NextResponse.json({ error: "Domain not found." }, { status: 404 });
  }

  let matched = false;
  let foundRecords: string[] = [];

  try {
    const txtRecords = await dns.resolveTxt(dom.hostname);
    foundRecords = txtRecords.map((chunks) => chunks.join(""));
    matched = foundRecords.some((rec) =>
      rec.includes(dom.dns_verification_token)
    );
  } catch {
    matched = false;
  }

  if (matched) {
    await admin
      .from("restaurant_domains")
      .update({
        dns_verified: true,
        dns_verified_at: new Date().toISOString(),
        status: "active",
        updated_at: new Date().toISOString(),
      })
      .eq("id", domainId);

    await writeAuditLog({
      restaurantId: dom.restaurant_id,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "domain.dns_verified",
      entityType: "restaurant_domain",
      entityId: dom.id,
      metadata: { hostname: dom.hostname },
      ipAddress: getClientIpFromHeaders(request.headers),
    });
  }

  return NextResponse.json({
    ok: true,
    verified: matched,
    expectedToken: dom.dns_verification_token,
    foundTxtCount: foundRecords.length,
    message: matched
      ? `DNS TXT record verified for ${dom.hostname}!`
      : `TXT record "${dom.dns_verification_token}" not found on ${dom.hostname} yet. Add it at your DNS registrar and retry.`,
  });
}
