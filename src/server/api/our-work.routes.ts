// Our Work procedures return projects, locations, and public field updates.
import { and, asc, count, desc, eq, inArray, sql, sum } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../db';
import { locationTable, photoTable } from '../../db/schema/core';
import { donationTable } from '../../db/schema/donation';
import { pillarEnum } from '../../db/schema/enum';
import {
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectEmployeeTable,
  projectTable,
} from '../../db/schema/project';
import type { ImpactPoint, WorkPhoto } from '../../utils/our-work.types';
import { publicProcedure, router } from './trpc';
import {
  publishableFieldEntry,
  publishableFieldPhoto,
} from './field/public-consent';

type PhotoRow = WorkPhoto & { ownerId: string };

function photosByOwner(rows: PhotoRow[]) {
  const photos = new Map<string, WorkPhoto[]>();
  for (const { ownerId, fileKey, altText } of rows) {
    const photo = { fileKey, altText };
    const existing = photos.get(ownerId);
    if (existing) existing.push(photo);
    else photos.set(ownerId, [photo]);
  }
  return photos;
}

async function getProjectPhotos(projectIds: string[]) {
  if (projectIds.length === 0) return photosByOwner([]);

  return photosByOwner(
    await db
      .select({
        ownerId: projectTable.id,
        fileKey: photoTable.fileKey,
        altText: photoTable.altText,
      })
      .from(projectTable)
      .innerJoin(
        photoTable,
        eq(projectTable.thumbnailFileKey, photoTable.fileKey)
      )
      .where(
        and(
          inArray(projectTable.id, projectIds),
          eq(photoTable.consentGiven, true),
          publishableFieldPhoto()
        )
      )
      .orderBy(asc(projectTable.id))
  );
}

async function getProjectJobCounts(projectIds: string[]) {
  if (projectIds.length === 0) return new Map<string, number>();

  const rows = await db
    .select({ projectId: projectEmployeeTable.projectId, jobsCreated: count() })
    .from(projectEmployeeTable)
    .where(inArray(projectEmployeeTable.projectId, projectIds))
    .groupBy(projectEmployeeTable.projectId);

  return new Map(rows.map(row => [row.projectId, row.jobsCreated]));
}

async function getApprovedEntryPhotos(entryIds: string[]) {
  if (entryIds.length === 0) return photosByOwner([]);

  return photosByOwner(
    await db
      .select({
        ownerId: fieldEntryPhotoTable.fieldEntryId,
        fileKey: photoTable.fileKey,
        altText: photoTable.altText,
      })
      .from(fieldEntryPhotoTable)
      .innerJoin(
        fieldEntryTable,
        eq(fieldEntryPhotoTable.fieldEntryId, fieldEntryTable.id)
      )
      .innerJoin(
        photoTable,
        eq(fieldEntryPhotoTable.photoFileKey, photoTable.fileKey)
      )
      .where(
        and(
          inArray(fieldEntryPhotoTable.fieldEntryId, entryIds),
          eq(fieldEntryTable.review_status, 'approved'),
          eq(photoTable.consentGiven, true),
          publishableFieldPhoto(),
          publishableFieldEntry()
        )
      )
      .orderBy(asc(photoTable.createdAt), asc(photoTable.fileKey))
  );
}

function reportedTotal(values: (number | null)[]) {
  return values.reduce<number | null>(
    (total, value) => (value === null ? total : (total ?? 0) + value),
    null
  );
}

function uniquePhotos(photos: WorkPhoto[]) {
  return [...new Map(photos.map(photo => [photo.fileKey, photo])).values()];
}

export const ourWorkRouter = router({
  fieldReport: publicProcedure.input(z.uuid()).query(async ({ input }) => {
    const [report] = await db
      .select({
        id: fieldEntryTable.id,
        projectId: projectTable.id,
        projectName: projectTable.name,
        locationName: locationTable.name,
        date: fieldEntryTable.dateOfEntry,
        entryType: fieldEntryTable.entryType,
        note: fieldEntryTable.note,
        peopleServed: fieldEntryTable.peopleServed,
        workedMinutes: fieldEntryTable.workedMinutes,
        hours: fieldEntryTable.hours,
        revenueCents: fieldEntryTable.monthly_revenue,
      })
      .from(fieldEntryTable)
      .innerJoin(projectTable, eq(fieldEntryTable.projectId, projectTable.id))
      .innerJoin(
        locationTable,
        eq(fieldEntryTable.locationId, locationTable.id)
      )
      .where(
        and(
          eq(fieldEntryTable.id, input),
          eq(fieldEntryTable.review_status, 'approved'),
          publishableFieldEntry()
        )
      );

    if (!report) throw new TRPCError({ code: 'NOT_FOUND' });
    const entryPhotos = await getApprovedEntryPhotos([report.id]);
    return {
      ...report,
      note: report.note ?? '',
      hours:
        report.workedMinutes === null
          ? report.hours
          : report.workedMinutes / 60,
      photos: entryPhotos.get(report.id) ?? [],
    };
  }),
  impactMap: publicProcedure.input(z.object({})).query(async () => {
    const [projects, entries] = await Promise.all([
      db
        .select({
          projectId: projectTable.id,
          name: projectTable.name,
          pillar: projectTable.pillar,
          description: projectTable.description,
          locationId: locationTable.id,
          locationName: locationTable.name,
          address: locationTable.address,
          latitude: locationTable.latitude,
          longitude: locationTable.longitude,
        })
        .from(projectTable)
        .innerJoin(locationTable, eq(projectTable.locationId, locationTable.id))
        .orderBy(asc(projectTable.name), asc(projectTable.id)),
      db
        .select({
          entryId: fieldEntryTable.id,
          entryType: fieldEntryTable.entryType,
          projectId: projectTable.id,
          name: projectTable.name,
          pillar: projectTable.pillar,
          description: projectTable.description,
          locationId: locationTable.id,
          locationName: locationTable.name,
          address: locationTable.address,
          latitude: locationTable.latitude,
          longitude: locationTable.longitude,
        })
        .from(fieldEntryTable)
        .innerJoin(projectTable, eq(fieldEntryTable.projectId, projectTable.id))
        .innerJoin(
          locationTable,
          eq(fieldEntryTable.locationId, locationTable.id)
        )
        .where(
          and(
            eq(fieldEntryTable.review_status, 'approved'),
            publishableFieldEntry()
          )
        )
        // The newest reporting date sets the pin, even if uploaded earlier.
        .orderBy(
          asc(projectTable.name),
          desc(fieldEntryTable.dateOfEntry),
          desc(fieldEntryTable.createdAt),
          asc(fieldEntryTable.id)
        ),
    ]);

    const [entryPhotos, projectPhotos] = await Promise.all([
      getApprovedEntryPhotos(entries.map(entry => entry.entryId)),
      getProjectPhotos(projects.map(project => project.projectId)),
    ]);
    const points = new Map<string, ImpactPoint>();

    for (const entry of entries) {
      const latitude = Number(entry.latitude);
      const longitude = Number(entry.longitude);
      if (
        !entry.latitude.trim() ||
        !entry.longitude.trim() ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        continue;
      }

      const kind =
        entry.entryType === 'business_metrics' ||
        entry.pillar === 'job_creation'
          ? 'business'
          : 'project';
      const id = `${entry.projectId}:${entry.locationId}:${kind}`;
      const photo =
        projectPhotos.get(entry.projectId)?.[0] ??
        entryPhotos.get(entry.entryId)?.[0];
      const existing = points.get(id);
      if (existing) {
        existing.photo ??= photo;
        if (kind === 'business') existing.kind = 'business';
        continue;
      }

      points.set(id, {
        id,
        projectId: entry.projectId,
        name: entry.name,
        pillar: entry.pillar,
        description: entry.description,
        kind,
        locationName: entry.locationName,
        address: entry.address,
        latitude,
        longitude,
        photo,
      });
    }

    for (const project of projects) {
      const latitude = Number(project.latitude);
      const longitude = Number(project.longitude);
      if (
        !project.latitude.trim() ||
        !project.longitude.trim() ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        continue;
      }

      const kind = project.pillar === 'job_creation' ? 'business' : 'project';
      const id = `${project.projectId}:${project.locationId}:${kind}`;
      if (!points.has(id)) {
        points.set(id, {
          id,
          projectId: project.projectId,
          name: project.name,
          pillar: project.pillar,
          description: project.description,
          kind,
          locationName: project.locationName,
          address: project.address,
          latitude,
          longitude,
        });
      }
    }

    return [...points.values()].map(point => ({
      ...point,
      photo: point.photo ?? projectPhotos.get(point.projectId)?.[0],
    }));
  }),

  project: publicProcedure.input(z.uuid()).query(async ({ input }) => {
    const [project] = await db
      .select({
        id: projectTable.id,
        name: projectTable.name,
        pillar: projectTable.pillar,
        description: projectTable.description,
        businessStartDate: projectTable.businessStartDate,
        selfSustainingProgress: projectTable.selfSustainingProgress,
        location: locationTable.address,
      })
      .from(projectTable)
      .innerJoin(locationTable, eq(projectTable.locationId, locationTable.id))
      .where(eq(projectTable.id, input));

    if (!project) return null;

    const [rows, [fieldEntryCount]] = await Promise.all([
      db
        .select({
          id: fieldEntryTable.id,
          type: fieldEntryTable.entryType,
          date: fieldEntryTable.dateOfEntry,
          peopleServed: fieldEntryTable.peopleServed,
          legacyHours: fieldEntryTable.hours,
          workedMinutes: fieldEntryTable.workedMinutes,
          revenueCents: fieldEntryTable.monthly_revenue,
          note: fieldEntryTable.note,
        })
        .from(fieldEntryTable)
        .where(
          and(
            eq(fieldEntryTable.projectId, project.id),
            eq(fieldEntryTable.review_status, 'approved'),
            publishableFieldEntry()
          )
        )
        .orderBy(desc(fieldEntryTable.createdAt), asc(fieldEntryTable.id)),
      db
        .select({ count: count() })
        .from(fieldEntryTable)
        .where(
          and(
            eq(fieldEntryTable.projectId, project.id),
            eq(fieldEntryTable.review_status, 'approved'),
            publishableFieldEntry()
          )
        ),
    ]);
    // Revenue is stored in cents; work time in quarter-hour minutes, with
    // older reports keeping whole hours.
    const entries = rows.map(
      ({ legacyHours, workedMinutes, revenueCents, ...entry }) => ({
        ...entry,
        hours: workedMinutes === null ? legacyHours : workedMinutes / 60,
        monthlyRevenue: revenueCents === null ? null : revenueCents / 100,
      })
    );
    const [projectPhotos, entryPhotos, [donations], jobCounts] =
      await Promise.all([
        getProjectPhotos([project.id]),
        getApprovedEntryPhotos(entries.map(entry => entry.id)),
        db
          .select({
            raisedCents:
              sql`coalesce(${sum(donationTable.amountCents)}, 0)`.mapWith(
                Number
              ),
          })
          .from(donationTable)
          .where(eq(donationTable.projectId, project.id)),
        getProjectJobCounts([project.id]),
      ]);

    return {
      ...project,
      // Online gifts made for this project, in cents.
      raisedCents: donations?.raisedCents ?? 0,
      jobsCreated: jobCounts.get(project.id) ?? 0,
      hasFieldEntries: (fieldEntryCount?.count ?? 0) > 0,
      thumbnail: projectPhotos.get(project.id)?.[0],
      totals: {
        peopleServed: reportedTotal(entries.map(entry => entry.peopleServed)),
        hours: reportedTotal(entries.map(entry => entry.hours)),
        monthlyRevenue: reportedTotal(
          entries.map(entry => entry.monthlyRevenue)
        ),
      },
      entries: entries.map(entry => ({
        ...entry,
        photos: entryPhotos.get(entry.id) ?? [],
      })),
    };
  }),

  pillar: publicProcedure
    .input(z.enum(pillarEnum.enumValues))
    .query(async ({ input }) => {
      const [projects, entries] = await Promise.all([
        db
          .select({
            id: projectTable.id,
            name: projectTable.name,
            description: projectTable.description,
            businessStartDate: projectTable.businessStartDate,
            selfSustainingProgress: projectTable.selfSustainingProgress,
            location: locationTable.address,
          })
          .from(projectTable)
          .innerJoin(
            locationTable,
            eq(projectTable.locationId, locationTable.id)
          )
          .where(eq(projectTable.pillar, input))
          .orderBy(asc(projectTable.name), asc(projectTable.id)),
        db
          .select({
            id: fieldEntryTable.id,
            projectId: projectTable.id,
            projectName: projectTable.name,
            type: fieldEntryTable.entryType,
            date: fieldEntryTable.dateOfEntry,
            peopleServed: fieldEntryTable.peopleServed,
            hours: fieldEntryTable.hours,
            workedMinutes: fieldEntryTable.workedMinutes,
            note: fieldEntryTable.note,
          })
          .from(fieldEntryTable)
          .innerJoin(
            projectTable,
            eq(fieldEntryTable.projectId, projectTable.id)
          )
          .where(
            and(
              eq(projectTable.pillar, input),
              eq(fieldEntryTable.review_status, 'approved'),
              publishableFieldEntry()
            )
          )
          .orderBy(desc(fieldEntryTable.createdAt), asc(fieldEntryTable.id)),
      ]);

      const [projectPhotos, entryPhotos, jobCounts] = await Promise.all([
        getProjectPhotos(projects.map(project => project.id)),
        getApprovedEntryPhotos(entries.map(entry => entry.id)),
        getProjectJobCounts(projects.map(project => project.id)),
      ]);
      const fieldPhotosByProject = photosByOwner(
        entries.flatMap(entry =>
          (entryPhotos.get(entry.id) ?? []).map(photo => ({
            ...photo,
            ownerId: entry.projectId,
          }))
        )
      );

      const dates = entries.flatMap(entry =>
        entry.date ? [entry.date.getTime()] : []
      );

      return {
        pillar: input,
        projects: projects.map(project => ({
          ...project,
          jobsCreated: jobCounts.get(project.id) ?? 0,
          thumbnail: projectPhotos.get(project.id)?.[0],
          photos: uniquePhotos([
            ...(projectPhotos.get(project.id) ?? []),
            ...(fieldPhotosByProject.get(project.id) ?? []),
          ]),
        })),
        stories: entries.flatMap(entry => {
          const text = entry.note?.trim();
          return entry.type === 'story' && text
            ? [
                {
                  id: entry.id,
                  projectId: entry.projectId,
                  projectName: entry.projectName,
                  date: entry.date,
                  text,
                  photos: entryPhotos.get(entry.id) ?? [],
                },
              ]
            : [];
        }),
        results: {
          peopleServed: reportedTotal(entries.map(entry => entry.peopleServed)),
          hours: reportedTotal(
            entries.map(entry =>
              entry.workedMinutes === null
                ? entry.hours
                : entry.workedMinutes / 60
            )
          ),
          asOf: dates.length ? new Date(Math.max(...dates)) : null,
        },
      };
    }),
});
