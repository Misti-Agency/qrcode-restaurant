import "server-only";
import type {
  CashierTodaySplit,
  DailySalesPoint,
  MonthlySalesPoint,
  PaymentMethodSplit,
  SalesAnalyticsData,
} from "@/types/analytics";

export interface BillRowForAnalytics {
  subtotal: number | string | null;
  tax_amount: number | string | null;
  grand_total: number | string | null;
  payment_status: string | null;
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
}

const IST_TZ = "Asia/Kolkata";

function getIstDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getIstMonthKey(date: Date): string {
  return getIstDateKey(date).slice(0, 7);
}

function getIstShortDayLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TZ,
    day: "2-digit",
    month: "short",
  }).format(date);
}

function getIstShortMonthLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TZ,
    month: "short",
    year: "2-digit",
  }).format(date);
}

function addPayment(
  target: PaymentMethodSplit,
  method: string | null,
  amount: number
) {
  if ((method === "counter_upi" || method === "online_upi" || method === "razorpay" || method === "stripe")) {
    target.counter_upi += amount;
  } else if (method === "counter_card") {
    target.counter_card += amount;
  } else {
    target.cash += amount;
  }
}

export function computeSalesAnalytics(
  bills: BillRowForAnalytics[]
): SalesAnalyticsData {
  const now = new Date();
  const todayKey = getIstDateKey(now);
  const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = getIstDateKey(yesterdayDate);
  const currentMonthKey = getIstMonthKey(now);

  // Build last 7 days buckets (IST)
  const dayBuckets = new Map<string, DailySalesPoint>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = getIstDateKey(d);
    dayBuckets.set(key, {
      dateKey: key,
      label: i === 0 ? "Today" : getIstShortDayLabel(d),
      total: 0,
      billsCount: 0,
    });
  }

  // Build last 6 months buckets (IST)
  const monthBuckets = new Map<string, MonthlySalesPoint>();
  const istYear = Number(todayKey.slice(0, 4));
  const istMonth = Number(todayKey.slice(5, 7)); // 1..12
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(istYear, istMonth - 1 - i, 15));
    const key = getIstMonthKey(d);
    monthBuckets.set(key, {
      monthKey: key,
      label: getIstShortMonthLabel(d),
      total: 0,
      billsCount: 0,
    });
  }

  let todaySales = 0;
  let todayNet = 0;
  let todayTax = 0;
  let todayBillsCount = 0;
  let yesterdaySales = 0;
  let yesterdayBillsCount = 0;
  let monthlySales = 0;
  let monthlyNet = 0;
  let monthlyTax = 0;
  let monthlyBillsCount = 0;
  let allTimeSales = 0;

  const todayPaymentSplit: PaymentMethodSplit = {
    cash: 0,
    counter_upi: 0,
    counter_card: 0,
  };
  const monthlyPaymentSplit: PaymentMethodSplit = {
    cash: 0,
    counter_upi: 0,
    counter_card: 0,
  };

  for (const b of bills) {
    if (b.payment_status !== "paid") continue;

    const grand = Number(b.grand_total) || 0;
    const net = Number(b.subtotal) || 0;
    const tax = Number(b.tax_amount) || 0;
    const refDate = new Date(b.paid_at || b.created_at);
    const dKey = getIstDateKey(refDate);
    const mKey = dKey.slice(0, 7);

    allTimeSales += grand;

    if (dKey === todayKey) {
      todaySales += grand;
      todayNet += net;
      todayTax += tax;
      todayBillsCount += 1;
      addPayment(todayPaymentSplit, b.payment_method, grand);
    }

    if (dKey === yesterdayKey) {
      yesterdaySales += grand;
      yesterdayBillsCount += 1;
    }

    if (mKey === currentMonthKey) {
      monthlySales += grand;
      monthlyNet += net;
      monthlyTax += tax;
      monthlyBillsCount += 1;
      addPayment(monthlyPaymentSplit, b.payment_method, grand);
    }

    const dayPoint = dayBuckets.get(dKey);
    if (dayPoint) {
      dayPoint.total += grand;
      dayPoint.billsCount += 1;
    }

    const monthPoint = monthBuckets.get(mKey);
    if (monthPoint) {
      monthPoint.total += grand;
      monthPoint.billsCount += 1;
    }
  }

  return {
    todaySales,
    todayNet,
    todayTax,
    todayBillsCount,
    yesterdaySales,
    yesterdayBillsCount,
    monthlySales,
    monthlyNet,
    monthlyTax,
    monthlyBillsCount,
    allTimeSales,
    todayPaymentSplit,
    monthlyPaymentSplit,
    last7Days: Array.from(dayBuckets.values()),
    last6Months: Array.from(monthBuckets.values()),
  };
}

export function computeCashierTodaySplit(
  bills: BillRowForAnalytics[]
): CashierTodaySplit {
  const todayKey = getIstDateKey(new Date());
  const split: CashierTodaySplit = {
    cash: 0,
    counter_upi: 0,
    counter_card: 0,
    todayTotal: 0,
    todayBillsCount: 0,
  };

  for (const b of bills) {
    if (b.payment_status !== "paid") continue;
    const refDate = new Date(b.paid_at || b.created_at);
    if (getIstDateKey(refDate) !== todayKey) continue;

    const grand = Number(b.grand_total) || 0;
    split.todayTotal += grand;
    split.todayBillsCount += 1;
    if ((b.payment_method === "counter_upi" || b.payment_method === "online_upi" || b.payment_method === "razorpay" || b.payment_method === "stripe")) {
      split.counter_upi += grand;
    } else if (b.payment_method === "counter_card") {
      split.counter_card += grand;
    } else {
      split.cash += grand;
    }
  }

  return split;
}
