export type AppRole =
  | "super_admin"
  | "owner"
  | "cashier"
  | "waiter"
  | "kitchen";

export type SecurityMode = "strict_otp" | "smart_risk" | "simple_manual";

export type SupportedLocale = "en" | "gu" | "hi";

export type OrderStatus =
  | "pending_verification"
  | "pending_approval"
  | "needs_check"
  | "approved"
  | "preparing"
  | "ready"
  | "served"
  | "rejected"
  | "cancelled";

export type TableStatus = "free" | "occupied" | "disabled";

export type SessionStatus =
  | "pending_verification"
  | "active"
  | "bill_requested"
  | "closed"
  | "expired";

export type PaymentMethod = "cash" | "counter_upi" | "counter_card";