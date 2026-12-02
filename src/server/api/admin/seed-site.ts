import { z } from 'zod';
import { seedInitialSite } from '../../../db/seed/initial-site';
import { authorizedProcedure } from '../trpc';

export const seedSite = authorizedProcedure
  .meta({
    requiredPermissions: ['edit_pages', 'approve_field_changes'],
    haveAll: true,
  })
  .input(z.object({}))
  .mutation(seedInitialSite);
