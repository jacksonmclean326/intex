// Creates the starter page content and files used when a site is first seeded.
import { PutObjectCommand, S3ServiceException } from '@aws-sdk/client-s3';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import db from '..';
import { FileClientProvider } from '../../server/clients/providers/file.pvdr';
import { locationTable, pageTable, photoTable } from '../schema/core';
import { projectTable } from '../schema/project';
import { projects, sitePages } from './site-fixtures';

type ReadPhoto = (filename: string) => Promise<Uint8Array>;

export async function insertInitialSiteRecords(
  tx: Pick<typeof db, 'insert'>,
  readPhoto: ReadPhoto,
  preserveStoredPhotos = false
): Promise<void> {
  await tx
    .insert(pageTable)
    .values(sitePages)
    .onConflictDoNothing({ target: [pageTable.route, pageTable.order] });

  const locations = [
    ...new Map(
      projects.map(({ location }) => [location.id, location])
    ).values(),
  ];
  await tx
    .insert(locationTable)
    .values(locations)
    .onConflictDoNothing({ target: locationTable.id });

  const photos = [
    ...new Map(projects.map(({ photo }) => [photo.fileKey, photo])).values(),
  ];
  const insertedPhotos = await tx
    .insert(photoTable)
    .values(
      photos.map(({ fileKey, altText }) => ({
        fileKey,
        altText,
        // Generated fixture photos contain no people requiring consent.
        consentGiven: true,
      }))
    )
    .onConflictDoNothing({ target: photoTable.fileKey })
    .returning({ fileKey: photoTable.fileKey });

  const insertedPhotoKeys = new Set(insertedPhotos.map(photo => photo.fileKey));
  for (const photo of photos) {
    if (!insertedPhotoKeys.has(photo.fileKey)) continue;
    const { client, bucket } = FileClientProvider.provide();
    const body = await readPhoto(photo.filename);
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: photo.fileKey,
          Body: body,
          ContentType: 'image/jpeg',
          IfNoneMatch: preserveStoredPhotos ? '*' : undefined,
        })
      );
    } catch (error) {
      if (!(
        preserveStoredPhotos &&
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 412
      )) {
        throw error;
      }
    }
  }

  await tx
    .insert(projectTable)
    .values(
      projects.map(({ id, name, pillar, description, location, photo }) => ({
        id,
        name,
        pillar,
        description,
        locationId: location.id,
        thumbnailFileKey: photo.fileKey,
      }))
    )
    .onConflictDoNothing({ target: projectTable.id });
}

export function seedInitialSite(): Promise<void> {
  // The Elastic Beanstalk bundle includes src/ and starts from the package root.
  return db.transaction(tx =>
    insertInitialSiteRecords(
      tx,
      filename => readFile(resolve('src/db/seed/photos', filename)),
      true
    )
  );
}
