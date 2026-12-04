// Builds the Stripe client used by checkout and webhook handling.
import Stripe from 'stripe';
import z from 'zod';
import { defineClientProvider } from '../client.types';

type StripeClient = {
  stripe: Stripe;
  webhookSecret: string;
};

/**
 * Stripe is optional: without these variables the site runs normally and the
 * donation page reports that online giving is unavailable.
 */
const stripeEnvSchema = z.object({
  STRIPE_SECRET_KEY: z.string().startsWith('sk_'),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),
});

function validate() {
  return stripeEnvSchema.parse(process.env);
}

let client: StripeClient | undefined;
function provide(): StripeClient {
  if (!client) {
    const env = validate();
    client = {
      stripe: new Stripe(env.STRIPE_SECRET_KEY),
      webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    };
  }
  return client;
}

async function ping() {
  await provide().stripe.balance.retrieve();
}

export function isStripeConfigured(): boolean {
  return stripeEnvSchema.safeParse(process.env).success;
}

export const StripeClientProvider = defineClientProvider({
  name: 'stripe',
  validate,
  provide,
  ping,
});
