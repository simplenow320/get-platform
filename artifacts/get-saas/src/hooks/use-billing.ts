import { useQuery } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export interface BillingStatus {
  billingEnabled: boolean;
  /** Invited client with no sites of their own: hide billing. */
  isClientOnly?: boolean;
  plan: "free" | "pro";
  projectLimit: number | null;
  projectsUsed: number;
  subscriptionStatus: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  comped: boolean;
  canManage: boolean;
  price: { amount: number; currency: string; interval: string } | null;
}

export const BILLING_STATUS_KEY = ["billing-status"] as const;

export function useBillingStatus() {
  return useQuery<BillingStatus>({
    queryKey: BILLING_STATUS_KEY,
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/billing/status`, { credentials: "include" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
    staleTime: 60_000,
    retry: 1,
  });
}

/** POST to a billing endpoint that returns { url }, then send the browser there. */
export async function goToStripe(path: "/api/billing/checkout" | "/api/billing/portal") {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || typeof body.url !== "string") {
    throw new Error(body.error ?? `HTTP ${r.status}`);
  }
  window.location.assign(body.url);
}

export function formatPrice(p: BillingStatus["price"]): string | null {
  if (!p) return null;
  const amount = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: p.currency.toUpperCase(),
    minimumFractionDigits: p.amount % 100 === 0 ? 0 : 2,
  }).format(p.amount / 100);
  return `${amount}/${p.interval === "year" ? "yr" : "mo"}`;
}
