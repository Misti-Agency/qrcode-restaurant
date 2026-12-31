import { checkRateLimit } from "@/lib/security/rateLimiter";
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders } from "@/lib/audit";
import {
  evaluateOrderSecurity,
  generate4DigitOtp,
  generateSessionToken,
} from "@/lib/security/orderSecurity";
import type { SecurityMode } from "@/types/database";

const orderItemInputSchema = z.object({
  dishId: z.string().uuid(),
  variantId: z.string().uuid().nullable().optional(),
  addOnIds: z.array(z.string().uuid()).max(25).optional().default([]),
  quantity: z.number().int().min(1).max(30),
  instructions: z.string().trim().max(200).optional().default(""),
});

const createPublicOrderSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  qrToken: z.string().trim().min(6).max(120),
  sessionToken: z.string().trim().max(120).optional().nullable(),
  deviceId: z.string().trim().max(120).optional().nullable(),
  idempotencyKey: z.string().uuid().optional().nullable(),
  customerNotes: z.string().trim().max(300).optional().default(""),
  paymentReference: z.string().trim().max(60).optional().nullable(),
  customerLat: z.number().min(-90).max(90).nullable().optional(),
  customerLng: z.number().min(-180).max(180).nullable().optional(),
  items: z.array(orderItemInputSchema).min(1, "Your cart is empty.").max(40),
});

export async function POST(request: Request) {
  try {
    const rlIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit({ key: "pub_orders:" + rlIp, limit: 40, windowMs: 60000 });
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests. Please wait a moment and try again." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });
    }
    const body = await request.json();
    const parsed = createPublicOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const idempotencyKey = d.idempotencyKey || crypto.randomUUID();
    const admin = createAdminSupabaseClient();
    const clientIp = getClientIpFromHeaders(request.headers);

    const { data: restaurant } = await admin
      .from("restaurants")
      .select("id, name, slug, status, latitude, longitude")
      .eq("slug", d.slug.toLowerCase())
      .maybeSingle();

    if (!restaurant || restaurant.status !== "active") {
      return NextResponse.json(
        { error: "This restaurant is not accepting QR orders right now." },
        { status: 403 }
      );
    }

    if (d.idempotencyKey) {
      const { data: dupOrder } = await admin
        .from("orders")
        .select("id, order_number, status, subtotal, created_at, table_session_id")
        .eq("restaurant_id", restaurant.id)
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();

      if (dupOrder) {
        let existingTok = d.sessionToken || null;
        if (!existingTok && dupOrder.table_session_id) {
          const { data: s } = await admin
            .from("table_sessions")
            .select("session_token")
            .eq("id", dupOrder.table_session_id)
            .maybeSingle();
          existingTok = s?.session_token || null;
        }
        return NextResponse.json({
          ok: true,
          deduplicated: true,
          sessionToken: existingTok,
          requiresOtp: dupOrder.status === "pending_otp",
          customerMessageKey:
            dupOrder.status === "pending_payment"
              ? "pendingPayment"
              : dupOrder.status === "approved"
                ? "sentToKitchen"
                : dupOrder.status === "needs_check"
                  ? "needsCheck"
                  : dupOrder.status === "pending_otp"
                    ? "otpRequired"
                    : "sentToCashier",
          order: {
            id: dupOrder.id,
            order_number: dupOrder.order_number,
            status: dupOrder.status,
            subtotal: dupOrder.subtotal,
            created_at: dupOrder.created_at,
          },
        });
      }
    }

    const { data: table } = await admin
      .from("restaurant_tables")
      .select("id, table_number, is_active")
      .eq("restaurant_id", restaurant.id)
      .eq("qr_token", d.qrToken)
      .maybeSingle();

    if (!table) {
      return NextResponse.json(
        { error: "Invalid or expired Table QR code. Please rescan at your table." },
        { status: 403 }
      );
    }

    if (!table.is_active) {
      return NextResponse.json(
        { error: `Table ${table.table_number} is currently closed for ordering.` },
        { status: 403 }
      );
    }

    const { data: settings } = await admin
      .from("restaurant_settings")
      .select(
        "security_mode, auto_approve_after_verified, gps_radius_meters, allowed_wifi_ips, session_expiry_hours, pay_first_enabled, upi_id"
      )
      .eq("restaurant_id", restaurant.id)
      .maybeSingle();

    const payFirstActive = Boolean(settings?.pay_first_enabled && settings?.upi_id);
    const securityMode: SecurityMode =
      (settings?.security_mode as SecurityMode) || "simple_manual";
    const autoApproveAfterVerified = Boolean(settings?.auto_approve_after_verified);
    const gpsRadiusMeters = Number(settings?.gps_radius_meters) || 100;
    const allowedWifiIps: string[] = Array.isArray(settings?.allowed_wifi_ips)
      ? settings.allowed_wifi_ips
      : [];
    const sessionExpiryHours = Number(settings?.session_expiry_hours) || 4;

    const uniqueDishIds = Array.from(new Set(d.items.map((i) => i.dishId)));
    const uniqueAddOnIds = Array.from(
      new Set(d.items.flatMap((i) => i.addOnIds || []))
    );

    const [dishesRes, variantsRes, addOnsRes] = await Promise.all([
      admin
        .from("menu_items")
        .select(
          "id, name_en, base_price, is_available, is_active, allow_addons, allow_instructions"
        )
        .eq("restaurant_id", restaurant.id)
        .in("id", uniqueDishIds),
      admin
        .from("item_variants")
        .select("id, menu_item_id, name_en, price, is_available")
        .eq("restaurant_id", restaurant.id)
        .in("menu_item_id", uniqueDishIds),
      uniqueAddOnIds.length > 0
        ? admin
            .from("add_ons")
            .select("id, name_en, portion_label, price, is_available")
            .eq("restaurant_id", restaurant.id)
            .in("id", uniqueAddOnIds)
        : Promise.resolve({ data: [] }),
    ]);

    const dishMap = new Map((dishesRes.data || []).map((x) => [x.id, x]));
    const variantMap = new Map((variantsRes.data || []).map((x) => [x.id, x]));
    const addOnMap = new Map((addOnsRes.data || []).map((x) => [x.id, x]));

    let subtotal = 0;
    const preparedItems: Array<{
      restaurant_id: string;
      menu_item_id: string;
      variant_id: string | null;
      item_name_snapshot: string;
      variant_name_snapshot: string | null;
      unit_price: number;
      addons_snapshot: Array<{
        id: string;
        name: string;
        portion: string | null;
        price: number;
      }>;
      addons_total: number;
      quantity: number;
      line_total: number;
      item_notes: string | null;
    }> = [];

    for (const reqItem of d.items) {
      const dish = dishMap.get(reqItem.dishId);
      if (!dish || !dish.is_active || !dish.is_available) {
        return NextResponse.json(
          {
            error: `"${dish?.name_en || "A selected dish"}" is currently out of stock. Please update your cart.`,
          },
          { status: 409 }
        );
      }

      let unitPrice = Number(dish.base_price) || 0;
      let variantId: string | null = null;
      let variantNameSnapshot: string | null = null;

      if (reqItem.variantId) {
        const variant = variantMap.get(reqItem.variantId);
        if (!variant || variant.menu_item_id !== dish.id || !variant.is_available) {
          return NextResponse.json(
            {
              error: `Selected size for "${dish.name_en}" is no longer available.`,
            },
            { status: 409 }
          );
        }
        unitPrice = Number(variant.price) || 0;
        variantId = variant.id;
        variantNameSnapshot = variant.name_en;
      }

      const addonsSnapshot: Array<{
        id: string;
        name: string;
        portion: string | null;
        price: number;
      }> = [];
      let addonsTotal = 0;

      if (dish.allow_addons !== false && reqItem.addOnIds.length > 0) {
        for (const aId of reqItem.addOnIds) {
          const addon = addOnMap.get(aId);
          if (addon && addon.is_available) {
            const p = Number(addon.price) || 0;
            addonsTotal += p;
            addonsSnapshot.push({
              id: addon.id,
              name: addon.name_en,
              portion: addon.portion_label ?? null,
              price: p,
            });
          }
        }
      }

      const lineTotal = Number(
        ((unitPrice + addonsTotal) * reqItem.quantity).toFixed(2)
      );
      subtotal = Number((subtotal + lineTotal).toFixed(2));

      preparedItems.push({
        restaurant_id: restaurant.id,
        menu_item_id: dish.id,
        variant_id: variantId,
        item_name_snapshot: dish.name_en,
        variant_name_snapshot: variantNameSnapshot,
        unit_price: unitPrice,
        addons_snapshot: addonsSnapshot,
        addons_total: addonsTotal,
        quantity: reqItem.quantity,
        line_total: lineTotal,
        item_notes:
          dish.allow_instructions !== false && reqItem.instructions.trim()
            ? reqItem.instructions.trim()
            : null,
      });
    }

    const nowIso = new Date().toISOString();
    const expiresAtIso = new Date(
      Date.now() + sessionExpiryHours * 60 * 60 * 1000
    ).toISOString();

    let activeSession: {
      id: string;
      session_token: string;
      status: string;
      otp_code: string | null;
      otp_verified_at: string | null;
    } | null = null;

    if (d.sessionToken) {
      const { data: existingSess } = await admin
        .from("table_sessions")
        .select("id, session_token, status, otp_code, otp_verified_at, expires_at")
        .eq("restaurant_id", restaurant.id)
        .eq("table_id", table.id)
        .eq("session_token", d.sessionToken)
        .in("status", ["pending_otp", "verified", "active"])
        .gt("expires_at", nowIso)
        .maybeSingle();

      if (existingSess) {
        activeSession = existingSess;
      }
    }

    if (activeSession) {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count: recentCount } = await admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("table_session_id", activeSession.id)
        .gte("created_at", oneHourAgo);

      if ((recentCount || 0) >= 10) {
        return NextResponse.json(
          {
            error:
              "Too many orders in a short time. Please ask staff for assistance.",
          },
          { status: 429 }
        );
      }
    }

    const sessionAlreadyVerified = Boolean(
      activeSession &&
        (activeSession.status === "verified" || activeSession.otp_verified_at)
    );

    // MODE 4: DIRECT PAY-FIRST OVERRIDES OTP/GPS FRICTION -> ROUTES TO PENDING PAYMENT
    let orderStatus: string;
    let requiresOtp = false;
    let markSessionVerified = false;
    let riskScore = 0;
    let riskFlags: string[] = [];
    let customerMessageKey = "sentToCashier";
    let securityModeUsed: string = securityMode;

    if (payFirstActive) {
      orderStatus = "pending_payment";
      requiresOtp = false;
      markSessionVerified = false;
      riskScore = 0;
      riskFlags = d.paymentReference
        ? ["pay_first_upi_ref_submitted"]
        : ["pay_first_upi_awaiting_check"];
      customerMessageKey = "pendingPayment";
      securityModeUsed = "pay_first_upi";
    } else {
      const evalResult = evaluateOrderSecurity({
        securityMode,
        autoApproveAfterVerified,
        sessionAlreadyVerified,
        restaurantLat:
          restaurant.latitude !== null ? Number(restaurant.latitude) : null,
        restaurantLng:
          restaurant.longitude !== null ? Number(restaurant.longitude) : null,
        gpsRadiusMeters,
        allowedWifiIps,
        customerLat: d.customerLat ?? null,
        customerLng: d.customerLng ?? null,
        customerIp: clientIp,
      });
      orderStatus = evalResult.orderStatus;
      requiresOtp = evalResult.requiresOtp;
      markSessionVerified = evalResult.markSessionVerified;
      riskScore = evalResult.riskScore;
      riskFlags = evalResult.riskFlags;
      customerMessageKey = evalResult.customerMessageKey;
    }

    if (!activeSession) {
      const newToken = generateSessionToken();
      const otpCode = requiresOtp ? generate4DigitOtp() : null;
      const initialStatus = requiresOtp
        ? "pending_otp"
        : markSessionVerified
          ? "verified"
          : "active";

      const { data: createdSess, error: sessErr } = await admin
        .from("table_sessions")
        .insert({
          restaurant_id: restaurant.id,
          table_id: table.id,
          session_token: newToken,
          device_id: d.deviceId || null,
          status: initialStatus,
          otp_code: otpCode,
          otp_verified_at: markSessionVerified ? nowIso : null,
          otp_attempts: 0,
          last_ip: clientIp,
          last_lat: d.customerLat ?? null,
          last_lng: d.customerLng ?? null,
          expires_at: expiresAtIso,
        })
        .select("id, session_token, status, otp_code, otp_verified_at")
        .single();

      if (sessErr || !createdSess) {
        return NextResponse.json(
          { error: sessErr?.message || "Could not start table session." },
          { status: 500 }
        );
      }
      activeSession = createdSess;
    } else {
      const sessionPatch: Record<string, unknown> = {
        last_ip: clientIp,
        expires_at: expiresAtIso,
      };
      if (d.customerLat !== undefined && d.customerLat !== null) {
        sessionPatch.last_lat = d.customerLat;
      }
      if (d.customerLng !== undefined && d.customerLng !== null) {
        sessionPatch.last_lng = d.customerLng;
      }
      if (requiresOtp && !activeSession.otp_code) {
        sessionPatch.otp_code = generate4DigitOtp();
        sessionPatch.status = "pending_otp";
      } else if (markSessionVerified && !activeSession.otp_verified_at) {
        sessionPatch.status = "verified";
        sessionPatch.otp_verified_at = nowIso;
      }
      await admin
        .from("table_sessions")
        .update(sessionPatch)
        .eq("id", activeSession.id);
    }

    const { data: latestOrder } = await admin
      .from("orders")
      .select("order_number")
      .eq("restaurant_id", restaurant.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const lastNum = latestOrder?.order_number
      ? Number(String(latestOrder.order_number).replace(/\D/g, "")) || 100
      : 100;
    const nextOrderNumber = lastNum + 1;

    const { data: createdOrder, error: orderErr } = await admin
      .from("orders")
      .insert({
        restaurant_id: restaurant.id,
        table_id: table.id,
        table_session_id: activeSession.id,
        session_id: activeSession.id,
        idempotency_key: idempotencyKey,
        order_number: nextOrderNumber,
        status: orderStatus,
        subtotal,
        customer_notes: d.customerNotes || null,
        security_mode_used: securityModeUsed,
        risk_score: riskScore,
        risk_flags: riskFlags,
        payment_status: "unpaid",
        payment_reference: d.paymentReference || null,
        is_billed: false,
        customer_ip: clientIp,
        customer_lat: d.customerLat ?? null,
        customer_lng: d.customerLng ?? null,
      })
      .select("id, order_number, status, subtotal, created_at")
      .single();

    if (orderErr || !createdOrder) {
      return NextResponse.json(
        { error: orderErr?.message || "Failed to create order." },
        { status: 500 }
      );
    }

    const orderItemsPayload = preparedItems.map((pi) => ({
      ...pi,
      order_id: createdOrder.id,
    }));

    const { error: itemsErr } = await admin
      .from("order_items")
      .insert(orderItemsPayload);

    if (itemsErr) {
      await admin.from("orders").delete().eq("id", createdOrder.id);
      return NextResponse.json(
        { error: itemsErr.message || "Failed to save order items." },
        { status: 500 }
      );
    }

    try {
      await admin.from("audit_logs").insert({
        restaurant_id: restaurant.id,
        actor_id: null,
        actor_role: "customer",
        action: "order.placed",
        entity_type: "order",
        entity_id: createdOrder.id,
        metadata: {
          orderNumber: createdOrder.order_number,
          tableNumber: table.table_number,
          status: createdOrder.status,
          securityMode: securityModeUsed,
          paymentReference: d.paymentReference || null,
          subtotal,
          itemsCount: preparedItems.length,
        },
        ip_address: clientIp,
      });
    } catch {
      // non-blocking
    }

    return NextResponse.json(
      {
        ok: true,
        sessionToken: activeSession.session_token,
        requiresOtp,
        customerMessageKey,
        order: createdOrder,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create public order error:", err);
    return NextResponse.json(
      { error: "Unexpected error while placing your order." },
      { status: 500 }
    );
  }
}
