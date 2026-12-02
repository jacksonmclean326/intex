import { z } from 'zod';

export const ABOUT_PAGE_ROUTE = 'about';
export const ABOUT_PAGE_CONTENT_ORDER = -1;

const founderSchema = z.object({
  name: z.string().trim().min(1).max(100),
  imageKey: z.string().max(100),
});

const legacyFounderContentSchema = z.object({
  name: z.string().trim().min(1).max(100),
  imageKey: z.string().max(100),
});

export const aboutPageContentSchema = z.object({
  history: z.string().max(5000),
  programs: z.string().max(5000).default(''),
  impact: z.string().max(3000).default(''),
  leadership: z.string().max(5000),
  legalStatus: z.string().max(3000),
  partners: z.string().max(3000),
  founders: z.array(founderSchema).max(20),
});

const legacyAboutPageContentSchema = aboutPageContentSchema
  .omit({ founders: true })
  .extend({
    devin: legacyFounderContentSchema,
    corey: legacyFounderContentSchema,
  });

export type AboutPageContent = z.infer<typeof aboutPageContentSchema>;

export const DEFAULT_ABOUT_PAGE_CONTENT: AboutPageContent = {
  history:
    'Solomon Rise & Care Association began a little over two years ago to uplift families in the Solomon Islands by bridging need and opportunity. Its work is guided by faith, dignity, compassion, integrity, and self-reliance, with a commitment to strengthen families one at a time.',
  programs:
    'The association supports education from nursery through Form 7, including school fees, essentials for families in need, mentoring, and access to further training. It also builds clean water and sanitation stations, repairs and reinforces homes, provides humanitarian assistance, and creates local employment.',
  impact:
    'Program figures reported in November 2026 include 977 children kept in school, 105 water and sanitation stations serving more than 450 people, 110 local employees, and food support for 65 widows and single mothers. The association also reports having provided more than 600 microloans.',
  leadership:
    'A local team based in Honiara carries out the work. The company profile describes a committee that makes decisions in consultation with donors and partners. Local Church leaders, Relief Society sisters, and ministering visits help identify families with urgent needs. Devin and Corey are the founders.',
  legalStatus:
    'The company profile identifies Solomon Rise and Care Association as CT 134 of 2026 under the Charitable Trust Act. It describes the organization as operating on a non-profit basis.',
  partners:
    'The November 2026 BYU Information Systems presentation says the organization has been funded mainly by Orchard Charities to date. The company profile separately acknowledges the Lindley Family as a foundation of its work, and recognizes guidance from The Church of Jesus Christ of Latter-day Saints, local Church leaders, Relief Society sisters, volunteers, and community members. The documents describe different funding sources. A HER Project pilot with World Vision is a possibility, not a current program.',
  founders: [
    { name: 'Devin', imageKey: '' },
    { name: 'Corey', imageKey: '' },
  ],
};

export function parseAboutPageContent(
  text: string
): AboutPageContent | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    const result = aboutPageContentSchema.safeParse(parsed);
    if (result.success) return result.data;

    const legacyResult = legacyAboutPageContentSchema.safeParse(parsed);
    if (!legacyResult.success) return undefined;
    const { devin, corey, ...content } = legacyResult.data;
    return { ...content, founders: [devin, corey] };
  } catch {
    return undefined;
  }
}
