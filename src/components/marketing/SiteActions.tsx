"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const EMAIL = "agencymisti@gmail.com";
const SUBJECT = encodeURIComponent("Demo & Inquiry — Misti QR Cafe");
const BODY = encodeURIComponent(
  "Hello Misti Agency,\n\nI would like a demo and details for Misti QR Cafe software.\n\nRestaurant Name:\nCity:\n"
);

export default function SiteActions() {
  if (usePathname() !== "/") return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      <Link
        href="/demo"
        className="rounded-full bg-orange-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-orange-700"
      >
        Live Demo
      </Link>
      <a
        href={`mailto:${EMAIL}?subject=${SUBJECT}&body=${BODY}`}
        className="rounded-full bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-blue-700"
      >
        Email Us
      </a>
    </div>
  );
}
