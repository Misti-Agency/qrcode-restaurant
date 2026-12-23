"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, SlidersHorizontal } from "lucide-react";
import type { SecurityMode, SupportedLocale } from "@/types/database";

interface AdminRestaurantEditFormProps {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    status: "active" | "suspended";
    phone: string | null;
    address: string | null;
    primary_color: string;
    secondary_color: string;
    welcome_message_en: string | null;
    welcome_message_gu: string | null;
    welcome_message_hi: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  settings: {
    security_mode: SecurityMode;
    auto_approve_after_verified: boolean;
    gps_radius_meters: number;
    allowed_wifi_ips: string[];
    session_expiry_hours: number;
    gst_enabled: boolean;
    gstin: string | null;
    tax_percent: number;
    split_cgst_sgst: boolean;
    service_charge_percent: number;
    currency_code: string;
    currency_symbol: string;
    default_language: SupportedLocale;
    opening_hours: Record<string, string>;
    feature_flags: Record<string, boolean>;
  };
}

export function AdminRestaurantEditForm({
  restaurant,
  settings,
}: AdminRestaurantEditFormProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [name, setName] = useState(restaurant.name);
  const [slug, setSlug] = useState(restaurant.slug);
  const [status, setStatus] = useState<"active" | "suspended">(restaurant.status);
  const [phone, setPhone] = useState(restaurant.phone || "");
  const [address, setAddress] = useState(restaurant.address || "");
  const [primaryColor, setPrimaryColor] = useState(restaurant.primary_color || "#ea580c");
  const [secondaryColor, setSecondaryColor] = useState(restaurant.secondary_color || "#0f172a");
  const [welcomeEn, setWelcomeEn] = useState(restaurant.welcome_message_en || "");
  const [welcomeGu, setWelcomeGu] = useState(restaurant.welcome_message_gu || "");
  const [welcomeHi, setWelcomeHi] = useState(restaurant.welcome_message_hi || "");
  const [openingDaily, setOpeningDaily] = useState(
    settings.opening_hours?.daily || "11:00 AM - 11:00 PM"
  );

  const [securityMode, setSecurityMode] = useState<SecurityMode>(settings.security_mode);
  const [autoApprove, setAutoApprove] = useState(settings.auto_approve_after_verified);
  const [latitude, setLatitude] = useState(
    restaurant.latitude !== null ? String(restaurant.latitude) : ""
  );
  const [longitude, setLongitude] = useState(
    restaurant.longitude !== null ? String(restaurant.longitude) : ""
  );
  const [gpsRadius, setGpsRadius] = useState(settings.gps_radius_meters || 100);
  const [wifiIpsText, setWifiIpsText] = useState(
    (settings.allowed_wifi_ips || []).join(", ")
  );
  const [sessionHours, setSessionHours] = useState(settings.session_expiry_hours || 4);

  const [gstEnabled, setGstEnabled] = useState(settings.gst_enabled);
  const [gstin, setGstin] = useState(settings.gstin || "");
  const [taxPercent, setTaxPercent] = useState(Number(settings.tax_percent) || 0);
  const [splitCgstSgst, setSplitCgstSgst] = useState(settings.split_cgst_sgst);
  const [serviceCharge, setServiceCharge] = useState(
    Number(settings.service_charge_percent) || 0
  );
  const [currencyCode, setCurrencyCode] = useState(settings.currency_code || "INR");
  const [currencySymbol, setCurrencySymbol] = useState(settings.currency_symbol || "₹");
  const [defaultLanguage, setDefaultLanguage] = useState<SupportedLocale>(
    settings.default_language || "en"
  );
  const [waiterCallOn, setWaiterCallOn] = useState(
    settings.feature_flags?.waiter_call ?? true
  );
  const [orderNotesOn, setOrderNotesOn] = useState(
    settings.feature_flags?.order_notes ?? true
  );
  const [counterUpiOn, setCounterUpiOn] = useState(
    settings.feature_flags?.counter_upi ?? true
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSaving(true);

    const latNum = latitude.trim() === "" ? null : Number(latitude);
    const lngNum = longitude.trim() === "" ? null : Number(longitude);

    try {
      const res = await fetch(`/api/admin/restaurants/${restaurant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          status,
          phone,
          address,
          primaryColor,
          secondaryColor,
          welcomeMessageEn: welcomeEn,
          welcomeMessageGu: welcomeGu,
          welcomeMessageHi: welcomeHi,
          latitude: Number.isFinite(latNum) ? latNum : null,
          longitude: Number.isFinite(lngNum) ? lngNum : null,
          securityMode,
          autoApproveAfterVerified: autoApprove,
          gpsRadiusMeters: Number(gpsRadius),
          allowedWifiIps: wifiIpsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          sessionExpiryHours: Number(sessionHours),
          gstEnabled,
          gstin,
          taxPercent: Number(taxPercent),
          splitCgstSgst,
          serviceChargePercent: Number(serviceCharge),
          currencyCode,
          currencySymbol,
          defaultLanguage,
          openingHours: { daily: openingDaily },
          featureFlags: {
            waiter_call: waiterCallOn,
            order_notes: orderNotesOn,
            counter_upi: counterUpiOn,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Update failed." });
      } else {
        setNotice({
          type: "ok",
          text: "All cafe settings updated by Super Admin and logged in audit trail!",
        });
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      id="edit-controls"
      className="rounded-2xl border border-slate-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-orange-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Super Admin Full Edit Controls (Profile, Security, GPS, GST &amp; Features)
            </h3>
            <p className="text-xs text-slate-500">
              Control every setting of this cafe directly from Misti Agency Super Admin.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          {open ? "Hide Edit Form" : "Edit Cafe Settings"}
        </button>
      </div>

      {notice && (
        <div
          className={`mt-4 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {open && (
        <form onSubmit={handleSave} className="mt-5 space-y-5 border-t border-slate-100 pt-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Cafe Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                URL Slug *
              </label>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Account Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "active" | "suspended")}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Opening Hours
              </label>
              <input
                type="text"
                value={openingDaily}
                onChange={(e) => setOpeningDaily(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Security Mode
              </label>
              <select
                value={securityMode}
                onChange={(e) => setSecurityMode(e.target.value as SecurityMode)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="strict_otp">Mode 1: Strict OTP</option>
                <option value="smart_risk">Mode 2: Smart GPS + WiFi</option>
                <option value="simple_manual">Mode 3: Simple Manual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                GPS Radius (m)
              </label>
              <input
                type="number"
                min={20}
                max={5000}
                value={gpsRadius}
                onChange={(e) => setGpsRadius(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Session Expiry (hrs)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={sessionHours}
                onChange={(e) => setSessionHours(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Latitude</label>
              <input
                type="text"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Longitude</label>
              <input
                type="text"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Allowed WiFi IPs
              </label>
              <input
                type="text"
                value={wifiIpsText}
                onChange={(e) => setWifiIpsText(e.target.value)}
                placeholder="comma separated"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tax (%)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={taxPercent}
                onChange={(e) => setTaxPercent(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Service Charge (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={serviceCharge}
                onChange={(e) => setServiceCharge(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Default Language
              </label>
              <select
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as SupportedLocale)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="en">English</option>
                <option value="gu">Gujarati</option>
                <option value="hi">Hindi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Currency Code
              </label>
              <input
                type="text"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Currency Symbol
              </label>
              <input
                type="text"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Primary Color
              </label>
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white p-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Secondary Color
              </label>
              <input
                type="color"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white p-1"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Welcome (EN)
              </label>
              <input
                type="text"
                value={welcomeEn}
                onChange={(e) => setWelcomeEn(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Welcome (GU)
              </label>
              <input
                type="text"
                value={welcomeGu}
                onChange={(e) => setWelcomeGu(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Welcome (HI)
              </label>
              <input
                type="text"
                value={welcomeHi}
                onChange={(e) => setWelcomeHi(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={(e) => setAutoApprove(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              Auto-Approve After Verified
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={gstEnabled}
                onChange={(e) => setGstEnabled(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              GST Enabled
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={splitCgstSgst}
                onChange={(e) => setSplitCgstSgst(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              Split CGST + SGST
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={waiterCallOn}
                onChange={(e) => setWaiterCallOn(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              Call Waiter Enabled
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={orderNotesOn}
                onChange={(e) => setOrderNotesOn(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              Order Notes Enabled
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={counterUpiOn}
                onChange={(e) => setCounterUpiOn(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              Counter UPI/Card Enabled
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving Cafe Controls..." : "Save All Changes"}
          </button>
        </form>
      )}
    </section>
  );
}
