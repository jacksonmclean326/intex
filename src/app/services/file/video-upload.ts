// Video uploads use their own size and format checks before reaching storage.
import { z } from 'zod';
import { VIDEO_UPLOAD_MAX_BYTES } from '../../../shared/video-upload';
import { err, ok, type Result } from '../../../utils/result';
import type { AuthService } from '../auth/auth.service';
import { fetchResult } from '../fetchResult/fetchResult';
import type { FetchError } from '../fetchResult/fetchResult.types';

const videoTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
const fileKey = z.uuid();

export const videoUploadAccept = videoTypes.join(',');

export function videoSelectionError(file: File): string | undefined {
  if (file.size === 0) return 'This video is empty. Choose another video.';
  if (file.size > VIDEO_UPLOAD_MAX_BYTES)
    return 'This video exceeds 50 MB. Choose a smaller video.';
  if (!videoTypes.includes(file.type))
    return 'Choose an MP4, WebM, or MOV video.';
  return undefined;
}

function uploadError(error: FetchError): string {
  if (error.kind === 'aborted') return 'The upload was canceled. Try again.';
  if (error.kind === 'network')
    return 'The upload could not reach the server. Check your connection and try again.';

  switch (error.code) {
    case 400:
      return 'The server could not read the upload. Select the video again.';
    case 401:
      return 'Your session expired. Sign in again to upload a video.';
    case 403:
      return 'Your account does not have permission to upload this video.';
    case 413:
      return 'The server rejected the upload because of its size. The video limit is 50 MB.';
    case 422:
      return 'The server received an empty file. Choose another video.';
    case 502:
      return 'File storage could not save the video. Try uploading it again.';
    case 503:
      return 'File storage is unavailable. Contact the site administrator if this continues.';
    default:
      return `The server could not upload the video (HTTP ${error.code}). Try again.`;
  }
}

export async function uploadVideo(
  auth: AuthService,
  file: File
): Promise<Result<string, string>> {
  const validationError = videoSelectionError(file);
  if (validationError) return err(validationError);

  const token = await auth.accessToken().catch(() => undefined);
  if (token === undefined)
    return err(
      'The site could not verify your session. Check your connection and try again.'
    );
  if (!token) return err('Sign in again to upload a video.');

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
        'The server did not return a valid video reference. Try uploading the video again.'
      );
}
