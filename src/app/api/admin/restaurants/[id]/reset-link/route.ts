import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const admin = createAdminSupabaseClient();

  const { data: member } = await admin
    .from("restaurant_members")
    .select("user_id, profiles ( email, username )")
    .eq("restaurant_id", id)
    .eq("role_code", "owner")
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  const prof = Array.isArray(member?.profiles)
    ? member?.profiles[0]
    : member?.profiles;

  if (!prof?.email) {
    return NextResponse.json(
      { error: "Owner account email not found for this restaurant." },
      { status: 404 }
    );
  }

  const origin = new URL(request.url).origin;
  const { data: linkData, error } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: prof.email,
    options: { redirectTo: `${origin}/login` },
  });

  if (error || !linkData?.properties?.action_link) {
    return NextResponse.json(
      { error: error?.message || "Could not generate password setup link." },
      { status: 500 }
    );
  }

  await writeAuditLog({
    restaurantId: id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "owner.password_setup_link_generated",
    entityType: "profile",
    entityId: member?.user_id || id,
    metadata: { ownerUsername: prof.username || null },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({
    ok: true,
    setupLink: linkData.properties.action_link,
    ownerUsername: prof.username || null,
  });
}
