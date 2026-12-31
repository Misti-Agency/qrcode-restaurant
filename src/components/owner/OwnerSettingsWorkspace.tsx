"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  MapPin,
  Pencil,
  Receipt,
  Save,
  Shield,
  Store,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { SalesAnalyticsSection } from "@/components/charts/SalesAnalyticsSection";
import type { SalesAnalyticsData } from "@/types/analytics";
import type { SecurityMode, SupportedLocale } from "@/types/database";

export interface OwnerRestaurantData {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  address: string | null;
  primary_color: string;
  secondary_color: string;
  welcome_message_en: string | null;
  welcome_message_gu: string | null;
  welcome_message_hi: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface OwnerSettingsData {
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
  enabled_languages: SupportedLocale[];
  opening_hours: Record<string, string>;
  feature_flags: Record<string, boolean>;
}

export interface StaffMemberItem {
  id: string;
  userId: string;
  fullName: string;
  username: string | null;
  email: string;
  roleCode: "owner" | "cashier" | "waiter" | "kitchen";
  isActive: boolean;
}

interface OwnerSettingsWorkspaceProps {
  restaurant: OwnerRestaurantData;
  settings: OwnerSettingsData;
  staff: StaffMemberItem[];
  currentUserId: string;
  salesAnalytics: SalesAnalyticsData;
}

type TabKey = "analytics" | "profile" | "security" | "billing" | "staff";

export function OwnerSettingsWorkspace({
  restaurant,
  settings,
  staff,
  currentUserId,
  salesAnalytics,
}: OwnerSettingsWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("analytics");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Profile & Branding state
  const [name, setName] = useState(restaurant.name);
  const [phone, setPhone] = useState(restaurant.phone || "");
  const [address, setAddress] = useState(restaurant.address || "");
  const [primaryColor, setPrimaryColor] = useState(restaurant.primary_color || "#ea580c");
  const [secondaryColor, setSecondaryColor] = useState(restaurant.secondary_color || "#0f172a");
  const [welcomeEn, setWelcomeEn] = useState(restaurant.welcome_message_en || "");
  const [welcomeGu, setWelcomeGu] = useState(restaurant.welcome_message_gu || "");
  const [welcomeHi, setWelcomeHi] = useState(restaurant.welcome_message_hi || "");
  const [openingSummary, setOpeningSummary] = useState(
    settings.opening_hours?.daily || "11:00 AM - 11:00 PM"
  );

  // Security & GPS state
  const [securityMode, setSecurityMode] = useState<SecurityMode>(settings.security_mode);
  const [autoApprove, setAutoApprove] = useState(settings.auto_approve_after_verified);
  const [gpsRadius, setGpsRadius] = useState(settings.gps_radius_meters || 100);
  const [latitude, setLatitude] = useState<string>(
    restaurant.latitude !== null ? String(restaurant.latitude) : ""
  );
  const [longitude, setLongitude] = useState<string>(
    restaurant.longitude !== null ? String(restaurant.longitude) : ""
  );
  const [wifiIpsText, setWifiIpsText] = useState(
    (settings.allowed_wifi_ips || []).join(", ")
  );
  const [sessionHours, setSessionHours] = useState(settings.session_expiry_hours || 4);
  const [locating, setLocating] = useState(false);

  // Billing & Languages state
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

  // Add Staff state
  const [staffName, setStaffName] = useState("");
  const [staffUsername, setStaffUsername] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRole, setStaffRole] = useState<"cashier" | "waiter" | "kitchen">("cashier");
  const [addingStaff, setAddingStaff] = useState(false);

  // Edit Staff inline state
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editRole, setEditRole] = useState<"cashier" | "waiter" | "kitchen">("cashier");
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function startEditStaff(member: StaffMemberItem) {
    setNotice(null);
    setEditingMemberId(member.id);
    setEditFullName(member.fullName);
    setEditUsername(member.username || "");
    setEditRole(member.roleCode === "owner" ? "cashier" : member.roleCode);
    setEditPassword("");
  }

  function cancelEditStaff() {
    setEditingMemberId(null);
    setEditPassword("");
  }

  async function handleSaveStaffEdit(e: React.FormEvent, memberId: string) {
    e.preventDefault();
    setNotice(null);
    setSavingEdit(true);

    try {
      const payload: Record<string, unknown> = {
        memberId,
        fullName: editFullName,
        roleCode: editRole,
      };
      if (editUsername.trim()) payload.username = editUsername.trim();
      if (editPassword.trim()) payload.password = editPassword.trim();

      const res = await fetch("/api/owner/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not update staff." });
      } else {
        setNotice({
          type: "ok",
          text: "Staff details updated! (If username changed, old username stays locked forever.)",
        });
        setEditingMemberId(null);
        setEditPassword("");
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Network error while updating staff." });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteStaff(member: StaffMemberItem) {
    const confirmed = window.confirm(
      `Delete staff member "${member.fullName}" (@${member.username || "no-username"})?\n\nLogin access is revoked immediately and their username can NEVER be reused.`
    );
    if (!confirmed) return;

    setNotice(null);
    setDeletingId(member.id);
    try {
      const res = await fetch("/api/owner/staff", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not delete staff." });
      } else {
        setNotice({
          type: "ok",
          text: `"${member.fullName}" deleted. Login revoked and username permanently locked.`,
        });
        if (editingMemberId === member.id) setEditingMemberId(null);
        router.refresh();
      }
    } finally {
      setDeletingId(null);
    }
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setNotice({ type: "err", text: "Geolocation is not supported in this browser." });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
        setNotice({
          type: "ok",
          text: `Location captured (±${Math.round(pos.coords.accuracy)}m accuracy). Tap Save Settings to store it.`,
        });
      },
      (err) => {
        setLocating(false);
        setNotice({
          type: "err",
          text: `Could not get location: ${err.message}. You can also enter latitude & longitude manually.`,
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSaving(true);

    const parsedLat = latitude.trim() === "" ? null : Number(latitude);
    const parsedLng = longitude.trim() === "" ? null : Number(longitude);
    const wifiIps = wifiIpsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch("/api/owner/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          address,
          primaryColor,
          secondaryColor,
          welcomeMessageEn: welcomeEn,
          welcomeMessageGu: welcomeGu,
          welcomeMessageHi: welcomeHi,
          latitude: Number.isFinite(parsedLat) ? parsedLat : null,
          longitude: Number.isFinite(parsedLng) ? parsedLng : null,
          securityMode,
          autoApproveAfterVerified: autoApprove,
          gpsRadiusMeters: Number(gpsRadius),
          allowedWifiIps: wifiIps,
          sessionExpiryHours: Number(sessionHours),
          gstEnabled,
          gstin,
          taxPercent: Number(taxPercent),
          splitCgstSgst,
          serviceChargePercent: Number(serviceCharge),
          currencyCode,
          currencySymbol,
          defaultLanguage,
          enabledLanguages: ["en", "gu", "hi"],
          openingHours: { daily: openingSummary },
          featureFlags: {
            waiter_call: waiterCallOn,
            order_notes: orderNotesOn,
            counter_upi: counterUpiOn,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not save settings." });
      } else {
        setNotice({ type: "ok", text: "Restaurant settings saved successfully!" });
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setAddingStaff(true);

    try {
      const res = await fetch("/api/owner/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: staffName,
          username: staffUsername,
          password: staffPassword,
          roleCode: staffRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not create staff." });
      } else {
        setNotice({
          type: "ok",
          text: `Staff account created! ${staffName} (${staffRole}) can log in with username "${data.username}".`,
        });
        setStaffName("");
        setStaffUsername("");
        setStaffPassword("");
        router.refresh();
      }
    } finally {
      setAddingStaff(false);
    }
  }

  async function toggleStaffActive(member: StaffMemberItem) {
    setNotice(null);
    const res = await fetch("/api/owner/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: member.id,
        isActive: !member.isActive,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Failed to update staff." });
    } else {
      setNotice({
        type: "ok",
        text: `${member.fullName} is now ${!member.isActive ? "Active" : "Disabled"}.`,
      });
      router.refresh();
    }
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: "analytics", label: "Live Sales & Charts", icon: <BarChart3 className="h-4 w-4" /> },
    { key: "profile", label: "Profile & Branding", icon: <Store className="h-4 w-4" /> },
    { key: "security", label: "Security & GPS", icon: <Shield className="h-4 w-4" /> },
    { key: "billing", label: "Tax, GST & Features", icon: <Receipt className="h-4 w-4" /> },
    { key: "staff", label: "Staff Accounts", icon: <Users className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {/* Horizontal Settings Sub-Bar */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === tab.key
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {activeTab === "analytics" ? (
        <div className="space-y-6">
          <SalesAnalyticsSection
            title={`${restaurant.name} — Live Sales & Revenue Chart`}
            subtitle="Owner-only financial overview (hidden from Cashier, Waiter & Kitchen staff)"
            data={salesAnalytics}
            currencySymbol={currencySymbol}
          />
          <div className="grid gap-4 sm:grid-cols-3">
        <a
          href="/owner/menu"
          className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-orange-300 hover:bg-orange-50/40"
        >
          <p className="text-xs font-semibold text-slate-500">Menu Manager</p>
          <p className="mt-1 text-sm font-bold text-slate-900 group-hover:text-orange-600">
            Manage Menu &amp; 52+ Languages &rarr;
          </p>
        </a>
        <a
          href="/owner/tables"
          className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-orange-300 hover:bg-orange-50/40"
        >
          <p className="text-xs font-semibold text-slate-500">Tables &amp; QR PDF</p>
          <p className="mt-1 text-sm font-bold text-slate-900 group-hover:text-orange-600">
            Generate Table QR Codes &rarr;
          </p>
        </a>
        <a
          href="/owner/exports"
          className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-orange-300 hover:bg-orange-50/40"
        >
          <p className="text-xs font-semibold text-slate-500">Daily CSV &amp; PDF Reports</p>
          <p className="mt-1 text-sm font-bold text-slate-900 group-hover:text-orange-600">
            Open Reports &amp; Exports &rarr;
          </p>
        </a>
      </div>
        </div>
      ) : activeTab !== "staff" ? (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          {activeTab === "profile" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                Restaurant Profile &amp; Branding
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Restaurant Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Opening Hours
                  </label>
                  <input
                    type="text"
                    value={openingSummary}
                    onChange={(e) => setOpeningSummary(e.target.value)}
                    placeholder="11:00 AM - 11:00 PM"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-slate-700">
                      Primary Color
                    </label>
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-slate-300 p-1"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-slate-700">
                      Secondary Color
                    </label>
                    <input
                      type="color"
                      value={secondaryColor}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-slate-300 p-1"
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 pt-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Welcome Message (English)
                  </label>
                  <input
                    type="text"
                    value={welcomeEn}
                    onChange={(e) => setWelcomeEn(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Welcome Message (Gujarati)
                  </label>
                  <input
                    type="text"
                    value={welcomeGu}
                    onChange={(e) => setWelcomeGu(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Welcome Message (Hindi)
                  </label>
                  <input
                    type="text"
                    value={welcomeHi}
                    onChange={(e) => setWelcomeHi(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "security" && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Anti-Fake Order Security Mode
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Choose how first-time table orders are verified. Every check is
                  enforced strictly on the server.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    value: "strict_otp" as const,
                    title: "Mode 1: Strict (Staff OTP)",
                    desc: "First order shows a 4-digit OTP on Cashier/Waiter dashboard. Staff gives code at table.",
                  },
                  {
                    value: "smart_risk" as const,
                    title: "Mode 2: Smart (GPS + WiFi)",
                    desc: "Server risk score using GPS radius, WiFi IP, table occupied & device history. Uncertain orders go to Needs Check.",
                  },
                  {
                    value: "simple_manual" as const,
                    title: "Mode 3: Simple (Manual)",
                    desc: "Every order requires Cashier Accept click. No OTP and no GPS prompt.",
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSecurityMode(opt.value)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      securityMode === opt.value
                        ? "border-orange-500 bg-orange-50 ring-2 ring-orange-200"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900">{opt.title}</p>
                    <p className="mt-1 text-xs text-slate-600">{opt.desc}</p>
                  </button>
                ))}
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={(e) => setAutoApprove(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-orange-600"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Auto-approve later orders after session is verified
                  </p>
                  <p className="text-xs text-slate-600">
                    Helpful during rush hour: once a table session is verified,
                    follow-up orders go straight to Kitchen without waiting for
                    Cashier click.
                  </p>
                </div>
              </label>

              <div className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Restaurant GPS Location &amp; Radius (for Mode 2 Smart)
                    </p>
                    <p className="text-xs text-slate-500">
                      Note: Indoor GPS has natural drift; Smart mode uses staff
                      check fallback instead of wrongly rejecting real guests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={locating}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <MapPin className="h-4 w-4" />
                    {locating ? "Locating..." : "Use My Current Location"}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Latitude
                  </label>
                  <input
                    type="text"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="21.170240"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Longitude
                  </label>
                  <input
                    type="text"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="72.831062"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    GPS Radius (meters)
                  </label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {[50, 100, 200, 500].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setGpsRadius(r)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          gpsRadius === r
                            ? "bg-orange-600 text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {r}m
                      </button>
                    ))}
                    <input
                      type="number"
                      min={20}
                      max={5000}
                      value={gpsRadius}
                      onChange={(e) => setGpsRadius(Number(e.target.value))}
                      className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Auto-Expire Session After (hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={sessionHours}
                    onChange={(e) => setSessionHours(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Restaurant WiFi Public IPs (optional, comma-separated)
                  </label>
                  <input
                    type="text"
                    value={wifiIpsText}
                    onChange={(e) => setWifiIpsText(e.target.value)}
                    placeholder="e.g., 49.36.120.15, 103.25.10.22"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "billing" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                Tax, GST, Currency &amp; Feature Switches
              </h2>

              <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <input
                  type="checkbox"
                  checked={gstEnabled}
                  onChange={(e) => setGstEnabled(e.target.checked)}
                  className="h-4 w-4 accent-orange-600"
                />
                <span className="text-sm font-semibold text-slate-900">
                  Enable GST / Tax on Bills
                </span>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    GSTIN (optional)
                  </label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="24AAAAA0000A1Z5"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Tax Percent (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Service Charge (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={serviceCharge}
                    onChange={(e) => setServiceCharge(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Default Menu Language
                  </label>
                  <select
                    value={defaultLanguage}
                    onChange={(e) =>
                      setDefaultLanguage(e.target.value as SupportedLocale)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  >
                    <option value="en">English</option>
                    <option value="gu">Gujarati</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Currency Code
                  </label>
                  <input
                    type="text"
                    value={currencyCode}
                    onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Currency Symbol
                  </label>
                  <input
                    type="text"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={splitCgstSgst}
                    onChange={(e) => setSplitCgstSgst(e.target.checked)}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Split Tax into CGST + SGST on Receipt
                </label>
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={waiterCallOn}
                    onChange={(e) => setWaiterCallOn(e.target.checked)}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Allow Customer &ldquo;Call Waiter&rdquo; Button
                </label>
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={orderNotesOn}
                    onChange={(e) => setOrderNotesOn(e.target.checked)}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Allow Special Cooking Notes
                </label>
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={counterUpiOn}
                    onChange={(e) => setCounterUpiOn(e.target.checked)}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Allow Counter UPI / Card Manual Record
                </label>
              </div>
            </div>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          {/* Add Staff Form */}
          <form
            onSubmit={handleAddStaff}
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-orange-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Add Staff Member (Cashier / Waiter / Kitchen)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Every username is permanently reserved once used — even if changed
              or deleted later.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="e.g., Rahul Parmar"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Role *
                </label>
                <select
                  value={staffRole}
                  onChange={(e) =>
                    setStaffRole(
                      e.target.value as "cashier" | "waiter" | "kitchen"
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="cashier">Cashier / Billing Counter</option>
                  <option value="waiter">Waiter / Floor Staff</option>
                  <option value="kitchen">Kitchen Staff (Chef)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Login Username * (unique forever)
                </label>
                <input
                  type="text"
                  required
                  value={staffUsername}
                  onChange={(e) =>
                    setStaffUsername(
                      e.target.value.toLowerCase().replace(/\s+/g, "")
                    )
                  }
                  placeholder="e.g., rahul or meer.waiter"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Password * (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Strong password"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={addingStaff}
              className="mt-4 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {addingStaff ? "Creating Staff..." : "Create Staff Account"}
            </button>
          </form>

          {/* Staff List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Restaurant Team ({staff.length})
            </h3>
            <div className="mt-3 divide-y divide-slate-100">
              {staff.map((m) => (
                <div key={m.id} className="py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">{m.fullName}</p>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-700">
                          {m.roleCode}
                        </span>
                        {!m.isActive && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                            Disabled
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-xs text-slate-500">
                        {m.username ? `@${m.username}` : ""}
                        {m.username && m.email ? " • " : ""}
                        {m.email}
                      </p>
                    </div>

                    {m.userId !== currentUserId && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            editingMemberId === m.id
                              ? cancelEditStaff()
                              : startEditStaff(m)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStaffActive(m)}
                          className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                            m.isActive
                              ? "border border-amber-200 bg-amber-50 text-amber-800"
                              : "border border-emerald-200 bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {m.isActive ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => handleDeleteStaff(m)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {deletingId === m.id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingMemberId === m.id && (
                    <form
                      onSubmit={(e) => handleSaveStaffEdit(e, m.id)}
                      className="mt-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
                    >
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Role *
                        </label>
                        <select
                          value={editRole}
                          onChange={(e) =>
                            setEditRole(
                              e.target.value as "cashier" | "waiter" | "kitchen"
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="cashier">Cashier / Billing Counter</option>
                          <option value="waiter">Waiter / Floor Staff</option>
                          <option value="kitchen">Kitchen Staff (Chef)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Username (old username stays locked forever)
                        </label>
                        <input
                          type="text"
                          required
                          value={editUsername}
                          onChange={(e) =>
                            setEditUsername(
                              e.target.value.toLowerCase().replace(/\s+/g, "")
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          New Password (leave blank to keep current)
                        </label>
                        <input
                          type="password"
                          minLength={8}
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder="Min 8 chars (optional)"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2 flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {savingEdit ? "Saving..." : "Save Changes"}
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditStaff}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
