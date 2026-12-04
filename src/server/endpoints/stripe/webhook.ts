// Verifies Stripe signatures before passing events to donation handling.
import { RouteHandlerMethod } from 'fastify';
import type Stripe from 'stripe';
import {
  isStripeConfigured,
  StripeClientProvider,
} from '../../clients/providers/stripe.pvdr';
import { recordDonation } from '../../services/donation/record-donation';

/**
 * Receives Stripe events. The body must stay raw (a Buffer) so the signature
 * can be verified; see the scoped content-type parser in custom-endpoints.
 * Errors after verification return 500 so Stripe retries the event.
 */
export const stripeWebhookHandler: RouteHandlerMethod = async (req, res) => {
  if (!isStripeConfigured()) return res.code(503).send('Stripe is not set up.');
  const signature = req.headers['stripe-signature'];
  if (typeof signature !== 'string' || !Buffer.isBuffer(req.body))
    return res.code(400).send('Missing Stripe signature.');

  const { stripe, webhookSecret } = StripeClientProvider.provide();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
  } catch (error) {
    console.error('Stripe webhook signature check failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return res.code(400).send('Invalid Stripe signature.');
  }

  await recordDonation(event);
  return res.code(200).send({ received: true });
};
