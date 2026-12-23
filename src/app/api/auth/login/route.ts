import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCurrentAuthContext, getRoleHomePath } from "@/lib/auth/guards";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (signInError) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const auth = await getCurrentAuthContext();
    if (!auth) {
      return NextResponse.json(
        { error: "Unable to load your account profile." },
        { status: 403 }
      );
    }

    if (!auth.isSuperAdmin && !auth.membership) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "Your account is not assigned to an active restaurant." },
        { status: 403 }
      );
    }

    if (
      !auth.isSuperAdmin &&
      auth.membership?.restaurant.status === "suspended"
    ) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          error:
            "This restaurant is currently suspended. Please contact Misti Orders support.",
        },
        { status: 403 }
      );
    }

    await writeAuditLog({
      restaurantId: auth.membership?.restaurantId ?? null,
      actorId: auth.userId,
      actorRole: auth.isSuperAdmin ? "super_admin" : auth.membership?.roleCode,
      action: "auth.login",
      entityType: "profile",
      entityId: auth.userId,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({
      ok: true,
      redirectTo: getRoleHomePath(auth),
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Something went wrong while signing in." },
      { status: 500 }
    );
  }
}