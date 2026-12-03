import { z } from 'zod';
import {
  fieldReportSchema,
  fieldEmployeeSchema,
  fieldNewParticipantSchema,
  fieldReportTypeSchema,
} from '../../../shared/field-report';

const fieldDraftValuesSchema = z.object({
  projectId: z.string(),
  entryType: fieldReportTypeSchema.or(z.literal('')),
  date: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  participantCodes: z.string(),
  hours: z.number().nullable(),
  revenue: z.number().nullable(),
  representativeName: z.string(),
  representativeEmail: z.string().default(''),
  consentDate: z.string(),
  note: z.string(),
  employees: fieldEmployeeSchema.array().default([]),
  participants: fieldNewParticipantSchema.array().default([]),
  consents: z
    .array(
      z.object({
        id: z.uuid(),
        photoId: z.string(),
        name: z.string(),
        consentDate: z.string(),
        isMinor: z.boolean(),
        guardianName: z.string(),
        withdrawalEmail: z.string().default(''),
      })
    )
    .default([]),
});

export type FieldDraftValues = z.infer<typeof fieldDraftValuesSchema>;

const draftPhotoSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  image: z.instanceof(Blob),
  altText: z.string().default(''),
});

export type DraftPhoto = z.infer<typeof draftPhotoSchema>;

export const fieldDraftSchema = z.object({
  userId: z.string(),
  id: z.uuid(),
  savedAt: z.number(),
  revision: z.uuid().optional(),
  values: fieldDraftValuesSchema,
  photos: draftPhotoSchema.array().default([]),
  submissionState: z.enum(['draft', 'queued', 'submitted']).default('draft'),
  report: fieldReportSchema.optional(),
  replacesEntryId: z.uuid().optional(),
});

export type FieldDraft = z.infer<typeof fieldDraftSchema>;
