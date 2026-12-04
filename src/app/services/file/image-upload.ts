// Image uploads share the same file checks and storage response handling.
import { z } from 'zod';
import { IMAGE_UPLOAD_MAX_BYTES } from '../../../shared/image-upload';
import { err, ok, type Result } from '../../../utils/result';
import type { AuthService } from '../auth/auth.service';
import { fetchResult } from '../fetchResult/fetchResult';
import type { FetchError } from '../fetchResult/fetchResult.types';

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const fileKey = z.uuid();

export const imageUploadAccept = imageTypes.join(',');

export function imageSelectionError(file: File): string | undefined {
  if (file.size === 0) return 'This file is empty. Choose another image.';
  if (file.size > IMAGE_UPLOAD_MAX_BYTES)
    return 'This image exceeds 10 MB. Choose a smaller image.';
  if (!imageTypes.includes(file.type))
    return 'Choose a JPG, PNG, or WebP image.';
  return undefined;
}

function uploadError(error: FetchError): string {
  if (error.kind === 'aborted') return 'The upload was canceled. Try again.';
  if (error.kind === 'network')
    return 'The upload could not reach the server. Check your connection and try again.';

  switch (error.code) {
    case 400:
      return 'The server could not read the upload. Select the image again.';
    case 401:
      return 'Your session expired. Sign in again to upload an image.';
    case 403:
      return 'Your account does not have permission to upload this image.';
    case 413:
      return 'The server rejected the upload because of its size. The image limit is 10 MB.';
    case 422:
      return 'The server received an empty file. Choose another image.';
    case 502:
      return 'File storage could not save the image. Try uploading it again.';
    case 503:
      return 'File storage is unavailable. Contact the site administrator if this continues.';
    default:
      return `The server could not upload the image (HTTP ${error.code}). Try again.`;
  }
}

export async function uploadImage(
  auth: AuthService,
  file: File
): Promise<Result<string, string>> {
  const validationError = imageSelectionError(file);
  if (validationError) return err(validationError);

  const token = await auth.accessToken().catch(() => undefined);
  if (token === undefined)
    return err(
      'The site could not verify your session. Check your connection and try again.'
    );
  if (!token) return err('Sign in again to upload an image.');

  const body = new FormData();
  body.append('file', file);
  const result = await fetchResult('/api/files', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  if (!result.ok) return err(uploadError(result.error));

  const response = await result.value.text().catch(() => '');
  const key = fileKey.safeParse(response.trim().replace(/^"|"$/g, ''));
  return key.success
    ? ok(key.data)
    : err(
        'The server did not return a valid image reference. Try uploading the image again.'
      );
}
