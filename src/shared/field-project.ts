// The field app uses this project shape both online and in offline storage.
import { z } from 'zod/mini';
import type { Pillar } from '../db/schema/enum';

const projectPillars = [
  'education',
  'basic_human_needs',
  'job_creation',
] satisfies Pillar[];

export const fieldProjectsSchema = z.array(
  z.object({
    id: z.uuid(),
    name: z.string(),
    pillar: z.enum(projectPillars),
    location: z.string(),
    latitude: z.string(),
    longitude: z.string(),
  })
);

export type FieldProject = z.infer<typeof fieldProjectsSchema>[number];
