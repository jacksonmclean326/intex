import { sql } from 'drizzle-orm';
import type db from '..';
import {
  inquiryTable,
  locationTable,
  pageTable,
  photoTable,
} from '../schema/core';
import { donationTable } from '../schema/donation';
import {
  benefittedEmployeeTable,
  fieldConsentTable,
  fieldConsentWithdrawalTable,
  fieldEntryEmployeeTable,
  fieldEntryParticipantTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  fieldParticipantTable,
  projectEmployeeTable,
  projectTable,
} from '../schema/project';
import { userTable } from '../schema/user';

export async function deleteAll(connection: Pick<typeof db, 'execute'>) {
  await connection.execute(sql`
    TRUNCATE TABLE
      ${fieldConsentWithdrawalTable}, ${fieldConsentTable},
      ${fieldEntryParticipantTable}, ${fieldParticipantTable},
      ${fieldEntryEmployeeTable}, ${fieldEntryPhotoTable}, ${fieldEntryTable},
      ${projectEmployeeTable}, ${projectTable},
      ${benefittedEmployeeTable}, ${inquiryTable}, ${locationTable},
      ${pageTable}, ${photoTable}, ${userTable}, ${donationTable}
  `);
}
