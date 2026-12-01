// fhss-synced-file

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteFile,
  generateFileDownloadUrl,
  generateFileUploadUrl,
  getFile,
  putFile,
} from './file';
import { err, ok } from '../../../../utils/result';
import { FileClientProvider } from '../../../clients/providers/file.pvdr';

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(),
}));

vi.mock('node:crypto', async () => {
  const actual =
    await vi.importActual<typeof import('node:crypto')>('node:crypto');

  return {
    ...actual,
    randomUUID: vi.fn(),
  };
});

const sendMock = vi.fn();
const provideSpy = vi.spyOn(FileClientProvider, 'provide');

function s3Error(name: string) {
  const error = new S3ServiceException({
    name,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
    message: name,
  });
  error.name = name;
  return error;
}

describe('file service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(randomUUID).mockReturnValue(
      '11111111-1111-1111-1111-111111111111'
    );
    provideSpy.mockReturnValue({
      client: { send: sendMock } as never,
      bucket: 'bucket-1',
    });
  });

  describe('generateFileUploadUrl', () => {
    it('returns a signed upload url with generated key', async () => {
      vi.mocked(getSignedUrl).mockResolvedValueOnce('https://upload.url');

      const result = await generateFileUploadUrl('text/plain');

      expect(result).toEqual(
        ok({
          key: '11111111-1111-1111-1111-111111111111',
          url: 'https://upload.url',
        })
      );
      expect(getSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(PutObjectCommand),
        { expiresIn: 60 }
      );

      const cmd = vi.mocked(getSignedUrl).mock.calls[0][1] as PutObjectCommand;
      expect(cmd.input).toEqual({
        Bucket: 'bucket-1',
        Key: '11111111-1111-1111-1111-111111111111',
        ContentType: 'text/plain',
      });
    });

    it('returns unknown error when signing fails', async () => {
      vi.mocked(getSignedUrl).mockRejectedValueOnce(new Error('boom'));

      const result = await generateFileUploadUrl('text/plain');

      expect(result).toEqual(err('An unknown error occurred'));
    });
  });

  describe('generateFileDownloadUrl', () => {
    it('returns a signed download url', async () => {
      vi.mocked(getSignedUrl).mockResolvedValueOnce('https://download.url');

      const result = await generateFileDownloadUrl('file-key', 'notes.pdf');

      expect(result).toEqual(ok('https://download.url'));
      expect(getSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(GetObjectCommand),
        { expiresIn: 60 }
      );

      const cmd = vi.mocked(getSignedUrl).mock.calls[0][1] as GetObjectCommand;
      expect(cmd.input).toEqual({
        Bucket: 'bucket-1',
        Key: 'file-key',
        ResponseContentDisposition: 'attachment; filename="notes.pdf"',
      });
    });

    it('returns unknown error when signing fails', async () => {
      vi.mocked(getSignedUrl).mockRejectedValueOnce(new Error('boom'));

      const result = await generateFileDownloadUrl('file-key', 'notes.pdf');

      expect(result).toEqual(err('An unknown error occurred'));
    });
  });

  describe('putFile', () => {
    it('uploads a file and returns the generated key', async () => {
      sendMock.mockResolvedValueOnce({});

      const result = await putFile('file-body', 'text/plain', {
        owner: 'u1',
      });

      expect(result).toEqual(ok('11111111-1111-1111-1111-111111111111'));
      expect(sendMock).toHaveBeenCalledWith(expect.any(PutObjectCommand));

      const cmd = sendMock.mock.calls[0][0] as PutObjectCommand;
      expect(cmd.input).toEqual({
        Bucket: 'bucket-1',
        Key: '11111111-1111-1111-1111-111111111111',
        Body: 'file-body',
        ContentType: 'text/plain',
        Metadata: { owner: 'u1' },
      });
    });

    it('maps EntityTooLarge to file-too-large error', async () => {
      sendMock.mockRejectedValueOnce(s3Error('EntityTooLarge'));

      const result = await putFile('file-body', 'text/plain');

      expect(result).toEqual(err('File too large'));
    });

    it('maps bucket/access config errors to incorrectly configured', async () => {
      sendMock.mockRejectedValueOnce(s3Error('AccessDenied'));

      const result = await putFile('file-body', 'text/plain');

      expect(result).toEqual(err('Incorrectly configured'));
    });

    it('maps other s3 errors to rejected request', async () => {
      sendMock.mockRejectedValueOnce(s3Error('InternalError'));

      const result = await putFile('file-body', 'text/plain');

      expect(result).toEqual(err('S3 rejected the request'));
    });
  });

  describe('getFile', () => {
    it('returns object output when found', async () => {
      const output = { ETag: 'etag-1' };
      sendMock.mockResolvedValueOnce(output);

      const result = await getFile('file-key');

      expect(result).toEqual(ok(output));
      expect(sendMock).toHaveBeenCalledWith(expect.any(GetObjectCommand));
    });

    it('returns ok(null) when file does not exist', async () => {
      sendMock.mockRejectedValueOnce({ name: 'NotFound' });

      const result = await getFile('missing-key');

      expect(result).toEqual(ok(null));
    });

    it('maps bucket/access config errors to incorrectly configured', async () => {
      sendMock.mockRejectedValueOnce(s3Error('NoSuchBucket'));

      const result = await getFile('file-key');

      expect(result).toEqual(err('Incorrectly configured'));
    });

    it('maps other s3 errors to rejected request', async () => {
      sendMock.mockRejectedValueOnce(s3Error('InternalError'));

      const result = await getFile('file-key');

      expect(result).toEqual(err('S3 rejected the request'));
    });
  });

  describe('deleteFile', () => {
    it('deletes a file and returns ok', async () => {
      sendMock.mockResolvedValueOnce({});

      const result = await deleteFile('file-key');

      expect(result).toEqual(ok());
      expect(sendMock).toHaveBeenCalledWith(expect.any(DeleteObjectCommand));
    });

    it('maps missing key to not found', async () => {
      sendMock.mockRejectedValueOnce(s3Error('NoSuchKey'));

      const result = await deleteFile('missing-key');

      expect(result).toEqual(err('Not found'));
    });

    it('maps bucket/access config errors to incorrectly configured', async () => {
      sendMock.mockRejectedValueOnce(s3Error('InvalidBucketName'));

      const result = await deleteFile('file-key');

      expect(result).toEqual(err('Incorrectly configured'));
    });

    it('maps other s3 errors to rejected request', async () => {
      sendMock.mockRejectedValueOnce(s3Error('InternalError'));

      const result = await deleteFile('file-key');

      expect(result).toEqual(err('S3 rejected the request'));
    });
  });
});
