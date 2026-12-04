// Serves field photos only when their report and consent allow it.
import { eq, and } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Readable } from 'node:stream';
import { z } from 'zod';
import db from '../../../db';
import {
  fieldEntryPhotoTable,
  fieldEntryTable,
} from '../../../db/schema/project';
import { getFile } from '../../services/system/file/file';
import { effectivePermissions } from '../../services/system/permission/permission';

export async function fieldPhotoDownload(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const params = z
    .object({ entryId: z.uuid(), fileKey: z.uuid() })
    .safeParse(request.params);
  const user = request.user;
  if (!params.success || !user) return reply.code(404).send();
  const [attachment] = await db
    .select({ owner: fieldEntryTable.fieldOperatorId })
    .from(fieldEntryPhotoTable)
    .innerJoin(
      fieldEntryTable,
      eq(fieldEntryTable.id, fieldEntryPhotoTable.fieldEntryId)
    )
    .where(
      and(
        eq(fieldEntryPhotoTable.fieldEntryId, params.data.entryId),
        eq(fieldEntryPhotoTable.photoFileKey, params.data.fileKey)
      )
    );
  // Authors see their own photos; reviewers see every report's photos.
  const canReview = effectivePermissions(user.roles, user.permissions).has(
    'approve_field_changes'
  );
  if (!attachment || (attachment.owner !== user.id && !canReview))
    return reply.code(404).send();
  const result = await getFile(params.data.fileKey);
  if (!result.ok || !result.value || !(result.value.Body instanceof Readable))
    return reply.code(404).send();
  if (
    !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(
      result.value.ContentType ?? ''
    )
  ) {
    result.value.Body.destroy();
    return reply.code(404).send();
  }
  return reply
    .header('Cache-Control', 'private, no-store')
    .header('X-Content-Type-Options', 'nosniff')
    .type(result.value.ContentType ?? 'application/octet-stream')
    .send(result.value.Body);
}
