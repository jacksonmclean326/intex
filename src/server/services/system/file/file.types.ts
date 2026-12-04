// Shared file service errors keep upload failures predictable for callers.
import Stream from 'node:stream';

export type UnknownError = 'An unknown error occurred';
export type CommonError = 'Incorrectly configured' | UnknownError;
export type PutFileError =
  'File too large' | 'S3 rejected the request' | CommonError;
export type GetFileError = 'S3 rejected the request' | CommonError;
export type DeleteFileError =
  'S3 rejected the request' | 'Not found' | CommonError;
export type UploadableFile =
  string | Stream.Readable | Blob | Uint8Array | Buffer | ReadableStream;
