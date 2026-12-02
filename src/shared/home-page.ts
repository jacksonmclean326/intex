import { z } from 'zod';

export const HOME_PAGE_ROUTE = 'home';
export const HOME_PAGE_CONTENT_ORDER = -1;

export const homePageContentSchema = z.object({
  quote: z.string().trim().min(1).max(1000),
  attribution: z.string().trim().max(200),
  photoKey: z.union([z.literal(''), z.uuid()]),
  photoAlt: z.string().trim().min(1).max(250),
  missionTitle: z.string().trim().min(1).max(120),
  mission: z.string().trim().min(1).max(3000),
});

export type HomePageContent = z.infer<typeof homePageContentSchema>;

export const DEFAULT_HOME_PAGE_CONTENT: HomePageContent = {
  quote: '“Anyone, anywhere, has the possibility to become anything.”',
  attribution: 'Elder Gerrit W. Gong',
  photoKey: '',
  photoAlt: 'Community members working together on a local project',
  missionTitle: 'Our Mission',
  mission:
    'Solomon Rise and Care exists to serve vulnerable families and communities through our 3 pillars. Our mission is guided by gospel principles, humility, and a commitment to sustainable change, one family at a time.',
};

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
