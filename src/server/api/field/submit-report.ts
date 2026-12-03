import { HeadObjectCommand } from '@aws-sdk/client-s3';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import db from '../../../db';
import { locationTable, photoTable } from '../../../db/schema/core';
import {
  benefittedEmployeeTable,
  fieldConsentTable,
  fieldEntryEmployeeTable,
  fieldEntryParticipantTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  fieldParticipantTable,
  projectTable,
} from '../../../db/schema/project';
import { fieldReportSchema } from '../../../shared/field-report';
import { FileClientProvider } from '../../clients/providers/file.pvdr';
import { authorizedProcedure } from '../trpc';
import { fieldPhotoKey } from './report-files';
import type { ReviewStatus } from '../../../db/schema/enum';

export const submitFieldReport = authorizedProcedure
  .meta({ requiredPermissions: ['make_field_changes'] })
  .input(fieldReportSchema)
  .mutation(
    async ({ input, ctx }): Promise<{ id: string; status: ReviewStatus }> =>
      db.transaction(async transaction => {
        if (input.recordedBy !== ctx.userId)
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Sign in as the staff member who recorded this report.',
          });
        // The same lock covers upload and submission across workers and retries.
        await transaction.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${input.id}, 0))`
        );
        const [existing] = await transaction
          .select()
          .from(fieldEntryTable)
          .where(eq(fieldEntryTable.id, input.id));
        if (existing) {
          if (existing.fieldOperatorId !== ctx.userId)
            throw new TRPCError({ code: 'FORBIDDEN' });
          return { id: existing.id, status: existing.review_status };
        }
        const [project] = await transaction
          .select()
          .from(projectTable)
          .where(eq(projectTable.id, input.projectId));
        if (!project)
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'This project is no longer available.',
          });
        let replacesEntryId = input.replacesEntryId;
        if (input.replacesEntryId) {
          const [source] = await transaction
            .select()
            .from(fieldEntryTable)
            .where(
              and(
                eq(fieldEntryTable.id, input.replacesEntryId),
                eq(fieldEntryTable.fieldOperatorId, ctx.userId)
              )
            )
            .for('update');
          if (source?.review_status !== 'rejected')
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Only returned reports can be resubmitted.',
            });
          // Repeated returns continue to replace the original publication.
          replacesEntryId = source.replacesEntryId ?? source.id;
          if (replacesEntryId !== source.id) {
            await transaction
              .select({ id: fieldEntryTable.id })
              .from(fieldEntryTable)
              .where(eq(fieldEntryTable.id, replacesEntryId))
              .for('update');
          }
          const [pending] = await transaction
            .select({ id: fieldEntryTable.id })
            .from(fieldEntryTable)
            .where(
              and(
                eq(fieldEntryTable.replacesEntryId, replacesEntryId),
                inArray(fieldEntryTable.review_status, ['pending', 'approved'])
              )
            );
          if (pending)
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'A newer correction is already awaiting review or has been approved.',
            });
        }
        for (const participant of input.participants) {
          await transaction
            .insert(fieldParticipantTable)
            .values(participant)
            .onConflictDoNothing();
          const [registered] = await transaction
            .select()
            .from(fieldParticipantTable)
            .where(eq(fieldParticipantTable.code, participant.code));
          if (
            registered?.displayName !== participant.displayName ||
            registered.username !== participant.username ||
            registered.email !== participant.email
          )
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'A participant could not be registered. Check the username and code.',
            });
        }
        const codes = [...new Set(input.participantCodes)];
        if (codes.length) {
          const known = await transaction
            .select({ code: fieldParticipantTable.code })
            .from(fieldParticipantTable)
            .where(inArray(fieldParticipantTable.code, codes));
          if (known.length !== codes.length)
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message:
                'One or more participant codes could not be found. Check or register them before retrying.',
            });
        }
        const fileKeys = new Map<string, string>();
        if (input.photos.length) {
          const { client, bucket } = FileClientProvider.provide();
          for (const photo of input.photos) {
            const key = fieldPhotoKey(
              ctx.userId,
              input.id,
              photo.id,
              photo.digest
            );
            const stored = await client
              .send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
              .catch(() => undefined);
            if (
              stored?.ContentLength !== photo.size ||
              stored.ContentType !== 'image/jpeg'
            )
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message:
                  'A photo has not finished uploading. Retry submission.',
              });
            fileKeys.set(photo.id, key);
          }
        }
        const [location] = await transaction
          .insert(locationTable)
          .values({
            name: project.name,
            address: 'Reported field location',
            latitude: String(input.latitude),
            longitude: String(input.longitude),
          })
          .returning({ id: locationTable.id });
        if (!location) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await transaction.insert(fieldEntryTable).values({
          id: input.id,
          projectId: project.id,
          fieldOperatorId: ctx.userId,
          pillar: project.pillar,
          entryType: input.entryType,
          dateOfEntry: new Date(`${input.date}T00:00:00.000Z`),
          locationId: location.id,
          peopleServed:
            input.entryType === 'people_served' ? codes.length : null,
          workedMinutes:
            input.entryType === 'business_metrics' ? input.workedMinutes : null,
          monthly_revenue:
            input.entryType === 'business_metrics' ? input.revenueCents : null,
          note: input.note || null,
          review_status: 'pending',
          replacesEntryId,
        });
        for (const photo of input.photos) {
          const key = fileKeys.get(photo.id);
          if (!key) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
          await transaction.insert(photoTable).values({
            fileKey: key,
            consentGiven: true,
            altText: photo.altText,
          });
          await transaction
            .insert(fieldEntryPhotoTable)
            .values({ fieldEntryId: input.id, photoFileKey: key });
        }
        await transaction.insert(fieldConsentTable).values([
          {
            fieldEntryId: input.id,
            scope: 'report',
            subjectName: input.representativeName,
            isMinor: false,
            consentedOn: input.consentDate,
            withdrawalEmail: input.representativeEmail || null,
          },
          ...input.consents.map(
            (consent): typeof fieldConsentTable.$inferInsert => ({
              fieldEntryId: input.id,
              scope: consent.photoId ? 'photo' : 'story',
              photoFileKey: consent.photoId
                ? fileKeys.get(consent.photoId)
                : null,
              subjectName: consent.name,
              isMinor: consent.isMinor,
              guardianName: consent.isMinor ? consent.guardianName : null,
              consentedOn: consent.consentDate,
              withdrawalEmail: consent.withdrawalEmail || null,
            })
          ),
        ]);
        if (codes.length)
          await transaction.insert(fieldEntryParticipantTable).values(
            codes.map(participantCode => ({
              fieldEntryId: input.id,
              participantCode,
            }))
          );
        for (const employee of input.employees) {
          await transaction
            .insert(benefittedEmployeeTable)
            .values(employee)
            .onConflictDoNothing();
          const [storedEmployee] = await transaction
            .select()
            .from(benefittedEmployeeTable)
            .where(eq(benefittedEmployeeTable.id, employee.id));
          if (
            (storedEmployee?.firstName ?? 'Unnamed employee') !==
              employee.firstName ||
            (storedEmployee?.lastName ?? '') !== employee.lastName
          ) {
            throw new TRPCError({
              code: 'CONFLICT',
              message:
                'An employee record changed. Reload the project roster before submitting.',
            });
          }
          // Project roster membership is added by the administrator after review.
          await transaction
            .insert(fieldEntryEmployeeTable)
            .values({ fieldEntryId: input.id, employeeId: employee.id });
        }
        return { id: input.id, status: 'pending' };
      })
  );
