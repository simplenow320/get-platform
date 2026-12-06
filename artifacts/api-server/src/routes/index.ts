import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import oauthGoogleRouter from "./oauth-google";
import projectsRouter from "./projects";
import contentRouter from "./content";
import invitesRouter from "./invites";
import inviteAcceptRouter from "./invite-accept";
import domainsRouter from "./domains";
import projectUsersRouter from "./project-users";
import activityRouter from "./activity";
import draftsRouter from "./drafts";
import projectKeysRouter from "./project-keys";
import publicContentRouter from "./public-content";
import mcpRouter from "./mcp";
import storageRouter from "./storage";
import billingRouter from "./billing";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use("/auth", authRouter);
router.use("/auth", oauthGoogleRouter);
router.use("/public", publicContentRouter);
router.use("/mcp", mcpRouter);
router.use("/invites", inviteAcceptRouter);
router.use("/billing", billingRouter);
router.use("/projects", projectsRouter);
router.use("/projects/:projectId/content", contentRouter);
router.use("/projects/:projectId/invites", invitesRouter);
router.use("/projects/:projectId/domains", domainsRouter);
router.use("/projects/:projectId/users", projectUsersRouter);
router.use("/projects/:projectId/activity", activityRouter);
router.use("/projects/:projectId/drafts", draftsRouter);
router.use("/projects/:projectId/keys", projectKeysRouter);

export default router;
