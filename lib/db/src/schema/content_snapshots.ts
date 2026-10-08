import { pgTable, serial, integer, timestamp, text, jsonb, uniqueIndex } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

export const contentSnapshotsTable = pgTable(
  "content_snapshots",
  {
    id: serial("id").primaryKey(),
    projectId: integer("project_id")
      .notNull()
      .references(() => projectsTable.id, { onDelete: "cascade" }),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
    pageUrl: text("page_url"),
    // Platform-independent page identity. pageId is a stable slug derived from
    // the pathname by the SDK (e.g. "/" -> "home", "/about/team" -> "about-team")
    // so navigating between pages never overwrites another page's snapshot.
    pageId: text("page_id").notNull().default("home"),
    pathname: text("pathname"),
    hostname: text("hostname"),
    sections: jsonb("sections").notNull(),
  },
  (t) => ({
    projectPageUnique: uniqueIndex("content_snapshots_project_page_idx").on(t.projectId, t.pageId),
  }),
);

export type ContentSnapshot = typeof contentSnapshotsTable.$inferSelect;
