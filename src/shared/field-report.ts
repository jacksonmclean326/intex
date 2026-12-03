import { z } from 'zod';

const name = z.string().trim().min(1).max(200);
const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().or(z.literal('')));
export const fieldNewParticipantSchema = z.object({
  code: z.string().regex(/^[2-9A-HJ-NP-Z]{12}$/),
  displayName: name,
  username: z.string().max(64).nullable(),
  email: z.email().nullable(),
});
export const fieldReportTypeSchema = z.enum([
  'visit',
  'people_served',
  'business_metrics',
  'story',
]);
export const fieldEmployeeSchema = z.object({
  id: z.uuid(),
  firstName: name,
  lastName: z.string().trim().max(200),
});
export const fieldPhotoSchema = z.object({
  id: z.uuid(),
  name: name,
  altText: name,
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  size: z.number().int().positive().max(2_000_000),
});
export const fieldConsentSchema = z
  .object({
    id: z.uuid(),
    photoId: z.uuid().or(z.literal('')),
    name,
    consentDate: z.iso.date(),
    isMinor: z.boolean(),
    guardianName: z.string().trim().max(200),
    withdrawalEmail: optionalEmail,
  })
  .refine(value => !value.isMinor || Boolean(value.guardianName), {
    message: 'Record the guardian’s name for each child.',
  });

export const fieldReportSchema = z
  .object({
    id: z.uuid(),
    recordedBy: z.uuid().optional(),
    replacesEntryId: z.uuid().optional(),
    projectId: z.uuid({ error: 'Select an existing project.' }),
    entryType: fieldReportTypeSchema,
    date: z.iso.date(),
    latitude: z
      .number({ error: 'Choose a location or enter its latitude.' })
      .min(-90)
      .max(90),
    longitude: z
      .number({ error: 'Choose a location or enter its longitude.' })
      .min(-180)
      .max(180),
    participantCodes: z.array(z.string().trim().min(1).max(64)).max(5000),
    participants: fieldNewParticipantSchema.array().default([]),
    workedMinutes: z
      .number()
      .int()
      .min(0)
      .max(10_000_000)
      .multipleOf(15, {
        error: 'Enter hours in 15-minute increments, such as 1.25.',
      })
      .nullable(),
    revenueCents: z.number().int().min(0).max(2_147_483_647).nullable(),
    employees: fieldEmployeeSchema.array().max(500),
    representativeName: name,
    representativeEmail: optionalEmail,
    consentDate: z.iso.date(),
    note: z.string().trim().max(10000),
    photos: fieldPhotoSchema.array().max(30),
    consents: fieldConsentSchema.array().max(1000),
  })
  .superRefine((report, context) => {
    const issue = (message: string) => {
      context.addIssue({ code: 'custom', message });
    };
    if (report.entryType === 'people_served' && !report.participantCodes.length)
      issue('Enter at least one participant code.');
    if (
      report.entryType === 'business_metrics' &&
      (report.workedMinutes === null ||
        report.revenueCents === null ||
        !report.employees.length)
    )
      issue('Record employees, hours worked, and revenue for the business.');
    if (
      report.entryType === 'story' &&
      (!report.note || !report.consents.some(consent => !consent.photoId))
    )
      issue('Enter the story and record consent for each person identified.');
    for (const photo of report.photos) {
      if (!report.consents.some(consent => consent.photoId === photo.id))
        issue(`Record consent for ${photo.name}.`);
    }
    for (const consent of report.consents) {
      if (
        consent.photoId &&
        !report.photos.some(photo => photo.id === consent.photoId)
      )
        issue('A consent record refers to a removed photo.');
    }
    for (const ids of [
      report.photos.map(photo => photo.id),
      report.employees.map(employee => employee.id),
      report.consents.map(consent => consent.id),
    ]) {
      if (new Set(ids).size !== ids.length)
        issue('Remove duplicate records before submitting.');
    }
  });

export type FieldReport = z.infer<typeof fieldReportSchema>;
