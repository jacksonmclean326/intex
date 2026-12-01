// fhss-synced-file

import z from 'zod';
import { err, ok, Result } from '../../../../utils/result';
import { Destinations, DestinationError, From, FromError } from './email.types';

export function checkDestinationAddresses(
  dest: Destinations
): Result<void, DestinationError> {
  const destEmails = [dest.to ?? [], dest.cc ?? [], dest.bcc ?? []].flat();
  if (destEmails.length > 50) {
    return err('Too many destination emails');
  }

  for (const email of destEmails) {
    const res = z.email().safeParse(email);
    if (!res.success)
      return err(
        `A destination email address was malformatted: "${email}"` as const
      );
  }

  return ok();
}

export function parseFrom(input: From): Result<string, FromError> {
  const address = typeof input === 'string' ? input : input.address;
  const formatted =
    typeof input === 'string' ? input : `"${input.name}" <${input.address}>`;

  const pattern = /^(?!\.)(?!.*\.\.)([a-z0-9_'+\-.]*)[a-z0-9_+-]@byu\.edu$/;
  if (!z.email({ pattern }).safeParse(address).success) {
    return err(
      `The from email address was malformatted: "${address}"` as const
    );
  }

  return ok(formatted);
}
