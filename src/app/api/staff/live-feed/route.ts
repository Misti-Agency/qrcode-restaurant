import { NextResponse } from "next/server";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { fetchRestaurantLiveFeed } from "@/lib/ops/liveFeedServer";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireRestaurantRoleApi([
    "owner",
    "cashier",
    "kitchen",
    "waiter",
  ]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const role = guard.auth.membership.roleCode;
    const includeCashierSplit = role === "owner" || role === "cashier";

    const payload = await fetchRestaurantLiveFeed({
      restaurantId: guard.auth.membership.restaurantId,
      includeCashierSplit,
    });

    return NextResponse.json({ ok: true, data: payload });
  } catch (err) {
    console.error("Staff live-feed error:", err);
    return NextResponse.json(
      { error: "Could not load live restaurant feed." },
      { status: 500 }
    );
  }
}
