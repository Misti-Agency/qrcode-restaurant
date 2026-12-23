import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import {
  USERNAME_REGEX,
  buildSyntheticAuthEmail,
  normalizeUsername,
} from "@/lib/auth/username";

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Staff name is required."),
  username: z
    .string()
    .transform((v) => normalizeUsername(v))
    .refine(
      (v) => USERNAME_REGEX.test(v),
      "Username must be 3-30 characters (letters, numbers, dot, underscore or hyphen, no spaces)."
    ),
  password: z.string().min(8, "Password must be at least 8 characters."),
  roleCode: z.enum(["cashier", "waiter", "kitchen"]),
});

const updateStaffSchema = z.object({
  memberId: z.string().uuid("Invalid staff member ID."),
  isActive: z.boolean().optional(),
  roleCode: z.enum(["cashier", "waiter", "kitchen"]).optional(),
});

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff input." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    // Check global username uniqueness across ALL restaurants
    const { data: existingUsername } = await admin
      .from("profiles")
      .select("id")
      .eq("username", input.username)
      .maybeSingle();

    if (existingUsername) {
      return NextResponse.json(
        {
          error: `Username "${input.username}" is already taken. Please try another (e.g., ${input.username}1).`,
        },
        { status: 409 }
      );
    }

    const internalEmail = buildSyntheticAuthEmail(input.username);

    const { data: createdUser, error: authErr } =
      await admin.auth.admin.createUser({
        email: internalEmail,
        password: input.password,
        email_confirm: true,
        user_metadata: {
          full_name: input.fullName,
          username: input.username,
        },
      });

    if (authErr || !createdUser.user) {
      return NextResponse.json(
        {
          error:
            authErr?.message ||
            `Username "${input.username}" could not be created. Try another username.`,
        },
        { status: 400 }
      );
    }

    const userId = createdUser.user.id;

    const { error: profileErr } = await admin.from("profiles").upsert({
      id: userId,
      full_name: input.fullName,
      email: internalEmail,
      username: input.username,
      is_super_admin: false,
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json(
        {
          error: `Username "${input.username}" is already taken. Please try another (e.g., ${input.username}1).`,
        },
        { status: 409 }
      );
    }

    const { error: memberErr } = await admin.from("restaurant_members").insert({
      restaurant_id: restaurantId,
      user_id: userId,
      role_code: input.roleCode,
      is_active: true,
    });

    if (memberErr) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json(
        { error: "Failed to assign staff role." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "staff.created",
      entityType: "restaurant_member",
      entityId: userId,
      metadata: { staffUsername: input.username, roleCode: input.roleCode },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json(
      { ok: true, username: input.username },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create staff error:", err);
    return NextResponse.json(
      { error: "Unexpected error creating staff account." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update input." },
        { status: 400 }
      );
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const { data: existing } = await admin
      .from("restaurant_members")
      .select("id, user_id, role_code, is_active")
      .eq("id", parsed.data.memberId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Staff member not found in your restaurant." },
        { status: 404 }
      );
    }

    if (existing.user_id === guard.auth.userId) {
      return NextResponse.json(
        { error: "You cannot modify or deactivate your own owner account." },
        { status: 400 }
      );
    }

    const updatePayload: Record<string, unknown> = {};
    if (typeof parsed.data.isActive === "boolean") {
      updatePayload.is_active = parsed.data.isActive;
    }
    if (parsed.data.roleCode) {
      updatePayload.role_code = parsed.data.roleCode;
    }

    const { error } = await admin
      .from("restaurant_members")
      .update(updatePayload)
      .eq("id", existing.id)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "staff.updated",
      entityType: "restaurant_member",
      entityId: existing.id,
      metadata: updatePayload,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update staff error:", err);
    return NextResponse.json(
      { error: "Failed to update staff account." },
      { status: 500 }
    );
  }
}