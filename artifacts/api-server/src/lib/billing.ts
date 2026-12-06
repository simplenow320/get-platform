/**
 * Billing for the hosted get service (Stripe).
 *
 * Billing is OFF unless both STRIPE_SECRET_KEY and STRIPE_PRICE_ID_PRO are
 * set. When off (self-hosted installs, local dev), every user is treated as
 * Pro with no limits, and the billing routes report `billingEnabled: false`.
 *
 * We talk to Stripe's REST API with fetch instead of the SDK so the open
 * source build has no extra dependency.
 */
import crypto from "node:crypto";
import { db, billingAccountsTable, projectsTable, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { logger } from "./logger";

// STRIPE_API_BASE exists only to point tests at stripe-mock / a fake server.
const stripeApiBase = () =>
  (process.env.STRIPE_API_BASE?.trim() || "https://api.stripe.com/v1").replace(/\/+$/, "");
// Pinned so response shapes don't shift under us when Stripe ships a new
// version. syncSubscription() still tolerates the newer item-level period
// fields in case this is ever bumped.
const STRIPE_API_VERSION = "2024-06-20";

// Statuses that keep Pro features on. past_due keeps access during Stripe's
// retry window so one failed card doesn't break a client's live site edits.
const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

export type Plan = "free" | "pro";

export interface Entitlements {
  billingEnabled: boolean;
  plan: Plan;
  /** Max projects the user may OWN. null = unlimited. */
  projectLimit: number | null;
}

function env(name: string): string | undefined {
  const v = process.env[name];
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

export function billingEnabled(): boolean {
  return Boolean(env("STRIPE_SECRET_KEY") && env("STRIPE_PRICE_ID_PRO"));
}

export function freeProjectLimit(): number {
  const raw = Number(env("FREE_PROJECT_LIMIT") ?? "1");
  return Number.isInteger(raw) && raw >= 0 ? raw : 1;
}

export function proPriceId(): string | undefined {
  return env("STRIPE_PRICE_ID_PRO");
}

// ── Entitlements ────────────────────────────────────────────────────────────

export function isProAccount(row: {
  plan: string;
  subscriptionStatus: string | null;
  compedPro: boolean;
} | undefined): boolean {
  if (!row) return false;
  if (row.compedPro) return true;
  return row.plan === "pro" && ACTIVE_STATUSES.has(row.subscriptionStatus ?? "");
}

export async function getEntitlements(userId: number): Promise<Entitlements> {
  if (!billingEnabled()) {
    return { billingEnabled: false, plan: "pro", projectLimit: null };
  }
  const [row] = await db
    .select()
    .from(billingAccountsTable)
    .where(eq(billingAccountsTable.userId, userId));
  if (isProAccount(row)) {
    return { billingEnabled: true, plan: "pro", projectLimit: null };
  }
  return { billingEnabled: true, plan: "free", projectLimit: freeProjectLimit() };
}

export async function countOwnedProjects(userId: number): Promise<number> {
  const [r] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projectsTable)
    .where(eq(projectsTable.ownerId, userId));
  return r?.count ?? 0;
}

/**
 * Returns null when the user may create another project, or an error payload
 * (HTTP 402) when the free plan limit is reached.
 */
export async function checkProjectLimit(
  userId: number,
): Promise<{ error: string; code: "plan_limit"; limit: number } | null> {
  const ent = await getEntitlements(userId);
  if (ent.projectLimit === null) return null;
  const owned = await countOwnedProjects(userId);
  if (owned < ent.projectLimit) return null;
  const sites = ent.projectLimit === 1 ? "1 site" : `${ent.projectLimit} sites`;
  return {
    error: `The free plan includes ${sites}. Upgrade to Pro for unlimited sites.`,
    code: "plan_limit",
    limit: ent.projectLimit,
  };
}

// ── Stripe REST client ──────────────────────────────────────────────────────

export class StripeError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly stripeCode?: string,
    readonly stripeParam?: string,
  ) {
    super(message);
  }
}

type Params = Record<string, unknown>;

/** Flatten nested params into Stripe's form encoding: a[b][0][c]=v */
export function encodeStripeParams(params: Params, prefix = ""): string {
  const parts: string[] = [];
  const walk = (value: unknown, key: string) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${key}[${i}]`));
    } else if (typeof value === "object") {
      for (const [k, v] of Object.entries(value as Params)) walk(v, `${key}[${k}]`);
    } else {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  };
  for (const [k, v] of Object.entries(params)) walk(v, prefix ? `${prefix}[${k}]` : k);
  return parts.join("&");
}

export async function stripeRequest<T = any>(
  method: "GET" | "POST",
  path: string,
  params: Params = {},
  opts: { idempotencyKey?: string } = {},
): Promise<T> {
  const key = env("STRIPE_SECRET_KEY");
  if (!key) throw new StripeError("Billing is not configured", 503);
  const body = encodeStripeParams(params);
  const base = stripeApiBase();
  const url = method === "GET" && body ? `${base}${path}?${body}` : `${base}${path}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Stripe-Version": STRIPE_API_VERSION,
  };
  if (method === "POST") headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;

  const res = await fetch(url, {
    method,
    headers,
    body: method === "POST" ? body : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    const msg = json?.error?.message ?? `Stripe request failed (${res.status})`;
    throw new StripeError(msg, res.status, json?.error?.code, json?.error?.param);
  }
  return json as T;
}

// ── Webhook signature ───────────────────────────────────────────────────────

/**
 * Verify a Stripe-Signature header against the raw request body.
 * https://docs.stripe.com/webhooks#verify-manually
 */
export function verifyStripeSignature(
  rawBody: Buffer,
  header: string | undefined,
  secret: string,
  toleranceSeconds = 300,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!header) return false;
  let timestamp: number | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === "t") timestamp = Number(v);
    else if (k === "v1") signatures.push(v);
  }
  if (timestamp === null || !Number.isFinite(timestamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();
  return signatures.some((sig) => {
    if (!/^[0-9a-f]+$/i.test(sig)) return false;
    const given = Buffer.from(sig, "hex");
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

// ── Customers & subscriptions ───────────────────────────────────────────────

export async function getBillingAccount(userId: number) {
  const [row] = await db
    .select()
    .from(billingAccountsTable)
    .where(eq(billingAccountsTable.userId, userId));
  return row;
}

/** Return the user's Stripe customer id, creating the customer if needed. */
export async function ensureStripeCustomer(
  userId: number,
  opts: { fresh?: boolean } = {},
): Promise<string> {
  const existing = await getBillingAccount(userId);
  if (existing?.stripeCustomerId) return existing.stripeCustomerId;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (!user) throw new StripeError("User not found", 404);

  const customer = await stripeRequest<{ id: string }>(
    "POST",
    "/customers",
    { email: user.email, name: user.name, metadata: { get_user_id: String(userId) } },
    // Same key for this user's first customer, so a double click can't make
    // two. A forced fresh customer (after a test→live key switch) skips it.
    opts.fresh ? {} : { idempotencyKey: `get-customer-${userId}` },
  );

  await db
    .insert(billingAccountsTable)
    .values({ userId, stripeCustomerId: customer.id })
    .onConflictDoUpdate({
      target: billingAccountsTable.userId,
      set: { stripeCustomerId: customer.id, updatedAt: new Date() },
    });
  return customer.id;
}

function periodEndOf(sub: any): Date | null {
  const secs =
    sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end ?? null;
  return typeof secs === "number" ? new Date(secs * 1000) : null;
}

/**
 * Pull the subscription fresh from Stripe and store its state. We always
 * re-fetch instead of trusting the webhook payload, so event order and the
 * webhook endpoint's API version don't matter.
 */
export async function syncSubscription(subscriptionId: string): Promise<void> {
  const sub = await stripeRequest<any>("GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  const customerId: string | undefined =
    typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customerId) return;

  let [row] = await db
    .select()
    .from(billingAccountsTable)
    .where(eq(billingAccountsTable.stripeCustomerId, customerId));

  if (!row) {
    // Customer created outside our checkout flow: link by metadata if present.
    const metaUserId = Number(sub.metadata?.get_user_id);
    if (!Number.isInteger(metaUserId) || metaUserId <= 0) {
      logger.warn({ subscriptionId, customerId }, "billing: subscription for unknown customer");
      return;
    }
    await db
      .insert(billingAccountsTable)
      .values({ userId: metaUserId, stripeCustomerId: customerId })
      .onConflictDoUpdate({
        target: billingAccountsTable.userId,
        set: { stripeCustomerId: customerId },
      });
    [row] = await db
      .select()
      .from(billingAccountsTable)
      .where(eq(billingAccountsTable.userId, metaUserId));
    if (!row) return;
  }

  // A user may cancel and resubscribe. Don't let a stale canceled
  // subscription overwrite a newer active one.
  if (
    row.stripeSubscriptionId &&
    row.stripeSubscriptionId !== sub.id &&
    !ACTIVE_STATUSES.has(sub.status) &&
    ACTIVE_STATUSES.has(row.subscriptionStatus ?? "")
  ) {
    return;
  }

  const priceId = proPriceId();
  const hasProPrice = (sub.items?.data ?? []).some((it: any) => it?.price?.id === priceId);
  const plan: "free" | "pro" = hasProPrice && ACTIVE_STATUSES.has(sub.status) ? "pro" : "free";

  await db
    .update(billingAccountsTable)
    .set({
      stripeSubscriptionId: sub.id,
      plan,
      subscriptionStatus: sub.status,
      currentPeriodEnd: periodEndOf(sub),
      cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
      updatedAt: new Date(),
    })
    .where(eq(billingAccountsTable.userId, row.userId));

  logger.info({ userId: row.userId, plan, status: sub.status }, "billing: subscription synced");
}

// ── Price display (cached) ──────────────────────────────────────────────────

let priceCache: { at: number; value: { amount: number; currency: string; interval: string } | null } | null =
  null;

export async function getProPriceDisplay() {
  const id = proPriceId();
  if (!id || !billingEnabled()) return null;
  if (priceCache && Date.now() - priceCache.at < 10 * 60_000) return priceCache.value;
  try {
    const p = await stripeRequest<any>("GET", `/prices/${encodeURIComponent(id)}`);
    const value =
      typeof p.unit_amount === "number"
        ? { amount: p.unit_amount, currency: p.currency, interval: p.recurring?.interval ?? "month" }
        : null;
    priceCache = { at: Date.now(), value };
    return value;
  } catch (err) {
    logger.warn({ err }, "billing: could not load price");
    return null;
  }
}
