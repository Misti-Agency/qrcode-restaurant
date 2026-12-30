import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { getClientIpFromHeaders } from "@/lib/audit";
import {
  fullRestaurantWizardSchema,
  registerRestaurantEnterprise,
} from "@/lib/admin/restaurantRegistrationService";

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = fullRestaurantWizardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration fields." },
        { status: 400 }
      );
    }

    const originUrl = new URL(request.url).origin;
    const result = await registerRestaurantEnterprise({
      input: parsed.data,
      source: "super_admin",
      actorId: guard.auth.userId,
      ipAddress: getClientIpFromHeaders(request.headers),
      originUrl,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("Wizard registration error:", err);
    return NextResponse.json(
      { error: "Unexpected error registering restaurant." },
      { status: 500 }
    );
  }
}
