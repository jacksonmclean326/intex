// fhss-synced-file

import {
  DeleteObjectCommand,
  GetObjectCommand,
  type GetObjectOutput,
  PutObjectCommand,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { isS3NotFoundError } from './file-utils';
import { randomUUID } from 'node:crypto';
import {
  CommonError,
  UploadableFile,
  PutFileError,
  GetFileError,
  DeleteFileError,
} from './file.types';
import { err, ok, Result } from '../../../../utils/result';
import { getBaseLogger } from '../../../utils/logger/logger';
import { FileClientProvider } from '../../../clients/providers/file.pvdr';

/**
 * Generates a pre-signed URL for uploading a file to S3.
 * @param contentType - MIME type of the file to be uploaded. You can supply this
 *                      value if you want to enforce that the uploaded file's type. Attempting
 *                      to upload a file of a different type will cause the upload to fail.
 * @returns A promise containing a Result containing the generated url as well as the key of
 *          the file once it is uploaded.
 */
export async function generateFileUploadUrl(
  contentType: string
): Promise<Result<{ key: string; url: string }, CommonError>> {
  const { client, bucket } = FileClientProvider.provide();
  try {
    const key = randomUUID();
    const url = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
      }),
      { expiresIn: 60 }
    );
    return ok({ key, url });
  } catch (error) {
    getBaseLogger().error(error);
    return err('An unknown error occurred');
  }
}

/**
 * Generates a signed download URL for a file stored in S3.
 * @param key - The S3 object key identifying the file to download
 * @param downloadAs - The name to call the downloaded file
 * @returns A promise that resolves to a Result containing the signed URL string
 */
export async function generateFileDownloadUrl(
  key: string,
  downloadAs: string,
  inline?: boolean
): Promise<Result<string, CommonError>> {
  const { client, bucket } = FileClientProvider.provide();
  try {
    const res = await getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentDisposition: inline
          ? 'inline'
          : `attachment;${downloadAs ? ` filename="${downloadAs}"` : ''}`,
      }),
      { expiresIn: 60 }
    );

    return ok(res);
  } catch (error) {
    getBaseLogger().error(error);
    return err('An unknown error occurred');
  }
}

/**
 * Uploads a file to S3 storage.
 * @param file - The file to upload
 * @param contentType - The MIME type of the file
 * @param metadata - Optional metadata key-value pairs to associate with the file
 * @returns A promise resolving to a Result containing the file key
 */
export async function putFile(
  file: UploadableFile,
  contentType: string,
  metadata?: Record<string, string>
): Promise<Result<string, PutFileError>> {
  const { client, bucket } = FileClientProvider.provide();
  try {
    const key = randomUUID();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file,
        ContentType: contentType,
        Metadata: metadata,
      })
    );
    return ok(key);
  } catch (error) {
    getBaseLogger().error(error);
    if (error instanceof S3ServiceException) {
      switch (error.name) {
        case 'EntityTooLarge':
          return err('File too large');
        case 'NoSuchBucket':
        case 'AccessDenied':
        case 'InvalidBucketName':
          return err('Incorrectly configured');
        default:
          return err('S3 rejected the request');
      }
    }
    return err('An unknown error occurred');
  }
}

/**
 * Retrieves an object from the S3 bucket.
 * @param key - The key of the object to retrieve from the S3 bucket.
 * @returns A promise that resolves to a Result containing the S3 GetObjectOutput if successful,
 *          null if the object does not exist, or an error message if the operation fails.
 */
export async function getFile(
  key: string
): Promise<Result<GetObjectOutput | null, GetFileError>> {
  const { client, bucket } = FileClientProvider.provide();
  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );

    return ok(res);
  } catch (error) {
    if (isS3NotFoundError(error)) {
      return ok(null);
    }
    getBaseLogger().error(error);
    if (error instanceof S3ServiceException) {
      switch (error.name) {
        case 'NoSuchBucket':
        case 'AccessDenied':
        case 'InvalidBucketName':
          return err('Incorrectly configured');
        default:
          return err('S3 rejected the request');
      }
    }
    return err('An unknown error occurred');
  }
}

/**
 * Deletes a file from the configured S3 bucket using the provided key.
 *
 * Note: S3 does not error if the file specified is not found and the action will succeed.
 *
 * @param key - The key of the file to delete in the S3 bucket.
 * @returns A promise that resolves to a void Result.
 */
export async function deleteFile(
  key: string
): Promise<Result<void, DeleteFileError>> {
  const { client, bucket } = FileClientProvider.provide();
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );

    return ok();
  } catch (error) {
    getBaseLogger().error(error);
    if (error instanceof S3ServiceException) {
      switch (error.name) {
        case 'NoSuchKey':
        case 'NotFound':
          return err('Not found');
        case 'NoSuchBucket':
        case 'AccessDenied':
        case 'InvalidBucketName':
          return err('Incorrectly configured');
        default:
          return err('S3 rejected the request');
      }
    }
    return err('An unknown error occurred');
  }
}
