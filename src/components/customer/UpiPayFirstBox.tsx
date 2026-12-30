/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ExternalLink, QrCode, ShieldCheck } from "lucide-react";

interface UpiPayFirstBoxProps {
  upiId: string;
  payeeName: string;
  tableNumber: string;
  amount: number;
  currencySymbol: string;
  paymentRef: string;
  onPaymentRefChange: (val: string) => void;
  title: string;
  subtitle: string;
  openAppLabel: string;
  refPlaceholder: string;
}

export function UpiPayFirstBox({
  upiId,
  payeeName,
  tableNumber,
  amount,
  currencySymbol,
  paymentRef,
  onPaymentRefChange,
  title,
  subtitle,
  openAppLabel,
  refPlaceholder,
}: UpiPayFirstBoxProps) {
  const [qrUrl, setQrUrl] = useState("");
  const roundedAmount = amount.toFixed(2);
  const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    payeeName
  )}&am=${encodeURIComponent(roundedAmount)}&cu=INR&tn=${encodeURIComponent(
    `Table ${tableNumber} Order`
  )}`;

  useEffect(() => {
    QRCode.toDataURL(upiLink, { width: 220, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(""));
  }, [upiLink]);

  return (
    <div className="space-y-3 rounded-2xl border-2 border-violet-200 bg-violet-50/70 p-3.5">
      <div className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />
        <div>
          <p className="text-xs font-extrabold text-violet-950">{title}</p>
          <p className="text-[11px] text-violet-800">{subtitle}</p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2.5 sm:flex-row">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt="UPI Payment QR"
            className="h-28 w-28 shrink-0 rounded-xl border border-violet-200 bg-white p-1.5"
          />
        ) : (
          <div className="flex h-28 w-28 items-center justify-center rounded-xl bg-white">
            <QrCode className="h-8 w-8 text-violet-300" />
          </div>
        )}

        <div className="w-full space-y-2 text-center sm:text-left">
          <p className="text-xs font-bold text-slate-800">
            UPI ID: <span className="font-mono text-violet-900">{upiId}</span>
          </p>
          <p className="text-sm font-black text-slate-900">
            Amount: {currencySymbol}
            {roundedAmount}
          </p>
          <a
            href={upiLink}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-3 py-2 text-xs font-extrabold text-white hover:bg-violet-800"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {openAppLabel}
          </a>
        </div>
      </div>

      <input
        type="text"
        maxLength={40}
        value={paymentRef}
        onChange={(e) => onPaymentRefChange(e.target.value)}
        placeholder={refPlaceholder}
        className="w-full rounded-xl border border-violet-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-violet-600"
      />
    </div>
  );
}
