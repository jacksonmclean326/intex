import { FastifyInstance } from 'fastify';
import { downloadFileHandler } from '../endpoints/files/download';
import { uploadFileHandler } from '../endpoints/files/upload';
import { authenticatedEndpoint } from '../utils/endpoints/endpoints';

export function customEndpoints(app: FastifyInstance): void {
  app.post(
    '/api/files',
    {
      onRequest: [authenticatedEndpoint],
    },
    uploadFileHandler
  );
  app.get('/api/files/:fileKey', downloadFileHandler);
}
