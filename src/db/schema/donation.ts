import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  snakeCase,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { tableDefault } from './default';
import { donationFrequencyEnum } from './enum';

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
    paidAt: timestamp({ precision: 3, withTimezone: true }).notNull(),
  },
  table => [
    check('donation_amount_positive', sql`${table.amountCents} > 0`),
    check(
      'donation_monthly_subscription',
      sql`(${table.frequency} = 'monthly') = (${table.stripeSubscriptionId} IS NOT NULL)`
    ),
    index('donation_paid_at_index').on(table.paidAt),
  ]
);
