// Our Work and pillar pages share these content schemas and defaults.
import { z } from 'zod';
import type { Pillar } from '../db/schema/enum';

export const WORK_PAGE_CONTENT_ORDER = -1;
export const WORK_OVERVIEW_ROUTE = 'our-work';

const pillarRouteSchema = z.enum([
  'our-work/education',
  'our-work/basic-human-needs',
  'our-work/job-creation',
]);

export const pillarPageRoutes: Record<
  Pillar,
  z.infer<typeof pillarRouteSchema>
> = {
  education: 'our-work/education',
  basic_human_needs: 'our-work/basic-human-needs',
  job_creation: 'our-work/job-creation',
};

const title = z.string().trim().min(1).max(200);
const paragraph = z.string().trim().min(1).max(5000);
const altText = z.string().trim().max(250);

const pillarOverviewSchema = z
  .object({
    name: title,
    goal: paragraph,
    photoKey: z.union([z.literal(''), z.uuid()]),
    photoAlt: altText,
    photoPositionX: z.number().min(0).max(100).default(50),
    photoPositionY: z.number().min(0).max(100).default(50),
    photoZoom: z.number().min(0).max(100).default(50),
  })
  .superRefine((content, context) => {
    if (content.photoKey && !content.photoAlt) {
      context.addIssue({
        code: 'custom',
        path: ['photoAlt'],
        message: 'Add an image description for the uploaded photo.',
      });
    }
  });

export const workOverviewSchema = z.object({
  title,
  intro: paragraph,
  introVideoKey: z.union([z.literal(''), z.uuid()]).default(''),
  mapHeading: title,
  pillarsHeading: title,
  pillars: z.object({
    education: pillarOverviewSchema,
    basic_human_needs: pillarOverviewSchema,
    job_creation: pillarOverviewSchema,
  }),
});

export const pillarDetailsSchema = z.object({
  galleries: z.array(
    z.object({
      projectId: z.uuid(),
      photos: z.array(z.object({ fileKey: z.uuid(), altText })),
    })
  ),
  storyEdits: z.array(z.object({ id: z.uuid(), text: paragraph })),
  stories: z.array(z.object({ id: z.uuid(), title, text: paragraph })),
  resultsText: z.string().trim().max(5000),
});

export const workPageSaveSchema = z.discriminatedUnion('route', [
  z.object({
    route: z.literal(WORK_OVERVIEW_ROUTE),
    content: workOverviewSchema,
  }),
  z.object({
    route: pillarRouteSchema,
    content: pillarDetailsSchema,
  }),
]);

export type WorkOverviewContent = z.infer<typeof workOverviewSchema>;
export type PillarDetailsContent = z.infer<typeof pillarDetailsSchema>;
export type WorkPageSave = z.infer<typeof workPageSaveSchema>;
export type WorkPageRoute = WorkPageSave['route'];

export const EMPTY_PILLAR_DETAILS: PillarDetailsContent = {
  galleries: [],
  storyEdits: [],
  stories: [],
  resultsText: '',
};

export function readWorkPageContent<T>(
  rows: { order: number; text: string }[] | undefined,
  schema: z.ZodType<T>
): T | undefined {
  const row = rows?.find(item => item.order === WORK_PAGE_CONTENT_ORDER);
  if (!row) return undefined;
  try {
    const value: unknown = JSON.parse(row.text);
    const result = schema.safeParse(value);
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
