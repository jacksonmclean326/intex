// Records a consent withdrawal and makes the related field content unavailable.
import { TRPCError } from '@trpc/server';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import db from '../../../db';
import {
  fieldConsentTable,
  fieldConsentWithdrawalTable,
} from '../../../db/schema/project';
import { getEnv } from '../../../env';
import { EmailClientProvider } from '../../clients/providers/email.pvdr';
import { publicProcedure } from '../trpc';

export const requestConsentWithdrawal = publicProcedure
  .input(
    z.object({
      email: z
        .email()
        .max(254)
        .transform(value => value.toLowerCase()),
    })
  )
  .mutation(async ({ input }) => {
    await db.transaction(async transaction => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${input.email}, 0))`
      );
      const consents = await transaction
        .select({
          id: fieldConsentTable.id,
          scope: fieldConsentTable.scope,
          expires: fieldConsentWithdrawalTable.expiresAt,
        })
        .from(fieldConsentTable)
        .leftJoin(
          fieldConsentWithdrawalTable,
          eq(fieldConsentWithdrawalTable.consentId, fieldConsentTable.id)
        )
        .where(
          and(
            sql`lower(${fieldConsentTable.withdrawalEmail}) = ${input.email}`,
            isNull(fieldConsentTable.withdrawnAt)
          )
        )
        .limit(50);
      const links: string[] = [];
      for (const consent of consents) {
        // A mailbox receives at most one confirmation for each record per hour.
        if (consent.expires && consent.expires > new Date()) continue;
        const token = randomBytes(32).toString('hex');
        const tokenHash = createHash('sha256').update(token).digest('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
        await transaction
          .insert(fieldConsentWithdrawalTable)
          .values({ consentId: consent.id, tokenHash, expiresAt })
          .onConflictDoUpdate({
            target: fieldConsentWithdrawalTable.consentId,
            set: { tokenHash, expiresAt, consumedAt: null },
          });
        const link = new URL('/consent-withdrawal', getEnv().SELF_URL);
        link.hash = token;
        links.push(
          `${consent.scope === 'photo' ? 'Photo' : consent.scope === 'story' ? 'Story' : 'Group report'} consent\n${link.href}`
        );
      }
      if (!links.length) return;
      await EmailClientProvider.provide().sendMail({
        from: process.env['EMAIL_USER'],
        to: input.email,
        subject: 'Confirm your SRCA consent withdrawal',
        text: `You requested to withdraw consent from SRCA records. Open the link for each item you want removed and confirm your choice. These links expire in one hour.\n\n${links.join('\n\n')}\n\nIf you did not request this, you can ignore this email.`,
      });
    });
    return { requested: true };
  });

export const confirmConsentWithdrawal = publicProcedure
  .input(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }))
  .mutation(async ({ input }) =>
    db.transaction(async transaction => {
      const tokenHash = createHash('sha256').update(input.token).digest('hex');
      const [request] = await transaction
        .select()
        .from(fieldConsentWithdrawalTable)
        .where(
          and(
            eq(fieldConsentWithdrawalTable.tokenHash, tokenHash),
            gt(fieldConsentWithdrawalTable.expiresAt, new Date())
          )
        )
        .for('update');
      if (!request)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'This confirmation link has expired. Request a new email.',
        });
      if (!request.consumedAt) {
        const now = new Date();
        await transaction
          .update(fieldConsentWithdrawalTable)
          .set({ consumedAt: now })
          .where(eq(fieldConsentWithdrawalTable.consentId, request.consentId));
        await transaction
          .update(fieldConsentTable)
          .set({ withdrawnAt: now })
          .where(eq(fieldConsentTable.id, request.consentId));
      }
      return { withdrawn: true };
    })
  );
