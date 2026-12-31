import SiteActions from "@/components/marketing/SiteActions";
import { StructuredData } from "@/components/seo/StructuredData";
import type { Metadata, Viewport } from "next";
import {
  Inter,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
} from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const notoGujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-gujarati",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://mistiqrcafe.vercel.app"),
  title: {
    default: "Misti QR Cafe — Zero-Commission QR Restaurant Ordering, KDS & Billing SaaS",
    template: "%s | Misti QR Cafe",
  },
  description:
    "Run your restaurant or cafe faster with 0% food-order commission. Branded QR code menu in 52+ languages, live Kitchen KDS, waiter & cashier POS, OTP/GPS anti-prank security, and direct-to-bank payments.",
  keywords: [
    "Misti QR Cafe",
    "Misti Agency",
    "QR code menu for restaurant",
    "zero commission restaurant ordering software",
    "cafe QR ordering system India",
    "digital menu QR code Gujarat",
    "restaurant kitchen KDS software",
    "QR table ordering SaaS Surat",
    "contactless dining menu India",
    "restaurant billing and POS software",
  ],
  authors: [{ name: "Misti Agency", url: "https://mistiqrcafe.vercel.app" }],
  creator: "Misti Agency",
  publisher: "Misti Agency",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: "/logo.png?v=2",
    shortcut: "/logo.png?v=2",
    apple: "/logo.png?v=2",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "https://mistiqrcafe.vercel.app",
    siteName: "Misti QR Cafe",
    title: "Misti QR Cafe — Zero-Commission QR Menu, Live KDS & Billing SaaS",
    description:
      "Give every table a branded multilingual QR menu, block prank orders with OTP & GPS, sync Kitchen & Waiters live, and accept payments directly into your bank with 0% commission.",
    images: [
      {
        url: "/logo.png",
        width: 512,
        height: 512,
        alt: "Misti QR Cafe by Misti Agency",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Misti QR Cafe — Zero-Commission QR Restaurant Ordering SaaS",
    description:
      "Branded multilingual QR menu, live Kitchen KDS, OTP/GPS anti-prank protection & 0% commission direct-to-bank payments.",
    images: ["/logo.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = {
  themeColor: "#ea580c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${notoGujarati.variable} ${notoDevanagari.variable}`}
    >
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        <StructuredData />
        {children}
              <SiteActions />
      </body>
    </html>
  );
}