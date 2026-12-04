// Homepage defaults and validation are shared by the editor and visitor view.
import { z } from 'zod';

export const HOME_PAGE_ROUTE = 'home';
export const HOME_PAGE_CONTENT_ORDER = -1;

const pillarTextSchema = z.string().trim().min(1).max(300);
const pillarMetricValueSchema = z.string().trim().min(1).max(40);

const homePillarsSchema = z.object({
  education: z.object({
    title: z.string().trim().min(1).max(100),
    hint: z.string().trim().min(1).max(100),
    metricValue: pillarMetricValueSchema,
    metricLabel: pillarTextSchema,
    description: z.string().trim().min(1).max(1000),
    linkLabel: z.string().trim().min(1).max(100),
  }),
  basicHumanNeeds: z.object({
    title: z.string().trim().min(1).max(100),
    hint: z.string().trim().min(1).max(100),
    washStationsValue: pillarMetricValueSchema,
    washStationsLabel: pillarTextSchema,
    safeWaterValue: pillarMetricValueSchema,
    safeWaterLabel: pillarTextSchema,
    foodSupportValue: pillarMetricValueSchema,
    foodSupportLabel: pillarTextSchema,
    description: z.string().trim().min(1).max(1000),
    linkLabel: z.string().trim().min(1).max(100),
  }),
  jobCreation: z.object({
    title: z.string().trim().min(1).max(100),
    hint: z.string().trim().min(1).max(100),
    localEmployeesValue: pillarMetricValueSchema,
    localEmployeesLabel: pillarTextSchema,
    jobMarketValue: pillarMetricValueSchema,
    jobMarketLabel: pillarTextSchema,
    formalJobsValue: pillarMetricValueSchema,
    formalJobsLabel: pillarTextSchema,
    description: z.string().trim().min(1).max(1000),
    linkLabel: z.string().trim().min(1).max(100),
  }),
});

export const DEFAULT_HOME_PILLARS_CONTENT: z.infer<typeof homePillarsSchema> = {
  education: {
    title: 'Education',
    hint: 'Explore this pillar',
    metricValue: '977',
    metricLabel: 'children and youth in school this year',
    description:
      'In the Solomon Islands, families pay school fees. Without help, many children simply can’t attend.',
    linkLabel: 'See education projects',
  },
  basicHumanNeeds: {
    title: 'Basic Human Needs',
    hint: 'Explore this pillar',
    washStationsValue: '105',
    washStationsLabel: 'WASH stations built',
    safeWaterValue: '450+',
    safeWaterLabel: 'people served with safe water and sanitation',
    foodSupportValue: '65',
    foodSupportLabel: 'widows and single mothers receiving food',
    description:
      'We provide clean water access, safer sanitation, stronger homes, and basic food support for vulnerable families.',
    linkLabel: 'See basic needs projects',
  },
  jobCreation: {
    title: 'Job Creation',
    hint: 'Explore this pillar',
    localEmployeesValue: '110',
    localEmployeesLabel: 'local employees',
    jobMarketValue: '~9,000',
    jobMarketLabel: 'young Solomon Islanders enter the job market each year',
    formalJobsValue: '~2,100',
    formalJobsLabel: 'formal jobs are created each year',
    description:
      'We create meaningful work opportunities that strengthen families, support local leaders, and build long-term self-reliance.',
    linkLabel: 'See job creation projects',
  },
};

export const homePageContentSchema = z
  .object({
    quote: z.string().trim().min(1).max(1000),
    attribution: z.string().trim().max(200),
    photoKey: z.union([z.literal(''), z.uuid()]),
    videoKey: z.union([z.literal(''), z.uuid()]).default(''),
    photoAlt: z.string().trim().max(250),
    heroPhotoKey: z.union([z.literal(''), z.uuid()]).default(''),
    heroPhotoAlt: z.string().trim().max(250).default(''),
    heroPhotoPositionX: z.number().min(0).max(100).default(50),
    heroPhotoPositionY: z.number().min(0).max(100).default(50),
    heroPhotoZoom: z.number().min(0).max(100).default(50),
    heroCropVersion: z.literal(2).default(2),
    pillars: homePillarsSchema.default(DEFAULT_HOME_PILLARS_CONTENT),
    missionTitle: z.string().trim().min(1).max(120),
    mission: z.string().trim().min(1).max(3000),
  })
  .superRefine((content, context) => {
    if (content.photoKey && content.videoKey) {
      context.addIssue({
        code: 'custom',
        path: ['videoKey'],
        message: 'Choose either a quote photo or video.',
      });
    }
    if ((content.photoKey || content.videoKey) && !content.photoAlt) {
      context.addIssue({
        code: 'custom',
        path: ['photoAlt'],
        message: 'Add a description for the uploaded quote media.',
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
  videoKey: '',
  photoAlt: '',
  heroPhotoKey: '',
  heroPhotoAlt: '',
  heroPhotoPositionX: 50,
  heroPhotoPositionY: 50,
  heroPhotoZoom: 50,
  heroCropVersion: 2,
  pillars: DEFAULT_HOME_PILLARS_CONTENT,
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
