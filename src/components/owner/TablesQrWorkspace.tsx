/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Globe,
  ImagePlus,
  Layers,
  Lock,
  Palette,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  buildTableQrUrl,
  downloadAllTablesQrPdf,
  downloadSingleTableQrPng,
  generateBrandedQrDataUrl,
} from "@/lib/qr/pdfGenerator";
import {
  QR_TEMPLATES,
  type QrCenterMode,
  type QrDesignConfig,
} from "@/types/qrDesign";
import { COMMON_TABLE_ZONES, type RestaurantTableItem } from "@/types/tables";

interface TablesQrWorkspaceProps {
  restaurantName: string;
  restaurantSlug: string;
  primaryColor: string;
  tables: RestaurantTableItem[];
  initialQrDesign: QrDesignConfig;
}

export function TablesQrWorkspace({
  restaurantName,
  restaurantSlug,
  primaryColor,
  tables,
  initialQrDesign,
}: TablesQrWorkspaceProps) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [qrBaseUrl, setQrBaseUrl] = useState("");
  const [showDomainInput, setShowDomainInput] = useState(false);

  // Custom QR Design & Template state (applies automatically to Table 1, 2, 3... & future tables)
  const [qrDesign, setQrDesign] = useState<QrDesignConfig>(initialQrDesign);
  const [savingDesign, setSavingDesign] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Generated QR preview map: tableId -> dataURL
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add Table Form
  const [addMode, setAddMode] = useState<"bulk" | "single">("bulk");
  const [bulkPrefix, setBulkPrefix] = useState("");
  const [bulkFrom, setBulkFrom] = useState("1");
  const [bulkTo, setBulkTo] = useState("10");
  const [bulkZone, setBulkZone] = useState("Main Hall");
  const [bulkCapacity, setBulkCapacity] = useState("4");

  const [singleNumber, setSingleNumber] = useState("");
  const [singleDisplayName, setSingleDisplayName] = useState("");
  const [singleZone, setSingleZone] = useState("Main Hall");
  const [singleCapacity, setSingleCapacity] = useState("4");
  const [creating, setCreating] = useState(false);

  const [zoneFilter, setZoneFilter] = useState("all");
  const [pdfLayout, setPdfLayout] = useState<"4_per_page" | "6_per_page">("4_per_page");
  const [exportingPdf, setExportingPdf] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNumber, setEditNumber] = useState("");
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editZone, setEditZone] = useState("");
  const [editCapacity, setEditCapacity] = useState("4");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setQrBaseUrl(window.location.origin);
    }
  }, []);

  // Re-render branded QR previews live whenever tables, design, or domain changes
  useEffect(() => {
    if (!qrBaseUrl || tables.length === 0) return;
    let cancelled = false;

    async function renderAllQrs() {
      const entries = await Promise.all(
        tables.map(async (t) => {
          const url = buildTableQrUrl(qrBaseUrl, restaurantSlug, t.qr_token);
          const dataUrl = await generateBrandedQrDataUrl({
            url,
            design: qrDesign,
            restaurantName,
            primaryColor,
            width: 300,
          });
          return [t.id, dataUrl] as const;
        })
      );
      if (!cancelled) {
        setQrPreviews(Object.fromEntries(entries));
      }
    }

    renderAllQrs();
    return () => {
      cancelled = true;
    };
  }, [tables, qrBaseUrl, restaurantSlug, qrDesign, restaurantName, primaryColor]);

  const zones = useMemo(() => {
    const set = new Set<string>();
    for (const t of tables) {
      if (t.zone) set.add(t.zone);
    }
    return Array.from(set);
  }, [tables]);

  const filteredTables = useMemo(() => {
    if (zoneFilter === "all") return tables;
    return tables.filter((t) => t.zone === zoneFilter);
  }, [tables, zoneFilter]);

  const activeTablesCount = tables.filter((t) => t.is_active).length;
  const activeFilteredTables = filteredTables.filter((t) => t.is_active);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: "err", text: "Logo must be smaller than 2 MB." });
      return;
    }

    setUploadingLogo(true);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/owner/tables/qr-design", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Logo upload failed." });
      } else {
        setQrDesign((prev) => ({
          ...prev,
          centerMode: "logo",
          logoUrl: data.url,
        }));
        setNotice({
          type: "ok",
          text: 'Logo uploaded into QR center! Tap "Save QR Design" to lock it for all tables.',
        });
      }
    } catch {
      setNotice({ type: "err", text: "Network error while uploading logo." });
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  }

  async function handleSaveQrDesign() {
    setSavingDesign(true);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/tables/qr-design", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(qrDesign),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not save QR design." });
      } else {
        setNotice({
          type: "ok",
          text: "Custom QR design saved! All current & future tables will automatically use this exact style.",
        });
        router.refresh();
      }
    } finally {
      setSavingDesign(false);
    }
  }

  async function handleBulkCreate(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setCreating(true);
    try {
      const res = await fetch("/api/owner/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "bulk",
          prefix: bulkPrefix,
          fromNumber: Number(bulkFrom),
          toNumber: Number(bulkTo),
          zone: bulkZone,
          capacity: Number(bulkCapacity) || 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not create tables." });
      } else {
        setNotice({
          type: "ok",
          text: `${data.createdCount} tables created with your custom branded QR design!${
            data.skippedCount > 0 ? ` (${data.skippedCount} already existed)` : ""
          }`,
        });
        router.refresh();
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleSingleCreate(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setCreating(true);
    try {
      const res = await fetch("/api/owner/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "single",
          tableNumber: singleNumber,
          displayName: singleDisplayName || null,
          zone: singleZone,
          capacity: Number(singleCapacity) || 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not add table." });
      } else {
        setNotice({
          type: "ok",
          text: `Table "${singleNumber}" created with your custom branded QR design!`,
        });
        setSingleNumber("");
        setSingleDisplayName("");
        router.refresh();
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(table: RestaurantTableItem) {
    setBusyId(table.id);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: table.id,
          action: "toggle_active",
          isActive: !table.is_active,
        }),
      });
      if (res.ok) router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRegenerateQr(table: RestaurantTableItem) {
    const ok = window.confirm(
      `Regenerate QR Code for Table ${table.table_number}?\n\nThe OLD printed QR code will stop working immediately.`
    );
    if (!ok) return;

    setBusyId(table.id);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: table.id, action: "regenerate_qr" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not regenerate QR." });
      } else {
        setNotice({
          type: "ok",
          text: `Table ${table.table_number} QR regenerated (v${data.qrVersion}). Old QR permanently revoked!`,
        });
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(table: RestaurantTableItem) {
    setEditingId(table.id);
    setEditNumber(table.table_number);
    setEditDisplayName(table.display_name || "");
    setEditZone(table.zone || "Main Hall");
    setEditCapacity(String(table.capacity || 4));
  }

  async function handleSaveEdit(e: React.FormEvent, tableId: string) {
    e.preventDefault();
    setBusyId(tableId);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: tableId,
          action: "update",
          tableNumber: editNumber,
          displayName: editDisplayName || null,
          zone: editZone,
          capacity: Number(editCapacity) || 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Update failed." });
      } else {
        setNotice({ type: "ok", text: `Table ${editNumber} updated!` });
        setEditingId(null);
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteTable(table: RestaurantTableItem) {
    if (!window.confirm(`Delete Table ${table.table_number}?`)) return;
    setBusyId(table.id);
    try {
      const res = await fetch("/api/owner/tables", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: table.id }),
      });
      if (res.ok) {
        setNotice({ type: "ok", text: `Table ${table.table_number} deleted.` });
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownloadAllPdf() {
    if (activeFilteredTables.length === 0 || !qrBaseUrl) return;
    setExportingPdf(true);
    setNotice(null);
    try {
      await downloadAllTablesQrPdf({
        restaurantName,
        restaurantSlug,
        primaryColor,
        design: qrDesign,
        tables: activeFilteredTables,
        baseUrl: qrBaseUrl,
        layout: pdfLayout,
      });
      setNotice({
        type: "ok",
        text: `Printable A4 PDF downloaded with ${activeFilteredTables.length} custom branded table QR cards!`,
      });
    } catch {
      setNotice({ type: "err", text: "Failed to generate PDF sheet." });
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleCopyLink(table: RestaurantTableItem) {
    if (!qrBaseUrl) return;
    const url = buildTableQrUrl(qrBaseUrl, restaurantSlug, table.qr_token);
    await navigator.clipboard.writeText(url);
    setCopiedId(table.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {/* Top Stats & PDF Download Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm">
          <div>
            <span className="text-slate-500">Total Tables: </span>
            <strong className="text-slate-900">{tables.length}</strong>
          </div>
          <div>
            <span className="text-slate-500">Active QRs: </span>
            <strong className="text-emerald-700">{activeTablesCount}</strong>
          </div>
          <div>
            <span className="text-slate-500">Disabled: </span>
            <strong className="text-red-600">{tables.length - activeTablesCount}</strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pdfLayout}
            onChange={(e) =>
              setPdfLayout(e.target.value as "4_per_page" | "6_per_page")
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="4_per_page">A4 PDF: 4 Large Standees / Page</option>
            <option value="6_per_page">A4 PDF: 6 Compact Stickers / Page</option>
          </select>

          <button
            type="button"
            disabled={exportingPdf || activeFilteredTables.length === 0 || !qrBaseUrl}
            onClick={handleDownloadAllPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            {exportingPdf
              ? "Building PDF..."
              : `Download Printable PDF (${activeFilteredTables.length})`}
          </button>
        </div>
      </div>

      {/* Dynamic Menu Guarantee + Domain Bar */}
      <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-blue-600" />
            <span>
              <strong>Dynamic Live QRs:</strong> Add/remove dishes or edit prices
              anytime — your printed QR codes update automatically (never need to
              reprint!). Domain:{" "}
              <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px]">
                {qrBaseUrl || "Detecting..."}
              </code>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowDomainInput((v) => !v)}
            className="font-semibold text-blue-700 hover:underline"
          >
            {showDomainInput ? "Hide" : "Change Domain"}
          </button>
        </div>
        {showDomainInput && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={qrBaseUrl}
              onChange={(e) => setQrBaseUrl(e.target.value)}
              placeholder="https://orders.yourrestaurant.com"
              className="w-full max-w-md rounded-lg border border-blue-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") setQrBaseUrl(window.location.origin);
              }}
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 ring-1 ring-blue-300"
            >
              Reset to Current URL
            </button>
          </div>
        )}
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

      {/* CUSTOM BRANDED QR STUDIO & TEMPLATES */}
      <section className="space-y-4 rounded-2xl border-2 border-orange-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-orange-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Custom QR Card Templates &amp; Center Branding
              </h2>
              <p className="text-xs text-slate-500">
                Customize once — applies automatically to Table 1, Table 2, Table 3
                &amp; every future table you add.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingDesign}
            onClick={handleSaveQrDesign}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingDesign ? "Saving Design..." : "Save QR Design"}
          </button>
        </div>

        {/* 1. Template Picker */}
        <div>
          <p className="text-xs font-bold text-slate-700">1. Choose QR Card Template</p>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {QR_TEMPLATES.map((tpl) => {
              const active = qrDesign.template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    setQrDesign((prev) => ({ ...prev, template: tpl.id }))
                  }
                  className={`rounded-xl border-2 p-3 text-left transition ${
                    active
                      ? "border-orange-600 bg-orange-50/50 ring-2 ring-orange-100"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className={`h-8 w-full rounded-lg border p-1.5 ${tpl.previewBg}`}>
                    <div className={`h-2.5 w-1/2 rounded ${tpl.previewAccent}`} />
                  </div>
                  <p className="mt-2 text-xs font-bold text-slate-900">{tpl.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{tpl.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. QR Center Content: Cafe Name OR Cafe Logo OR Plain */}
        <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-slate-700">
              2. Inside QR Center (Cafe Name or Logo)
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  { id: "name", label: "Cafe Name" },
                  { id: "logo", label: "Cafe Logo" },
                  { id: "none", label: "Plain QR" },
                ] as Array<{ id: QrCenterMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setQrDesign((prev) => ({ ...prev, centerMode: m.id }))
                  }
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    qrDesign.centerMode === m.id
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {qrDesign.centerMode === "name" && (
              <div className="mt-3">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Center Text (defaults to &ldquo;{restaurantName}&rdquo;)
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={qrDesign.centerText}
                  onChange={(e) =>
                    setQrDesign((prev) => ({ ...prev, centerText: e.target.value }))
                  }
                  placeholder={restaurantName}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            )}

            {qrDesign.centerMode === "logo" && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {qrDesign.logoUrl && (
                  <img
                    src={qrDesign.logoUrl}
                    alt="QR Center Logo"
                    className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-cover"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800">
                  <ImagePlus className="h-4 w-4" />
                  {uploadingLogo
                    ? "Uploading..."
                    : qrDesign.logoUrl
                      ? "Change Cafe Logo"
                      : "Upload Cafe Logo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingLogo}
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Fixed Agency Branding Notice */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                <Lock className="h-3 w-3" />
                Fixed Platform Footer
              </div>
              <p className="mt-2 text-sm font-extrabold text-slate-900">
                Powered by Misti Agency
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Automatically printed at the bottom of every table QR card, single
                PNG download, and printable A4 PDF sheet across all restaurants.
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" />
              High-Scan-Safety QR (Level H) — works on all phone cameras
            </div>
          </div>
        </div>
      </section>

      {/* ADD TABLES PANEL */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-orange-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Add Restaurant Tables
              </h2>
              <p className="text-xs text-slate-500">
                Add Table 2, Table 3, or bulk 1 to 10 — your saved QR template applies
                automatically.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setAddMode("bulk")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                addMode === "bulk"
                  ? "bg-orange-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Quick Bulk Add (1 to 10)
            </button>
            <button
              type="button"
              onClick={() => setAddMode("single")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                addMode === "single"
                  ? "bg-orange-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Add Single Table
            </button>
          </div>
        </div>

        {addMode === "bulk" ? (
          <form onSubmit={handleBulkCreate} className="mt-4 grid gap-3 sm:grid-cols-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Prefix (Optional)
              </label>
              <input
                type="text"
                value={bulkPrefix}
                onChange={(e) => setBulkPrefix(e.target.value)}
                placeholder="e.g., T- or blank"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                From No. *
              </label>
              <input
                type="number"
                required
                min={1}
                max={500}
                value={bulkFrom}
                onChange={(e) => setBulkFrom(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                To No. *
              </label>
              <input
                type="number"
                required
                min={1}
                max={500}
                value={bulkTo}
                onChange={(e) => setBulkTo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Zone / Floor Area
              </label>
              <input
                type="text"
                list="common-zones-list"
                value={bulkZone}
                onChange={(e) => setBulkZone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Seats
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={bulkCapacity}
                onChange={(e) => setBulkCapacity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-slate-500">
                Preview:{" "}
                <strong>
                  Table {bulkPrefix}
                  {bulkFrom}
                </strong>{" "}
                to{" "}
                <strong>
                  Table {bulkPrefix}
                  {bulkTo}
                </strong>{" "}
                ({bulkZone})
              </p>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {creating ? "Generating QRs..." : "Create Tables & QRs"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSingleCreate} className="mt-4 grid gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Table Number / Name *
              </label>
              <input
                type="text"
                required
                value={singleNumber}
                onChange={(e) => setSingleNumber(e.target.value)}
                placeholder="e.g., 2, VIP-1, Rooftop-A"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Label (Optional)
              </label>
              <input
                type="text"
                value={singleDisplayName}
                onChange={(e) => setSingleDisplayName(e.target.value)}
                placeholder="e.g., Window Corner"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Zone / Section
              </label>
              <input
                type="text"
                list="common-zones-list"
                value={singleZone}
                onChange={(e) => setSingleZone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Seats
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={singleCapacity}
                onChange={(e) => setSingleCapacity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-4 flex justify-end pt-1">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {creating ? "Creating..." : "Add Table & Generate QR"}
              </button>
            </div>
          </form>
        )}

        <datalist id="common-zones-list">
          {COMMON_TABLE_ZONES.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      </section>

      {/* ZONE FILTER */}
      {zones.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
            <Layers className="h-3.5 w-3.5" />
            Zone:
          </span>
          <button
            type="button"
            onClick={() => setZoneFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              zoneFilter === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            All ({tables.length})
          </button>
          {zones.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoneFilter(z)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                zoneFilter === z
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {z} ({tables.filter((t) => t.zone === z).length})
            </button>
          ))}
        </div>
      )}

      {/* TABLES & BRANDED QR CARDS */}
      {tables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <QrCode className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            No tables added yet
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Create your tables above — your custom QR design applies automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTables.map((table) => {
            const qrUrl = qrBaseUrl
              ? buildTableQrUrl(qrBaseUrl, restaurantSlug, table.qr_token)
              : "";
            const isEditing = editingId === table.id;
            const isDarkTpl = qrDesign.template === "dark_gold";
            const isWarmTpl = qrDesign.template === "warm_cafe";

            return (
              <div
                key={table.id}
                className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-2xs transition ${
                  table.is_active
                    ? "border-slate-200"
                    : "border-red-200 bg-red-50/35"
                }`}
              >
                {/* Live Template Preview Frame */}
                <div
                  className={`p-4 ${
                    isDarkTpl
                      ? "bg-slate-900 text-white"
                      : isWarmTpl
                        ? "bg-amber-50 text-amber-950"
                        : "bg-white text-slate-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-extrabold">
                          Table {table.table_number}
                        </h3>
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            isDarkTpl
                              ? "bg-slate-800 text-amber-400"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          v{table.qr_version}
                        </span>
                      </div>
                      <p
                        className={`text-xs ${
                          isDarkTpl ? "text-slate-300" : "text-slate-500"
                        }`}
                      >
                        {table.display_name ? `${table.display_name} • ` : ""}
                        {table.zone} &bull;{" "}
                        <Users className="inline h-3 w-3" /> {table.capacity}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={table.is_active}
                      disabled={busyId === table.id}
                      onClick={() => handleToggleActive(table)}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          table.is_active ? "bg-emerald-500" : "bg-red-400"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            table.is_active ? "translate-x-4.5" : "translate-x-1"
                          }`}
                        />
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          table.is_active
                            ? isDarkTpl
                              ? "text-emerald-400"
                              : "text-emerald-700"
                            : "text-red-500"
                        }`}
                      >
                        {table.is_active ? "Active" : "OFF"}
                      </span>
                    </button>
                  </div>

                  {/* Branded QR Code Preview */}
                  <div className="my-4 flex flex-col items-center">
                    <div
                      className={`rounded-2xl border p-2.5 bg-white ${
                        table.is_active
                          ? isDarkTpl
                            ? "border-amber-500/70"
                            : "border-slate-200"
                          : "border-red-300 opacity-50 grayscale"
                      }`}
                    >
                      {qrPreviews[table.id] ? (
                        <img
                          src={qrPreviews[table.id]}
                          alt={`QR Code for Table ${table.table_number}`}
                          className="h-44 w-44"
                        />
                      ) : (
                        <div className="flex h-44 w-44 items-center justify-center text-xs text-slate-400">
                          Generating QR...
                        </div>
                      )}
                    </div>

                    <p
                      className={`mt-2 text-[11px] font-bold tracking-wide ${
                        isDarkTpl
                          ? "text-amber-400"
                          : isWarmTpl
                            ? "text-amber-900"
                            : "text-slate-600"
                      }`}
                    >
                      Powered by Misti Agency
                    </p>
                  </div>
                </div>

                {/* Controls Section */}
                <div className="space-y-3 border-t border-slate-100 bg-white p-4">
                  {qrUrl && (
                    <div className="flex items-center justify-center gap-2">
                      <a
                        href={`/r/${restaurantSlug}/t/${table.qr_token}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open Customer Menu
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyLink(table)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        {copiedId === table.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy Link
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {isEditing && (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, table.id)}
                      className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          value={editNumber}
                          onChange={(e) => setEditNumber(e.target.value)}
                          placeholder="Table No."
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={editCapacity}
                          onChange={(e) => setEditCapacity(e.target.value)}
                          placeholder="Seats"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={editDisplayName}
                          onChange={(e) => setEditDisplayName(e.target.value)}
                          placeholder="Label (optional)"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          list="common-zones-list"
                          value={editZone}
                          onChange={(e) => setEditZone(e.target.value)}
                          placeholder="Zone"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="submit"
                          disabled={busyId === table.id}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Save className="h-3 w-3" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <X className="h-3 w-3" />
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!qrBaseUrl}
                      onClick={() =>
                        downloadSingleTableQrPng({
                          restaurantName,
                          restaurantSlug,
                          primaryColor,
                          design: qrDesign,
                          table,
                          baseUrl: qrBaseUrl,
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PNG
                    </button>

                    <button
                      type="button"
                      disabled={busyId === table.id}
                      onClick={() => handleRegenerateQr(table)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Regenerate QR
                    </button>

                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(table))}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={busyId === table.id}
                      onClick={() => handleDeleteTable(table)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
