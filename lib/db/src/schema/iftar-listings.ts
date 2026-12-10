import { sql } from "drizzle-orm";
import { boolean, check, doublePrecision, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { iftarProviders } from "./iftar-providers";

export const iftarListings = pgTable("iftar_listings", {
  id: uuid("id").defaultRandom().primaryKey(),
  providerId: uuid("provider_id").notNull().references(() => iftarProviders.id),
  organisation: text("organisation").notNull(),
  title: text("title").notNull(),
  address: text("address").notNull(),
  area: text("area").notNull(),
  description: text("description").notNull(),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  quantity: integer("quantity").notNull(),
  deadline: timestamp("deadline", { withTimezone: true }).notNull(),
  published: boolean("published").notNull().default(false),
  firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("iftar_valid_quantity", sql`${table.quantity} BETWEEN 1 AND 10000`),
  check("iftar_valid_coordinates", sql`
    (${table.latitude} IS NULL AND ${table.longitude} IS NULL)
    OR (${table.latitude} IS NOT NULL AND ${table.longitude} IS NOT NULL
      AND ${table.latitude} BETWEEN -90 AND 90 AND ${table.longitude} BETWEEN -180 AND 180)
  `),
  index("iftar_listing_provider_idx").on(table.providerId),
  index("iftar_listing_open_idx").on(table.published, table.deadline),
]);

export const insertIftarListing = createInsertSchema(iftarListings);
export type IftarListing = typeof iftarListings.$inferSelect;
