import { z } from 'zod';
import { publicProcedure } from '../trpc';
import { options } from '../../../db/seed/seed';

const input = z.null();

const output = z.record(
  z.string(),
  z.object({
    type: z.enum(['string', 'boolean']),
    description: z.string(),
  })
);

export const getSeedOptions = publicProcedure
  .meta({ implementsFeature: 'FEATURE_SEEDING' })
  .input(input)
  .output(output)
  .mutation(() => {
    return options;
  });
