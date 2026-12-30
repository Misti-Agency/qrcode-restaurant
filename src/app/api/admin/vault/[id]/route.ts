import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { fetchRestaurantDataVault } from "@/lib/admin/dataVaultService";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);

    const vault = await fetchRestaurantDataVault(id, {
      dateFrom: searchParams.get("dateFrom"),
      dateTo: searchParams.get("dateTo"),
      search: searchParams.get("search"),
      status: searchParams.get("status"),
    });

    if (!vault) {
      return NextResponse.json(
        { error: "Restaurant not found in Data Vault." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, vault });
  } catch (err) {
    console.error("Vault API error:", err);
    return NextResponse.json(
      { error: "Failed to load Restaurant Data Vault." },
      { status: 500 }
    );
  }
}
