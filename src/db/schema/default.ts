// Common database column defaults used by multiple tables.
import { timestamp, uuid } from 'drizzle-orm/pg-core';

export const tableDefault = {
  id: uuid().primaryKey().defaultRandom(),
  createdAt: timestamp({ precision: 3 }).defaultNow().notNull(),
  updatedAt: timestamp({ precision: 3 })
    .$onUpdate(() => new Date())
    .notNull(),
};
