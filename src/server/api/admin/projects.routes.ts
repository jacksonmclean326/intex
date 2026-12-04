// Admin procedures for creating, editing, and removing projects and businesses.
import { adminPhotoSchema } from '../../../shared/admin-photo';
import { adminPhotoSelection, savePhotoChanges } from './photo-changes';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import db from '../../../db';
import { locationTable, photoTable } from '../../../db/schema/core';
import { pillarEnum } from '../../../db/schema/enum';
import {
  benefittedEmployeeTable,
  projectEmployeeTable,
  projectTable,
} from '../../../db/schema/project';
import { authorizedProcedure, router } from '../trpc';

const projectInput = z
  .object({
    name: z.string().trim().min(1).max(200),
    pillar: z.enum(pillarEnum.enumValues),
    description: z.string().trim().min(1),
    businessStartDate: z.iso.date().nullable(),
    selfSustainingProgress: z.string().trim().max(2000).nullable(),
    locationId: z.uuid(),
    employeeIds: z.array(z.uuid()),
    thumbnailFileKey: z.uuid(),
    thumbnailChange: adminPhotoSchema.optional(),
  })
  .refine(
    input =>
      input.pillar !== 'job_creation' || input.businessStartDate !== null,
    {
      path: ['businessStartDate'],
      message: 'A business start date is required.',
    }
  )
  .refine(
    input => !input.thumbnailChange || input.thumbnailChange.consentGiven,
    {
      path: ['thumbnailChange'],
      message: 'Consent is required before a thumbnail can be displayed.',
    }
  );

const admin = authorizedProcedure.meta({
  requiredPermissions: ['approve_field_changes'],
});

export const projectsAdminRouter = router({
  list: admin.input(z.object({})).query(async () => {
    const [rows, employeeLinks] = await Promise.all([
      db
        .select({
          id: projectTable.id,
          name: projectTable.name,
          pillar: projectTable.pillar,
          description: projectTable.description,
          businessStartDate: projectTable.businessStartDate,
          selfSustainingProgress: projectTable.selfSustainingProgress,
          locationId: locationTable.id,
          locationName: locationTable.name,
          address: locationTable.address,
          latitude: locationTable.latitude,
          longitude: locationTable.longitude,
          thumbnail: adminPhotoSelection,
        })
        .from(projectTable)
        .innerJoin(locationTable, eq(projectTable.locationId, locationTable.id))
        .innerJoin(
          photoTable,
          eq(projectTable.thumbnailFileKey, photoTable.fileKey)
        )
        .orderBy(asc(projectTable.name), asc(projectTable.id)),
      db
        .select({
          projectId: projectEmployeeTable.projectId,
          employeeId: benefittedEmployeeTable.id,
          firstName: benefittedEmployeeTable.firstName,
          lastName: benefittedEmployeeTable.lastName,
        })
        .from(projectEmployeeTable)
        .innerJoin(
          benefittedEmployeeTable,
          eq(projectEmployeeTable.employeeId, benefittedEmployeeTable.id)
        ),
    ]);

    return rows.map(row => ({
      ...row,
      employees: employeeLinks.filter(link => link.projectId === row.id),
    }));
  }),
  options: admin.input(z.object({})).query(async () => {
    const [locations, employees] = await Promise.all([
      db
        .select({ id: locationTable.id, name: locationTable.name })
        .from(locationTable),
      db.select().from(benefittedEmployeeTable),
    ]);
    return { locations, employees };
  }),
  create: admin.input(projectInput).mutation(async ({ input }) => {
    return db.transaction(async tx => {
      const { thumbnailFileKey, thumbnailChange } = input;
      await savePhotoChanges(
        tx,
        [thumbnailFileKey],
        thumbnailChange ? [thumbnailChange] : []
      );
      const [project] = await tx
        .insert(projectTable)
        .values({
          name: input.name,
          pillar: input.pillar,
          description: input.description,
          businessStartDate: input.businessStartDate,
          selfSustainingProgress: input.selfSustainingProgress,
          locationId: input.locationId,
          thumbnailFileKey,
        })
        .returning({ id: projectTable.id });
      if (!project) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Project was not created.',
        });
      }
      if (input.employeeIds.length > 0) {
        await tx.insert(projectEmployeeTable).values(
          input.employeeIds.map(employeeId => ({
            employeeId,
            projectId: project.id,
          }))
        );
      }
      return project;
    });
  }),
  update: admin
    .input(z.object({ id: z.uuid(), data: projectInput }))
    .mutation(async ({ input }) => {
      return db.transaction(async tx => {
        const [currentProject] = await tx
          .select({
            id: projectTable.id,
            thumbnailFileKey: projectTable.thumbnailFileKey,
          })
          .from(projectTable)
          .where(eq(projectTable.id, input.id))
          .for('update');
        if (!currentProject) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Project not found.',
          });
        }
        const { thumbnailFileKey, thumbnailChange } = input.data;
        await savePhotoChanges(
          tx,
          [thumbnailFileKey],
          thumbnailChange ? [thumbnailChange] : [],
          [currentProject.thumbnailFileKey]
        );
        const [project] = await tx
          .update(projectTable)
          .set({
            name: input.data.name,
            pillar: input.data.pillar,
            description: input.data.description,
            businessStartDate: input.data.businessStartDate,
            selfSustainingProgress: input.data.selfSustainingProgress,
            locationId: input.data.locationId,
            thumbnailFileKey,
          })
          .where(eq(projectTable.id, input.id))
          .returning({ id: projectTable.id });
        if (!project) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Project not found.',
          });
        }
        await tx
          .delete(projectEmployeeTable)
          .where(eq(projectEmployeeTable.projectId, project.id));
        if (input.data.employeeIds.length > 0) {
          await tx.insert(projectEmployeeTable).values(
            input.data.employeeIds.map(employeeId => ({
              employeeId,
              projectId: project.id,
            }))
          );
        }
        return project;
      });
    }),
  delete: admin
    .input(z.object({ id: z.uuid() }))
    .output(z.object({ deleted: z.literal(true) }))
    .mutation(async ({ input }) => {
      await db.delete(projectTable).where(eq(projectTable.id, input.id));
      return { deleted: true };
    }),
});
