// Looks up a public project that can receive a donation.
import { z } from 'zod';
import { findDonatableProject } from '../../services/donation/donatable-project';
import { publicProcedure } from '../trpc';

export const getDonationProject = publicProcedure
  .input(z.uuid())
  .output(z.object({ id: z.string(), name: z.string() }).nullable())
  .query(async ({ input }) => (await findDonatableProject(input)) ?? null);
