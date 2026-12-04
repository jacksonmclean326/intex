// Saves admin photo choices and removes files that are no longer in use.
import { and, eq } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import type db from '../../../db';
import { photoTable } from '../../../db/schema/core';
import type { AdminPhoto } from '../../../shared/admin-photo';

export const adminPhotoSelection = {
  fileKey: photoTable.fileKey,
  updatedAt: photoTable.updatedAt,
  altText: photoTable.altText,
  consentGiven: photoTable.consentGiven,
  consentGivenDate: photoTable.consentGivenDate,
  firstName: photoTable.firstName,
  lastName: photoTable.lastName,
  guardianFirstName: photoTable.guardianFirstName,
  guardianLastName: photoTable.guardianLastName,
};

export async function savePhotoChanges(
  tx: Pick<typeof db, 'insert' | 'update'>,
  fileKeys: string[],
  changes: AdminPhoto[],
  linkedKeys: string[] = []
): Promise<void> {
  const requested = new Set(fileKeys);
  const linked = new Set(linkedKeys);
  const changed = new Set(changes.map(photo => photo.fileKey));
  if (
    requested.size !== fileKeys.length ||
    changed.size !== changes.length ||
    changes.some(photo => !requested.has(photo.fileKey)) ||
    fileKeys.some(key => !linked.has(key) && !changed.has(key))
  ) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Invalid photo selection.',
    });
  }

  for (const { fileKey, updatedAt, ...metadata } of changes) {
    if (linked.has(fileKey)) {
      if (!updatedAt) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Missing photo version.',
        });
      }
      const [updated] = await tx
        .update(photoTable)
        .set(metadata)
        .where(
          and(
            eq(photoTable.fileKey, fileKey),
            eq(photoTable.updatedAt, updatedAt)
          )
        )
        .returning({ fileKey: photoTable.fileKey });
      if (!updated) {
        throw new TRPCError({
          code: 'CONFLICT',
          message:
            'This photo was edited elsewhere. Reopen the record and try again.',
        });
      }
    } else {
      const [created] = await tx
        .insert(photoTable)
        .values({ fileKey, ...metadata })
        .onConflictDoNothing()
        .returning({ fileKey: photoTable.fileKey });
      if (!created) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'An uploaded photo is already registered.',
        });
      }
    }
  }
}
