import { Router } from "express";
import { db, usersTable, sessionsTable } from "@workspace/db";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { requireAuth, type AuthRequest, extractSessionToken } from "../middlewares/auth";
import { authLimiter } from "../middlewares/rate-limit";
import { hashPassword, verifyPassword } from "../lib/passwords";
import { hashSessionToken } from "../lib/tokens";
import { Password, PersonName } from "../lib/validation";
import { logger } from "../lib/logger";

const router = Router();

// GET /account — profile details for the Settings page
router.get("/", requireAuth, async (req: AuthRequest, res) => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!));
  if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }
  res.json({
    name: user.name,
    email: user.email,
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt.toISOString(),
  });
});

// PATCH /account/profile — change display name
const ProfileBody = z.object({ name: PersonName });
router.patch("/profile", requireAuth, async (req: AuthRequest, res) => {
  const parsed = ProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Enter a valid name." }); return;
  }
  const [user] = await db
    .update(usersTable)
    .set({ name: parsed.data.name })
    .where(eq(usersTable.id, req.userId!))
    .returning();
  res.json({ name: user.name });
});

// POST /account/password — change (or set, for Google-only accounts) the password.
// Signs out every other session so a stolen session can't outlive the change.
const PasswordBody = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: Password,
});
router.post("/password", authLimiter, requireAuth, async (req: AuthRequest, res) => {
  const parsed = PasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Enter a valid password." }); return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!));
  if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }

  if (user.passwordHash) {
    const check = await verifyPassword(parsed.data.currentPassword ?? "", user.passwordHash);
    if (!check.ok) { res.status(400).json({ error: "Your current password is not correct." }); return; }
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  const raw = extractSessionToken(req);
  const currentTokenHash = raw ? hashSessionToken(raw) : null;

  await db.transaction(async (tx) => {
    await tx.update(usersTable).set({ passwordHash: newHash }).where(eq(usersTable.id, user.id));
    await tx
      .delete(sessionsTable)
      .where(
        currentTokenHash
          ? and(eq(sessionsTable.userId, user.id), ne(sessionsTable.token, currentTokenHash))
          : eq(sessionsTable.userId, user.id),
      );
  });

  logger.info({ audit: true, userId: user.id, action: "password_changed" }, "audit");
  res.json({ ok: true });
});

export default router;
