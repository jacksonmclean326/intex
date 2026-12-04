// Streams a stored file after checking that the request is allowed.
import { RouteHandlerMethod } from 'fastify';
import { getFile } from '../../services/system/file/file';
import z from 'zod';
import { Readable } from 'node:stream';
import db from '../../../db';
import { fieldEntryPhotoTable } from '../../../db/schema/project';
import { eq } from 'drizzle-orm';
import { workPhotoHandler } from '../our-work/photo';

export const downloadFileHandler: RouteHandlerMethod = async (req, res) => {
  const safeParams = z
    .object({
      fileKey: z.string(),
    })
    .safeParse(req.params);

  const safeQuery = z
    .object({
      filename: z.string().trim().optional(),
    })
    .safeParse(req.query);

  if (!safeParams.success || !safeQuery.success) {
    return res.code(400).send('Bad Request');
  }

  const uuid = z.uuid().safeParse(safeParams.data.fileKey);
  if (uuid.success) {
    const [fieldPhoto] = await db
      .select({ id: fieldEntryPhotoTable.fieldEntryId })
      .from(fieldEntryPhotoTable)
      .where(eq(fieldEntryPhotoTable.photoFileKey, uuid.data))
      .limit(1);
    if (fieldPhoto) return workPhotoHandler(req, res);
  }

  const requestRange = req.headers.range;
  const range =
    requestRange && /^bytes=(?:\d+-\d*|-\d+)$/.test(requestRange)
      ? requestRange
      : undefined;
  const result = await getFile(safeParams.data.fileKey, range);
  if (!result.ok) {
    return res.code(500).send('Internal Server Error');
  }

  const s3Object = result.value;
  if (!s3Object?.Body) {
    return res.code(404).send('Not Found');
  }

  // Staged field photos become readable only through their report attachment.
  if (s3Object.Metadata?.['field-entry-id']) {
    if (s3Object.Body instanceof Readable) s3Object.Body.destroy();
    return res.code(404).send('Not Found');
  }

  if (s3Object.ContentType) {
    res.header('content-type', s3Object.ContentType);
  }
  if (s3Object.ContentLength != null) {
    res.header('content-length', String(s3Object.ContentLength));
  }
  res.header('accept-ranges', 'bytes');
  if (s3Object.ContentRange) {
    res.code(206).header('content-range', s3Object.ContentRange);
  }

  res.header(
    'content-disposition',
    safeQuery.data.filename
      ? `attachment; filename=${safeQuery.data.filename}`
      : 'inline'
  );

  return res.send(s3Object.Body);
};
