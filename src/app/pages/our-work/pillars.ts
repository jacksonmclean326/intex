import type { Pillar } from '../../../db/schema/enum';

type PillarContent = {
  pillar: Pillar;
  slug: string;
  name: string;
  goal: string;
};

export const pillars: Record<Pillar, PillarContent> = {
  education: {
    pillar: 'education',
    slug: 'education',
    name: 'Education',
    goal: 'Help children and young people attend school and access the resources they need to learn.',
  },
  basic_human_needs: {
    pillar: 'basic_human_needs',
    slug: 'basic-human-needs',
    name: 'Basic Human Needs',
    goal: 'Improve access to clean water, safe sanitation, shelter, and food for vulnerable families.',
  },
  job_creation: {
    pillar: 'job_creation',
    slug: 'job-creation',
    name: 'Job Creation',
    goal: 'Create meaningful work opportunities that strengthen families and support local leaders.',
  },
};
