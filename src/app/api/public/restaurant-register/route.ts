import { checkRateLimit } from "@/lib/security/rateLimiter";
import { NextResponse } from "next/server";
import { getClientIpFromHeaders } from "@/lib/audit";
import {
  fullRestaurantWizardSchema,
  registerRestaurantEnterprise,
} from "@/lib/admin/restaurantRegistrationService";

export async function POST(request: Request) {
  try {
    const rlIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit({ key: "pub_reg:" + rlIp, limit: 10, windowMs: 60000 });
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests. Please wait a moment and try again." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });
    }
    const body = await request.json();
    const parsed = fullRestaurantWizardSchema.safeParse({
      ...body,
      initialStatus: "pending_approval",
      planCode: "free_trial",
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details." },
        { status: 400 }
      );
    }

    const originUrl = new URL(request.url).origin;
    const result = await registerRestaurantEnterprise({
      input: parsed.data,
      source: "self_registration",
      actorId: null,
      ipAddress: getClientIpFromHeaders(request.headers),
      originUrl,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        restaurantCode: result.restaurant.restaurant_code,
        status: "pending_approval",
        message:
          "Registration submitted! Misti Agency will review and activate your restaurant account shortly.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Self registration error:", err);
    return NextResponse.json(
      { error: "Could not submit registration." },
      { status: 500 }
    );
  }
}
