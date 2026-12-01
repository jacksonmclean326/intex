import { getSeedOptions } from './seeding/get-seed-options';
import { putSeedOptions } from './seeding/put-seed-options';
import { router } from './trpc';

export const appRouter = router({
  seeding: {
    putSeedOptions,
    getSeedOptions,
  },
});
