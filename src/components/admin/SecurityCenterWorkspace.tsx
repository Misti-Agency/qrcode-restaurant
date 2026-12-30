"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

export function SecurityCenterWorkspace() {
  const [policy, setPolicy] = useState({
    rateLimitPerMinute: 120,
    require2faForAdmins: true,
    requireExtraAuthForSensitiveExports: true,
    sessionTimeoutHours: 12,
    maxFailedLogins: 5,
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [encStatus, setEncStatus] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [authEvents, setAuthEvents] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [secEvents, setSecEvents] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const res = await fetch("/api/admin/security", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    if (d.policy) setPolicy(d.policy);
    setEncStatus(d.encryptionStatus || null);
    setAuthEvents(d.authAuditEvents || []);
    setSecEvents(d.securityEvents || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function savePolicy(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_policy", ...policy }),
    });
    if (res.ok) setNotice("Global Security Policy saved & audited!");
  }

  async function resolveEvent(eventId: string) {
    await fetch("/api/admin/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resolve_event", eventId }),
    });
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Lock className="h-6 w-6 text-blue-600" />
          Global Security Center
        </h1>
        <p className="text-xs text-slate-500">
          Zero-trust tenant isolation, AES-256-GCM credential vault, 2FA policy,
          rate limits &amp; login monitoring.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {notice}
        </div>
      )}

      {encStatus && (
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            { k: "Gateway Secret Vault", v: encStatus.gatewaySecretVault },
            { k: "Audit Log Protection", v: "Append-Only Trigger" },
            { k: "Tenant Isolation", v: "Server Guards + RLS" },
            {
              k: "Custom Vault Key Env",
              v: encStatus.customSecretConfigured
                ? "Configured"
                : "Set GATEWAY_ENCRYPTION_SECRET in prod",
            },
          ].map((c) => (
            <div
              key={c.k}
              className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs"
            >
              <p className="flex items-center gap-1 font-bold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                {c.k}
              </p>
              <p className="mt-1 font-extrabold text-slate-900">{c.v}</p>
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={savePolicy}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <h2 className="text-sm font-extrabold text-slate-900">
          Authentication, Rate Limit &amp; Session Governance
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              API Rate Limit (req / min)
            </label>
            <input
              type="number"
              value={policy.rateLimitPerMinute}
              onChange={(e) =>
                setPolicy((p) => ({
                  ...p,
                  rateLimitPerMinute: Number(e.target.value) || 60,
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Session Timeout (hours)
            </label>
            <input
              type="number"
              value={policy.sessionTimeoutHours}
              onChange={(e) =>
                setPolicy((p) => ({
                  ...p,
                  sessionTimeoutHours: Number(e.target.value) || 12,
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Max Failed Logins Before Lockout
            </label>
            <input
              type="number"
              value={policy.maxFailedLogins}
              onChange={(e) =>
                setPolicy((p) => ({
                  ...p,
                  maxFailedLogins: Number(e.target.value) || 5,
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-xs font-bold text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={policy.require2faForAdmins}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, require2faForAdmins: e.target.checked }))
              }
              className="h-4 w-4 accent-blue-600"
            />
            Enforce 2FA Policy for Admin Staff
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={policy.requireExtraAuthForSensitiveExports}
              onChange={(e) =>
                setPolicy((p) => ({
                  ...p,
                  requireExtraAuthForSensitiveExports: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-blue-600"
            />
            Require Extra Authorization for Sensitive Data Exports
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white"
          >
            <Save className="h-3.5 w-3.5" />
            Save Security Policy
          </button>
        </div>
      </form>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <h3 className="text-sm font-extrabold text-slate-900">
            Recent Authentication &amp; Login Monitor ({authEvents.length})
          </h3>
          <div className="mt-3 divide-y divide-slate-100">
            {authEvents.map((ev) => (
              <div key={ev.id} className="flex justify-between py-2">
                <div>
                  <p className="font-mono font-bold text-slate-900">{ev.action}</p>
                  <p className="text-[11px] text-slate-500">
                    Role: {ev.actor_role} &bull; IP: {ev.ip_address || "-"}
                  </p>
                </div>
                <span className="text-slate-400">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            Security &amp; Suspicious Activity Alerts ({secEvents.length})
          </h3>
          {secEvents.length === 0 ? (
            <p className="mt-3 text-slate-500">
              No unresolved security alerts detected.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {secEvents.map((e) => (
                <div key={e.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold text-slate-900">
                      {e.event_type || "Security Event"} ({e.severity})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(e.created_at).toLocaleString()}
                    </p>
                  </div>
                  {e.resolved ? (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      RESOLVED
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => resolveEvent(e.id)}
                      className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
