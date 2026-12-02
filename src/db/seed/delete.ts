import { sql } from 'drizzle-orm';
import type db from '..';
import {
  inquiryTable,
  locationTable,
  pageTable,
  photoTable,
} from '../schema/core';
import {
  benefittedEmployeeTable,
  fieldEntryEmployeeTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectEmployeeTable,
  projectPhotoTable,
  projectTable,
} from '../schema/project';
import { userTable } from '../schema/user';

export async function deleteAll(connection: Pick<typeof db, 'execute'>) {
  await connection.execute(sql`
    TRUNCATE TABLE
      ${fieldEntryEmployeeTable}, ${fieldEntryPhotoTable}, ${fieldEntryTable},
      ${projectEmployeeTable}, ${projectPhotoTable}, ${projectTable},
      ${benefittedEmployeeTable}, ${inquiryTable}, ${locationTable},
      ${pageTable}, ${photoTable}, ${userTable}
  `);
}
