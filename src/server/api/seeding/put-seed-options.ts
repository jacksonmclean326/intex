import { z } from 'zod';
import { publicProcedure } from '../trpc';
import { seed } from '../../../db/seed/seed';

const input = z.record(
  z.string(),
  z.union([z.boolean(), z.string()]).optional()
);

const output = z.void();

export const putSeedOptions = publicProcedure
  .meta({ implementsFeature: 'FEATURE_SEEDING' })
  .input(input)
  .output(output)
  .mutation(async opts => {
    await seed(opts.input);
  });
