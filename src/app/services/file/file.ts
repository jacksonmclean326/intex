// The file service connects uploads and downloads to the configured storage provider.
import { err, ok, Result } from '../../../utils/result';
import { FileLabel, FileTypeMap } from './file.types';

const FILE_URL_TIMEOUT = 20000;

function canDisplayInBrowser(blob: Blob): boolean {
  const type = blob.type.toLowerCase();

  if (!type || type === 'application/octet-stream') {
    return false;
  }

  return (
    type.startsWith('image/') ||
    type.startsWith('text/') ||
    type.startsWith('audio/') ||
    type.startsWith('video/') ||
    type === 'application/pdf' ||
    type.includes('json') ||
    type.includes('xml')
  );
}

async function retrieveFile(
  purpose: 'download' | 'preview',
  url: string,
  fileName: string
): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Download failed');
  }
  const blob = await response.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.style.display = 'none';
  document.body.appendChild(a);
  if (purpose === 'preview' && canDisplayInBrowser(blob)) {
    a.setAttribute('target', '_blank');
  } else {
    a.download = fileName;
  }
  a.click();
  a.remove();
  setTimeout(() => {
    window.URL.revokeObjectURL(blobUrl);
  }, FILE_URL_TIMEOUT);
}

export async function previewFile(
  url: string,
  fileName: string
): Promise<void> {
  await retrieveFile('preview', url, fileName);
}

export async function downloadFile(
  url: string,
  fileName: string
): Promise<void> {
  await retrieveFile('download', url, fileName);
}

/**
 * Generates a comma-separated string of unique file types from the given file label groups.
 * This allows the developer to easily define the `<input type="file" />`'s `accept` property.
 * @param groups - An array of file labels to retrieve file types for.
 * @returns A comma-separated string of unique file types.
 */
export function getFileTypes(groups: FileLabel[]): string {
  const allTypes = groups.flatMap(label => FileTypeMap[label]);
  const uniqueTypes = Array.from(new Set(allTypes));
  return uniqueTypes.join(',');
}

export type UploadError = 'Network error during upload' | 'Upload failed';

/**
 * Uploads a file to the specified URL using XMLHttpRequest.
 *
 * @param file - The file to upload
 * @param url - The URL endpoint where the file will be uploaded (PUT request)
 * @param setProgress - Optional callback function to track upload progress as a percentage (0-100)
 * @returns A promise that resolves to a Result object containing either void on success or an UploadError on failure
 */
export function uploadFile(
  file: File,
  url: string,
  setProgress?: (percent: number) => void
) {
  return new Promise<Result<void, UploadError>>(resolve => {
    const xhr = new XMLHttpRequest();
    const contentType = file.type || 'application/octet-stream';

    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Content-Type', contentType);

    if (setProgress) {
      setProgress(0);
      xhr.upload.onprogress = ev => {
        if (ev.lengthComputable) {
          const pct = Math.floor((ev.loaded / ev.total) * 100);
          setProgress(pct);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(ok());
      } else {
        resolve(err('Upload failed'));
      }
    };

    xhr.onerror = () => {
      resolve(err('Network error during upload'));
    };

    xhr.send(file);
  });
}
