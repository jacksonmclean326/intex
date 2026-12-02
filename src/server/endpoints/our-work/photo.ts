import { and, eq, exists, or } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Readable } from 'node:stream';
import { z } from 'zod';
import db from '../../../db';
import { photoTable } from '../../../db/schema/core';
import {
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectPhotoTable,
} from '../../../db/schema/project';
import { getFile } from '../../services/system/file/file';

const imageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

export async function workPhotoHandler(
  request: FastifyRequest<{ Params: { fileKey: string } }>,
  reply: FastifyReply
) {
  const key = z.uuid().safeParse(request.params.fileKey);
  if (!key.success) return reply.code(404).send();

  const [photo] = await db
    .select({ fileKey: photoTable.fileKey })
    .from(photoTable)
    .where(
      and(
        eq(photoTable.fileKey, key.data),
        eq(photoTable.consentGiven, true),
        or(
          exists(
            db
              .select({ id: projectPhotoTable.projectId })
              .from(projectPhotoTable)
              .where(eq(projectPhotoTable.photoFileKey, photoTable.fileKey))
          ),
          exists(
            db
              .select({ id: fieldEntryPhotoTable.fieldEntryId })
              .from(fieldEntryPhotoTable)
              .innerJoin(
                fieldEntryTable,
                eq(fieldEntryPhotoTable.fieldEntryId, fieldEntryTable.id)
              )
              .where(
                and(
                  eq(fieldEntryPhotoTable.photoFileKey, photoTable.fileKey),
                  eq(fieldEntryTable.review_status, 'approved')
                )
              )
          )
        )
      )
    )
    .limit(1);
  if (!photo) return reply.code(404).send();

  const result = await getFile(photo.fileKey).catch(() => undefined);
  if (!result?.ok) return reply.code(503).send();
  const file = result.value;
  if (!file || !(file.Body instanceof Readable)) return reply.code(404).send();
  if (!file.ContentType || !imageTypes.has(file.ContentType)) {
    file.Body.destroy();
    return reply.code(404).send();
  }

  return reply
    .header('Cache-Control', 'no-store')
    .header('X-Content-Type-Options', 'nosniff')
    .type(file.ContentType)
    .send(file.Body);
}
