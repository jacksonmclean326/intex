import { FastifyInstance } from 'fastify';
import { downloadFileHandler } from '../endpoints/files/download';
import { uploadFileHandler } from '../endpoints/files/upload';
import {
  authenticatedEndpoint,
  authorizedEndpoint,
} from '../utils/endpoints/endpoints';
import { workPhotoHandler } from '../endpoints/our-work/photo';
import { exportInquiriesHandler } from '../endpoints/admin/export-inquiries';

export function customEndpoints(app: FastifyInstance): void {
  app.get('/work-photos/:fileKey', workPhotoHandler);

  app.post(
    '/api/admin/inquiries/export',
    { onRequest: [authorizedEndpoint(['manage_inquiries'])] },
    exportInquiriesHandler
  );

  app.post(
    '/api/files',
    {
      onRequest: [authenticatedEndpoint],
    },
    uploadFileHandler
  );
  app.get('/api/files/:fileKey', downloadFileHandler);
}
