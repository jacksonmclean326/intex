// fhss-synced-file

import { checkTestEnv, getEnv } from '../../../../env';
import { err, ok } from '../../../../utils/result';
import { EmailClientProvider } from '../../../clients/providers/email.pvdr';
import { getBaseLogger } from '../../../utils/logger/logger';
import { checkDestinationAddresses, parseFrom } from './checks';
import {
  ByuEmailAddress,
  EmailAddress,
  SendEmailInput,
  SendEmailResult,
  placholderPattern,
} from './email.types';

export function isEmailAddress(email: string): email is EmailAddress {
  const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return pattern.test(email);
}

export function isByuEmailAddress(email: string): email is ByuEmailAddress {
  const pattern = /^[^\s@]+@byu\.edu$/;
  return pattern.test(email);
}

/**
 * Sends an email with optional template parameter substitution.
 *
 * @returns A Promise resolving to a Result containing either void on success or a SendEmailError
 *
 * @example
 * const result = await sendEmail({
 *   from: 'noreply@byu.edu',
 *   destinations: { to: ['john@example.com'] },
 *   subject: 'Welcome',
 *   html: '<p>Hello {{name}}, welcome to {{program}}!</p>',
 *   params: { name: 'John', program: 'CS' },
 * });
 */
export async function sendEmail(input: SendEmailInput): SendEmailResult {
  const client = EmailClientProvider.provide();
  const { params, destinations, from, replyTo, subject } = input;
  let html = input.html;

  if (params) {
    const provided = new Set(Object.keys(params));
    for (const match of html.matchAll(placholderPattern)) {
      const patternGroup = match[1];
      if (!patternGroup) {
        return err('Match pattern group missing');
      }
      if (!provided.has(patternGroup)) {
        return err(`Mismatched param: ${patternGroup}` as const);
      }
    }

    html = html.replace(
      placholderPattern,
      (_, key: string) => params[key] ?? ''
    );
  }

  const destRes = checkDestinationAddresses(destinations);
  if (!destRes.ok) return destRes;

  const fromRes = parseFrom(from);
  if (!fromRes.ok) return fromRes;

  const headers: Record<string, string> = {};
  if (getEnv().ENVIRONMENT === 'staging' || checkTestEnv()) {
    const tags = [getEnv().APP_NAME];
    if (checkTestEnv()) tags.push('e2e');
    headers['X-Tags'] = tags.join(',');
  }

  try {
    await client.sendMail({
      headers,
      from: fromRes.value,
      replyTo,
      ...destinations,
      subject,
      html,
    });
  } catch (error) {
    getBaseLogger().error({
      msg: 'Could not send email',
      error,
      emailInfo: { headers, subject },
    });
    return err('Unknown');
  }

  return ok();
}
