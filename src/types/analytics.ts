export interface DailySalesPoint {
  dateKey: string;
  label: string;
  total: number;
  billsCount: number;
}

export interface MonthlySalesPoint {
  monthKey: string;
  label: string;
  total: number;
  billsCount: number;
}

export interface PaymentMethodSplit {
  cash: number;
  counter_upi: number;
  counter_card: number;
}

export interface SalesAnalyticsData {
  todaySales: number;
  todayNet: number;
  todayTax: number;
  todayBillsCount: number;
  yesterdaySales: number;
  yesterdayBillsCount: number;
  monthlySales: number;
  monthlyNet: number;
  monthlyTax: number;
  monthlyBillsCount: number;
  allTimeSales: number;
  todayPaymentSplit: PaymentMethodSplit;
  monthlyPaymentSplit: PaymentMethodSplit;
  last7Days: DailySalesPoint[];
  last6Months: MonthlySalesPoint[];
}

export interface CashierTodaySplit {
  cash: number;
  counter_upi: number;
  counter_card: number;
  todayTotal: number;
  todayBillsCount: number;
}
