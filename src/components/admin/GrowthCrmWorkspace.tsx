"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Megaphone,
  Plus,
  Share2,
  TrendingUp,
} from "lucide-react";

export function GrowthCrmWorkspace() {
  const [tab, setTab] = useState<"leads" | "referrals" | "announcements">("leads");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [leads, setLeads] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [referrals, setReferrals] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const [leadRest, setLeadRest] = useState("");
  const [leadContact, setLeadContact] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadCountry, setLeadCountry] = useState("IN");

  const [refCode, setRefCode] = useState("");
  const [refPartner, setRefPartner] = useState("");
  const [refReward, setRefReward] = useState("15");

  const [annTitle, setAnnTitle] = useState("");
  const [annMsg, setAnnMsg] = useState("");
  const [annType, setAnnType] = useState("offer");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/growth", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setLeads(d.leads || []);
    setReferrals(d.referrals || []);
    setAnnouncements(d.announcements || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addLead(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/growth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_lead",
        restaurantName: leadRest,
        contactName: leadContact,
        phone: leadPhone,
        countryCode: leadCountry,
      }),
    });
    if (res.ok) {
      setNotice(`Lead "${leadRest}" added to CRM pipeline!`);
      setLeadRest("");
      setLeadContact("");
      setLeadPhone("");
      await load();
    }
  }

  async function updateLeadStage(leadId: string, stage: string) {
    await fetch("/api/admin/growth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_lead_stage", leadId, stage }),
    });
    await load();
  }

  async function addReferral(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/growth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_referral",
        referralCode: refCode.toUpperCase(),
        partnerName: refPartner,
        rewardPercent: Number(refReward) || 10,
      }),
    });
    if (res.ok) {
      setNotice(`Affiliate/Referral code ${refCode.toUpperCase()} created!`);
      setRefCode("");
      setRefPartner("");
      await load();
    }
  }

  async function addAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/growth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_announcement",
        title: annTitle,
        message: annMsg,
        announcementType: annType,
        targetCountries: ["ALL"],
      }),
    });
    if (res.ok) {
      setNotice("Platform announcement published!");
      setAnnTitle("");
      setAnnMsg("");
      await load();
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <TrendingUp className="h-6 w-6 text-blue-600" />
          Marketing, Growth CRM, Referrals &amp; Announcements
        </h1>
        <p className="text-xs text-slate-500">
          Track prospective restaurant leads, manage affiliate &amp; referral
          partners, and publish country-targeted offers or platform updates.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: "leads", label: `Restaurant Leads (${leads.length})`, icon: TrendingUp },
          { id: "referrals", label: `Referrals & Affiliates (${referrals.length})`, icon: Share2 },
          { id: "announcements", label: `Offers & Announcements (${announcements.length})`, icon: Megaphone },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
                tab === t.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "leads" && (
        <div className="space-y-4">
          <form
            onSubmit={addLead}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
          >
            <input
              required
              value={leadRest}
              onChange={(e) => setLeadRest(e.target.value)}
              placeholder="Restaurant / Cafe Name *"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              value={leadContact}
              onChange={(e) => setLeadContact(e.target.value)}
              placeholder="Owner / Contact Name *"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={leadPhone}
              onChange={(e) => setLeadPhone(e.target.value)}
              placeholder="Phone / WhatsApp"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={leadCountry}
              onChange={(e) => setLeadCountry(e.target.value.toUpperCase())}
              placeholder="Country (IN/US/AE)"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Lead
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            {leads.length === 0 ? (
              <p className="py-4 text-center text-slate-500">No leads added yet.</p>
            ) : (
              leads.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-extrabold text-slate-900">
                      {l.restaurant_name} ({l.country_code})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {l.contact_name} &bull; {l.phone || l.email || "-"}
                    </p>
                  </div>
                  <select
                    value={l.stage}
                    onChange={(e) => updateLeadStage(l.id, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold uppercase"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="demo_scheduled">Demo Scheduled</option>
                    <option value="proposal_sent">Proposal Sent</option>
                    <option value="won">Won (Converted)</option>
                    <option value="lost">Lost</option>
                  </select>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "referrals" && (
        <div className="space-y-4">
          <form
            onSubmit={addReferral}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <input
              required
              value={refCode}
              onChange={(e) => setRefCode(e.target.value.toUpperCase())}
              placeholder="PARTNER CODE *"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <input
              required
              value={refPartner}
              onChange={(e) => setRefPartner(e.target.value)}
              placeholder="Partner / Affiliate Name *"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="number"
              value={refReward}
              onChange={(e) => setRefReward(e.target.value)}
              placeholder="Reward %"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              Create Partner Code
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            {referrals.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-3">
                <div>
                  <span className="rounded bg-slate-900 px-2 py-0.5 font-mono font-extrabold text-cyan-300">
                    {r.referral_code}
                  </span>
                  <span className="ml-2 font-bold text-slate-900">{r.partner_name}</span>
                </div>
                <span className="font-bold text-emerald-700">
                  {r.reward_percent}% Reward &bull; {r.referred_restaurants_count} referrals
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "announcements" && (
        <div className="space-y-4">
          <form
            onSubmit={addAnnouncement}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <input
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement Title *"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
            />
            <select
              value={annType}
              onChange={(e) => setAnnType(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            >
              <option value="offer">Country Offer / Promo</option>
              <option value="update">Platform Update</option>
              <option value="compliance">Compliance Notice</option>
              <option value="maintenance">Maintenance Notice</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              Publish
            </button>
            <input
              required
              value={annMsg}
              onChange={(e) => setAnnMsg(e.target.value)}
              placeholder="Announcement details..."
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-4"
            />
          </form>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            {announcements.map((a) => (
              <div key={a.id} className="py-3">
                <p className="font-extrabold text-slate-900">
                  [{a.announcement_type.toUpperCase()}] {a.title}
                </p>
                <p className="mt-0.5 text-slate-600">{a.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
