// Maps verified Stripe events to saved donations without counting retries twice.
import type Stripe from 'stripe';
import { z } from 'zod';
import db from '../../../db';
import { donationTable } from '../../../db/schema/donation';
import {
  DONATION_PROJECT_KEY,
  DONATION_SOURCE,
} from '../../../shared/donation';
import { findDonatableProject } from './donatable-project';

type Insert = typeof donationTable.$inferInsert;

function idOf(value: string | { id: string } | null | undefined) {
  if (typeof value === 'string') return value;
  return value?.id ?? null;
}

function fromStripeTime(seconds: number) {
  return new Date(seconds * 1000);
}

function projectIdOf(metadata: Stripe.Metadata | null | undefined) {
  const result = z.uuid().safeParse(metadata?.[DONATION_PROJECT_KEY]);
  return result.success ? result.data : null;
}

/** Maps a verified Stripe event to a donation row, or undefined to ignore it. */
export function donationFromEvent(event: Stripe.Event): Insert | undefined {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object;
      // Monthly gifts are recorded from invoice.paid, including the first one.
      if (session.mode !== 'payment' || session.payment_status !== 'paid')
        return undefined;
      if (session.metadata?.['source'] !== DONATION_SOURCE) return undefined;
      const paymentId = idOf(session.payment_intent);
      if (!paymentId || !session.amount_total) return undefined;
      return {
        stripePaymentId: paymentId,
        stripeCustomerId: idOf(session.customer),
        stripeSubscriptionId: null,
        frequency: 'one_time',
        amountCents: session.amount_total,
        currency: session.currency ?? 'usd',
        donorName: session.customer_details?.name ?? null,
        donorEmail: session.customer_details?.email ?? null,
        newsletterOptIn: session.metadata['newsletter_opt_in'] === 'true',
        paidAt: fromStripeTime(event.created),
        projectId: projectIdOf(session.metadata),
      };
    }
    case 'invoice.paid': {
      const invoice = event.data.object;
      const details = invoice.parent?.subscription_details;
      if (details?.metadata?.['source'] !== DONATION_SOURCE) return undefined;
      const subscriptionId = idOf(details.subscription);
      if (!invoice.id || !subscriptionId || invoice.amount_paid <= 0)
        return undefined;
      return {
        stripePaymentId: invoice.id,
        stripeCustomerId: idOf(invoice.customer),
        stripeSubscriptionId: subscriptionId,
        frequency: 'monthly',
        amountCents: invoice.amount_paid,
        currency: invoice.currency,
        donorName: invoice.customer_name,
        donorEmail: invoice.customer_email,
        newsletterOptIn: details.metadata['newsletter_opt_in'] === 'true',
        paidAt: fromStripeTime(
          invoice.status_transitions.paid_at ?? event.created
        ),
        projectId: projectIdOf(details.metadata),
      };
    }
    default:
      return undefined;
  }
}

export async function recordDonation(event: Stripe.Event): Promise<void> {
  const donation = donationFromEvent(event);
  if (!donation) return;
  // A project deleted since checkout (e.g. between monthly charges) makes
  // the gift general rather than failing the webhook.
  const project = donation.projectId
    ? await findDonatableProject(donation.projectId)
    : undefined;
  // Stripe can retry events, so the payment ID keeps a gift from counting twice.
  await db
    .insert(donationTable)
    .values({ ...donation, projectId: project?.id ?? null })
    .onConflictDoNothing({ target: donationTable.stripePaymentId });
}
