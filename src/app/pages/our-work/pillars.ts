import type { Pillar } from '../../../db/schema/enum';

type PillarContent = {
  pillar: Pillar;
  slug: string;
  name: string;
  goal: string;
  photo: {
    src: string;
    alt: string;
    width: number;
    height: number;
  };
};

export const pillars: Record<Pillar, PillarContent> = {
  education: {
    pillar: 'education',
    slug: 'education',
    name: 'Education',
    goal: 'Help children and young people attend school and access the resources they need to learn.',
    photo: {
      src: '/system/education.jpeg',
      alt: 'Students working together in a classroom',
      width: 1440,
      height: 960,
    },
  },
  basic_human_needs: {
    pillar: 'basic_human_needs',
    slug: 'basic-human-needs',
    name: 'Basic Human Needs',
    goal: 'Improve access to clean water, safe sanitation, shelter, and food for vulnerable families.',
    photo: {
      src: '/system/humanneeds.jpeg',
      alt: 'A small shelter made of corrugated metal',
      width: 2048,
      height: 1536,
    },
  },
  job_creation: {
    pillar: 'job_creation',
    slug: 'job-creation',
    name: 'Job Creation',
    goal: 'Create meaningful work opportunities that strengthen families and support local leaders.',
    photo: {
      src: '/system/jobs.jpeg',
      alt: 'A worker sorting fruit into a green crate',
      width: 960,
      height: 720,
    },
  },
};
