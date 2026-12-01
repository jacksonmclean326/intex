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
import { publicProcedure, router } from './trpc';

const requiredText = z.string().trim().min(1);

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
  submit: publicProcedure.input(inquiryInput).mutation(async ({ input }) => {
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
    } = input;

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
