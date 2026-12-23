import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const createRestaurantSchema = z.object({
  name: z.string().trim().min(2, "Restaurant name must be at least 2 characters."),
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
  ownerEmail: z.string().trim().email("Valid owner email is required."),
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

    // Check slug availability before creating auth user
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

    // 1. Create Supabase Auth user for Restaurant Owner
    const { data: createdUser, error: authError } =
      await admin.auth.admin.createUser({
        email: input.ownerEmail,
        password: input.ownerPassword,
        email_confirm: true,
        user_metadata: { full_name: input.ownerFullName },
      });

    if (authError || !createdUser.user) {
      return NextResponse.json(
        {
          error:
            authError?.message ||
            "Could not create owner account (email may already exist).",
        },
        { status: 400 }
      );
    }

    const ownerId = createdUser.user.id;

    // 2. Create Restaurant (DB trigger automatically creates restaurant_settings)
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
      return NextResponse.json(
        { error: restError?.message || "Failed to create restaurant." },
        { status: 500 }
      );
    }

    // 3. Ensure profile exists & assign owner role
    await admin.from("profiles").upsert({
      id: ownerId,
      full_name: input.ownerFullName,
      email: input.ownerEmail,
      is_super_admin: false,
    });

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
        ownerEmail: input.ownerEmail,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, restaurant }, { status: 201 });
  } catch (err) {
    console.error("Create restaurant error:", err);
    return NextResponse.json(
      { error: "Unexpected error while creating restaurant." },
      { status: 500 }
    );
  }
}