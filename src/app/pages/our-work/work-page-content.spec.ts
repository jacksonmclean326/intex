// These checks keep the shared Our Work page content in the expected shape.
import { describe, expect, it } from 'vitest';
import { workOverviewSchema } from '../../../shared/work-page-content';

describe('workOverviewSchema', () => {
  const content = {
    title: 'Our Work',
    intro: 'Seeded introduction.',
    mapHeading: 'Impact Map',
    pillarsHeading: 'Our Pillars',
    pillars: {
      education: {
        name: 'Education',
        goal: 'Seeded education goal.',
        photoKey: '',
        photoAlt: '',
      },
      basic_human_needs: {
        name: 'Basic Human Needs',
        goal: 'Seeded basic needs goal.',
        photoKey: '',
        photoAlt: '',
      },
      job_creation: {
        name: 'Job Creation',
        goal: 'Seeded job creation goal.',
        photoKey: '',
        photoAlt: '',
      },
    },
  };

  it('accepts empty image fields before an admin uploads images', () => {
    expect(workOverviewSchema.safeParse(content).success).toBe(true);
  });

  it('requires an image description after an image is uploaded', () => {
    expect(
      workOverviewSchema.safeParse({
        ...content,
        pillars: {
          ...content.pillars,
          education: {
            ...content.pillars.education,
            photoKey: '8e65e617-967a-4a2d-b1ef-714fb3c04b73',
          },
        },
      }).success
    ).toBe(false);
  });
});
