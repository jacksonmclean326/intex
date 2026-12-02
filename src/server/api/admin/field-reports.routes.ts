import { alias } from 'drizzle-orm/pg-core';
import { adminPhotoSchema } from '../../../shared/admin-photo';
import { adminPhotoSelection, savePhotoChanges } from './photo-changes';
import { asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import db from '../../../db';
import { locationTable, photoTable } from '../../../db/schema/core';
import {
  pillarEnum,
  entryTypeEnum,
  reviewstatusEnum,
} from '../../../db/schema/enum';
import {
  benefittedEmployeeTable,
  fieldEntryEmployeeTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectTable,
} from '../../../db/schema/project';
import { userTable } from '../../../db/schema/user';
import { authorizedProcedure, router } from '../trpc';

const fieldReportInput = z.object({
  projectId: z.uuid(),
  pillar: z.enum(pillarEnum.enumValues),
  entryType: z.enum(entryTypeEnum.enumValues),
  dateOfEntry: z.date().nullable(),
  locationId: z.uuid(),
  peopleServed: z.number().int().nullable(),
  hours: z.number().int().nullable(),
  monthlyRevenue: z.number().int().nullable(),
  note: z.string().nullable(),
  reviewStatus: z.enum(reviewstatusEnum.enumValues).optional(),
  employeeIds: z.array(z.uuid()),
  photoFileKeys: z.array(z.uuid()),
  photoChanges: z.array(adminPhotoSchema),
});

const admin = authorizedProcedure.meta({
  requiredPermissions: ['approve_field_changes'],
});

const reviewer = alias(userTable, 'reviewer');

export const fieldReportsAdminRouter = router({
  list: admin.input(z.object({})).query(async () => {
    const rows = await db
      .select({
        id: fieldEntryTable.id,
        createdAt: fieldEntryTable.createdAt,
        projectId: fieldEntryTable.projectId,
        projectName: projectTable.name,
        fieldOperatorId: fieldEntryTable.fieldOperatorId,
        fieldOperatorName: sql<string>`concat_ws(' ', ${userTable.firstName}, ${userTable.lastName})`,
        fieldOperatorEmail: userTable.email,
        pillar: fieldEntryTable.pillar,
        entryType: fieldEntryTable.entryType,
        dateOfEntry: fieldEntryTable.dateOfEntry,
        locationId: fieldEntryTable.locationId,
        locationName: locationTable.name,
        locationAddress: locationTable.address,
        peopleServed: fieldEntryTable.peopleServed,
        hours: fieldEntryTable.hours,
        monthlyRevenue: fieldEntryTable.monthly_revenue,
        note: fieldEntryTable.note,
        reviewStatus: fieldEntryTable.review_status,
        reviewerName: sql<
          string | null
        >`nullif(concat_ws(' ', ${reviewer.firstName}, ${reviewer.lastName}), '')`,
      })
      .from(fieldEntryTable)
      .innerJoin(projectTable, eq(fieldEntryTable.projectId, projectTable.id))
      .innerJoin(userTable, eq(fieldEntryTable.fieldOperatorId, userTable.id))
      .leftJoin(reviewer, eq(fieldEntryTable.reviewerId, reviewer.id))
      .innerJoin(
        locationTable,
        eq(fieldEntryTable.locationId, locationTable.id)
      )
      .orderBy(asc(fieldEntryTable.createdAt), asc(fieldEntryTable.id));

    const [employeeLinks, photoLinks] = await Promise.all([
      db
        .select({
          fieldEntryId: fieldEntryEmployeeTable.fieldEntryId,
          employeeId: benefittedEmployeeTable.id,
          firstName: benefittedEmployeeTable.firstName,
          lastName: benefittedEmployeeTable.lastName,
        })
        .from(fieldEntryEmployeeTable)
        .innerJoin(
          benefittedEmployeeTable,
          eq(fieldEntryEmployeeTable.employeeId, benefittedEmployeeTable.id)
        ),
      db
        .select({
          fieldEntryId: fieldEntryPhotoTable.fieldEntryId,
          ...adminPhotoSelection,
        })
        .from(fieldEntryPhotoTable)
        .innerJoin(
          photoTable,
          eq(fieldEntryPhotoTable.photoFileKey, photoTable.fileKey)
        ),
    ]);

    return rows.map(row => ({
      ...row,
      employees: employeeLinks.filter(link => link.fieldEntryId === row.id),
      photos: photoLinks.filter(link => link.fieldEntryId === row.id),
    }));
  }),
  options: admin.input(z.object({})).query(async () => {
    const [projects, locations, employees] = await Promise.all([
      db
        .select({ id: projectTable.id, name: projectTable.name })
        .from(projectTable),
      db
        .select({ id: locationTable.id, name: locationTable.name })
        .from(locationTable),
      db.select().from(benefittedEmployeeTable),
    ]);
    return { projects, locations, employees };
  }),
  update: admin
    .input(z.object({ id: z.uuid(), data: fieldReportInput }))
    .mutation(async ({ input, ctx }) => {
      const { reviewStatus } = input.data;
      return db.transaction(async tx => {
        const [entry] = await tx
          .update(fieldEntryTable)
          .set({
            projectId: input.data.projectId,
            pillar: input.data.pillar,
            entryType: input.data.entryType,
            dateOfEntry: input.data.dateOfEntry,
            locationId: input.data.locationId,
            peopleServed: input.data.peopleServed,
            hours: input.data.hours,
            monthly_revenue: input.data.monthlyRevenue,
            note: input.data.note,
            review_status: reviewStatus,
            reviewerId:
              reviewStatus === undefined
                ? undefined
                : sql`case
                  when ${fieldEntryTable.review_status}::text is distinct from ${reviewStatus}
                    then ${ctx.userId}::uuid
                  else ${fieldEntryTable.reviewerId}
                end`,
          })
          .where(eq(fieldEntryTable.id, input.id))
          .returning({ id: fieldEntryTable.id });
        if (!entry) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Field report not found.',
          });
        }
        await tx
          .delete(fieldEntryEmployeeTable)
          .where(eq(fieldEntryEmployeeTable.fieldEntryId, entry.id));
        const linkedPhotos = await tx
          .select({ fileKey: fieldEntryPhotoTable.photoFileKey })
          .from(fieldEntryPhotoTable)
          .where(eq(fieldEntryPhotoTable.fieldEntryId, entry.id));
        await savePhotoChanges(
          tx,
          input.data.photoFileKeys,
          input.data.photoChanges,
          linkedPhotos.map(photo => photo.fileKey)
        );
        await tx
          .delete(fieldEntryPhotoTable)
          .where(eq(fieldEntryPhotoTable.fieldEntryId, entry.id));
        if (input.data.employeeIds.length > 0) {
          await tx.insert(fieldEntryEmployeeTable).values(
            input.data.employeeIds.map(employeeId => ({
              employeeId,
              fieldEntryId: entry.id,
            }))
          );
        }
        if (input.data.photoFileKeys.length > 0) {
          await tx.insert(fieldEntryPhotoTable).values(
            input.data.photoFileKeys.map(photoFileKey => ({
              photoFileKey,
              fieldEntryId: entry.id,
            }))
          );
        }
        return entry;
      });
    }),
  delete: admin
    .input(z.object({ id: z.uuid() }))
    .output(z.object({ deleted: z.literal(true) }))
    .mutation(async ({ input }) => {
      await db.delete(fieldEntryTable).where(eq(fieldEntryTable.id, input.id));
      return { deleted: true };
    }),
});
