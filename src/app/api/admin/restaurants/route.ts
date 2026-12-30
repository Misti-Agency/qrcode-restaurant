import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import {
  USERNAME_REGEX,
  buildSyntheticAuthEmail,
  normalizeUsername,
} from "@/lib/auth/username";

const createRestaurantSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Restaurant name must be at least 2 characters."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain only lowercase letters, numbers, and hyphens (e.g., spice-garden)."
    ),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  ownerFullName: z.string().trim().min(2, "Owner full name is required."),
  ownerUsername: z
    .string()
    .transform((v) => normalizeUsername(v))
    .refine(
      (v) => USERNAME_REGEX.test(v),
      "Owner username must be 3-30 characters (letters, numbers, dot, underscore or hyphen, no spaces)."
    ),
  ownerEmail: z
    .string()
    .trim()
    .email("Please enter a valid email or leave it blank.")
    .optional()
    .or(z.literal("")),
  ownerPassword: z
    .string()
    .min(8, "Owner password must be at least 8 characters."),
});

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = createRestaurantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: existingSlug } = await admin
      .from("restaurants")
      .select("id")
      .eq("slug", input.slug)
      .maybeSingle();

    if (existingSlug) {
      return NextResponse.json(
        { error: `Slug "${input.slug}" is already used by another restaurant.` },
        { status: 409 }
      );
    }

    const { data: reservedUsername } = await admin
      .from("reserved_usernames")
      .select("username")
      .eq("username", input.ownerUsername)
      .maybeSingle();

    if (reservedUsername) {
      return NextResponse.json(
        {
          error: `Username "${input.ownerUsername}" is already used or reserved forever. Try "${input.ownerUsername}1".`,
        },
        { status: 409 }
      );
    }

    const authEmail = input.ownerEmail
      ? input.ownerEmail.toLowerCase()
      : buildSyntheticAuthEmail(input.ownerUsername);

    const { data: createdUser, error: authError } =
      await admin.auth.admin.createUser({
        email: authEmail,
        password: input.ownerPassword,
        email_confirm: true,
        user_metadata: {
          full_name: input.ownerFullName,
          username: input.ownerUsername,
        },
      });

    if (authError || !createdUser.user) {
      return NextResponse.json(
        {
          error:
            authError?.message ||
            "Could not create owner account (username or email may already exist).",
        },
        { status: 400 }
      );
    }

    const ownerId = createdUser.user.id;

    const { data: restaurant, error: restError } = await admin
      .from("restaurants")
      .insert({
        name: input.name,
        slug: input.slug,
        phone: input.phone || null,
        address: input.address || null,
        status: "active",
      })
      .select("id, name, slug, status, created_at")
      .single();

    if (restError || !restaurant) {
      await admin.auth.admin.deleteUser(ownerId);
      await admin
        .from("reserved_usernames")
        .delete()
        .eq("first_user_id", ownerId)
        .eq("status", "active");
      return NextResponse.json(
        { error: restError?.message || "Failed to create restaurant." },
        { status: 500 }
      );
    }

    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("id", ownerId)
      .maybeSingle();

    const { error: profileErr } = existingProfile
      ? await admin
          .from("profiles")
          .update({
            full_name: input.ownerFullName,
            email: authEmail,
            username: input.ownerUsername,
            is_super_admin: false,
          })
          .eq("id", ownerId)
      : await admin.from("profiles").insert({
          id: ownerId,
          full_name: input.ownerFullName,
          email: authEmail,
          username: input.ownerUsername,
          is_super_admin: false,
        });

    if (profileErr) {
      await admin.from("restaurants").delete().eq("id", restaurant.id);
      await admin.auth.admin.deleteUser(ownerId);
      await admin
        .from("reserved_usernames")
        .delete()
        .eq("first_user_id", ownerId)
        .eq("status", "active");
      return NextResponse.json(
        {
          error: `Username "${input.ownerUsername}" is already used or reserved. Try another.`,
        },
        { status: 409 }
      );
    }

    await admin
      .from("reserved_usernames")
      .update({ restaurant_id: restaurant.id, first_user_id: ownerId })
      .eq("username", input.ownerUsername);

    const { error: memberError } = await admin
      .from("restaurant_members")
      .insert({
        restaurant_id: restaurant.id,
        user_id: ownerId,
        role_code: "owner",
        is_active: true,
      });

    if (memberError) {
      await admin.from("restaurants").delete().eq("id", restaurant.id);
      await admin.auth.admin.deleteUser(ownerId);
      await admin
        .from("reserved_usernames")
        .delete()
        .eq("first_user_id", ownerId)
        .eq("status", "active");
      return NextResponse.json(
        { error: "Failed to link owner to restaurant." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      restaurantId: restaurant.id,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "restaurant.created",
      entityType: "restaurant",
      entityId: restaurant.id,
      metadata: {
        restaurantName: restaurant.name,
        slug: restaurant.slug,
        ownerUsername: input.ownerUsername,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json(
      { ok: true, restaurant, ownerUsername: input.ownerUsername },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create restaurant error:", err);
    return NextResponse.json(
      { error: "Unexpected error while creating restaurant." },
      { status: 500 }
    );
  }
}
