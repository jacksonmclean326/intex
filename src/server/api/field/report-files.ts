// Builds the storage keys used for photos attached to field reports.
import { createHash } from 'node:crypto';

export function fieldPhotoKey(
  userId: string,
  entryId: string,
  photoId: string,
  digest: string
): string {
  const hex = createHash('sha256')
    .update(`${userId}:${entryId}:${photoId}:${digest}`)
    .digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
