import { z } from 'zod';

export const HOME_PAGE_ROUTE = 'home';
export const HOME_PAGE_CONTENT_ORDER = -1;

export const homePageContentSchema = z
  .object({
    quote: z.string().trim().min(1).max(1000),
    attribution: z.string().trim().max(200),
    photoKey: z.union([z.literal(''), z.uuid()]),
    photoAlt: z.string().trim().max(250),
    heroPhotoKey: z.union([z.literal(''), z.uuid()]).default(''),
    heroPhotoAlt: z.string().trim().max(250).default(''),
    heroPhotoPositionX: z.number().min(0).max(100).default(50),
    heroPhotoPositionY: z.number().min(0).max(100).default(50),
    heroPhotoZoom: z.number().min(0).max(100).default(50),
    heroCropVersion: z.literal(2).default(2),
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
    if (content.heroPhotoKey && !content.heroPhotoAlt) {
      context.addIssue({
        code: 'custom',
        path: ['heroPhotoAlt'],
        message: 'Add an image description for the homepage hero photo.',
      });
    }
  });

export type HomePageContent = z.infer<typeof homePageContentSchema>;

export const DEFAULT_HOME_PAGE_CONTENT: HomePageContent = {
  quote: '“Anyone, anywhere, has the possibility to become anything.”',
  attribution: 'Elder Gerrit W. Gong',
  photoKey: '',
  photoAlt: '',
  heroPhotoKey: '',
  heroPhotoAlt: '',
  heroPhotoPositionX: 50,
  heroPhotoPositionY: 50,
  heroPhotoZoom: 50,
  heroCropVersion: 2,
  missionTitle: 'Our Mission',
  mission:
    'Solomon Rise and Care exists to serve vulnerable families and communities through our 3 pillars. Our mission is guided by gospel principles, humility, and a commitment to sustainable change, one family at a time.',
};

export function parseHomePageContent(
  text: string
): HomePageContent | undefined {
  try {
    const value: unknown = JSON.parse(text);
    const storedCrop = z
      .object({
        heroCropVersion: z.literal(2).optional(),
        heroPhotoZoom: z.number().optional(),
      })
      .safeParse(value);
    if (!storedCrop.success) return undefined;
    const result = homePageContentSchema.safeParse(value);
    if (!result.success) return undefined;
    if (storedCrop.data.heroCropVersion === 2) return result.data;

    const previousZoom = Math.min(
      100,
      Math.max(0, storedCrop.data.heroPhotoZoom ?? 0)
    );
    return {
      ...result.data,
      heroPhotoZoom: 50 + previousZoom / 2,
      heroCropVersion: 2,
    };
  } catch {
    return undefined;
  }
}
