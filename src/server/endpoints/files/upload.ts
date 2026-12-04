// Validates uploads and saves public page media to file storage.
import { RouteHandlerMethod } from 'fastify';
import { ZodError } from 'zod';
import { IMAGE_UPLOAD_MAX_BYTES } from '../../../shared/image-upload';
import { VIDEO_UPLOAD_MAX_BYTES } from '../../../shared/video-upload';
import { putFile } from '../../services/system/file/file';

export const uploadFileHandler: RouteHandlerMethod = async (req, res) => {
  const { RequestFileTooLargeError } = req.server.multipartErrors;
  let upload: { buffer: Buffer; mimetype: string; filename: string };
  try {
    const file = await req.file();
    if (!file) return await res.code(400).send('No file was attached.');
    upload = {
      buffer: await file.toBuffer(),
      mimetype: file.mimetype,
      filename: file.filename,
    };
  } catch (error) {
    if (error instanceof RequestFileTooLargeError)
      return res.code(413).send('The file exceeds the server upload limit.');
    return res.code(400).send('The server could not read the uploaded file.');
  }

  const { buffer, mimetype, filename } = upload;
  if (!buffer.length) return res.code(422).send('The uploaded file is empty.');
  if (mimetype.startsWith('image/') && buffer.length > IMAGE_UPLOAD_MAX_BYTES)
    return res.code(413).send('Images must be 10 MB or smaller.');
  const isVideo =
    mimetype.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(filename);
  if (isVideo && buffer.length > VIDEO_UPLOAD_MAX_BYTES)
    return res.code(413).send('Videos must be 50 MB or smaller.');

  try {
    const result = await putFile(buffer, mimetype);
    if (result.ok) return await res.code(201).send(result.value);
    if (result.error === 'File too large')
      return await res
        .code(413)
        .send('The file exceeds the storage upload limit.');

    console.error('File upload failed:', result.error);
    if (result.error === 'Incorrectly configured')
      return await res.code(503).send('File storage is unavailable.');
    return await res.code(502).send('File storage could not save the upload.');
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    console.error('File upload failed: invalid storage configuration.');
    return res.code(503).send('File storage is unavailable.');
  }
};
