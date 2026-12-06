import { pgTable, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

/**
 * One row per builder who has touched billing (created a Stripe customer).
 * Users with no row are on the free plan.
 *
 * Billing is optional: when STRIPE_SECRET_KEY / STRIPE_PRICE_ID_PRO are not
 * set (self-hosted installs), this table stays empty and every user gets
 * full, unlimited access. See artifacts/api-server/src/lib/billing.ts.
 */
export const billingAccountsTable = pgTable("billing_accounts", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  // "free" | "pro". Derived from the Stripe subscription on every webhook.
  plan: text("plan", { enum: ["free", "pro"] }).notNull().default("free"),
  // Raw Stripe subscription status (active, trialing, past_due, canceled, ...).
  subscriptionStatus: text("subscription_status"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  // Manual override for comped / founding accounts. When TRUE the user is
  // Pro regardless of Stripe state. Set by hand in the database.
  compedPro: boolean("comped_pro").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Stripe webhook event ids we have already processed. Stripe retries and can
 * deliver the same event more than once; this makes handling idempotent.
 */
export const stripeEventsTable = pgTable("stripe_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BillingAccount = typeof billingAccountsTable.$inferSelect;
