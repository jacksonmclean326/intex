// fhss-synced-file

import { Result } from '../../../../utils/result';

export type EmailAddress = `${string}@${string}.${string}`;
export type ByuEmailAddress = `${string}@byu.edu`;

export type Destinations =
  | { to: EmailAddress[]; cc?: EmailAddress[]; bcc?: EmailAddress[] }
  | { to?: EmailAddress[]; cc: EmailAddress[]; bcc?: EmailAddress[] }
  | { to?: EmailAddress[]; cc?: EmailAddress[]; bcc: EmailAddress[] };

export type From = ByuEmailAddress | { name: string; address: ByuEmailAddress };

export type Email = {
  from: From;
  replyTo?: EmailAddress[];
  destinations: Destinations;
  subject: string;
  html: string;
};

export type FromError = `The from email address was malformatted: "${string}"`;
export type DestinationError =
  | 'Too many destination emails'
  | `A destination email address was malformatted: "${string}"`;

export type EmailClientError = FromError | DestinationError | 'Unknown';

export const placholderPattern = /\{\{(.*?)\}\}/g;

export type SendEmailInput = Email & { params?: Record<string, string> };
export type SendEmailError =
  | EmailClientError
  | `Mismatched param: ${string}`
  | 'Match pattern group missing';
export type SendEmailResult = Promise<Result<void, SendEmailError>>;
