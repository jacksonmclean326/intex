import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { donationFrequencyEnum } from '../../../db/schema/enum';
import { getEnv } from '../../../env';
import {
  DONATION_CURRENCY,
  DONATION_MAX_CENTS,
  DONATION_MIN_CENTS,
  DONATION_SOURCE,
} from '../../../shared/donation';
import {
  isStripeConfigured,
  StripeClientProvider,
} from '../../clients/providers/stripe.pvdr';
import { publicProcedure } from '../trpc';

const metadata = { source: DONATION_SOURCE };

export const createDonationCheckout = publicProcedure
  .input(
    z.object({
      amountCents: z
        .number()
        .int()
        .min(DONATION_MIN_CENTS)
        .max(DONATION_MAX_CENTS),
      frequency: z.enum(donationFrequencyEnum.enumValues),
    })
  )
  .output(z.object({ url: z.url() }))
  .mutation(async ({ input }) => {
    if (!isStripeConfigured()) {
      throw new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Online donations are not available right now.',
      });
    }
    const { stripe } = StripeClientProvider.provide();
    const selfUrl = getEnv().SELF_URL;
    const monthly = input.frequency === 'monthly';
    const productName = monthly
      ? 'Monthly donation to Solomon Rise and Care Association'
      : 'Donation to Solomon Rise and Care Association';

    const session = await stripe.checkout.sessions
      .create({
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: DONATION_CURRENCY,
              unit_amount: input.amountCents,
              product_data: { name: productName },
              ...(monthly ? { recurring: { interval: 'month' } } : {}),
            },
          },
        ],
        metadata,
        success_url: new URL('/donate?status=success', selfUrl).href,
        cancel_url: new URL('/donate?status=canceled', selfUrl).href,
        ...(monthly
          ? {
              mode: 'subscription',
              subscription_data: { metadata },
            }
          : {
              mode: 'payment',
              submit_type: 'donate',
              customer_creation: 'always',
            }),
      })
      .catch((error: unknown) => {
        console.error('Stripe checkout session failed', {
          name: error instanceof Error ? error.name : 'UnknownError',
          message: error instanceof Error ? error.message : String(error),
        });
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Could not start the donation. Please try again.',
        });
      });

    if (!session.url) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Could not start the donation. Please try again.',
      });
    }
    return { url: session.url };
  });
