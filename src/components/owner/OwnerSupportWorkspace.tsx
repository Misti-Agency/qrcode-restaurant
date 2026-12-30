"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, LifeBuoy, Plus, Send } from "lucide-react";

export function OwnerSupportWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [tickets, setTickets] = useState<any[]>([]);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("technical");
  const [priority, setPriority] = useState("medium");
  const [description, setDescription] = useState("");
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/owner/support", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setTickets(d.tickets || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/owner/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, category, priority, description }),
    });
    const d = await res.json();
    if (res.ok) {
      setNotice(`Support ticket ${d.ticket.ticket_code} submitted to Misti Agency!`);
      setSubject("");
      setDescription("");
      await load();
    }
  }

  async function sendReply(ticketId: string) {
    const msg = (replyMap[ticketId] || "").trim();
    if (!msg) return;
    const res = await fetch("/api/owner/support", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId, message: msg }),
    });
    if (res.ok) {
      setReplyMap((p) => ({ ...p, [ticketId]: "" }));
      await load();
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-slate-900">
          <LifeBuoy className="h-5 w-5 text-orange-600" />
          Misti Agency Support Helpdesk
        </h1>
        <p className="text-xs text-slate-500">
          Need help with your QR menu, payment gateway, or billing? Raise a
          support ticket directly with Misti Agency.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {notice}
        </div>
      )}

      <form
        onSubmit={submitTicket}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject *"
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-bold"
            >
              <option value="technical">Technical</option>
              <option value="gateway">Gateway</option>
              <option value="billing">Billing</option>
              <option value="qr_menu">QR Menu</option>
              <option value="general">General</option>
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-bold"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
        </div>
        <textarea
          required
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe your issue..."
          className="w-full rounded-xl border border-slate-300 p-3 text-xs"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-extrabold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Submit Support Ticket
        </button>
      </form>

      <div className="space-y-4">
        {tickets.map((t) => (
          <div
            key={t.id}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <p className="font-extrabold text-slate-900">
                <span className="mr-2 font-mono text-orange-600">{t.ticket_code}</span>
                {t.subject}
              </p>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-700">
                {t.status}
              </span>
            </div>
            <div className="space-y-2 rounded-xl bg-slate-50 p-3">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {(t.support_messages || []).map((m: any) => (
                <div key={m.id} className="rounded-lg bg-white p-2.5">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">
                    {m.sender_name} ({m.sender_role})
                  </p>
                  <p className="mt-0.5 text-slate-800">{m.message}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={replyMap[t.id] || ""}
                onChange={(e) =>
                  setReplyMap((p) => ({ ...p, [t.id]: e.target.value }))
                }
                placeholder="Reply to Misti Agency Support..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => sendReply(t.id)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 font-extrabold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
