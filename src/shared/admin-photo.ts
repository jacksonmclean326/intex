// Shared validation for photo choices made in the admin screens.
import { z } from 'zod';

export const adminPhotoSchema = z.object({
  fileKey: z.uuid(),
  updatedAt: z.date().nullable(),
  altText: z.string().trim().min(1).max(500),
  consentGiven: z.boolean(),
  consentGivenDate: z.date().nullable(),
  firstName: z.string().trim().max(100).nullable(),
  lastName: z.string().trim().max(100).nullable(),
  guardianFirstName: z.string().trim().max(100).nullable(),
  guardianLastName: z.string().trim().max(100).nullable(),
});

export type AdminPhoto = z.infer<typeof adminPhotoSchema>;
