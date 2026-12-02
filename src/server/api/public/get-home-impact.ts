import { and, count, countDistinct, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { inquiryTable } from '../../../db/schema/core';
import { projectEmployeeTable, projectTable } from '../../../db/schema/project';
import { publicProcedure } from '../trpc';

const total = z.number().int().nonnegative();

export const getHomeImpact = publicProcedure
  .input(z.object({}))
  .output(z.object({ projects: total, jobs: total, donors: total }))
  .query(async () => {
    const [[projects], [jobs], [donors]] = await Promise.all([
      db.select({ total: count() }).from(projectTable),
      db
        .select({ total: countDistinct(projectEmployeeTable.employeeId) })
        .from(projectEmployeeTable),
      db
        .select({
          total: countDistinct(
            sql`nullif(lower(trim(${inquiryTable.email})), '')`
          ),
        })
        .from(inquiryTable)
        .where(
          and(
            eq(inquiryTable.type, 'donor'),
            eq(inquiryTable.isSpam, false),
            ne(inquiryTable.status, 'spam-no-contact')
          )
        ),
    ]);

    return {
      projects: projects?.total ?? 0,
      jobs: jobs?.total ?? 0,
      donors: donors?.total ?? 0,
    };
  });
