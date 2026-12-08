import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";

// A document store for the immediately runnable demo. The MongoDB repository
// uses the same document shape when MONGODB_URI is configured.
export const voxSessions = pgTable("vox_sessions", {
  id: text("id").primaryKey(),
  document: jsonb("document").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
