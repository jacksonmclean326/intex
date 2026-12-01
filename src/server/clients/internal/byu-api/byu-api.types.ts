// fhss-synced-file

import z from 'zod';

export type ByuApiEnv = z.infer<typeof byuApiEnvSchema>;
export const byuApiEnvSchema = z.object({
  BYU_CLIENT_ID: z.string().min(1),
  BYU_CLIENT_SECRET: z.string().min(1),
});

export type SimpleToken = {
  access_token: string;
  expires_in: number;
  created_time: number;
};

export type ClientRequestError =
  | TokenRequestError
  | RequestError
  | ResponseValidationError;
export type TokenRequestError =
  `"${RequestError}" Error when requesting BYU api token`;
export type RequestError =
  | 'Bad Request'
  | 'Unauthorized'
  | 'Forbidden'
  | 'Not Found'
  | 'Conflict'
  | 'Server Error'
  | 'Unknown';
export type ResponseValidationError = 'Bad Response Format';

export function statusToError(status: number): RequestError {
  if (status >= 500) return 'Server Error';
  switch (status) {
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Forbidden';
    case 404:
      return 'Not Found';
    case 409:
      return 'Conflict';
    default:
      return 'Bad Request';
  }
}
