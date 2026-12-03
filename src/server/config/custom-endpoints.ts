import { FastifyInstance } from 'fastify';
import { downloadFileHandler } from '../endpoints/files/download';
import { uploadFileHandler } from '../endpoints/files/upload';
import {
  authenticatedEndpoint,
  authorizedEndpoint,
} from '../utils/endpoints/endpoints';
import { fieldPhotoUpload } from '../endpoints/files/field-photo';
import { fieldPhotoDownload } from '../endpoints/files/field-photo-download';
import { workPhotoHandler } from '../endpoints/our-work/photo';
import { exportInquiriesHandler } from '../endpoints/admin/export-inquiries';

export function customEndpoints(app: FastifyInstance): void {
  app.get(
    '/api/field-photos/:entryId/:fileKey',
    {
      onRequest: [
        authorizedEndpoint(['make_field_changes', 'approve_field_changes']),
      ],
    },
    fieldPhotoDownload
  );
  app.addContentTypeParser(
    'image/jpeg',
    { parseAs: 'buffer', bodyLimit: 2_000_000 },
    (_request, body, done) => {
      done(null, body);
    }
  );
  app.put(
    '/api/field-photos/:entryId/:photoId/:digest',
    {
      onRequest: [authorizedEndpoint(['make_field_changes'])],
      bodyLimit: 2_000_000,
    },
    fieldPhotoUpload
  );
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
