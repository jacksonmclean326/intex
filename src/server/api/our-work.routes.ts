import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../db';
import { locationTable, photoTable } from '../../db/schema/core';
import { pillarEnum } from '../../db/schema/enum';
import {
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectPhotoTable,
  projectTable,
} from '../../db/schema/project';
import type { ImpactPoint, WorkPhoto } from '../../utils/our-work.types';
import { publicProcedure, router } from './trpc';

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
        ownerId: projectPhotoTable.projectId,
        fileKey: photoTable.fileKey,
        altText: photoTable.altText,
      })
      .from(projectPhotoTable)
      .innerJoin(
        photoTable,
        eq(projectPhotoTable.photoFileKey, photoTable.fileKey)
      )
      .where(
        and(
          inArray(projectPhotoTable.projectId, projectIds),
          eq(photoTable.consentGiven, true)
        )
      )
      .orderBy(asc(photoTable.createdAt), asc(photoTable.fileKey))
  );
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
          eq(photoTable.consentGiven, true)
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
  impactMap: publicProcedure.input(z.object({})).query(async () => {
    const entries = await db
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
      .where(eq(fieldEntryTable.review_status, 'approved'))
      .orderBy(
        asc(projectTable.name),
        desc(fieldEntryTable.createdAt),
        asc(fieldEntryTable.id)
      );

    const [entryPhotos, projectPhotos] = await Promise.all([
      getApprovedEntryPhotos(entries.map(entry => entry.entryId)),
      getProjectPhotos([...new Set(entries.map(entry => entry.projectId))]),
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
        entry.entryType === 'business_metrics' ? 'business' : 'project';
      const id = `${entry.projectId}:${entry.locationId}:${kind}`;
      const photo = entryPhotos.get(entry.entryId)?.[0];
      const existing = points.get(id);
      if (existing) {
        existing.photo ??= photo;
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
        location: locationTable.address,
      })
      .from(projectTable)
      .innerJoin(locationTable, eq(projectTable.locationId, locationTable.id))
      .where(eq(projectTable.id, input));

    if (!project) return null;

    const entries = await db
      .select({ id: fieldEntryTable.id })
      .from(fieldEntryTable)
      .where(
        and(
          eq(fieldEntryTable.projectId, project.id),
          eq(fieldEntryTable.review_status, 'approved')
        )
      )
      .orderBy(desc(fieldEntryTable.createdAt), asc(fieldEntryTable.id));
    const [projectPhotos, entryPhotos] = await Promise.all([
      getProjectPhotos([project.id]),
      getApprovedEntryPhotos(entries.map(entry => entry.id)),
    ]);

    return {
      ...project,
      photos: uniquePhotos([
        ...(projectPhotos.get(project.id) ?? []),
        ...entries.flatMap(entry => entryPhotos.get(entry.id) ?? []),
      ]),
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
              eq(fieldEntryTable.review_status, 'approved')
            )
          )
          .orderBy(desc(fieldEntryTable.createdAt), asc(fieldEntryTable.id)),
      ]);

      const [projectPhotos, entryPhotos] = await Promise.all([
        getProjectPhotos(projects.map(project => project.id)),
        getApprovedEntryPhotos(entries.map(entry => entry.id)),
      ]);
      const fieldPhotosByProject = photosByOwner(
        entries.flatMap(entry =>
          (entryPhotos.get(entry.id) ?? []).map(photo => ({
            ...photo,
            ownerId: entry.projectId,
          }))
        )
      );

      return {
        pillar: input,
        projects: projects.map(project => ({
          ...project,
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
          hours: reportedTotal(entries.map(entry => entry.hours)),
        },
      };
    }),
});
