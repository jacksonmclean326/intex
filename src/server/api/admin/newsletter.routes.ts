// Staff-only procedures for composing and sending newsletter messages.
import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../../db';
import { donationTable } from '../../../db/schema/donation';
import { newsletterSendTable } from '../../../db/schema/newsletter-send';
import {
  inquiryTable,
  locationTable,
  photoTable,
} from '../../../db/schema/core';
import {
  fieldConsentTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectTable,
} from '../../../db/schema/project';
import { getEnv } from '../../../env';
import { authorizedProcedure, router } from '../trpc';
import {
  publishableFieldEntry,
  publishableFieldPhoto,
} from '../field/public-consent';

const admin = authorizedProcedure.meta({
  requiredPermissions: ['manage_inquiries', 'approve_field_changes'],
  haveAll: true,
});

const periodInput = z
  .object({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .refine(({ startDate, endDate }) => startDate <= endDate, {
    message: 'Start date must be before end date.',
  });

async function listApprovedReports(period: z.infer<typeof periodInput>) {
  const start = new Date(`${period.startDate}T00:00:00.000Z`);
  const end = new Date(`${period.endDate}T23:59:59.999Z`);
  const reports = await db
    .select({
      id: fieldEntryTable.id,
      projectId: projectTable.id,
      dateOfEntry: fieldEntryTable.dateOfEntry,
      createdAt: fieldEntryTable.createdAt,
      projectName: projectTable.name,
      projectDescription: projectTable.description,
      locationName: locationTable.name,
      entryType: fieldEntryTable.entryType,
      note: fieldEntryTable.note,
      peopleServed: fieldEntryTable.peopleServed,
      workedMinutes: fieldEntryTable.workedMinutes,
      hours: fieldEntryTable.hours,
      revenueCents: fieldEntryTable.monthly_revenue,
    })
    .from(fieldEntryTable)
    .innerJoin(projectTable, eq(fieldEntryTable.projectId, projectTable.id))
    .innerJoin(locationTable, eq(fieldEntryTable.locationId, locationTable.id))
    .where(
      and(
        eq(fieldEntryTable.review_status, 'approved'),
        gte(
          sql`coalesce(${fieldEntryTable.dateOfEntry}, ${fieldEntryTable.createdAt})`,
          start
        ),
        lte(
          sql`coalesce(${fieldEntryTable.dateOfEntry}, ${fieldEntryTable.createdAt})`,
          end
        ),
        publishableFieldEntry()
      )
    )
    .orderBy(asc(fieldEntryTable.dateOfEntry), asc(fieldEntryTable.createdAt));

  return reports.map(({ dateOfEntry, createdAt, ...report }) => ({
    ...report,
    date: dateOfEntry ?? createdAt,
  }));
}

async function getNewsletterData(period: z.infer<typeof periodInput>) {
  const [inquiries, donations, reports, [lastSend]] = await Promise.all([
    db
      .select({ email: inquiryTable.email })
      .from(inquiryTable)
      .where(
        and(
          eq(inquiryTable.newsletter_opt_in, true),
          eq(inquiryTable.isSpam, false),
          ne(inquiryTable.status, 'spam-no-contact')
        )
      ),
    db
      .select({ email: donationTable.donorEmail })
      .from(donationTable)
      .where(
        and(
          eq(donationTable.newsletterOptIn, true),
          sql`${donationTable.donorEmail} IS NOT NULL`,
          sql`NOT EXISTS (
            SELECT 1 FROM inquiry
            WHERE lower(inquiry.email) = lower(${donationTable.donorEmail})
              AND (inquiry.is_spam = true OR inquiry.status = 'spam-no-contact')
          )`
        )
      ),
    listApprovedReports(period),
    db
      .select({ sentAt: newsletterSendTable.sentAt })
      .from(newsletterSendTable)
      .orderBy(desc(newsletterSendTable.sentAt))
      .limit(1),
  ]);

  const entryIds = reports.map(report => report.id);
  const photos = entryIds.length
    ? await db
        .select({
          entryId: fieldEntryPhotoTable.fieldEntryId,
          fileKey: photoTable.fileKey,
          altText: photoTable.altText,
        })
        .from(fieldEntryPhotoTable)
        .innerJoin(
          photoTable,
          eq(fieldEntryPhotoTable.photoFileKey, photoTable.fileKey)
        )
        .where(
          and(
            eq(photoTable.consentGiven, true),
            publishableFieldPhoto(),
            inArray(fieldEntryPhotoTable.fieldEntryId, entryIds)
          )
        )
    : [];
  const projectIds = [...new Set(reports.map(report => report.projectId))];
  const projectPhotos = projectIds.length
    ? await db
        .select({
          projectId: projectTable.id,
          fileKey: photoTable.fileKey,
          altText: photoTable.altText,
        })
        .from(projectTable)
        .innerJoin(
          photoTable,
          eq(projectTable.thumbnailFileKey, photoTable.fileKey)
        )
        .where(
          and(
            inArray(projectTable.id, projectIds),
            eq(photoTable.consentGiven, true),
            publishableFieldPhoto()
          )
        )
    : [];
  const emails = [
    ...new Set(
      [
        ...inquiries.map(row => row.email),
        ...donations.map(row => row.email ?? ''),
      ]
        .map(email => email.trim().toLowerCase())
        .filter(email => z.email().safeParse(email).success)
    ),
  ];
  return {
    lastSentAt: lastSend?.sentAt ?? null,
    recipientEmails: emails,
    reports: reports.map(report => ({
      ...report,
      note: report.note ?? '',
      projectPhoto: projectPhotos.find(
        photo => photo.projectId === report.projectId
      ),
      photos: photos
        .filter(photo => photo.entryId === report.id)
        .map(({ fileKey, altText }) => ({ fileKey, altText })),
      hours:
        report.workedMinutes === null
          ? report.hours
          : report.workedMinutes / 60,
    })),
  };
}

function anonymizeNote(note: string, names: string[]) {
  const withoutKnownNames = names
    .filter(name => name.trim().length > 1)
    .reduce((text, name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return text.replace(new RegExp(escaped, 'gi'), '[name removed]');
    }, note);
  return withoutKnownNames
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[email removed]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, '[phone removed]')
    .slice(0, 1600);
}

function parseJson(value: string): unknown {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    return undefined;
  }
}

function reportBasedSummaries(
  projects: Iterable<{
    projectId: string;
    description: string;
    updates: string[];
  }>
) {
  return [...projects].map(project => {
    const source = project.updates.length
      ? project.updates.slice(0, 2).join(' ')
      : project.description;
    const summary = source.replace(/\s+/g, ' ').trim().slice(0, 600);
    return {
      projectId: project.projectId,
      summary:
        summary || 'Approved field reports were recorded for this project.',
    };
  });
}

export const newsletterAdminRouter = router({
  data: admin.input(periodInput).query(({ input }) => getNewsletterData(input)),
  markSent: admin.input(z.object({})).mutation(async ({ ctx }) => {
    const [sent] = await db
      .insert(newsletterSendTable)
      .values({ sentBy: ctx.userId })
      .returning({ sentAt: newsletterSendTable.sentAt });
    return sent;
  }),
  draft: admin.input(periodInput).mutation(async ({ input }) => {
    const env = getEnv();
    if (!env.GEMINI_API_KEY) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message:
          'Add GEMINI_API_KEY to the server environment to generate a draft.',
      });
    }
    const reports = await listApprovedReports(input);
    if (reports.length === 0) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'No approved reports were found for this period.',
      });
    }
    const reportIds = reports.map(report => report.id);
    const consentNames = reportIds.length
      ? await db
          .select({
            subjectName: fieldConsentTable.subjectName,
            guardianName: fieldConsentTable.guardianName,
          })
          .from(fieldConsentTable)
          .where(inArray(fieldConsentTable.fieldEntryId, reportIds))
      : [];
    const names = consentNames.flatMap(({ subjectName, guardianName }) =>
      [subjectName, guardianName ?? ''].filter(Boolean)
    );
    const projectUpdates = new Map<
      string,
      {
        projectId: string;
        name: string;
        description: string;
        updates: string[];
      }
    >();
    for (const report of reports) {
      const project = projectUpdates.get(report.projectId) ?? {
        projectId: report.projectId,
        name: report.projectName,
        description: report.projectDescription,
        updates: [],
      };
      if (report.note && project.updates.length < 4) {
        project.updates.push(anonymizeNote(report.note, names).slice(0, 900));
      }
      projectUpdates.set(report.projectId, project);
    }
    const sourceText = JSON.stringify([...projectUpdates.values()]);
    const alternateModel =
      env.GEMINI_MODEL === 'gemini-3.1-flash-lite'
        ? 'gemini-3.8-flash'
        : 'gemini-3.1-flash-lite';
    const fallbackModel =
      env.GEMINI_FALLBACK_MODEL === env.GEMINI_MODEL
        ? alternateModel
        : env.GEMINI_FALLBACK_MODEL;
    const models = [...new Set([env.GEMINI_MODEL, fallbackModel])];
    const request: RequestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'Summarize what each project did using only the supplied project description and approved report updates. Return valid JSON exactly in this shape: {"summaries":[{"projectId":"the supplied id","summary":"one or two concise sentences, max 50 words"}]}. Include each supplied projectId exactly once. Do not invent facts, names, dates, numbers, or outcomes. Do not include numerical figures; those are added separately with source links. Avoid identifying people.',
            },
          ],
        },
        contents: [{ role: 'user', parts: [{ text: sourceText }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 700,
          responseMimeType: 'application/json',
        },
      }),
    };
    let response: Response | undefined;
    let responseModel: string | undefined;
    const timeoutSignal = AbortSignal.timeout(30_000);
    try {
      modelLoop: for (const model of models) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          responseModel = model;
          response = await fetch(url, {
            ...request,
            signal: timeoutSignal,
          });
          if (response.ok || response.status !== 503) break modelLoop;
          await response.body?.cancel();
          if (attempt < 2) {
            await new Promise(resolve =>
              setTimeout(resolve, 750 * 2 ** attempt)
            );
          }
        }
      }
    } catch {
      if (timeoutSignal.aborted) {
        throw new TRPCError({
          code: 'GATEWAY_TIMEOUT',
          message: 'Gemini is taking longer than expected. Please try again.',
        });
      }
      throw new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Gemini could not be reached. Please try again.',
      });
    }
    if (!response?.ok) {
      console.error('Gemini newsletter generation failed', {
        model: responseModel,
        status: response?.status,
      });
      if (response?.status === 503) {
        return {
          summaries: reportBasedSummaries(projectUpdates.values()),
          usedFallback: true,
          usedOfflineSummary: true,
        };
      }
      const message =
        response?.status === 503
          ? 'Gemini is temporarily unavailable. Please try again shortly.'
          : response?.status === 429
            ? 'Gemini is rate-limited right now. Check your AI Studio quota or try again later.'
            : response?.status === 401 || response?.status === 403
              ? 'Gemini rejected the API key or access. Check the server API key and model access.'
              : 'Gemini could not generate a draft. Check the server API key and try again.';
      throw new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message,
      });
    }
    const result: unknown = await response.json();
    const generatedText = z
      .object({
        candidates: z.array(
          z.object({
            content: z.object({
              parts: z.array(z.object({ text: z.string() })),
            }),
          })
        ),
      })
      .safeParse(result);
    const jsonText = generatedText.success
      ? generatedText.data.candidates[0]?.content.parts
          .map(part => part.text)
          .join('')
      : undefined;
    const parsedSummaries = jsonText
      ? z
          .object({
            summaries: z.array(
              z.object({
                projectId: z.uuid(),
                summary: z.string().trim().min(1).max(600),
              })
            ),
          })
          .safeParse(parseJson(jsonText))
      : undefined;
    const expectedProjectIds = new Set(projectUpdates.keys());
    if (
      !parsedSummaries?.success ||
      parsedSummaries.data.summaries.length !== expectedProjectIds.size ||
      parsedSummaries.data.summaries.some(
        summary => !expectedProjectIds.has(summary.projectId)
      )
    )
      throw new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message:
          'Gemini returned an incomplete project summary. Please try again.',
      });
    return {
      summaries: parsedSummaries.data.summaries,
      usedFallback: responseModel !== env.GEMINI_MODEL,
      usedOfflineSummary: false,
    };
  }),
});
