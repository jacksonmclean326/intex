// Loads inquiry rows with the filters and pending status used by the staff table.
import { asc, desc, eq, getColumns, lt, sql } from 'drizzle-orm';
import db from '../../../db';
import { inquiryTable } from '../../../db/schema/core';

const overdueAfterMs = 5 * 24 * 60 * 60 * 1000;

export function listAdminInquiries() {
  const cutoff = new Date(Date.now() - overdueAfterMs);
  const overdue = sql<boolean>`${eq(inquiryTable.status, 'pending')} and ${lt(inquiryTable.createdAt, cutoff)}`;
  return db
    .select({ ...getColumns(inquiryTable), overdue })
    .from(inquiryTable)
    .orderBy(
      desc(sql`(${overdue})`),
      asc(inquiryTable.status),
      asc(sql`case when ${overdue} then ${inquiryTable.createdAt} end`),
      desc(inquiryTable.createdAt),
      desc(inquiryTable.id)
    );
}
