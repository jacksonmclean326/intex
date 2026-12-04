// Shared request and response types for the file storage service.
import { err as _err, ok as _ok, Result } from '../../../utils/result';

export type FileData = {
  contentType: string;
  size: number;
  fileName: string;
};

export type UploadUrlGenerator<E> = (
  fileData: FileData,
  ok: typeof _ok,
  err: typeof _err
) => Promise<Result<{ url: string; key: string }, E>>;

export type RequestError = 'Network error during upload' | 'Upload failed';
export type UploadError =
  | 'Disabled component'
  | 'No file'
  | 'Url generation failed'
  | 'Unknown'
  | RequestError;

export type FileType =
  | 'image/gif'
  | '.gif'
  | 'image/avif'
  | '.avif'
  | 'image/jpeg'
  | '.jpeg'
  | 'image/png'
  | '.png'
  | 'image/svg+xml'
  | '.svg'
  | 'image/webp'
  | '.webp'
  | 'image/*'
  | 'application/pdf'
  | '.pdf'
  | 'application/msword'
  | '.doc'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  | '.docx'
  | 'text/markdown'
  | '.md'
  | 'text/plain'
  | '.txt'
  | 'text/csv'
  | '.csv'
  | 'application/vnd.ms-excel'
  | '.xls'
  | 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  | '.xlsx'
  | 'application/vnd.ms-powerpoint'
  | '.ppt'
  | 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  | '.pptx'
  | 'audio/mpeg'
  | '.mp3'
  | 'audio/*'
  | 'video/mp4'
  | '.mp4'
  | 'video/mpeg'
  | '.mpeg'
  | 'video/*'
  | 'application/zip'
  | '.zip'
  | 'application/x-zip-compressed'
  | 'application/xml'
  | '.xml'
  | 'application/json'
  | '.json';

export type FileLabel =
  | 'image'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'audio'
  | 'video'
  | 'archive'
  | 'data'
  | 'gif'
  | 'avif'
  | 'jpeg'
  | 'png'
  | 'svg'
  | 'webp'
  | 'pdf'
  | 'word'
  | 'markdown'
  | 'text'
  | 'csv'
  | 'excel'
  | 'powerpoint'
  | 'mp3'
  | 'mpeg'
  | 'mp4'
  | 'zip'
  | 'xml'
  | 'json';

export const FileTypeMap: Record<FileLabel, FileType[]> = {
  gif: ['image/gif', '.gif'],
  avif: ['image/avif', '.avif'],
  jpeg: ['image/jpeg', '.jpeg'],
  png: ['image/png', '.png'],
  svg: ['image/svg+xml', '.svg'],
  webp: ['image/webp', '.webp'],
  pdf: ['application/pdf', '.pdf'],
  word: [
    'application/msword',
    '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.docx',
  ],
  markdown: ['text/markdown', '.md'],
  text: ['text/plain', '.txt'],
  csv: ['text/csv', '.csv'],
  excel: [
    'application/vnd.ms-excel',
    '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xlsx',
  ],
  powerpoint: [
    'application/vnd.ms-powerpoint',
    '.ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.pptx',
  ],
  mpeg: ['video/mpeg', '.mpeg'],
  mp4: ['video/mp4', '.mp4'],
  mp3: ['audio/mpeg', '.mp3'],
  zip: ['application/zip', '.zip', 'application/x-zip-compressed'],
  xml: ['application/xml', '.xml'],
  json: ['application/json', '.json'],
  image: ['image/*'],
  document: [
    'application/msword',
    '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.docx',
    'application/pdf',
    '.pdf',
    'text/markdown',
    '.md',
    'text/plain',
    '.txt',
  ],
  spreadsheet: [
    'application/vnd.ms-excel',
    '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xlsx',
    'text/csv',
    '.csv',
  ],
  presentation: [
    '.ppt',
    'application/vnd.ms-powerpoint',
    '.pptx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ],
  audio: ['audio/*'],
  video: ['video/*'],
  archive: ['application/zip', '.zip', 'application/x-zip-compressed'],
  data: ['application/xml', '.xml', 'application/json', '.json'],
} as const;
