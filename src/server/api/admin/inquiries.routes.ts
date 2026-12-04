// Admin-only inquiry actions are grouped in this router.
import { eq } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../../db';
import { inquiryTable } from '../../../db/schema/core';
import { statusEnum } from '../../../db/schema/enum';
import { authorizedProcedure, router } from '../trpc';
import { listAdminInquiries } from './list-inquiries';

const admin = authorizedProcedure.meta({
  requiredPermissions: ['manage_inquiries'],
});

export const inquiriesAdminRouter = router({
  list: admin.input(z.object({})).query(listAdminInquiries),
  update: admin
    .input(
      z
        .object({
          id: z.uuid(),
          status: z.enum(statusEnum.enumValues).optional(),
          note: z.string().trim().nullable().optional(),
        })
        .refine(input => input.status !== undefined || input.note !== undefined)
    )
    .mutation(async ({ input }) => {
      const [updated] = await db
        .update(inquiryTable)
        .set({
          status: input.status,
          note: input.note === '' ? null : input.note,
        })
        .where(eq(inquiryTable.id, input.id))
        .returning({ id: inquiryTable.id });
      if (!updated)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Inquiry not found.',
        });
      return updated;
    }),
  delete: admin
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ input }) => {
      await db.delete(inquiryTable).where(eq(inquiryTable.id, input.id));
    }),
});
