// Builds the totals shown in the homepage impact section.
import { and, count, countDistinct, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { type AnyPgColumn, union } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import db from '../../../db';
import { inquiryTable } from '../../../db/schema/core';
import { donationTable } from '../../../db/schema/donation';
import { projectEmployeeTable, projectTable } from '../../../db/schema/project';
import { publicProcedure } from '../trpc';

const total = z.number().int().nonnegative();

export const getHomeImpact = publicProcedure
  .input(z.object({}))
  .output(
    z.object({
      projects: total,
      jobs: total,
      donors: total,
      donatedCents: total,
    })
  )
  .query(async () => {
    // A donor counts once whether they sent a donor inquiry, gave online, or both.
    const normalizedEmail = (column: AnyPgColumn) =>
      sql<string>`nullif(lower(trim(${column})), '')`.as('email');
    const donorEmails = union(
      db
        .select({ email: normalizedEmail(inquiryTable.email) })
        .from(inquiryTable)
        .where(
          and(
            eq(inquiryTable.type, 'donor'),
            eq(inquiryTable.isSpam, false),
            ne(inquiryTable.status, 'spam-no-contact')
          )
        ),
      db
        .select({ email: normalizedEmail(donationTable.donorEmail) })
        .from(donationTable)
        .where(isNotNull(donationTable.donorEmail))
    ).as('donor_emails');

    const [[projects], [jobs], [donors], [donations]] = await Promise.all([
      db.select({ total: count() }).from(projectTable),
      db
        .select({ total: countDistinct(projectEmployeeTable.employeeId) })
        .from(projectEmployeeTable),
      db.select({ total: countDistinct(donorEmails.email) }).from(donorEmails),
      db
        .select({
          total:
            sql<number>`coalesce(sum(${donationTable.amountCents}), 0)`.mapWith(
              Number
            ),
        })
        .from(donationTable),
    ]);

    return {
      projects: projects?.total ?? 0,
      jobs: jobs?.total ?? 0,
      donors: donors?.total ?? 0,
      donatedCents: donations?.total ?? 0,
    };
  });
