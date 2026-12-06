import { Router, type Request, type Response } from "express";
import { db, billingAccountsTable, stripeEventsTable, projectUsersTable } from "@workspace/db";
import { and, eq, ne } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { buildAppUrl } from "../lib/origin";
import { logger } from "../lib/logger";
import {
  billingEnabled,
  countOwnedProjects,
  ensureStripeCustomer,
  getBillingAccount,
  getEntitlements,
  getProPriceDisplay,
  isProAccount,
  proPriceId,
  stripeRequest,
  StripeError,
  syncSubscription,
  verifyStripeSignature,
} from "../lib/billing";

const router = Router();

function sendStripeError(res: Response, err: unknown, fallback: string) {
  if (err instanceof StripeError) {
    logger.error({ err: err.message, status: err.status, code: err.stripeCode }, fallback);
    res.status(err.status === 503 ? 503 : 502).json({ error: fallback });
    return;
  }
  logger.error({ err }, fallback);
  res.status(500).json({ error: fallback });
}

// GET /billing/status — current plan, limits and price for the signed-in user
router.get("/status", requireAuth, async (req: AuthRequest, res) => {
  const userId = req.userId!;
  const [ent, projectsUsed, account, price] = await Promise.all([
    getEntitlements(userId),
    countOwnedProjects(userId),
    billingEnabled() ? getBillingAccount(userId) : Promise.resolve(undefined),
    getProPriceDisplay(),
  ]);
  // Invited clients own no sites and only belong to other people's projects.
  // They never pay, so the app hides billing from them.
  let isClientOnly = false;
  if (projectsUsed === 0) {
    const [membership] = await db
      .select({ id: projectUsersTable.id })
      .from(projectUsersTable)
      .where(and(eq(projectUsersTable.userId, userId), ne(projectUsersTable.role, "owner")))
      .limit(1);
    isClientOnly = Boolean(membership) && !account?.stripeCustomerId;
  }
  res.json({
    billingEnabled: ent.billingEnabled,
    isClientOnly,
    plan: ent.plan,
    projectLimit: ent.projectLimit,
    projectsUsed,
    subscriptionStatus: account?.subscriptionStatus ?? null,
    currentPeriodEnd: account?.currentPeriodEnd?.toISOString() ?? null,
    cancelAtPeriodEnd: account?.cancelAtPeriodEnd ?? false,
    comped: account?.compedPro ?? false,
    canManage: Boolean(account?.stripeCustomerId),
    price,
  });
});

// POST /billing/checkout — start a Stripe Checkout session for Pro
router.post("/checkout", requireAuth, async (req: AuthRequest, res) => {
  if (!billingEnabled()) {
    res.status(404).json({ error: "Billing is not enabled on this server" });
    return;
  }
  const userId = req.userId!;
  const account = await getBillingAccount(userId);
  if (isProAccount(account)) {
    res.status(409).json({ error: "You're already on Pro. Use Manage billing to make changes." });
    return;
  }

  const createSession = (customer: string) =>
    stripeRequest<{ url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: String(userId),
      line_items: [{ price: proPriceId(), quantity: 1 }],
      allow_promotion_codes: true,
      subscription_data: { metadata: { get_user_id: String(userId) } },
      success_url: buildAppUrl("/app/billing?checkout=success"),
      cancel_url: buildAppUrl("/app/billing?checkout=cancelled"),
    });

  try {
    let customer = await ensureStripeCustomer(userId);
    let session;
    try {
      session = await createSession(customer);
    } catch (err) {
      // Stored customer no longer exists (e.g. switched from test to live
      // keys). Forget it and make a fresh one.
      if (
        err instanceof StripeError &&
        err.stripeCode === "resource_missing" &&
        err.stripeParam === "customer"
      ) {
        await db
          .update(billingAccountsTable)
          .set({ stripeCustomerId: null, stripeSubscriptionId: null, plan: "free", subscriptionStatus: null })
          .where(eq(billingAccountsTable.userId, userId));
        customer = await ensureStripeCustomer(userId, { fresh: true });
        session = await createSession(customer);
      } else {
        throw err;
      }
    }
    res.json({ url: session.url });
  } catch (err) {
    sendStripeError(res, err, "Could not start checkout. Please try again.");
  }
});

// POST /billing/portal — Stripe customer portal (update card, cancel, invoices)
router.post("/portal", requireAuth, async (req: AuthRequest, res) => {
  if (!billingEnabled()) {
    res.status(404).json({ error: "Billing is not enabled on this server" });
    return;
  }
  const account = await getBillingAccount(req.userId!);
  if (!account?.stripeCustomerId) {
    res.status(400).json({ error: "No billing account yet. Upgrade first." });
    return;
  }
  try {
    const session = await stripeRequest<{ url: string }>("POST", "/billing_portal/sessions", {
      customer: account.stripeCustomerId,
      return_url: buildAppUrl("/app/billing"),
    });
    res.json({ url: session.url });
  } catch (err) {
    sendStripeError(res, err, "Could not open billing. Please try again.");
  }
});

// POST /billing/webhook — Stripe events. Body arrives raw (see app.ts).
router.post("/webhook", async (req: Request, res: Response) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!billingEnabled() || !secret) {
    res.status(404).json({ error: "Billing is not enabled on this server" });
    return;
  }
  const raw = req.body;
  if (!Buffer.isBuffer(raw)) {
    logger.error("billing webhook: body was not raw; check app.ts middleware order");
    res.status(400).json({ error: "Bad payload" });
    return;
  }
  if (!verifyStripeSignature(raw, req.get("stripe-signature"), secret)) {
    res.status(400).json({ error: "Bad signature" });
    return;
  }

  let event: any;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    res.status(400).json({ error: "Bad payload" });
    return;
  }
  if (typeof event?.id !== "string" || typeof event?.type !== "string") {
    res.status(400).json({ error: "Bad payload" });
    return;
  }

  // Idempotency: claim the event id. If it's already there, we're done.
  const claimed = await db
    .insert(stripeEventsTable)
    .values({ id: event.id, type: event.type })
    .onConflictDoNothing()
    .returning({ id: stripeEventsTable.id });
  if (claimed.length === 0) {
    res.json({ received: true, duplicate: true });
    return;
  }

  try {
    const obj = event.data?.object ?? {};
    switch (event.type) {
      case "checkout.session.completed": {
        // Make sure the customer is linked to the user who started checkout.
        const userId = Number(obj.client_reference_id);
        const customerId = typeof obj.customer === "string" ? obj.customer : undefined;
        if (Number.isInteger(userId) && userId > 0 && customerId) {
          await db
            .insert(billingAccountsTable)
            .values({ userId, stripeCustomerId: customerId })
            .onConflictDoUpdate({
              target: billingAccountsTable.userId,
              set: { stripeCustomerId: customerId, updatedAt: new Date() },
            });
        }
        if (typeof obj.subscription === "string") await syncSubscription(obj.subscription);
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        if (typeof obj.id === "string") await syncSubscription(obj.id);
        break;
      case "invoice.paid":
      case "invoice.payment_failed": {
        const subId =
          typeof obj.subscription === "string"
            ? obj.subscription
            : obj.parent?.subscription_details?.subscription;
        if (typeof subId === "string") await syncSubscription(subId);
        break;
      }
      default:
        break; // ignore everything else
    }
    res.json({ received: true });
  } catch (err) {
    // Release the claim so Stripe's retry gets processed.
    await db.delete(stripeEventsTable).where(eq(stripeEventsTable.id, event.id)).catch(() => {});
    logger.error({ err, eventId: event.id, type: event.type }, "billing webhook failed");
    res.status(500).json({ error: "Webhook processing failed" });
  }
});

export default router;
