// The pillar names and routes are shared across the Our Work pages.
import type { Pillar } from '../../../db/schema/enum';

type PillarContent = {
  pillar: Pillar;
  slug: string;
  name: string;
};

export const pillars: Record<Pillar, PillarContent> = {
  education: {
    pillar: 'education',
    slug: 'education',
    name: 'Education',
  },
  basic_human_needs: {
    pillar: 'basic_human_needs',
    slug: 'basic-human-needs',
    name: 'Basic Human Needs',
  },
  job_creation: {
    pillar: 'job_creation',
    slug: 'job-creation',
    name: 'Job Creation',
  },
};
