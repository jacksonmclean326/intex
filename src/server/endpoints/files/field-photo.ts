// Checks and stores field photos before a report is submitted.
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { sql, eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import db from '../../../db';
import { fieldEntryTable } from '../../../db/schema/project';
import { fieldPhotoKey } from '../../api/field/report-files';
import { FileClientProvider } from '../../clients/providers/file.pvdr';

export async function fieldPhotoUpload(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const params = z
    .object({
      entryId: z.uuid(),
      photoId: z.uuid(),
      digest: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .safeParse(request.params);
  const body = request.body;
  const user = request.user;
  if (
    !params.success ||
    !user ||
    !Buffer.isBuffer(body) ||
    body.length < 3 ||
    body[0] !== 255 ||
    body[1] !== 216 ||
    createHash('sha256').update(body).digest('hex') !== params.data.digest
  ) {
    return reply.code(400).send('Invalid photo');
  }
  const { entryId, photoId, digest } = params.data;
  await db.transaction(async transaction => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${entryId}, 0))`
    );
    const [entry] = await transaction
      .select({ id: fieldEntryTable.id })
      .from(fieldEntryTable)
      .where(eq(fieldEntryTable.id, entryId));
    if (entry) return reply.code(409).send('Report already submitted');
    const { client, bucket } = FileClientProvider.provide();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: fieldPhotoKey(user.id, entryId, photoId, digest),
        Body: body,
        ContentType: 'image/jpeg',
        Metadata: { 'field-entry-id': entryId, 'field-owner-id': user.id },
      })
    );
    return reply.code(204).send();
  });
}
