import { checkStaffLimit } from "@/lib/billing/planLimits";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import {
  USERNAME_REGEX,
  buildSyntheticAuthEmail,
  isSyntheticAuthEmail,
  normalizeUsername,
} from "@/lib/auth/username";

const usernameField = z
  .string()
  .transform((v) => normalizeUsername(v))
  .refine(
    (v) => USERNAME_REGEX.test(v),
    "Username must be 3-30 characters (letters, numbers, dot, underscore or hyphen, no spaces)."
  );

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Staff name is required."),
  username: usernameField,
  password: z.string().min(8, "Password must be at least 8 characters."),
  roleCode: z.enum(["cashier", "waiter", "kitchen"]),
});

const updateStaffSchema = z.object({
  memberId: z.string().uuid("Invalid staff member ID."),
  fullName: z.string().trim().min(2, "Staff name must be at least 2 characters.").optional(),
  username: usernameField.optional(),
  password: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().optional(),
  roleCode: z.enum(["cashier", "waiter", "kitchen"]).optional(),
});

const deleteStaffSchema = z.object({
  memberId: z.string().uuid("Invalid staff member ID."),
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
    const staffGate = await checkStaffLimit(restaurantId);
    if (!staffGate.allowed) {
      return NextResponse.json({ error: staffGate.error }, { status: 403 });
    }
    const admin = createAdminSupabaseClient();

    // Check permanent reserved_usernames table (active, changed & deleted)
    const { data: reserved } = await admin
      .from("reserved_usernames")
      .select("username, status")
      .eq("username", input.username)
      .maybeSingle();

    if (reserved) {
      return NextResponse.json(
        {
          error: `Username "${input.username}" is already used or reserved forever. Please choose another (e.g., ${input.username}1).`,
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

    // Update profile created by auth trigger (or insert if trigger didn't create it)
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();

    const { error: profileErr } = existingProfile
      ? await admin
          .from("profiles")
          .update({
            full_name: input.fullName,
            email: internalEmail,
            username: input.username,
            is_super_admin: false,
          })
          .eq("id", userId)
      : await admin.from("profiles").insert({
          id: userId,
          full_name: input.fullName,
          email: internalEmail,
          username: input.username,
          is_super_admin: false,
        });

    if (profileErr) {
      await admin.auth.admin.deleteUser(userId);
      await admin
        .from("reserved_usernames")
        .delete()
        .eq("first_user_id", userId)
        .eq("status", "active");
      return NextResponse.json(
        {
          error: `Username "${input.username}" is already used or reserved. Please try another (e.g., ${input.username}1).`,
        },
        { status: 409 }
      );
    }

    // Link reserved username to restaurant for Super Admin visibility
    await admin
      .from("reserved_usernames")
      .update({ restaurant_id: restaurantId, first_user_id: userId })
      .eq("username", input.username);

    const { error: memberErr } = await admin.from("restaurant_members").insert({
      restaurant_id: restaurantId,
      user_id: userId,
      role_code: input.roleCode,
      is_active: true,
    });

    if (memberErr) {
      await admin.auth.admin.deleteUser(userId);
      await admin
        .from("reserved_usernames")
        .delete()
        .eq("first_user_id", userId)
        .eq("status", "active");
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
      metadata: {
        fullName: input.fullName,
        staffUsername: input.username,
        roleCode: input.roleCode,
      },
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

    const input = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const { data: existing } = await admin
      .from("restaurant_members")
      .select("id, user_id, role_code, is_active, deleted_at")
      .eq("id", input.memberId)
      .eq("restaurant_id", restaurantId)
      .is("deleted_at", null)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Staff member not found in your restaurant." },
        { status: 404 }
      );
    }

    if (existing.user_id === guard.auth.userId) {
      return NextResponse.json(
        { error: "You cannot modify or deactivate your own owner account here." },
        { status: 400 }
      );
    }

    const { data: currentProfile } = await admin
      .from("profiles")
      .select("id, full_name, username, email")
      .eq("id", existing.user_id)
      .single();

    if (!currentProfile) {
      return NextResponse.json({ error: "Staff profile not found." }, { status: 404 });
    }

    const usernameChanged =
      Boolean(input.username) && input.username !== currentProfile.username;

    if (usernameChanged && input.username) {
      const { data: taken } = await admin
        .from("reserved_usernames")
        .select("username")
        .eq("username", input.username)
        .maybeSingle();

      if (taken) {
        return NextResponse.json(
          {
            error: `Username "${input.username}" was already used and cannot be reused. Try "${input.username}1".`,
          },
          { status: 409 }
        );
      }
    }

    const authUpdates: {
      email?: string;
      email_confirm?: boolean;
      password?: string;
      user_metadata?: Record<string, unknown>;
    } = {};

    const nextFullName = input.fullName ?? currentProfile.full_name;
    const nextUsername = input.username ?? currentProfile.username;
    let nextEmail = currentProfile.email;

    if (usernameChanged && nextUsername && isSyntheticAuthEmail(currentProfile.email)) {
      nextEmail = buildSyntheticAuthEmail(nextUsername);
      authUpdates.email = nextEmail;
      authUpdates.email_confirm = true;
    }

    if (input.password && input.password.length >= 8) {
      authUpdates.password = input.password;
    }

    if (input.fullName || usernameChanged) {
      authUpdates.user_metadata = {
        full_name: nextFullName,
        username: nextUsername,
      };
    }

    if (Object.keys(authUpdates).length > 0) {
      const { error: authUpdateErr } = await admin.auth.admin.updateUserById(
        existing.user_id,
        authUpdates
      );
      if (authUpdateErr) {
        return NextResponse.json(
          { error: authUpdateErr.message || "Failed to update staff credentials." },
          { status: 400 }
        );
      }
    }

    if (input.fullName || usernameChanged) {
      const { error: profErr } = await admin
        .from("profiles")
        .update({
          full_name: nextFullName,
          username: nextUsername,
          email: nextEmail,
        })
        .eq("id", existing.user_id);

      if (profErr) {
        return NextResponse.json(
          { error: profErr.message || "Failed to update profile." },
          { status: 409 }
        );
      }

      if (usernameChanged && nextUsername) {
        await admin
          .from("reserved_usernames")
          .update({ restaurant_id: restaurantId, first_user_id: existing.user_id })
          .eq("username", nextUsername);
      }
    }

    const memberPayload: Record<string, unknown> = {};
    if (typeof input.isActive === "boolean") {
      memberPayload.is_active = input.isActive;
    }
    if (input.roleCode) {
      memberPayload.role_code = input.roleCode;
    }

    if (Object.keys(memberPayload).length > 0) {
      const { error: memErr } = await admin
        .from("restaurant_members")
        .update(memberPayload)
        .eq("id", existing.id)
        .eq("restaurant_id", restaurantId);

      if (memErr) {
        return NextResponse.json({ error: memErr.message }, { status: 500 });
      }
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "staff.updated",
      entityType: "restaurant_member",
      entityId: existing.id,
      metadata: {
        oldUsername: currentProfile.username,
        newUsername: nextUsername,
        passwordChanged: Boolean(input.password && input.password.length >= 8),
        roleCode: input.roleCode ?? existing.role_code,
        isActive: input.isActive ?? existing.is_active,
      },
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

export async function DELETE(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = deleteStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member ID." },
        { status: 400 }
      );
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const { data: existing } = await admin
      .from("restaurant_members")
      .select("id, user_id, role_code")
      .eq("id", parsed.data.memberId)
      .eq("restaurant_id", restaurantId)
      .is("deleted_at", null)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Staff member not found." },
        { status: 404 }
      );
    }

    if (existing.user_id === guard.auth.userId || existing.role_code === "owner") {
      return NextResponse.json(
        { error: "Owner account cannot be deleted." },
        { status: 400 }
      );
    }

    const { data: prof } = await admin
      .from("profiles")
      .select("full_name, username")
      .eq("id", existing.user_id)
      .maybeSingle();

    const { error: delErr } = await admin
      .from("restaurant_members")
      .update({
        is_active: false,
        deleted_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("restaurant_id", restaurantId);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    await admin.auth.admin.updateUserById(existing.user_id, {
      ban_duration: "876000h",
    });

    if (prof?.username) {
      await admin
        .from("reserved_usernames")
        .update({ status: "deleted", updated_at: new Date().toISOString() })
        .eq("username", prof.username);
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "staff.deleted",
      entityType: "restaurant_member",
      entityId: existing.id,
      metadata: {
        deletedFullName: prof?.full_name || "",
        lockedUsername: prof?.username || null,
        roleCode: existing.role_code,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete staff error:", err);
    return NextResponse.json(
      { error: "Failed to delete staff member." },
      { status: 500 }
    );
  }
}
