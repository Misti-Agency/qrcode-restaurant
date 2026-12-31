"use client";

import Link from "next/link";
import { ArrowRight, LifeBuoy, Lock, Sparkles } from "lucide-react";

interface PlanLockedViewProps {
  featureName: string;
  requiredPlan: string;
  currentPlanName: string;
  description: string;
}

export function PlanLockedView({
  featureName,
  requiredPlan,
  currentPlanName,
  description,
}: PlanLockedViewProps) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-14">
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <Lock className="h-7 w-7" />
        </div>
        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-700">
          Current Plan: {currentPlanName}
        </span>
        <h2 className="mt-3 text-2xl font-black text-slate-900">
          {featureName} is locked on your plan
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
          {description}
        </p>
        <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700">
          <Sparkles className="h-4 w-4" />
          Included in {requiredPlan}
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/#pricing"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
          >
            Upgrade to {requiredPlan}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/owner/support"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            <LifeBuoy className="h-4 w-4" />
            Contact Misti Agency
          </Link>
        </div>
      </div>
    </div>
  );
}
