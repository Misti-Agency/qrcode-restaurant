import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkBranchLimit, getRestaurantPlanLimits } from "@/lib/billing/planLimits";

const createBranchSchema = z.object({
  branchName: z.string().trim().min(2, "Branch name is required.").max(100),
  address: z.string().trim().max(300).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  contactPhone: z.string().trim().max(30).optional().default(""),
  managerName: z.string().trim().max(100).optional().default(""),
  openingHours: z.string().trim().max(120).optional().default("10:00 AM - 11:00 PM"),
});

export async function GET() {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const restaurantId = guard.auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  const [plan, branchesRes] = await Promise.all([
    getRestaurantPlanLimits(restaurantId),
    admin
      .from("restaurant_branches")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true }),
  ]);

  const branches = (branchesRes.data || []).map((b) => ({
    id: b.id,
    branchCode: b.branch_code ?? null,
    branchName: b.branch_name,
    address: b.address ?? null,
    city: b.city ?? null,
    stateProvince: b.state_province ?? null,
    contactPhone: b.contact_phone ?? null,
    managerName: b.manager_name ?? null,
    openingHours: b.opening_hours ?? null,
    isPrimary: Boolean(b.is_primary),
    status: b.status || "active",
    createdAt: b.created_at,
  }));

  return NextResponse.json({ plan, branches });
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const restaurantId = guard.auth.membership.restaurantId;
  const check = await checkBranchLimit(restaurantId);
  if (!check.allowed) {
    return NextResponse.json(
      { error: check.error, upgradeRequired: true },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createBranchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid branch details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();

  const { data: rest } = await admin
    .from("restaurants")
    .select("country_code")
    .eq("id", restaurantId)
    .maybeSingle();

  const { data, error } = await admin
    .from("restaurant_branches")
    .insert({
      restaurant_id: restaurantId,
      branch_name: d.branchName,
      address: d.address || null,
      city: d.city || null,
      country_code: rest?.country_code || "IN",
      contact_phone: d.contactPhone || null,
      manager_name: d.managerName || null,
      opening_hours: d.openingHours || "10:00 AM - 11:00 PM",
      is_primary: false,
      status: "active",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, branch: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const restaurantId = guard.auth.membership.restaurantId;
  const body = await request.json().catch(() => ({}));
  if (!body.id || !["active", "inactive"].includes(body.status)) {
    return NextResponse.json({ error: "Invalid branch update." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin
    .from("restaurant_branches")
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("restaurant_id", restaurantId)
    .eq("is_primary", false);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
