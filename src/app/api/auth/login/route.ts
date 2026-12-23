import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getCurrentAuthContext, getRoleHomePath } from "@/lib/auth/guards";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { normalizeUsername } from "@/lib/auth/username";

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Please enter your username or email."),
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

    const rawIdentifier = parsed.data.identifier.trim();
    let emailToSignIn = rawIdentifier.toLowerCase();

    // If user typed a username (no '@'), resolve its internal auth email server-side
    if (!rawIdentifier.includes("@")) {
      const normalized = normalizeUsername(rawIdentifier);
      const admin = createAdminSupabaseClient();

      const { data: profileRow } = await admin
        .from("profiles")
        .select("email")
        .eq("username", normalized)
        .maybeSingle();

      if (!profileRow?.email) {
        return NextResponse.json(
          { error: "Invalid username/email or password." },
          { status: 401 }
        );
      }

      emailToSignIn = profileRow.email;
    }

    const supabase = await createServerSupabaseClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: emailToSignIn,
      password: parsed.data.password,
    });

    if (signInError) {
      return NextResponse.json(
        { error: "Invalid username/email or password." },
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