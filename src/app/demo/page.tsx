"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const MENU = [
  { id: "soup", name: "Manchow Soup", price: 100 },
  { id: "paneer", name: "Paneer Chilli Gravy", price: 350 },
  { id: "croissant", name: "Butter Croissant", price: 120 },
  { id: "coffee", name: "Cold Coffee", price: 90 },
];
const STEPS = ["Order received", "Cooking", "Ready to serve"];

export default function DemoPage() {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [step, setStep] = useState(-1);
  const total = MENU.reduce((s, m) => s + m.price * (cart[m.id] ?? 0), 0);

  useEffect(() => {
    if (step < 0 || step >= STEPS.length - 1) return;
    const t = setTimeout(() => setStep(step + 1), 3000);
    return () => clearTimeout(t);
  }, [step]);

  const change = (id: string, d: number) =>
    setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(20, (c[id] ?? 0) + d)) }));

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white p-4 pb-28 text-slate-900">
      <Link href="/" className="text-sm font-semibold text-orange-600 hover:underline">
        &larr; Back to website
      </Link>
      <h1 className="mt-2 text-2xl font-bold">Demo Cafe, Table 1</h1>
      <p className="text-sm text-slate-500">Aa demo chhe, sacho order nahi jay.</p>

      {step >= 0 ? (
        <section className="mt-6 space-y-3">
          {STEPS.map((s, i) => (
            <div
              key={s}
              className={`rounded-xl p-4 font-semibold ${
                i <= step ? "bg-green-600 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              {s}
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              setStep(-1);
              setCart({});
            }}
            className="w-full rounded-xl border border-slate-300 p-3 font-semibold hover:bg-slate-50"
          >
            Fari try karo
          </button>
          <a
            href="mailto:agencymisti@gmail.com?subject=Misti%20QR%20Cafe%20Setup%20Inquiry"
            className="block w-full rounded-xl bg-blue-600 p-3 text-center text-sm font-bold text-white hover:bg-blue-700"
          >
            Contact Misti Agency via Email
          </a>
        </section>
      ) : (
        <>
          {MENU.map((m) => (
            <div key={m.id} className="flex items-center justify-between border-b py-4">
              <div>
                <p className="font-semibold">{m.name}</p>
                <p className="text-sm text-slate-600">₹{m.price}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={`Remove ${m.name}`}
                  onClick={() => change(m.id, -1)}
                  className="h-9 w-9 rounded-full border border-slate-300 font-bold"
                >
                  −
                </button>
                <span className="w-5 text-center font-semibold">{cart[m.id] ?? 0}</span>
                <button
                  type="button"
                  aria-label={`Add ${m.name}`}
                  onClick={() => change(m.id, 1)}
                  className="h-9 w-9 rounded-full bg-orange-600 font-bold text-white"
                >
                  +
                </button>
              </div>
            </div>
          ))}
          {total > 0 && (
            <button
              type="button"
              onClick={() => setStep(0)}
              className="fixed inset-x-4 bottom-4 mx-auto max-w-md rounded-xl bg-orange-600 p-4 font-bold text-white shadow-lg hover:bg-orange-700"
            >
              Place order, ₹{total}
            </button>
          )}
        </>
      )}
      <p className="mt-8 text-center text-xs text-slate-500">
        Powered by Misti Agency &bull; agencymisti@gmail.com
      </p>
    </main>
  );
}
