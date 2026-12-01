import { RouteHandlerMethod } from 'fastify';
import { getFile } from '../../services/system/file/file';
import z from 'zod';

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

  const result = await getFile(safeParams.data.fileKey);
  if (!result.ok) {
    return res.code(500).send('Internal Server Error');
  }

  const s3Object = result.value;
  if (!s3Object?.Body) {
    return res.code(404).send('Not Found');
  }

  if (s3Object.ContentType) {
    res.header('content-type', s3Object.ContentType);
  }
  if (s3Object.ContentLength != null) {
    res.header('content-length', String(s3Object.ContentLength));
  }

  res.header(
    'content-disposition',
    safeQuery.data.filename
      ? `attachment; filename=${safeQuery.data.filename}`
      : 'inline'
  );

  return res.send(s3Object.Body);
};
