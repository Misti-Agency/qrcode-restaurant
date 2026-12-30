"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Save,
  Shield,
  UserPlus,
} from "lucide-react";

const PERM_KEYS = [
  { key: "can_view", label: "View" },
  { key: "can_create", label: "Create" },
  { key: "can_edit", label: "Edit" },
  { key: "can_approve", label: "Approve" },
  { key: "can_suspend", label: "Suspend" },
  { key: "can_export", label: "Export" },
  { key: "can_export_sensitive", label: "Sensitive Auth" },
  { key: "can_delete", label: "Delete" },
] as const;

export function AdminUsersRolesWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [roles, setRoles] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [perms, setPerms] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [users, setUsers] = useState<any[]>([]);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [setupLink, setSetupLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [roleCode, setRoleCode] = useState("support_admin");
  const [regionScope, setRegionScope] = useState("GLOBAL");

  const loadAll = useCallback(async () => {
    const res = await fetch("/api/admin/users-roles", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setRoles(d.roles || []);
    setPerms(d.permissions || []);
    setUsers(d.adminUsers || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function createAdmin(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSetupLink(null);
    const res = await fetch("/api/admin/users-roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_admin",
        fullName,
        email,
        roleCode,
        regionScope,
        twoFactorEnforced: true,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: d.error || "Could not create admin user." });
    } else {
      setNotice({
        type: "ok",
        text: `Admin account created for ${fullName} (${roleCode})! Share the one-time setup link below.`,
      });
      setSetupLink(d.setupLink || null);
      setFullName("");
      setEmail("");
      await loadAll();
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function saveRolePerms(p: any) {
    const res = await fetch("/api/admin/users-roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_permissions",
        roleCode: p.role_code,
        can_view: Boolean(p.can_view),
        can_create: Boolean(p.can_create),
        can_edit: Boolean(p.can_edit),
        can_approve: Boolean(p.can_approve),
        can_suspend: Boolean(p.can_suspend),
        can_export: Boolean(p.can_export),
        can_export_sensitive: Boolean(p.can_export_sensitive),
        can_delete: Boolean(p.can_delete),
      }),
    });
    const d = await res.json();
    setNotice({
      type: res.ok ? "ok" : "err",
      text: res.ok
        ? `Permissions updated for ${p.role_code}!`
        : d.error || "Update failed.",
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Shield className="h-6 w-6 text-blue-600" />
          Admin Staff &amp; 8-Role RBAC Permissions
        </h1>
        <p className="text-xs text-slate-500">
          Granular Role-Based Access Control across 8 Misti Agency roles with
          explicit Sensitive Export authorization.
        </p>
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

      {setupLink && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 p-3.5 text-xs">
          <KeyRound className="h-4 w-4 text-blue-700" />
          <code className="flex-1 truncate rounded bg-white px-2.5 py-1.5 font-mono text-[11px]">
            {setupLink}
          </code>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(setupLink);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 font-extrabold text-white"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy Setup Link"}
          </button>
        </div>
      )}

      {/* CREATE ADMIN USER */}
      <form
        onSubmit={createAdmin}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
      >
        <input
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Admin Full Name *"
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Admin Email *"
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
        <select
          value={roleCode}
          onChange={(e) => setRoleCode(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
        >
          {roles.map((r) => (
            <option key={r.role_code} value={r.role_code}>
              {r.role_name}
            </option>
          ))}
        </select>
        <input
          value={regionScope}
          onChange={(e) => setRegionScope(e.target.value.toUpperCase())}
          placeholder="Region (GLOBAL / IN / US)"
          className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Add Admin Staff
        </button>
      </form>

      {/* ACTIVE ADMIN USERS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-extrabold text-slate-900">
          Registered Admin Users ({users.length})
        </h2>
        <div className="mt-3 divide-y divide-slate-100 text-xs">
          {users.map((u) => {
            const p = Array.isArray(u.profiles) ? u.profiles[0] : u.profiles;
            return (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="font-extrabold text-slate-900">
                    {p?.full_name || "Admin"}{" "}
                    <span className="font-mono text-[11px] font-normal text-slate-500">
                      ({p?.email})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Region Scope: <strong>{u.region_scope}</strong> &bull; 2FA
                    Policy: {u.two_factor_enforced ? "Enforced" : "Optional"}
                  </p>
                </div>
                <span className="rounded-full bg-slate-900 px-3 py-1 font-mono text-[10px] font-extrabold uppercase text-cyan-300">
                  {u.role_code.replace(/_/g, " ")}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* GRANULAR 8-ROLE PERMISSION MATRIX */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-extrabold text-slate-900">
            Granular Role Permission Matrix (8 Enterprise Roles)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Role</th>
                {PERM_KEYS.map((pk) => (
                  <th key={pk.key} className="px-2.5 py-3 text-center">
                    {pk.label}
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {perms.map((p) => {
                const roleObj = roles.find((r) => r.role_code === p.role_code);
                const isRoot = p.role_code === "super_admin";
                return (
                  <tr key={p.role_code} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-extrabold text-slate-900">
                        {roleObj?.role_name || p.role_code}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {roleObj?.description}
                      </p>
                    </td>
                    {PERM_KEYS.map((pk) => (
                      <td key={pk.key} className="px-2.5 py-3 text-center">
                        <input
                          type="checkbox"
                          disabled={isRoot}
                          checked={Boolean(p[pk.key])}
                          onChange={(e) =>
                            setPerms((prev) =>
                              prev.map((row) =>
                                row.role_code === p.role_code
                                  ? { ...row, [pk.key]: e.target.checked }
                                  : row
                              )
                            )
                          }
                          className="h-4 w-4 accent-blue-600 disabled:opacity-60"
                        />
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right">
                      {!isRoot ? (
                        <button
                          type="button"
                          onClick={() => saveRolePerms(p)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white"
                        >
                          <Save className="h-3 w-3" />
                          Save
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-400">
                          LOCKED
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
