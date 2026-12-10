import { pgTable, uuid, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const iftarProviders = pgTable("iftar_providers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  demo: boolean("demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertIftarProvider = createInsertSchema(iftarProviders);
export type IftarProvider = typeof iftarProviders.$inferSelect;
