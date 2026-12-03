import { z } from 'zod';

export const participantCodeAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const participantCodeSchema = z
  .string()
  .regex(new RegExp(`^[${participantCodeAlphabet}]{12}$`));

export const participantSearchSchema = z.string().trim().min(1).max(254);

export const participantRegistrationSchema = z.object({
  code: participantCodeSchema,
  displayName: z.string().trim().min(1).max(160),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .max(64)
    .transform(username => username || null),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email().max(254).or(z.literal('')))
    .transform(email => email || null),
});

export const participantMatchSchema = z.object({
  code: z.string(),
  displayName: z.string().nullable(),
  username: z.string().nullable(),
});
