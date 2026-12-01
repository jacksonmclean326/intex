import { RouteHandlerMethod } from 'fastify';
import { putFile } from '../../services/system/file/file';

export const uploadFileHandler: RouteHandlerMethod = async (req, res) => {
  const file = await req.file();
  if (!file) {
    return res.code(400).send('Bad Request');
  }

  const { mimetype } = file;
  const result = await putFile(await file.toBuffer(), mimetype);

  if (!result.ok) {
    return res.code(500).send('Internal Server Error');
  }
  return res.code(201).send(result.value);
};
