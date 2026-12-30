"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Images,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { ParsedExcelDishRow } from "@/lib/menu/excelParser";

interface BulkMenuImportPanelProps {
  currencySymbol: string;
  existingDishCount: number;
  onClose: () => void;
}

type SyncAction = "new" | "update" | "unchanged" | "error";

interface PreviewRow extends ParsedExcelDishRow {
  syncAction: SyncAction;
  existingDishId: string | null;
}

interface PreviewResponse {
  sheetName: string;
  totalRows: number;
  newCount: number;
  updateCount: number;
  unchangedCount: number;
  errorCount: number;
  rows: PreviewRow[];
}

interface ImportedDishHint {
  id: string;
  nameEn: string;
  photoFileName: string | null;
}

export function BulkMenuImportPanel({
  currencySymbol,
  existingDishCount,
  onClose,
}: BulkMenuImportPanelProps) {
  const router = useRouter();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [excludedRows, setExcludedRows] = useState<number[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Step 3: Bulk Photo Auto-Match state
  const [importedHints, setImportedHints] = useState<ImportedDishHint[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photoSummary, setPhotoSummary] = useState<{
    matched: Array<{ fileName: string; dishName: string }>;
    unmatched: Array<{ fileName: string; reason: string }>;
  } | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setExcludedRows([]);
    setNotice(null);
    setPreview(null);
    setLoadingPreview(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "preview");

      const res = await fetch("/api/owner/menu/bulk-import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not read Excel file." });
      } else {
        setPreview({
          sheetName: data.sheetName,
          totalRows: data.totalRows,
          newCount: data.newCount,
          updateCount: data.updateCount,
          unchangedCount: data.unchangedCount,
          errorCount: data.errorCount,
          rows: data.rows,
        });
      }
    } catch {
      setNotice({ type: "err", text: "Network error while reading Excel file." });
    } finally {
      setLoadingPreview(false);
      e.target.value = "";
    }
  }

  function removePreviewRow(rowNumber: number) {
    setExcludedRows((prev) => [...prev, rowNumber]);
  }

  const visibleRows = preview
    ? preview.rows.filter((r) => !excludedRows.includes(r.rowNumber))
    : [];
  const visibleNewCount = visibleRows.filter((r) => r.syncAction === "new").length;
  const visibleUpdateCount = visibleRows.filter((r) => r.syncAction === "update").length;
  const visibleUnchangedCount = visibleRows.filter(
    (r) => r.syncAction === "unchanged"
  ).length;
  const visibleErrorCount = visibleRows.filter((r) => r.syncAction === "error").length;
  const actionableCount = visibleNewCount + visibleUpdateCount;

  async function handleCommitSync() {
    if (!selectedFile || actionableCount === 0) return;
    setCommitting(true);
    setNotice(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("mode", "commit");
      formData.append("excludedRowNumbers", JSON.stringify(excludedRows));

      const res = await fetch("/api/owner/menu/bulk-import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Menu sync failed." });
      } else {
        setImportedHints(data.createdDishes || []);
        setPreview(null);
        setSelectedFile(null);
        const parts: string[] = [];
        if (data.insertedCount > 0) parts.push(`${data.insertedCount} new dishes added`);
        if (data.updatedCount > 0) parts.push(`${data.updatedCount} existing dishes updated`);
        if (data.unchangedCount > 0) {
          parts.push(`${data.unchangedCount} unchanged kept safe`);
        }
        setNotice({
          type: "ok",
          text: `Menu synced: ${parts.join(", ")}. You can upload dish photos in Step 3 below or anytime from dish cards!`,
        });
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Network error during menu sync." });
    } finally {
      setCommitting(false);
    }
  }

  async function handleBulkPhotosUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setUploadingPhotos(true);
    setNotice(null);
    setPhotoSummary(null);

    try {
      const formData = new FormData();
      for (let i = 0; i < fileList.length; i++) {
        formData.append("files", fileList[i]);
      }
      if (importedHints.length > 0) {
        formData.append("photoHints", JSON.stringify(importedHints));
      }

      const res = await fetch("/api/owner/menu/bulk-photos", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Bulk photo upload failed." });
      } else {
        setPhotoSummary({
          matched: data.matched || [],
          unmatched: data.unmatched || [],
        });
        setNotice({
          type: "ok",
          text: `${data.matchedCount} photos matched & attached automatically!${
            data.unmatchedCount > 0 ? ` (${data.unmatchedCount} unmatched)` : ""
          }`,
        });
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Network error while uploading photos." });
    } finally {
      setUploadingPhotos(false);
      e.target.value = "";
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border-2 border-emerald-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Smart Excel Menu Sync (Worldwide Catalog Included)
            </h2>
            <p className="text-xs text-slate-500">
              Includes 160+ worldwide dishes inside the Excel for easy copy-paste.
              Add new items at the bottom anytime and re-upload — zero duplicates!
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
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

      {/* 3-Step Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* STEP 1: DOWNLOAD SMART EXCEL */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
              Step 1
            </span>
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              {existingDishCount > 0
                ? `Download My Menu Excel (${existingDishCount} Saved)`
                : "Download Ready-Made Excel"}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {existingDishCount > 0 ? (
                <>
                  Comes pre-filled with your <strong>{existingDishCount} saved dishes</strong>{" "}
                  + a <strong>Worldwide_Dishes_Catalog</strong> tab (160+ dishes to
                  copy-paste at the bottom).
                </>
              ) : (
                <>
                  Includes 4 sample dishes + a{" "}
                  <strong>Worldwide_Dishes_Catalog</strong> tab (160+ dishes sorted
                  by Category to copy-paste easily).
                </>
              )}
            </p>
          </div>
          <div className="mt-4 space-y-2">
            <a
              href="/api/owner/menu/bulk-template"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              {existingDishCount > 0
                ? "Download My Menu Excel (.xlsx)"
                : "Download Excel Template (.xlsx)"}
            </a>
            {existingDishCount > 0 && (
              <a
                href="/api/owner/menu/bulk-template?mode=sample"
                className="block text-center text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
              >
                Or download blank sample template
              </a>
            )}
          </div>
        </div>

        {/* STEP 2: UPLOAD & SMART SYNC */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <span className="rounded-full bg-orange-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
              Step 2
            </span>
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              Upload Excel &amp; Smart Sync
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Only <strong>new</strong> or <strong>edited</strong> dishes are
              synced — existing dishes never duplicate and uploaded photos stay
              safe!
            </p>
          </div>
          <label className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800">
            <Upload className="h-4 w-4" />
            {loadingPreview ? "Checking Excel..." : "Select Excel File (.xlsx)"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              disabled={loadingPreview || committing}
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>
        </div>

        {/* STEP 3: BULK PHOTO AUTO-MATCH */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
              Step 3 (Optional)
            </span>
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              Bulk Upload Photos (Auto-Match)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Select multiple dish photos at once! Matches automatically by Excel{" "}
              <strong>Photo File Name</strong> OR by <strong>Dish Name</strong>{" "}
              (e.g. <code>manchow-soup.jpg</code>).
            </p>
          </div>
          <label className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-100">
            <Images className="h-4 w-4" />
            {uploadingPhotos ? "Matching & Uploading..." : "Select Multiple Photos"}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingPhotos}
              onChange={handleBulkPhotosUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* PREVIEW TABLE BEFORE SYNCING */}
      {preview && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Smart Sync Preview ({visibleRows.length} rows from &ldquo;{preview.sheetName}&rdquo;)
              </h3>
              <p className="mt-0.5 flex flex-wrap gap-2 text-xs">
                <span className="font-semibold text-emerald-700">
                  {visibleNewCount} New
                </span>
                <span className="text-slate-300">&bull;</span>
                <span className="font-semibold text-blue-700">
                  {visibleUpdateCount} Update
                </span>
                <span className="text-slate-300">&bull;</span>
                <span className="font-medium text-slate-500">
                  {visibleUnchangedCount} Already Saved (skipped)
                </span>
                {visibleErrorCount > 0 && (
                  <>
                    <span className="text-slate-300">&bull;</span>
                    <span className="font-semibold text-red-600">
                      {visibleErrorCount} Errors
                    </span>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              disabled={committing || actionableCount === 0}
              onClick={handleCommitSync}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${committing ? "animate-spin" : ""}`} />
              {committing
                ? "Syncing Menu..."
                : actionableCount === 0
                  ? "Menu Already Up to Date"
                  : `Sync Menu (${visibleNewCount} New, ${visibleUpdateCount} Update)`}
            </button>
          </div>

          <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Sync Action</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Dish Name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Quantity &amp; Price</th>
                  <th className="px-3 py-2">Tags</th>
                  <th className="px-2 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleRows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={
                      row.syncAction === "error"
                        ? "bg-red-50/70"
                        : row.syncAction === "unchanged"
                          ? "bg-slate-50/60 opacity-75"
                          : ""
                    }
                  >
                    <td className="px-3 py-2 font-mono text-slate-500">
                      #{row.rowNumber}
                    </td>
                    <td className="px-3 py-2">
                      {row.syncAction === "error" && (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {row.errors.join(" ")}
                        </span>
                      )}
                      {row.syncAction === "new" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          New Dish
                        </span>
                      )}
                      {row.syncAction === "update" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                          <RefreshCw className="h-3 w-3" />
                          Will Update
                        </span>
                      )}
                      {row.syncAction === "unchanged" && (
                        <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          Already Saved
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-800">
                      {row.category || "-"}
                    </td>
                    <td className="px-3 py-2 font-bold text-slate-900">
                      {row.dishName || "-"}
                    </td>
                    <td className="px-3 py-2 uppercase text-slate-600">
                      {row.dietaryType.replace("_", "-")}
                    </td>
                    <td className="px-3 py-2 font-semibold text-orange-700">
                      {row.variants
                        .map((v) => `${v.name}: ${currencySymbol}${v.price}`)
                        .join(" | ") || "-"}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {row.tasteTags.join(", ") || "-"}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        title="Remove row from sync"
                        onClick={() => removePreviewRow(row.rowNumber)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BULK PHOTO UPLOAD RESULTS */}
      {photoSummary && (
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-emerald-800">
              Matched Photos ({photoSummary.matched.length})
            </p>
            {photoSummary.matched.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">None matched.</p>
            ) : (
              <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                {photoSummary.matched.map((m) => (
                  <li key={m.fileName}>
                    ✓ <strong>{m.dishName}</strong> &larr;{" "}
                    <span className="font-mono text-[11px]">{m.fileName}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="text-xs font-bold text-amber-800">
              Unmatched Photos ({photoSummary.unmatched.length})
            </p>
            {photoSummary.unmatched.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">All photos matched!</p>
            ) : (
              <ul className="mt-1.5 space-y-1 text-xs text-red-700">
                {photoSummary.unmatched.map((u) => (
                  <li key={u.fileName}>
                    ✕ <span className="font-mono">{u.fileName}</span> — {u.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
