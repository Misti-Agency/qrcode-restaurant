"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  KeyRound,
  MapPin,
  Plus,
  Save,
  UserCheck,
} from "lucide-react";
import { COUNTRY_LOCALE_PRESETS } from "@/lib/billing/countryPresets";

interface BranchRow {
  id: string;
  branch_code: string | null;
  branch_name: string;
  address: string | null;
  city: string | null;
  state_province: string | null;
  country_code: string;
  contact_phone: string | null;
  manager_name: string | null;
  timezone: string;
  opening_hours: string | null;
  is_primary: boolean;
  status: string;
}

interface DocumentRow {
  id: string;
  document_type: string;
  document_label: string | null;
  document_number: string | null;
  expiry_date: string | null;
  verification_status: string;
  uploaded_at: string;
  notes: string | null;
}

interface Props {
  restaurant: {
    id: string;
    restaurant_code: string | null;
    name: string;
    legal_business_name: string | null;
    slug: string;
    business_type: string | null;
    category_description: string | null;
    website_url: string | null;
    registration_number: string | null;
    establishment_year: number | null;
    status: string;
    closure_reason: string | null;
    country_code: string;
    state_province: string | null;
    city: string | null;
    postal_code: string | null;
    address: string | null;
    phone: string | null;
    created_at: string;
  };
  owner: {
    full_name: string;
    designation: string | null;
    email: string | null;
    mobile_number: string | null;
    whatsapp_number: string | null;
    country_calling_code: string | null;
    preferred_contact_method: string | null;
    preferred_language: string | null;
    email_verified: boolean;
    phone_verified: boolean;
  } | null;
  ownerUsername: string | null;
  branches: BranchRow[];
  documents: DocumentRow[];
  metrics: {
    totalOrders: number;
    totalStaff: number;
    totalTables: number;
  };
}

export function EnterpriseRestaurantManager({
  restaurant,
  owner,
  ownerUsername,
  branches: initialBranches,
  documents: initialDocs,
  metrics,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<
    "business" | "owner" | "branches" | "account" | "documents"
  >("business");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  // Business + Location + Owner controlled state
  const [name, setName] = useState(restaurant.name);
  const [legalBusinessName, setLegalBusinessName] = useState(
    restaurant.legal_business_name || restaurant.name
  );
  const [businessType, setBusinessType] = useState(
    restaurant.business_type || "restaurant"
  );
  const [categoryDescription, setCategoryDescription] = useState(
    restaurant.category_description || ""
  );
  const [websiteUrl, setWebsiteUrl] = useState(restaurant.website_url || "");
  const [registrationNumber, setRegistrationNumber] = useState(
    restaurant.registration_number || ""
  );
  const [establishmentYear, setEstablishmentYear] = useState(
    restaurant.establishment_year ? String(restaurant.establishment_year) : ""
  );
  const [status, setStatus] = useState(restaurant.status);
  const [closureReason, setClosureReason] = useState(
    restaurant.closure_reason || ""
  );
  const [countryCode, setCountryCode] = useState(restaurant.country_code || "IN");
  const [stateProvince, setStateProvince] = useState(
    restaurant.state_province || ""
  );
  const [city, setCity] = useState(restaurant.city || "");
  const [postalCode, setPostalCode] = useState(restaurant.postal_code || "");
  const [address, setAddress] = useState(restaurant.address || "");
  const [phone, setPhone] = useState(restaurant.phone || "");

  const [ownerFullName, setOwnerFullName] = useState(owner?.full_name || "");
  const [ownerDesignation, setOwnerDesignation] = useState(
    owner?.designation || "Owner"
  );
  const [ownerEmail, setOwnerEmail] = useState(owner?.email || "");
  const [ownerMobile, setOwnerMobile] = useState(owner?.mobile_number || "");
  const [ownerWhatsapp, setOwnerWhatsapp] = useState(owner?.whatsapp_number || "");
  const [countryCallingCode, setCountryCallingCode] = useState(
    owner?.country_calling_code || "+91"
  );
  const [preferredContactMethod, setPreferredContactMethod] = useState(
    owner?.preferred_contact_method || "whatsapp"
  );
  const [preferredLanguage, setPreferredLanguage] = useState(
    owner?.preferred_language || "en"
  );
  const [emailVerified, setEmailVerified] = useState(Boolean(owner?.email_verified));
  const [phoneVerified, setPhoneVerified] = useState(Boolean(owner?.phone_verified));

  // Branches state
  const [branches, setBranches] = useState<BranchRow[]>(initialBranches);
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchCity, setNewBranchCity] = useState(city);
  const [newBranchManager, setNewBranchManager] = useState("");
  const [newBranchPhone, setNewBranchPhone] = useState("");

  // Documents state
  const [docs, setDocs] = useState<DocumentRow[]>(initialDocs);
  const [docType, setDocType] = useState("gst_certificate");
  const [docNumber, setDocNumber] = useState("");
  const [docExpiry, setDocExpiry] = useState("");
  const [docNotes, setDocNotes] = useState("");

  // Secure Password Reset Link
  const [setupLink, setSetupLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  async function saveBusinessAndOwner(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/restaurants/${restaurant.id}/details`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            legalBusinessName,
            businessType,
            categoryDescription,
            websiteUrl,
            registrationNumber,
            establishmentYear: establishmentYear
              ? Number(establishmentYear)
              : null,
            status,
            closureReason,
            countryCode,
            stateProvince,
            city,
            postalCode,
            address,
            phone,
            ownerFullName: ownerFullName || undefined,
            ownerDesignation,
            ownerEmail,
            ownerMobile,
            ownerWhatsapp,
            countryCallingCode,
            preferredContactMethod,
            preferredLanguage,
            emailVerified,
            phoneVerified,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to save changes." });
      } else {
        setNotice({ type: "ok", text: "Restaurant & Owner profile updated!" });
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function addBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!newBranchName.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/restaurants/${restaurant.id}/branches`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branchName: newBranchName,
            city: newBranchCity,
            countryCode,
            managerName: newBranchManager,
            contactPhone: newBranchPhone,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not add branch." });
      } else {
        setBranches((prev) => [...prev, data.branch]);
        setNewBranchName("");
        setNewBranchManager("");
        setNewBranchPhone("");
        setNotice({
          type: "ok",
          text: `Branch ${data.branch.branch_code} created!`,
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function setBranchStatus(branchId: string, nextStatus: string) {
    const res = await fetch(`/api/admin/restaurants/${restaurant.id}/branches`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId, status: nextStatus }),
    });
    if (res.ok) {
      setBranches((prev) =>
        prev.map((b) => (b.id === branchId ? { ...b, status: nextStatus } : b))
      );
    }
  }

  async function addDocument(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/restaurants/${restaurant.id}/documents`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentType: docType,
            documentNumber: docNumber,
            expiryDate: docExpiry || null,
            notes: docNotes,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not add document." });
      } else {
        setDocs((prev) => [data.document, ...prev]);
        setDocNumber("");
        setDocExpiry("");
        setDocNotes("");
        setNotice({ type: "ok", text: "Document record added for verification." });
      }
    } finally {
      setSaving(false);
    }
  }

  async function verifyDocument(docId: string, verificationStatus: string) {
    const res = await fetch(`/api/admin/restaurants/${restaurant.id}/documents`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: docId, verificationStatus }),
    });
    if (res.ok) {
      setDocs((prev) =>
        prev.map((d) =>
          d.id === docId ? { ...d, verification_status: verificationStatus } : d
        )
      );
    }
  }

  async function generateSetupLink() {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/restaurants/${restaurant.id}/reset-link`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not generate link." });
      } else {
        setSetupLink(data.setupLink);
        setNotice({
          type: "ok",
          text: "One-time secure password setup link generated! Share safely with the owner.",
        });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/admin/restaurants"
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to All Restaurants
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-extrabold text-cyan-300">
              {restaurant.restaurant_code || "MST-REST"}
            </span>
            <h1 className="text-2xl font-black text-slate-900">
              {restaurant.name}
            </h1>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-emerald-800">
              {status.replace(/_/g, " ")}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            /r/{restaurant.slug} &bull; {branches.length} Branches &bull;{" "}
            {metrics.totalTables} Tables &bull; {metrics.totalStaff} Staff &bull;{" "}
            {metrics.totalOrders} Orders
          </p>
        </div>

        <Link
          href="/admin/locales"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          Currency &amp; Gateway Keys &rarr;
        </Link>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice.text}
        </div>
      )}

      {/* 5 ENTERPRISE MODULE TABS */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "business", label: "A. Business & Location", icon: Building2 },
            { id: "owner", label: "B. Owner Information", icon: UserCheck },
            { id: "branches", label: `C. Branches (${branches.length})`, icon: MapPin },
            { id: "account", label: "D. Login & Security", icon: KeyRound },
            { id: "documents", label: `E. Documents (${docs.length})`, icon: FileCheck2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                tab === t.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB A: BUSINESS & LOCATION */}
      {tab === "business" && (
        <form
          onSubmit={saveBusinessAndOwner}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Restaurant Name *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Legal Business Name
              </label>
              <input
                value={legalBusinessName}
                onChange={(e) => setLegalBusinessName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Business Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              >
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="pending_approval">Pending Approval</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Business Type
              </label>
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="restaurant">Restaurant</option>
                <option value="cafe">Cafe</option>
                <option value="fast_food">Fast Food</option>
                <option value="bakery">Bakery</option>
                <option value="fine_dining">Fine Dining</option>
                <option value="cloud_kitchen">Cloud Kitchen</option>
                <option value="bar_lounge">Bar / Lounge</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Business Registration No.
              </label>
              <input
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Establishment Year
              </label>
              <input
                type="number"
                value={establishmentYear}
                onChange={(e) => setEstablishmentYear(e.target.value)}
                placeholder="e.g. 2024"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Country
              </label>
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {COUNTRY_LOCALE_PRESETS.map((p) => (
                  <option key={p.countryCode} value={p.countryCode}>
                    {p.countryName} ({p.countryCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                State / Province
              </label>
              <input
                value={stateProvince}
                onChange={(e) => setStateProvince(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                City &amp; Postal Code
              </label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="ZIP / PIN"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700">
                Full Street Address
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Website URL
              </label>
              <input
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700">
                Category Description
              </label>
              <input
                value={categoryDescription}
                onChange={(e) => setCategoryDescription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {status === "closed" && (
              <div className="sm:col-span-3">
                <label className="block text-xs font-bold text-red-700">
                  Closure Reason
                </label>
                <input
                  value={closureReason}
                  onChange={(e) => setClosureReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-red-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Business Information"}
            </button>
          </div>
        </form>
      )}

      {/* TAB B: OWNER DETAILS */}
      {tab === "owner" && (
        <form
          onSubmit={saveBusinessAndOwner}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Owner Full Name
              </label>
              <input
                value={ownerFullName}
                onChange={(e) => setOwnerFullName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Designation
              </label>
              <input
                value={ownerDesignation}
                onChange={(e) => setOwnerDesignation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Owner Email
              </label>
              <input
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Calling Code &amp; Mobile
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  value={countryCallingCode}
                  onChange={(e) => setCountryCallingCode(e.target.value)}
                  className="w-20 rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
                <input
                  value={ownerMobile}
                  onChange={(e) => setOwnerMobile(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                WhatsApp Number
              </label>
              <input
                value={ownerWhatsapp}
                onChange={(e) => setOwnerWhatsapp(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Preferred Contact &amp; Language
              </label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <select
                  value={preferredContactMethod}
                  onChange={(e) => setPreferredContactMethod(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="phone">Phone</option>
                </select>
                <input
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={emailVerified}
                onChange={(e) => setEmailVerified(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              Email Verified
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={phoneVerified}
                onChange={(e) => setPhoneVerified(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              Phone / WhatsApp Verified
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white"
            >
              <Save className="h-4 w-4" />
              Save Owner Details
            </button>
          </div>
        </form>
      )}

      {/* TAB C: MULTI-BRANCH MANAGER */}
      {tab === "branches" && (
        <div className="space-y-4">
          <form
            onSubmit={addBranch}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
          >
            <input
              value={newBranchName}
              onChange={(e) => setNewBranchName(e.target.value)}
              placeholder="New Branch Name *"
              required
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={newBranchCity}
              onChange={(e) => setNewBranchCity(e.target.value)}
              placeholder="City"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={newBranchManager}
              onChange={(e) => setNewBranchManager(e.target.value)}
              placeholder="Branch Manager"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={newBranchPhone}
              onChange={(e) => setNewBranchPhone(e.target.value)}
              placeholder="Contact Phone"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Branch
            </button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2">
            {branches.map((b) => (
              <div
                key={b.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-extrabold text-cyan-300">
                      {b.branch_code || "MST-BR"}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900">
                      {b.branch_name}
                    </span>
                    {b.is_primary && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-blue-800">
                        PRIMARY
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {b.city || b.address || "No address"} &bull; Manager:{" "}
                    {b.manager_name || "-"}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {b.timezone} &bull; {b.opening_hours || "Standard hours"}
                  </p>
                </div>

                <select
                  value={b.status}
                  onChange={(e) => setBranchStatus(b.id, e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-bold"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB D: LOGIN ACCOUNT & SECURE PASSWORD SETUP LINK */}
      {tab === "account" && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold text-slate-500">
                Permanent Restaurant ID
              </p>
              <p className="mt-1 font-mono text-sm font-black text-slate-900">
                {restaurant.restaurant_code}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold text-slate-500">
                Owner Login ID (Permanent)
              </p>
              <p className="mt-1 font-mono text-sm font-black text-slate-900">
                {ownerUsername || "-"}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold text-slate-500">
                Password Policy
              </p>
              <p className="mt-1 text-xs font-bold text-emerald-700">
                Zero Plaintext Storage (Hashed in Auth Vault)
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
            <h3 className="text-sm font-extrabold text-slate-900">
              Generate One-Time Secure Password Setup / Reset Link
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Super Admins never view or store plaintext passwords. Generate a
              secure one-time link for the owner to set their permanent password.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={generateSetupLink}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Generate Secure Setup Link
            </button>

            {setupLink && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-300 bg-white p-2.5">
                <code className="flex-1 truncate font-mono text-[11px] text-slate-800">
                  {setupLink}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(setupLink);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedLink ? "Copied" : "Copy Link"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB E: REGISTRATION DOCUMENTS */}
      {tab === "documents" && (
        <div className="space-y-4">
          <form
            onSubmit={addDocument}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
          >
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="business_registration">Business Registration</option>
              <option value="gst_certificate">GST Certificate</option>
              <option value="vat_certificate">VAT Certificate</option>
              <option value="tax_registration">Tax Registration</option>
              <option value="business_license">Business / FSSAI License</option>
              <option value="owner_verification">Owner Verification</option>
              <option value="other">Other Document</option>
            </select>
            <input
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              placeholder="Document / Reg Number"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <input
              type="date"
              value={docExpiry}
              onChange={(e) => setDocExpiry(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={docNotes}
              onChange={(e) => setDocNotes(e.target.value)}
              placeholder="Notes"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Record
            </button>
          </form>

          <div className="space-y-2">
            {docs.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                No compliance or registration documents recorded yet.
              </div>
            ) : (
              docs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs"
                >
                  <div>
                    <p className="font-extrabold uppercase text-slate-900">
                      {doc.document_type.replace(/_/g, " ")}{" "}
                      {doc.document_number && (
                        <span className="ml-2 font-mono text-blue-700">
                          {doc.document_number}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Uploaded: {new Date(doc.uploaded_at).toLocaleDateString()}
                      {doc.expiry_date ? ` • Expires: ${doc.expiry_date}` : ""}
                      {doc.notes ? ` • ${doc.notes}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        doc.verification_status === "verified"
                          ? "bg-emerald-100 text-emerald-800"
                          : doc.verification_status === "rejected"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {doc.verification_status}
                    </span>
                    <button
                      type="button"
                      onClick={() => verifyDocument(doc.id, "verified")}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => verifyDocument(doc.id, "rejected")}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
