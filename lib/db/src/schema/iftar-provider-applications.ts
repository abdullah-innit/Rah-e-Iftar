import { sql } from "drizzle-orm";
import { check, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { iftarProviders } from "./iftar-providers";

export const iftarProviderApplicationStatus = pgEnum("iftar_provider_application_status", ["PENDING", "APPROVED", "REJECTED"]);

export const iftarProviderApplications = pgTable("iftar_provider_applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  accountId: text("account_id").notNull().unique(),
  email: text("email").notNull(),
  organisation: text("organisation").notNull(),
  details: text("details").notNull(),
  status: iftarProviderApplicationStatus("status").notNull().default("PENDING"),
  providerId: uuid("provider_id").references(() => iftarProviders.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
}, (t) => [
  check("iftar_provider_application_assignment", sql`(${t.status} = 'APPROVED') = (${t.providerId} IS NOT NULL)`),
  check("iftar_provider_application_review", sql`(${t.status} = 'PENDING') = (${t.reviewedAt} IS NULL)`),
]);

export const insertIftarProviderApplication = createInsertSchema(iftarProviderApplications).omit({
  id: true, status: true, providerId: true, createdAt: true, reviewedAt: true,
});
export type IftarProviderApplication = typeof iftarProviderApplications.$inferSelect;
