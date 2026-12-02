import { asc, eq, ilike, or } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../../db';
import { inquiryTable } from '../../../db/schema/core';
import {
  givingRangeEnum,
  inquiryTypeEnum,
  pillarEnum,
  statusEnum,
  supportTypeEnum,
} from '../../../db/schema/enum';
import { authorizedProcedure, router } from '../trpc';

const inquiryInput = z.object({
  type: z.enum(inquiryTypeEnum.enumValues),
  name: z.string().trim().min(1).max(200),
  phone: z.string().nullable(),
  email: z.email(),
  organization: z.string().nullable(),
  role: z.string().nullable(),
  country: z.string().trim().min(1),
  state: z.string().trim().min(1),
  pillar: z.array(z.enum(pillarEnum.enumValues)),
  typeOfSupport: z.array(z.enum(supportTypeEnum.enumValues)),
  givingRange: z.enum(givingRangeEnum.enumValues).nullable(),
  university: z.string().nullable(),
  program: z.string().nullable(),
  message: z.string().trim().min(1),
  newsletterOptIn: z.boolean(),
  consentToContact: z.boolean(),
  status: z.enum(statusEnum.enumValues),
  note: z.string().nullable(),
  isSpam: z.boolean(),
  sourcePage: z.string().trim().min(1),
});

const inquiryOutput = z.object({
  id: z.uuid(),
  createdAt: z.date(),
  updatedAt: z.date(),
  type: z.enum(inquiryTypeEnum.enumValues),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string(),
  organization: z.string().nullable(),
  role: z.string().nullable(),
  country: z.string(),
  state: z.string(),
  pillar: z.array(z.enum(pillarEnum.enumValues)),
  typeOfSupport: z.array(z.enum(supportTypeEnum.enumValues)),
  givingRange: z.enum(givingRangeEnum.enumValues).nullable(),
  university: z.string().nullable(),
  program: z.string().nullable(),
  message: z.string(),
  newsletter_opt_in: z.boolean(),
  consent_to_contact: z.boolean(),
  status: z.enum(statusEnum.enumValues),
  note: z.string().nullable(),
  isSpam: z.boolean(),
  sourcePage: z.string(),
});

const admin = authorizedProcedure.meta({
  requiredPermissions: ['manage_inquiries'],
});

function optionalText(value: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed;
}

export const inquiriesAdminRouter = router({
  list: admin
    .input(z.object({ search: z.string().trim().default('') }))
    .output(z.array(inquiryOutput))
    .query(async ({ input }) => {
      const search = input.search;
      return db
        .select()
        .from(inquiryTable)
        .where(
          search
            ? or(
                ilike(inquiryTable.name, `%${search}%`),
                ilike(inquiryTable.email, `%${search}%`),
                ilike(inquiryTable.organization, `%${search}%`)
              )
            : undefined
        )
        .orderBy(asc(inquiryTable.createdAt), asc(inquiryTable.id));
    }),
  create: admin
    .input(inquiryInput)
    .output(inquiryOutput)
    .mutation(async ({ input }) => {
      const [created] = await db
        .insert(inquiryTable)
        .values({
          type: input.type,
          name: input.name,
          phone: optionalText(input.phone),
          email: input.email,
          organization: optionalText(input.organization),
          role: optionalText(input.role),
          country: input.country,
          state: input.state,
          pillar: input.pillar,
          typeOfSupport: input.typeOfSupport,
          givingRange: input.givingRange,
          university: optionalText(input.university),
          program: optionalText(input.program),
          message: input.message,
          newsletter_opt_in: input.newsletterOptIn,
          consent_to_contact: input.consentToContact,
          status: input.status,
          note: optionalText(input.note),
          isSpam: input.isSpam,
          sourcePage: input.sourcePage,
        })
        .returning();
      if (!created) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Inquiry was not created.',
        });
      }
      return created;
    }),
  update: admin
    .input(z.object({ id: z.uuid(), data: inquiryInput }))
    .output(inquiryOutput)
    .mutation(async ({ input }) => {
      const [updated] = await db
        .update(inquiryTable)
        .set({
          type: input.data.type,
          name: input.data.name,
          phone: optionalText(input.data.phone),
          email: input.data.email,
          organization: optionalText(input.data.organization),
          role: optionalText(input.data.role),
          country: input.data.country,
          state: input.data.state,
          pillar: input.data.pillar,
          typeOfSupport: input.data.typeOfSupport,
          givingRange: input.data.givingRange,
          university: optionalText(input.data.university),
          program: optionalText(input.data.program),
          message: input.data.message,
          newsletter_opt_in: input.data.newsletterOptIn,
          consent_to_contact: input.data.consentToContact,
          status: input.data.status,
          note: optionalText(input.data.note),
          isSpam: input.data.isSpam,
          sourcePage: input.data.sourcePage,
        })
        .where(eq(inquiryTable.id, input.id))
        .returning();
      if (!updated) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Inquiry not found.',
        });
      }
      return updated;
    }),
  delete: admin
    .input(z.object({ id: z.uuid() }))
    .output(z.object({ deleted: z.literal(true) }))
    .mutation(async ({ input }) => {
      await db.delete(inquiryTable).where(eq(inquiryTable.id, input.id));
      return { deleted: true };
    }),
});
