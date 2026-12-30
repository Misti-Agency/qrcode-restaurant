import "server-only";
import crypto from "node:crypto";
import type { SecurityMode } from "@/types/database";

export function generateSessionToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generate4DigitOtp(): string {
  return String(crypto.randomInt(1000, 10000));
}

/**
 * Haversine distance in meters between two GPS coordinates.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface SecurityEvaluationInput {
  securityMode: SecurityMode;
  autoApproveAfterVerified: boolean;
  sessionAlreadyVerified: boolean;
  restaurantLat: number | null;
  restaurantLng: number | null;
  gpsRadiusMeters: number;
  allowedWifiIps: string[];
  customerLat: number | null;
  customerLng: number | null;
  customerIp: string | null;
}

export interface SecurityEvaluationResult {
  orderStatus: "pending_otp" | "needs_check" | "pending_approval" | "approved";
  requiresOtp: boolean;
  markSessionVerified: boolean;
  riskScore: number;
  riskFlags: string[];
  customerMessageKey: "otpRequired" | "needsCheck" | "sentToCashier" | "sentToKitchen";
}

export function evaluateOrderSecurity(
  input: SecurityEvaluationInput
): SecurityEvaluationResult {
  const flags: string[] = [];

  // MODE 1: STRICT STAFF OTP
  if (input.securityMode === "strict_otp") {
    if (input.sessionAlreadyVerified) {
      flags.push("otp_session_verified");
      const autoApprove = input.autoApproveAfterVerified;
      return {
        orderStatus: autoApprove ? "approved" : "pending_approval",
        requiresOtp: false,
        markSessionVerified: true,
        riskScore: 0,
        riskFlags: flags,
        customerMessageKey: autoApprove ? "sentToKitchen" : "sentToCashier",
      };
    }

    flags.push("awaiting_staff_otp");
    return {
      orderStatus: "pending_otp",
      requiresOtp: true,
      markSessionVerified: false,
      riskScore: 50,
      riskFlags: flags,
      customerMessageKey: "otpRequired",
    };
  }

  // MODE 3: SIMPLE MANUAL APPROVAL
  if (input.securityMode === "simple_manual") {
    if (input.sessionAlreadyVerified && input.autoApproveAfterVerified) {
      flags.push("manual_session_verified");
      return {
        orderStatus: "approved",
        requiresOtp: false,
        markSessionVerified: true,
        riskScore: 0,
        riskFlags: flags,
        customerMessageKey: "sentToKitchen",
      };
    }
    flags.push("manual_cashier_approval");
    return {
      orderStatus: "pending_approval",
      requiresOtp: false,
      markSessionVerified: false,
      riskScore: 10,
      riskFlags: flags,
      customerMessageKey: "sentToCashier",
    };
  }

  // MODE 2: SMART RISK SCORE (GPS + WiFi IP + Verified Session)
  let score = 20;

  if (input.sessionAlreadyVerified) {
    score -= 30;
    flags.push("session_verified");
  }

  // Check restaurant WiFi public IP match
  const normalizedIp = (input.customerIp || "").trim();
  const wifiMatched =
    normalizedIp.length > 0 &&
    (input.allowedWifiIps || []).some(
      (ip) => ip.trim() === normalizedIp
    );

  if (wifiMatched) {
    score -= 40;
    flags.push("wifi_ip_matched");
  }

  // Check GPS distance if restaurant coordinates are configured
  const hasRestCoords =
    typeof input.restaurantLat === "number" &&
    typeof input.restaurantLng === "number" &&
    Number.isFinite(input.restaurantLat) &&
    Number.isFinite(input.restaurantLng);

  const hasCustomerCoords =
    typeof input.customerLat === "number" &&
    typeof input.customerLng === "number" &&
    Number.isFinite(input.customerLat) &&
    Number.isFinite(input.customerLng);

  if (hasRestCoords) {
    if (hasCustomerCoords) {
      const dist = calculateDistanceMeters(
        input.restaurantLat!,
        input.restaurantLng!,
        input.customerLat!,
        input.customerLng!
      );
      // Add 40m indoor GPS drift cushion so real guests inside concrete walls aren't flagged unfairly
      const effectiveRadius = Math.max(input.gpsRadiusMeters || 100, 50) + 40;
      if (dist <= effectiveRadius) {
        score -= 15;
        flags.push(`gps_inside_${dist}m`);
      } else if (dist <= effectiveRadius + 150) {
        score += 35;
        flags.push(`gps_drift_${dist}m`);
      } else {
        score += 70;
        flags.push(`gps_outside_${dist}m`);
      }
    } else if (!wifiMatched) {
      score += 45;
      flags.push("gps_unavailable");
    }
  } else {
    flags.push("restaurant_gps_not_configured");
  }

  const boundedScore = Math.max(0, Math.min(100, score));

  if (boundedScore <= 35) {
    const autoApprove = input.autoApproveAfterVerified;
    return {
      orderStatus: autoApprove ? "approved" : "pending_approval",
      requiresOtp: false,
      markSessionVerified: true,
      riskScore: boundedScore,
      riskFlags: flags,
      customerMessageKey: autoApprove ? "sentToKitchen" : "sentToCashier",
    };
  }

  // Uncertain / out-of-range -> Needs quick staff check (never falsely rejects genuine indoor guests)
  return {
    orderStatus: "needs_check",
    requiresOtp: false,
    markSessionVerified: false,
    riskScore: boundedScore,
    riskFlags: flags,
    customerMessageKey: "needsCheck",
  };
}
