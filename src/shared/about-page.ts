// The About page schema and defaults are shared by the editor and public page.
import { z } from 'zod';

export const ABOUT_PAGE_ROUTE = 'about';
export const ABOUT_PAGE_CONTENT_ORDER = -1;

const founderSchema = z.object({
  name: z.string().trim().min(1).max(100),
  bio: z.string().max(5000).default(''),
  imageKey: z.string().max(100),
});

const legacyFounderContentSchema = z.object({
  name: z.string().trim().min(1).max(100),
  bio: z.string().max(5000).default(''),
  imageKey: z.string().max(100),
});

export const aboutPageContentSchema = z.object({
  eyebrow: z.string().max(100).default('About us'),
  pageTitle: z.string().max(200).default('About us'),
  introduction: z
    .string()
    .max(3000)
    .default(
      'Founded in 2025, Solomon Rise and Care Association works to uplift families in the Solomon Islands by bridging the gap between need and opportunity. We serve with dignity, faith, and self-reliance.'
    ),
  whoWeAreTitle: z.string().max(200).default('Who we are'),
  aboutUs: z
    .string()
    .max(5000)
    .default(
      'Solomon Rise and Care Association is a non-profit charitable trust based in Honiara. Our team is made up of local Solomon Islanders who know their communities and do the work themselves: helping with school fees, building water stations, repairing homes, and running local businesses.\n\nWe serve members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands, as well as others in the wider community when Church leaders direct.'
    ),
  teamImageKey: z.string().max(100).default(''),
  teamImageCaption: z.string().max(200).default('Our team at work in Honiara'),
  teamImageAlt: z
    .string()
    .max(300)
    .default('Community members working together on a water project'),
  foundersTitle: z.string().max(200).default('Meet our founders'),
  overviewTitle: z.string().max(200).default('About Solomon Rise & Care'),
  historyTitle: z.string().max(200).default('Our history'),
  programsTitle: z.string().max(200).default('Our work'),
  impactTitle: z.string().max(200).default('Our impact'),
  leadershipTitle: z.string().max(200).default('Board and leadership'),
  legalStatusTitle: z.string().max(200).default('Legal status'),
  partnersTitle: z.string().max(200).default('Current partners'),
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

const COREY_AND_JANIS_BACKGROUND =
  'Corey and Janis Lindley have spent decades helping families around the world build lives of dignity and self-reliance. While living in the Solomon Islands on an 18-month mission for The Church of Jesus Christ of Latter-day Saints, they saw a complex set of humanitarian needs up close.';
const COREY_AND_JANIS = {
  name: 'Corey and Janis Lindley',
  bio: `${COREY_AND_JANIS_BACKGROUND}\n\nTogether, they founded Solomon Rise & Care Association, and they continue to support and guide its work today.`,
  imageKey: '',
};
const DEVIN = {
  name: 'Devin Lindley',
  bio: 'Devin, the son of Corey and Janis, grew up seeing firsthand the impact of service and self-reliance in the Solomon Islands. His experiences there shaped a deep commitment to continuing the work of Solomon Rise & Care Association and to building lasting opportunities for local families.',
  imageKey: '',
};

const FOUNDER_BIO_DEFAULTS = [
  {
    names: [
      'corey',
      'corey lindley',
      'corey and janis',
      'corey and janis lindley',
    ],
    bio: COREY_AND_JANIS.bio,
    previousBio: `${COREY_AND_JANIS_BACKGROUND} Together, they founded Solomon Rise and Care Association, and they continue to support and guide its work today.`,
  },
  {
    names: ['devin', 'devin lindley'],
    bio: DEVIN.bio,
    previousBio:
      'Devin, the son of Corey and Janis, grew up seeing firsthand the impact of service and self-reliance in the Solomon Islands. Those experiences shaped his commitment to continuing the work of Solomon Rise and Care Association and building lasting opportunities for local families.',
  },
];

export const DEFAULT_ABOUT_PAGE_CONTENT: AboutPageContent = {
  eyebrow: 'About us',
  pageTitle: 'About us',
  introduction:
    'Founded in 2025, Solomon Rise and Care Association works to uplift families in the Solomon Islands by bridging the gap between need and opportunity. We serve with dignity, faith, and self-reliance.',
  whoWeAreTitle: 'Who we are',
  aboutUs:
    'Solomon Rise and Care Association is a non-profit charitable trust based in Honiara. Our team is made up of local Solomon Islanders who know their communities and do the work themselves: helping with school fees, building water stations, repairing homes, and running local businesses.\n\nWe serve members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands, as well as others in the wider community when Church leaders direct.',
  teamImageKey: '',
  teamImageCaption: 'Our team at work in Honiara',
  teamImageAlt: 'Community members working together on a water project',
  foundersTitle: 'Meet our founders',
  overviewTitle: 'About Solomon Rise & Care',
  historyTitle: 'Our history',
  programsTitle: 'Our work',
  impactTitle: 'Our impact',
  leadershipTitle: 'Board and leadership',
  legalStatusTitle: 'Legal status',
  partnersTitle: 'Current partners',
  history:
    'Solomon Rise and Care Association strengthens families and communities across the Solomon Islands. Guided by faith, dignity, compassion, integrity, and self-reliance, we connect families with practical support and opportunities to build a more secure future.',
  programs:
    'We help children attend school from nursery through Form 7 by supporting school fees, family essentials, mentoring, and access to further training. We build clean water and sanitation stations, repair and strengthen homes, provide humanitarian assistance, and create local jobs.',
  impact:
    'In November 2026, we supported 977 children in school, built 105 water and sanitation stations serving more than 450 people, and employed 110 local people. We also provided food support to 65 widows and single mothers and issued more than 600 microloans.',
  leadership:
    'Our Honiara-based team leads the association’s work, with a committee making decisions in consultation with donors and partners. Local Church leaders, Relief Society sisters, and ministering visits help us identify families facing urgent needs.',
  legalStatus:
    'Solomon Rise and Care Association is a non-profit charitable trust registered as CT 134 of 2026 under the Charitable Trust Act.',
  partners:
    'Orchard Charities is our primary source of funding to date, and the Lindley Family has been foundational to our work. We are grateful for guidance from The Church of Jesus Christ of Latter-day Saints, local Church leaders, Relief Society sisters, volunteers, and community members.',
  founders: [COREY_AND_JANIS, DEVIN],
};

const PREVIOUS_DEFAULT_ABOUT_PAGE_CONTENT = {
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
} satisfies Partial<AboutPageContent>;

function updateFounderBios(
  founders: AboutPageContent['founders']
): AboutPageContent['founders'] {
  return founders.map(founder => {
    const name = founder.name
      .toLowerCase()
      .replaceAll('&', ' and ')
      .replace(/\s+/g, ' ');
    const defaults = FOUNDER_BIO_DEFAULTS.find(profile =>
      profile.names.includes(name)
    );
    const bio = founder.bio.trim();
    if (!defaults || (bio && bio !== defaults.previousBio)) return founder;

    return { ...founder, bio: defaults.bio };
  });
}

function updatePreviousDefaults(content: AboutPageContent): AboutPageContent {
  const previousDevin = content.founders.find(
    founder => founder.name === 'Devin'
  );
  const previousCorey = content.founders.find(
    founder => founder.name === 'Corey'
  );
  const founders =
    content.founders.length === 2 && previousCorey && previousDevin
      ? [
          { ...previousCorey, name: COREY_AND_JANIS.name },
          { ...previousDevin, name: DEVIN.name },
        ]
      : content.founders;

  return {
    ...content,
    founders: updateFounderBios(founders),
    history:
      content.history === PREVIOUS_DEFAULT_ABOUT_PAGE_CONTENT.history
        ? DEFAULT_ABOUT_PAGE_CONTENT.history
        : content.history,
    programs:
      content.programs === PREVIOUS_DEFAULT_ABOUT_PAGE_CONTENT.programs
        ? DEFAULT_ABOUT_PAGE_CONTENT.programs
        : content.programs,
    impact:
      content.impact === PREVIOUS_DEFAULT_ABOUT_PAGE_CONTENT.impact
        ? DEFAULT_ABOUT_PAGE_CONTENT.impact
        : content.impact,
    leadership:
      content.leadership === PREVIOUS_DEFAULT_ABOUT_PAGE_CONTENT.leadership
        ? DEFAULT_ABOUT_PAGE_CONTENT.leadership
        : content.leadership,
    legalStatus:
      content.legalStatus === PREVIOUS_DEFAULT_ABOUT_PAGE_CONTENT.legalStatus
        ? DEFAULT_ABOUT_PAGE_CONTENT.legalStatus
        : content.legalStatus,
    partners:
      content.partners === PREVIOUS_DEFAULT_ABOUT_PAGE_CONTENT.partners
        ? DEFAULT_ABOUT_PAGE_CONTENT.partners
        : content.partners,
  };
}

export function parseAboutPageContent(
  text: string
): AboutPageContent | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    const result = aboutPageContentSchema.safeParse(parsed);
    if (result.success) return updatePreviousDefaults(result.data);

    const legacyResult = legacyAboutPageContentSchema.safeParse(parsed);
    if (!legacyResult.success) return undefined;
    const { devin, corey, ...content } = legacyResult.data;
    return updatePreviousDefaults({ ...content, founders: [devin, corey] });
  } catch {
    return undefined;
  }
}
