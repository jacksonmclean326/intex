import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { locationTable, photoTable } from '../../../db/schema/core';
import {
  benefittedEmployeeTable,
  fieldConsentTable,
  fieldEntryEmployeeTable,
  fieldEntryParticipantTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
} from '../../../db/schema/project';
import { authorizedProcedure } from '../trpc';

export const getFieldReport = authorizedProcedure
  .meta({
    requiredPermissions: ['make_field_changes', 'approve_field_changes'],
  })
  .input(z.uuid())
  .query(async ({ input, ctx }) => {
    const [report] = await db
      .select()
      .from(fieldEntryTable)
      .where(eq(fieldEntryTable.id, input));
    if (
      !report ||
      (report.fieldOperatorId !== ctx.userId &&
        !ctx.user.roles.includes('admin'))
    ) {
      throw new TRPCError({ code: 'NOT_FOUND' });
    }
    const [locations, employees, consents, photos, participants] =
      await Promise.all([
        db
          .select()
          .from(locationTable)
          .where(eq(locationTable.id, report.locationId)),
        db
          .select({
            id: benefittedEmployeeTable.id,
            firstName: benefittedEmployeeTable.firstName,
            lastName: benefittedEmployeeTable.lastName,
          })
          .from(fieldEntryEmployeeTable)
          .innerJoin(
            benefittedEmployeeTable,
            eq(fieldEntryEmployeeTable.employeeId, benefittedEmployeeTable.id)
          )
          .where(eq(fieldEntryEmployeeTable.fieldEntryId, input)),
        db
          .select()
          .from(fieldConsentTable)
          .where(eq(fieldConsentTable.fieldEntryId, input)),
        db
          .select({ fileKey: photoTable.fileKey, altText: photoTable.altText })
          .from(fieldEntryPhotoTable)
          .innerJoin(
            photoTable,
            eq(photoTable.fileKey, fieldEntryPhotoTable.photoFileKey)
          )
          .where(and(eq(fieldEntryPhotoTable.fieldEntryId, input))),
        db
          .select({ code: fieldEntryParticipantTable.participantCode })
          .from(fieldEntryParticipantTable)
          .where(eq(fieldEntryParticipantTable.fieldEntryId, input)),
      ]);
    return {
      report,
      location: locations[0],
      employees,
      consents,
      photos,
      participants,
    };
  });
