import { Router, type Response, type NextFunction } from "express";
import { db, usersTable, projectsTable, billingAccountsTable } from "@workspace/db";
import { eq, ilike, or, sql, desc } from "drizzle-orm";
import { z } from "zod";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { isProAccount } from "../lib/billing";
import { logger } from "../lib/logger";

/**
 * Operator tools for the hosted service. Only emails listed in the
 * ADMIN_EMAILS env var (comma separated) can use them. Everyone else gets a
 * 404 so the routes don't advertise themselves.
 */
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | undefined | null): boolean {
  return !!email && adminEmails().includes(email.toLowerCase());
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!isAdminEmail(req.userEmail)) { res.status(404).json({ error: "Not found" }); return; }
  next();
}

const router = Router();

// GET /admin/me — lets the app decide whether to show the Admin nav item
router.get("/me", requireAuth, (req: AuthRequest, res) => {
  res.json({ admin: isAdminEmail(req.userEmail) });
});

// GET /admin/users?q= — search accounts by email or name
router.get("/users", requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const pattern = `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
  const sites = sql<number>`(select count(*)::int from ${projectsTable} where ${projectsTable.ownerId} = ${usersTable.id})`;
  const rows = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      createdAt: usersTable.createdAt,
      sites,
      plan: billingAccountsTable.plan,
      subscriptionStatus: billingAccountsTable.subscriptionStatus,
      compedPro: billingAccountsTable.compedPro,
    })
    .from(usersTable)
    .leftJoin(billingAccountsTable, eq(billingAccountsTable.userId, usersTable.id))
    .where(q ? or(ilike(usersTable.email, pattern), ilike(usersTable.name, pattern)) : undefined)
    .orderBy(desc(sites), desc(usersTable.createdAt))
    .limit(50);

  res.json(
    rows.map((r) => {
      const comped = r.compedPro ?? false;
      const paying = isProAccount({ plan: r.plan ?? "free", subscriptionStatus: r.subscriptionStatus, compedPro: false });
      return {
        id: r.id,
        email: r.email,
        name: r.name,
        createdAt: r.createdAt.toISOString(),
        sites: Number(r.sites),
        comped,
        paying,
      };
    }),
  );
});

// POST /admin/users/:id/comp { comped: boolean } — give or remove free Pro
const CompBody = z.object({ comped: z.boolean() });
router.post("/users/:id/comp", requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const userId = Number(req.params.id);
  const parsed = CompBody.safeParse(req.body);
  if (!Number.isInteger(userId) || userId <= 0 || !parsed.success) {
    res.status(400).json({ error: "Invalid request" }); return;
  }
  const [user] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, userId));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  await db
    .insert(billingAccountsTable)
    .values({ userId, compedPro: parsed.data.comped })
    .onConflictDoUpdate({
      target: billingAccountsTable.userId,
      set: { compedPro: parsed.data.comped, updatedAt: new Date() },
    });

  logger.info(
    { audit: true, adminUserId: req.userId, targetUserId: userId, comped: parsed.data.comped, action: "admin_comp" },
    "audit",
  );
  res.json({ ok: true, comped: parsed.data.comped });
});

export default router;
