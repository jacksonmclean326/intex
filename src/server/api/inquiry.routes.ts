// Public inquiry procedures validate and store messages from the site forms.
import { and, eq, gt, sql } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../db';
import { inquiryTable } from '../../db/schema/core';
import {
  givingRangeEnum,
  inquiryTypeEnum,
  pillarEnum,
  supportTypeEnum,
} from '../../db/schema/enum';
import { countryCodes } from '../../utils/country-codes';
import { getEnv } from '../../env';
import { publicProcedure, router } from './trpc';

const requiredText = z.string().trim().min(1);
const blockedEmailDomains = new Set([
  '10minutemail.com',
  'guerrillamail.com',
  'mailinator.com',
  'temp-mail.org',
  'throwaway.email',
  'yopmail.com',
]);

function isBlockedEmailDomain(email: string): boolean {
  const domain = email.toLowerCase().split('@').at(-1);
  return (
    domain !== undefined &&
    [...blockedEmailDomains].some(
      blocked => domain === blocked || domain.endsWith(`.${blocked}`)
    )
  );
}

const inquiryInput = z
  .object({
    type: z.enum(inquiryTypeEnum.enumValues),
    name: requiredText,
    email: z.string().trim().pipe(z.email()),
    phone: z.string().trim(),
    onBehalfOfOrganization: z.boolean(),
    organization: z.string().trim(),
    role: z.string().trim(),
    country: z.enum(countryCodes),
    state: z.string().trim(),
    pillar: z.array(z.enum(pillarEnum.enumValues)).min(1),
    typeOfSupport: z.array(z.enum(supportTypeEnum.enumValues)).min(1),
    givingRange: z.enum(givingRangeEnum.enumValues).optional(),
    university: z.string().trim(),
    program: z.string().trim(),
    message: requiredText,
    newsletterOptIn: z.boolean(),
    consentToContact: z.literal(true),
    sourcePage: z.string().regex(/^\/(?!\/)[^?#]*$/),
    turnstileToken: z.string().min(1),
  })
  .refine(
    input =>
      !(input.onBehalfOfOrganization || input.type === 'business') ||
      Boolean(input.organization && input.role),
    { message: 'Enter your organization and role.', path: ['organization'] }
  )
  .refine(
    input =>
      input.type !== 'university' || Boolean(input.university && input.program),
    { message: 'Enter your university and program.', path: ['university'] }
  )
  .refine(
    input =>
      (input.type !== 'donor' && input.type !== 'funder') ||
      input.givingRange !== undefined,
    { message: 'Select a giving frequency.', path: ['givingRange'] }
  );

export const inquiryRouter = router({
  captchaConfig: publicProcedure.input(z.object({})).query(() => ({
    siteKey: getEnv().TURNSTILE_SITE_KEY ?? '',
  })),
  submit: publicProcedure
    .input(inquiryInput)
    .mutation(async ({ input, ctx }) => {
      const { turnstileToken, ...inquiryInput } = input;
      const email = inquiryInput.email.trim().toLowerCase();
      if (isBlockedEmailDomain(email))
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'This email address cannot be used to submit an inquiry.',
        });
      const env = getEnv();
      if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Inquiry protection is not configured.',
        });
      }
      const captcha = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: env.TURNSTILE_SECRET_KEY,
            response: turnstileToken,
            remoteip: ctx.ipAddress,
          }),
        }
      );
      const captchaResult = z
        .object({ success: z.boolean() })
        .safeParse(await captcha.json());
      if (!captchaResult.success || !captchaResult.data.success) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Please complete the verification and try again.',
        });
      }
      const existingSpam = await db
        .select({ id: inquiryTable.id })
        .from(inquiryTable)
        .where(
          and(
            sql`lower(trim(${inquiryTable.email})) = ${email}`,
            sql`${inquiryTable.isSpam} = true OR ${inquiryTable.status} = 'spam-no-contact'`
          )
        )
        .limit(1);
      if (existingSpam.length)
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'This inquiry cannot be submitted.',
        });
      const recent = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(inquiryTable)
        .where(
          and(
            sql`lower(trim(${inquiryTable.email})) = ${email}`,
            gt(inquiryTable.createdAt, sql`now() - interval '1 hour'`)
          )
        );
      if ((recent[0]?.total ?? 0) >= 3)
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'Please wait before sending another inquiry.',
        });
      const normalizedInput = { ...inquiryInput, email };
      const {
        onBehalfOfOrganization,
        organization,
        role,
        givingRange,
        university,
        program,
        phone,
        newsletterOptIn,
        consentToContact,
        ...inquiry
      } = normalizedInput;

      const organizationInquiry =
        onBehalfOfOrganization || inquiry.type === 'business';
      await db.insert(inquiryTable).values({
        ...inquiry,
        phone: phone || null,
        organization: organizationInquiry ? organization : null,
        role: organizationInquiry ? role : null,
        givingRange:
          inquiry.type === 'donor' || inquiry.type === 'funder'
            ? givingRange
            : null,
        university: inquiry.type === 'university' ? university : null,
        program: inquiry.type === 'university' ? program : null,
        newsletter_opt_in: newsletterOptIn,
        consent_to_contact: consentToContact,
      });
    }),
});
