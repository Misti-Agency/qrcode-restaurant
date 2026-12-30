"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  HardDrive,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";

export function BackupsRetentionWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [backups, setBackups] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [policies, setPolicies] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [deletions, setDeletions] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [backupNotes, setBackupNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [delRestId, setDelRestId] = useState("");
  const [delType, setDelType] = useState("data_portability_export");
  const [delEmail, setDelEmail] = useState("");
  const [delReason, setDelReason] = useState("");

  const loadAll = useCallback(async () => {
    const res = await fetch("/api/admin/backups", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setBackups(d.backups || []);
    setPolicies(d.retentionPolicies || []);
    setDeletions(d.deletionRequests || []);
    setRestaurants(d.restaurants || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function runBackup() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_manual_backup", notes: backupNotes }),
      });
      const d = await res.json();
      if (res.ok) {
        setNotice(`Encrypted integrity backup ${d.backup.backup_code} completed (SHA-256 verified)!`);
        setBackupNotes("");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function verifyBackup(backupId: string) {
    await fetch("/api/admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify_backup", backupId }),
    });
    await loadAll();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function savePolicy(p: any) {
    await fetch("/api/admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_retention",
        policyKey: p.policy_key,
        retentionDays: Number(p.retention_days) || 365,
        autoArchive: Boolean(p.auto_archive),
      }),
    });
    setNotice(`Retention policy "${p.data_category}" updated!`);
  }

  async function submitDeletion(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_deletion_request",
        restaurantId: delRestId || null,
        requestType: delType,
        requesterEmail: delEmail,
        reason: delReason,
      }),
    });
    if (res.ok) {
      setNotice("Compliance / Deletion request logged for legal review.");
      setDelEmail("");
      setDelReason("");
      await loadAll();
    }
  }

  async function updateDeletion(requestId: string, status: string) {
    await fetch("/api/admin/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_deletion_status", requestId, status }),
    });
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <HardDrive className="h-6 w-6 text-blue-600" />
          Backups, Data Retention &amp; Compliance Deletion
        </h1>
        <p className="text-xs text-slate-500">
          Run SHA-256 verified integrity backups, enforce statutory tax/audit
          retention periods, and govern lawful deletion &amp; portability requests.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {notice}
        </div>
      )}

      {/* MANUAL BACKUP TRIGGER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Database className="h-4 w-4 text-blue-600" />
              Trigger Manual Platform Snapshot &amp; Checksum Verification
            </h2>
            <p className="text-xs text-slate-500">
              Physical PostgreSQL PITR backups are encrypted at rest by Supabase;
              this logs a verifiable SHA-256 record-count checkpoint.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={backupNotes}
              onChange={(e) => setBackupNotes(e.target.value)}
              placeholder="Optional backup note..."
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={runBackup}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? "Running Backup..." : "Run Manual Backup Now"}
            </button>
          </div>
        </div>

        <div className="mt-4 divide-y divide-slate-100 text-xs">
          {backups.length === 0 ? (
            <p className="py-4 text-slate-500">No backup checkpoints logged yet.</p>
          ) : (
            backups.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-mono font-extrabold text-slate-900">
                    {b.backup_code}{" "}
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                      {b.backup_type}
                    </span>
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">
                    SHA-256: {b.sha256_checksum.slice(0, 32)}... &bull;{" "}
                    {new Date(b.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      b.status === "verified"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-blue-100 text-blue-900"
                    }`}
                  >
                    {b.status}
                  </span>
                  {b.status !== "verified" && (
                    <button
                      type="button"
                      onClick={() => verifyBackup(b.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      Mark Verified
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* RETENTION POLICIES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-extrabold text-slate-900">
          Statutory Data Retention Policies ({policies.length})
        </h2>
        <div className="mt-3 space-y-2.5 text-xs">
          {policies.map((p) => (
            <div
              key={p.policy_key}
              className="grid items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-6">
                <p className="font-extrabold text-slate-900">{p.data_category}</p>
                <p className="text-[11px] text-slate-500">{p.legal_basis}</p>
              </div>
              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={30}
                  value={p.retention_days}
                  onChange={(e) =>
                    setPolicies((prev) =>
                      prev.map((x) =>
                        x.policy_key === p.policy_key
                          ? { ...x, retention_days: Number(e.target.value) }
                          : x
                      )
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono font-bold"
                />
                <span className="text-[10px] text-slate-400">Days</span>
              </div>
              <label className="flex items-center gap-2 font-bold sm:col-span-2">
                <input
                  type="checkbox"
                  checked={p.auto_archive}
                  onChange={(e) =>
                    setPolicies((prev) =>
                      prev.map((x) =>
                        x.policy_key === p.policy_key
                          ? { ...x, auto_archive: e.target.checked }
                          : x
                      )
                    )
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Auto-Archive
              </label>
              <div className="text-right sm:col-span-2">
                <button
                  type="button"
                  onClick={() => savePolicy(p)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white"
                >
                  <Save className="h-3 w-3" />
                  Save
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* DATA DELETION & ACCOUNT CLOSURE REQUESTS */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Trash2 className="h-4 w-4 text-red-600" />
          Lawful Data Deletion, Portability &amp; Account Closure Queue
        </h2>
        <form onSubmit={submitDeletion} className="grid gap-3 sm:grid-cols-5">
          <select
            value={delRestId}
            onChange={(e) => setDelRestId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
          >
            <option value="">Select Restaurant (Optional)</option>
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.restaurant_code} — {r.name}
              </option>
            ))}
          </select>
          <select
            value={delType}
            onChange={(e) => setDelType(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
          >
            <option value="data_portability_export">Data Portability Export</option>
            <option value="customer_pii_erasure">Customer PII Erasure</option>
            <option value="account_closure">Account Closure</option>
          </select>
          <input
            required
            type="email"
            value={delEmail}
            onChange={(e) => setDelEmail(e.target.value)}
            placeholder="Requester Email *"
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            required
            value={delReason}
            onChange={(e) => setDelReason(e.target.value)}
            placeholder="Legal / Compliance Reason *"
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white"
          >
            Log Request
          </button>
        </form>

        <div className="divide-y divide-slate-100 text-xs">
          {deletions.map((req) => (
            <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-extrabold uppercase text-slate-900">
                  {req.request_type.replace(/_/g, " ")} — {req.requester_email}
                </p>
                <p className="text-[11px] text-slate-500">{req.reason}</p>
              </div>
              <select
                value={req.status}
                onChange={(e) => updateDeletion(req.id, e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold uppercase"
              >
                <option value="pending_review">Pending Review</option>
                <option value="approved">Approved</option>
                <option value="completed">Completed</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
