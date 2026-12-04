// The development seed resets the local data and restores the demo site.
import { readFile } from 'node:fs/promises';
import db from '..';
import { inquiryTable } from '../schema/core';
import {
  benefittedEmployeeTable,
  fieldEntryEmployeeTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectEmployeeTable,
} from '../schema/project';
import { userTable } from '../schema/user';
import {
  adminSubject,
  fieldOperatorSubject,
  inquiries,
  users,
} from './admin-fixtures';
import { deleteAll } from './delete';
import { insertInitialSiteRecords } from './initial-site';
import { projects } from './site-fixtures';
import { defineOptions } from './types';

export const options = defineOptions({
  'initial-site': {
    type: 'boolean',
    description:
      'Seed site pages and projects without replacing existing data.',
  },
});

export async function seed(): Promise<void> {
  if (process.env['ENVIRONMENT'] !== 'dev') {
    throw new Error(
      'The reset seed requires ENVIRONMENT=dev. Use --initial-site to initialize another environment.'
    );
  }

  // Keep the reset and sample data together so a failed seed can't leave a half-built site.
  await db.transaction(async tx => {
    await deleteAll(tx);
    await insertInitialSiteRecords(tx, filename =>
      readFile(new URL('./photos/' + filename, import.meta.url))
    );

    const seededUsers = await tx
      .insert(userTable)
      .values(users)
      .returning({ id: userTable.id, cognitoSub: userTable.cognitoSub });
    const fieldOperator = seededUsers.find(
      user => user.cognitoSub === fieldOperatorSubject
    );
    const reviewer = seededUsers.find(user => user.cognitoSub === adminSubject);
    if (!fieldOperator || !reviewer) {
      throw new Error(
        'Could not find the demo field operator or reviewer after seeding users.'
      );
    }

    await tx.insert(inquiryTable).values(inquiries);

    for (const project of projects) {
      const { id: projectId, report, employee } = project;
      if (!report) continue;
      await tx.insert(fieldEntryTable).values({
        ...report,
        projectId,
        fieldOperatorId: fieldOperator.id,
        pillar: project.pillar,
        locationId: project.location.id,
        reviewerId:
          report.review_status === 'approved' ||
          report.review_status === 'rejected'
            ? reviewer.id
            : null,
      });
      await tx.insert(fieldEntryPhotoTable).values({
        fieldEntryId: report.id,
        photoFileKey: project.photo.fileKey,
      });

      if (!employee) continue;
      await tx.insert(benefittedEmployeeTable).values(employee);
      await tx
        .insert(projectEmployeeTable)
        .values({ projectId, employeeId: employee.id });
      await tx
        .insert(fieldEntryEmployeeTable)
        .values({ fieldEntryId: report.id, employeeId: employee.id });
    }
  });
}
