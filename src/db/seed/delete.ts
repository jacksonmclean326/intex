// Clears seedable records in dependency order before a dev reset.
import { sql } from 'drizzle-orm';
import type db from '..';
import {
  inquiryTable,
  locationTable,
  pageTable,
  photoTable,
} from '../schema/core';
import { auditLogTable } from '../schema/audit-log';
import { donationTable } from '../schema/donation';
import { newsletterSendTable } from '../schema/newsletter-send';
import {
  benefittedEmployeeTable,
  fieldConsentTable,
  fieldConsentWithdrawalTable,
  fieldEntryEmployeeTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectEmployeeTable,
  projectTable,
} from '../schema/project';
import { userTable } from '../schema/user';

export async function deleteAll(connection: Pick<typeof db, 'execute'>) {
  await connection.execute(sql`
    TRUNCATE TABLE
      ${fieldConsentWithdrawalTable}, ${fieldConsentTable},
      ${fieldEntryEmployeeTable}, ${fieldEntryPhotoTable}, ${fieldEntryTable},
      ${projectEmployeeTable}, ${projectTable},
      ${benefittedEmployeeTable}, ${inquiryTable}, ${locationTable},
      ${pageTable}, ${photoTable}, ${userTable}, ${donationTable},
      ${newsletterSendTable}, ${auditLogTable}
  `);
}
