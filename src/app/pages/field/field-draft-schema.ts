// These schemas check that field drafts saved on a device can be read safely.
import { z } from 'zod';
import {
  fieldReportSchema,
  fieldEmployeeSchema,
  fieldReportTypeSchema,
} from '../../../shared/field-report';

const consentPersonSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  consentDate: z.string(),
  isMinor: z.boolean(),
  guardianName: z.string(),
  withdrawalEmail: z.string().default(''),
});
const consentGroupSchema = z.object({
  id: z.uuid(),
  photoId: z.string(),
  people: consentPersonSchema.array().default([]),
});
const legacyConsentSchema = consentPersonSchema.extend({
  photoId: z.string(),
});
const legacyConsentListSchema = legacyConsentSchema.array();

function normalizeLegacyConsents(
  consents: z.infer<typeof legacyConsentListSchema>
) {
  const groups = new Map<string, z.infer<typeof consentGroupSchema>>();
  for (const consent of consents) {
    const group = groups.get(consent.photoId);
    const person = {
      id: consent.id,
      name: consent.name,
      consentDate: consent.consentDate,
      isMinor: consent.isMinor,
      guardianName: consent.guardianName,
      withdrawalEmail: consent.withdrawalEmail,
    };
    if (group) group.people.push(person);
    else
      groups.set(consent.photoId, {
        id: consent.id,
        photoId: consent.photoId,
        people: [person],
      });
  }
  return [...groups.values()];
}

const fieldDraftValuesSchema = z.object({
  projectId: z.string(),
  entryType: fieldReportTypeSchema.or(z.literal('')),
  date: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  peopleServed: z.number().nullable().default(null),
  hours: z.number().nullable(),
  revenue: z.number().nullable(),
  representativeName: z.string(),
  representativeEmail: z.string().default(''),
  consentDate: z.string(),
  note: z.string(),
  employees: fieldEmployeeSchema.array().default([]),
  consents: z.preprocess(values => {
    const legacy = legacyConsentListSchema.safeParse(values);
    return legacy.success ? normalizeLegacyConsents(legacy.data) : values;
  }, consentGroupSchema.array().default([])),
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
