// Creates a Stripe checkout session for a validated donation choice.
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { donationFrequencyEnum } from '../../../db/schema/enum';
import { getEnv } from '../../../env';
import {
  DONATION_CURRENCY,
  DONATION_MAX_CENTS,
  DONATION_MIN_CENTS,
  DONATION_PROJECT_KEY,
  DONATION_SOURCE,
} from '../../../shared/donation';
import {
  isStripeConfigured,
  StripeClientProvider,
} from '../../clients/providers/stripe.pvdr';
import { findDonatableProject } from '../../services/donation/donatable-project';
import { publicProcedure } from '../trpc';

const ORGANIZATION = 'Solomon Rise and Care Association';

export const createDonationCheckout = publicProcedure
  .input(
    z.object({
      amountCents: z
        .number()
        .int()
        .min(DONATION_MIN_CENTS)
        .max(DONATION_MAX_CENTS),
      frequency: z.enum(donationFrequencyEnum.enumValues),
      projectId: z.uuid().nullable(),
      newsletterOptIn: z.boolean(),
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
    const project = input.projectId
      ? await findDonatableProject(input.projectId)
      : undefined;
    if (input.projectId && !project) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'This project is not accepting donations.',
      });
    }
    const monthly = input.frequency === 'monthly';
    const recipient = project
      ? `${project.name} (${ORGANIZATION})`
      : ORGANIZATION;
    const productName = `${monthly ? 'Monthly donation' : 'Donation'} to ${recipient}`;
    const metadata = {
      source: DONATION_SOURCE,
      newsletter_opt_in: input.newsletterOptIn ? 'true' : 'false',
      ...(project ? { [DONATION_PROJECT_KEY]: project.id } : {}),
    };
    const canceled = new URL('/donate?status=canceled', selfUrl);
    if (project) canceled.searchParams.set('project', project.id);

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
        cancel_url: canceled.href,
        ...(monthly
          ? {
              mode: 'subscription',
              // Copied onto the subscription so the Dashboard shows the project.
              subscription_data: { description: productName, metadata },
            }
          : {
              mode: 'payment',
              submit_type: 'donate',
              customer_creation: 'always',
              // Copied onto the payment so the Payments list shows the
              // project and it can be searched by metadata.
              payment_intent_data: { description: productName, metadata },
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
