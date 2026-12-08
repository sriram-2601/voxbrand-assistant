import { bigint, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const jarvisBudgets = pgTable("jarvis_budgets", {
  id: text("id").primaryKey(),
  plan: integer("plan").notNull().default(0),
  research: integer("research").notNull().default(0),
  live: integer("live").notNull().default(0),
  reservedCents: integer("reserved_cents").notNull().default(0),
});
export const insertJarvisBudgetSchema = createInsertSchema(jarvisBudgets);
export type JarvisBudgetRow = typeof jarvisBudgets.$inferSelect;
export const jarvisLiveTickets = pgTable("jarvis_live_tickets", {
  id: text("id").primaryKey(),
  origin: text("origin").notNull(),
  budgetId: text("budget_id"),
  reservationId: text("reservation_id"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const jarvisUsageEvents = pgTable("jarvis_usage_events", {
  id: text("id").primaryKey(),
  budgetId: text("budget_id").notNull(),
  operation: text("operation").notNull(),
  provider: text("provider").notNull(),
  expectedModel: text("expected_model").notNull(),
  model: text("model"),
  reservationCents: integer("reservation_cents").notNull(),
  reservationPriceVersion: text("reservation_price_version").notNull(),
  usagePriceVersion: text("usage_price_version"),
  status: text("status").notNull().default("pending"),
  inputTextTokens: integer("input_text_tokens").notNull().default(0),
  inputAudioTokens: integer("input_audio_tokens").notNull().default(0),
  outputTextTokens: integer("output_text_tokens").notNull().default(0),
  outputAudioTokens: integer("output_audio_tokens").notNull().default(0),
  cachedInputTokens: integer("cached_input_tokens").notNull().default(0),
  unknownInputTokens: integer("unknown_input_tokens").notNull().default(0),
  unknownOutputTokens: integer("unknown_output_tokens").notNull().default(0),
  toolCalls: integer("tool_calls").notNull().default(0),
  estimatedMicros: bigint("estimated_micros", { mode: "number" }),
  usageReported: integer("usage_reported").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("jarvis_usage_events_budget_id_idx").on(table.budgetId)]);
export const insertJarvisUsageEventSchema = createInsertSchema(jarvisUsageEvents).omit({ createdAt: true });
export type InsertJarvisUsageEvent = typeof jarvisUsageEvents.$inferInsert;
export type JarvisUsageEvent = typeof jarvisUsageEvents.$inferSelect;
