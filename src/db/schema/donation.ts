// Donation records keep the Stripe payment details used for totals and receipts.
import { sql } from 'drizzle-orm';
import {
  check,
  boolean,
  index,
  integer,
  snakeCase,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { tableDefault } from './default';
import { donationFrequencyEnum } from './enum';
import { projectTable } from './project';

/**
 * One row per successful Stripe payment, written by the Stripe webhook.
 * A monthly gift adds a row for each paid invoice.
 */
export const donationTable = snakeCase.table(
  'donation',
  {
    ...tableDefault,
    // PaymentIntent id (one-time) or Invoice id (monthly); unique so webhook
    // retries never record the same payment twice.
    stripePaymentId: text().notNull().unique(),
    stripeCustomerId: text(),
    stripeSubscriptionId: text(),
    frequency: donationFrequencyEnum().notNull(),
    amountCents: integer().notNull(),
    currency: text().notNull(),
    donorName: text(),
    donorEmail: text(),
    newsletterOptIn: boolean().notNull().default(false),
    paidAt: timestamp({ precision: 3, withTimezone: true }).notNull(),
    // The project the donor chose; null for a general gift. Deleting a
    // project keeps its gifts, which then count as general.
    projectId: uuid().references(() => projectTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
  },
  table => [
    check('donation_amount_positive', sql`${table.amountCents} > 0`),
    check(
      'donation_monthly_subscription',
      sql`(${table.frequency} = 'monthly') = (${table.stripeSubscriptionId} IS NOT NULL)`
    ),
    index('donation_paid_at_index').on(table.paidAt),
    index('donation_project_id_index').on(table.projectId),
  ]
);
