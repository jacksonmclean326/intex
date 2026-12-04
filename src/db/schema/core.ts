// Core tables for site content, inquiries, and shared photo records.
import {
  snakeCase,
  text,
  boolean,
  integer,
  uuid,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { tableDefault } from './default';
import {
  givingRangeEnum,
  inquiryTypeEnum,
  pillarEnum,
  statusEnum,
  supportTypeEnum,
} from './enum';

export const inquiryTable = snakeCase.table('inquiry', {
  ...tableDefault,
  type: inquiryTypeEnum().notNull(),
  name: text().notNull(),
  phone: text(),
  email: text().notNull(),
  organization: text(),
  role: text(),
  country: text().notNull(),
  state: text().notNull(),
  pillar: pillarEnum().array().notNull().default([]),
  typeOfSupport: supportTypeEnum().array().notNull().default([]),
  givingRange: givingRangeEnum(),
  university: text(),
  program: text(),
  message: text().notNull(),
  newsletter_opt_in: boolean().notNull().default(false),
  consent_to_contact: boolean().notNull().default(false),
  status: statusEnum().notNull().default('pending'),
  note: text(),
  isSpam: boolean().notNull().default(false),
  sourcePage: text().notNull(), //lowkey dont know what this even means
});

export const pageTable = snakeCase.table(
  'page',
  {
    ...tableDefault,
    route: text().notNull(),
    text: text().notNull(),
    order: integer().notNull(),
  },
  table => [unique().on(table.order, table.route)]
);

export const photoTable = snakeCase.table('photo', {
  fileKey: uuid().primaryKey(),
  createdAt: timestamp({ precision: 3 }).defaultNow().notNull(),
  updatedAt: timestamp({ precision: 3 })
    .$onUpdate(() => new Date())
    .notNull(),
  consentGiven: boolean().notNull(),
  firstName: text(),
  lastName: text(),
  consentGivenDate: timestamp({ precision: 3 }),
  guardianFirstName: text(),
  guardianLastName: text(),
  altText: text().notNull(),
});

export const locationTable = snakeCase.table('location', {
  ...tableDefault,
  name: text().notNull(),
  address: text().notNull(),
  latitude: text().notNull(),
  longitude: text().notNull(),
});
