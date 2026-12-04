// The Get Involved editor and public page share this content shape.
import { z } from 'zod';

export const GET_INVOLVED_PAGE_ROUTE = 'get-involved';
export const GET_INVOLVED_PAGE_CONTENT_ORDER = -1;

const involvementOptionSchema = z.object({
  label: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(1000),
  photoKey: z.union([z.literal(''), z.uuid()]),
});

export const getInvolvedPageContentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  intro: z.string().trim().min(1).max(1000),
  openingPhotoKey: z.union([z.literal(''), z.uuid()]).default(''),
  options: z.object({
    volunter_or_mentor: involvementOptionSchema,
    business: involvementOptionSchema,
    university: involvementOptionSchema,
    donor: involvementOptionSchema,
  }),
});

export type GetInvolvedPageContent = z.infer<
  typeof getInvolvedPageContentSchema
>;

export const DEFAULT_GET_INVOLVED_PAGE_CONTENT: GetInvolvedPageContent = {
  title: 'Get involved with our team',
  intro:
    'Volunteer your time, partner with us, or support our projects in the Solomon Islands.',
  openingPhotoKey: '',
  options: {
    volunter_or_mentor: {
      label: 'Volunteer',
      description:
        'Give your time and skills to support community projects and make a direct impact in the Solomon Islands.',
      photoKey: '',
    },
    business: {
      label: 'Partner Organization',
      description:
        'Bring your business or organization together with our team to support community-led projects.',
      photoKey: '',
    },
    university: {
      label: 'University Group',
      description:
        'University students can put their learning into practice through projects that make a difference in local communities.',
      photoKey: '',
    },
    donor: {
      label: 'Donate',
      description:
        'Make a difference with a donation that helps bring community projects to life.',
      photoKey: '',
    },
  },
};

export function parseGetInvolvedPageContent(
  text: string
): GetInvolvedPageContent | undefined {
  try {
    const value: unknown = JSON.parse(text);
    const result = getInvolvedPageContentSchema.safeParse(value);
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
