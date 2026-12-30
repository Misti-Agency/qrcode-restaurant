"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  LifeBuoy,
  Lock,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
} from "lucide-react";

export function SupportCrmWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [tickets, setTickets] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [restaurants, setRestaurants] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [accessLogs, setAccessLogs] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Create ticket form
  const [newRestId, setNewRestId] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newCategory, setNewCategory] = useState("technical");
  const [newPriority, setNewPriority] = useState("medium");
  const [newDesc, setNewDesc] = useState("");

  // Reply form
  const [replyText, setReplyText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);

  // Controlled Read-Only Support Access modal state
  const [inspectReason, setInspectReason] = useState("");

  const loadTickets = useCallback(async () => {
    const res = await fetch("/api/admin/support/tickets", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setTickets(d.tickets || []);
    setRestaurants(d.restaurants || []);
    setAccessLogs(d.accessLogs || []);
    if (!newRestId && d.restaurants?.[0]?.id) setNewRestId(d.restaurants[0].id);
    if (!selectedId && d.tickets?.[0]?.id) setSelectedId(d.tickets[0].id);
  }, [newRestId, selectedId]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  async function createTicket(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/support/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantId: newRestId,
        subject: newSubject,
        category: newCategory,
        priority: newPriority,
        description: newDesc,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Could not create ticket." });
    } else {
      setNotice({ type: "ok", text: `Ticket ${data.ticket.ticket_code} created!` });
      setNewSubject("");
      setNewDesc("");
      setSelectedId(data.ticket.id);
      await loadTickets();
    }
  }

  async function updateTicket(ticketId: string, patch: Record<string, unknown>) {
    const res = await fetch("/api/admin/support/tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId, ...patch }),
    });
    if (res.ok) await loadTickets();
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    const res = await fetch("/api/admin/support/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: selectedId,
        message: replyText,
        isInternal: isInternalNote,
      }),
    });
    if (res.ok) {
      setReplyText("");
      await loadTickets();
    }
  }

  async function launchReadOnlyInspect(restaurantId: string, ticketId?: string) {
    if (inspectReason.trim().length < 5) {
      setNotice({
        type: "err",
        text: "Enter an explicit support reason (min 5 chars) to open Logged Read-Only Support View.",
      });
      return;
    }
    const res = await fetch("/api/admin/support/inspect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantId,
        ticketId: ticketId || null,
        reason: inspectReason.trim(),
      }),
    });
    const data = await res.json();
    if (res.ok && data.inspectUrl) {
      window.location.href = data.inspectUrl;
    } else {
      setNotice({ type: "err", text: data.error || "Could not launch inspection." });
    }
  }

  const activeTicket = tickets.find((t) => t.id === selectedId) || null;
  const activeRest = activeTicket
    ? Array.isArray(activeTicket.restaurants)
      ? activeTicket.restaurants[0]
      : activeTicket.restaurants
    : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
          <ShieldCheck className="h-3 w-3" />
          Zero Silent Impersonation &bull; Audited Read-Only Support
        </span>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-black text-slate-900">
          <LifeBuoy className="h-6 w-6 text-blue-600" />
          Support Tickets &amp; Restaurant CRM Desk
        </h1>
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

      {/* NEW TICKET BAR */}
      <form
        onSubmit={createTicket}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
      >
        <select
          value={newRestId}
          onChange={(e) => setNewRestId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
        >
          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.restaurant_code} — {r.name}
            </option>
          ))}
        </select>
        <input
          required
          value={newSubject}
          onChange={(e) => setNewSubject(e.target.value)}
          placeholder="Ticket Subject *"
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
        />
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
        >
          <option value="technical">Technical</option>
          <option value="billing">Billing / Subscription</option>
          <option value="gateway">Payment Gateway</option>
          <option value="qr_menu">QR Menu</option>
          <option value="account">Account</option>
          <option value="compliance">Compliance</option>
          <option value="general">General</option>
        </select>
        <select
          value={newPriority}
          onChange={(e) => setNewPriority(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
        >
          <option value="low">Low (48h SLA)</option>
          <option value="medium">Medium (24h SLA)</option>
          <option value="high">High (6h SLA)</option>
          <option value="urgent">Urgent (2h SLA)</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Open Ticket
        </button>
        <input
          required
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          placeholder="Describe restaurant issue or request..."
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-6"
        />
      </form>

      {/* TICKET LIST + DETAIL CONVERSATION */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {tickets.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              No support tickets yet.
            </div>
          ) : (
            tickets.map((t) => {
              const r = Array.isArray(t.restaurants)
                ? t.restaurants[0]
                : t.restaurants;
              const slaBreached =
                t.sla_due_at &&
                !["resolved", "closed"].includes(t.status) &&
                new Date(t.sla_due_at).getTime() < Date.now();
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full rounded-2xl border-2 p-3.5 text-left text-xs transition ${
                    selectedId === t.id
                      ? "border-blue-600 bg-blue-50/50"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-blue-700">
                      {t.ticket_code}
                    </span>
                    <div className="flex items-center gap-1">
                      {t.is_escalated && (
                        <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          ESCALATED
                        </span>
                      )}
                      {slaBreached && (
                        <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                          SLA BREACH
                        </span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-700">
                        {t.status}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-sm font-extrabold text-slate-900">
                    {t.subject}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {r?.name} &bull; {t.category} &bull; Priority:{" "}
                    <strong className="uppercase">{t.priority}</strong>
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="space-y-4 lg:col-span-7">
          {activeTicket ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="font-mono text-xs font-extrabold text-blue-700">
                    {activeTicket.ticket_code} &bull; {activeRest?.name}
                  </p>
                  <h2 className="text-base font-black text-slate-900">
                    {activeTicket.subject}
                  </h2>
                  {activeTicket.sla_due_at && (
                    <p className="text-[11px] text-slate-500">
                      SLA Due: {new Date(activeTicket.sla_due_at).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeTicket.status}
                    onChange={(e) =>
                      updateTicket(activeTicket.id, { status: e.target.value })
                    }
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold uppercase"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="waiting_customer">Waiting Customer</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      updateTicket(activeTicket.id, {
                        isEscalated: !activeTicket.is_escalated,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                      activeTicket.is_escalated
                        ? "bg-red-600 text-white"
                        : "border border-red-200 bg-red-50 text-red-700"
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {activeTicket.is_escalated ? "Escalated" : "Escalate"}
                  </button>
                </div>
              </div>

              {/* CONTROLLED LOGGED READ-ONLY SUPPORT ACCESS */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
                <Eye className="h-4 w-4 shrink-0 text-amber-800" />
                <input
                  value={inspectReason}
                  onChange={(e) => setInspectReason(e.target.value)}
                  placeholder="Enter support reason to open Logged Read-Only View..."
                  className="min-w-[200px] flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    launchReadOnlyInspect(activeTicket.restaurant_id, activeTicket.id)
                  }
                  className="rounded-lg bg-slate-900 px-3 py-1.5 font-extrabold text-white"
                >
                  Open Read-Only Support View
                </button>
              </div>

              {/* CONVERSATION THREAD */}
              <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-xl bg-slate-50 p-3 text-xs">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {(activeTicket.support_messages || []).map((m: any) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 ${
                      m.is_internal
                        ? "border border-amber-300 bg-amber-50"
                        : m.sender_role === "owner"
                          ? "border border-slate-200 bg-white"
                          : "border border-blue-200 bg-blue-50/70"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-slate-500">
                      <span className="flex items-center gap-1">
                        {m.is_internal && <Lock className="h-3 w-3 text-amber-700" />}
                        {m.sender_name} ({m.sender_role})
                        {m.is_internal ? " • INTERNAL NOTE ONLY" : ""}
                      </span>
                      <span>{new Date(m.created_at).toLocaleString()}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-slate-800">
                      {m.message}
                    </p>
                  </div>
                ))}
              </div>

              {/* REPLY FORM */}
              <form onSubmit={sendReply} className="space-y-2">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    isInternalNote
                      ? "Write an internal support note (hidden from restaurant owner)..."
                      : "Write reply to restaurant owner..."
                  }
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs"
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-bold text-amber-900">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="h-4 w-4 accent-amber-600"
                    />
                    Internal Agent Note (Not visible to restaurant)
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {isInternalNote ? "Save Internal Note" : "Send Reply"}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              <MessageSquare className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2">Select a ticket to view communication &amp; SLA details.</p>
            </div>
          )}

          {/* LOGGED READ-ONLY ACCESS HISTORY */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            <h3 className="font-extrabold text-slate-900">
              Audited Read-Only Support Access Log ({accessLogs.length})
            </h3>
            {accessLogs.length === 0 ? (
              <p className="mt-2 text-slate-500">No read-only support inspections logged yet.</p>
            ) : (
              <div className="mt-2 divide-y divide-slate-100">
                {accessLogs.slice(0, 8).map((log) => {
                  const r = Array.isArray(log.restaurants)
                    ? log.restaurants[0]
                    : log.restaurants;
                  return (
                    <div key={log.id} className="flex justify-between py-2">
                      <span>
                        <strong>{log.admin_name}</strong> inspected{" "}
                        <strong>{r?.name}</strong> (READ-ONLY) — &ldquo;{log.access_reason}&rdquo;
                      </span>
                      <span className="text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
