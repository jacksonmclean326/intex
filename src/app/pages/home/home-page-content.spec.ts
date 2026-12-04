// These checks protect the shape of the editable homepage content.
import { describe, expect, it } from 'vitest';
import { homePageContentSchema } from '../../../shared/home-page';

describe('homePageContentSchema', () => {
  const content = {
    quote: 'A seeded quote',
    attribution: '',
    photoKey: '',
    photoAlt: '',
    missionTitle: 'Our mission',
    mission: 'A seeded mission statement.',
  };

  it('accepts empty image fields before an admin uploads an image', () => {
    expect(homePageContentSchema.safeParse(content).success).toBe(true);
  });

  it('requires an image description after an image is uploaded', () => {
    expect(
      homePageContentSchema.safeParse({
        ...content,
        photoKey: '8e65e617-967a-4a2d-b1ef-714fb3c04b73',
      }).success
    ).toBe(false);
  });
});
