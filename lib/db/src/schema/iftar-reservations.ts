import { sql } from "drizzle-orm";
import { check, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { iftarListings } from "./iftar-listings";

export const iftarReservationStatus = pgEnum("iftar_reservation_status", [
  "RESERVED", "COLLECTED", "CANCELLED", "EXPIRED",
]);

export const iftarReservations = pgTable("iftar_reservations", {
  id: uuid("id").defaultRandom().primaryKey(),
  listingId: uuid("listing_id").notNull().references(() => iftarListings.id),
  browserKey: text("browser_key").notNull(),
  code: text("code").notNull().unique(),
  status: iftarReservationStatus("status").notNull().default("RESERVED"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  collectedAt: timestamp("collected_at", { withTimezone: true }),
}, (table) => [
  check("iftar_code_six_digits", sql`${table.code} ~ '^[0-9]{6}$'`),
  index("iftar_reservation_stock_idx").on(table.listingId, table.status, table.expiresAt),
  index("iftar_reservation_expiry_idx").on(table.status, table.expiresAt),
  index("iftar_reservation_browser_idx").on(table.browserKey),
]);

export const insertIftarReservation = createInsertSchema(iftarReservations);
export type IftarReservation = typeof iftarReservations.$inferSelect;
