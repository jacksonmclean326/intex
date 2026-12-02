import { z } from 'zod';

export const HOME_PAGE_ROUTE = 'home';
export const HOME_PAGE_CONTENT_ORDER = -1;

export const homePageContentSchema = z
  .object({
    quote: z.string().trim().min(1).max(1000),
    attribution: z.string().trim().max(200),
    photoKey: z.union([z.literal(''), z.uuid()]),
    photoAlt: z.string().trim().max(250),
    missionTitle: z.string().trim().min(1).max(120),
    mission: z.string().trim().min(1).max(3000),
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

export type HomePageContent = z.infer<typeof homePageContentSchema>;

export function parseHomePageContent(
  text: string
): HomePageContent | undefined {
  try {
    const value: unknown = JSON.parse(text);
    const result = homePageContentSchema.safeParse(value);
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
