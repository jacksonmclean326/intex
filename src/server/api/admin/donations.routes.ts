// Admin-only procedures for listing and exporting donations.
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { donationTable } from '../../../db/schema/donation';
import { projectTable } from '../../../db/schema/project';
import { authorizedProcedure, router } from '../trpc';

const admin = authorizedProcedure.meta({
  requiredPermissions: ['manage_inquiries'],
});

export const donationsAdminRouter = router({
  list: admin.input(z.object({})).query(() =>
    db
      .select({
        id: donationTable.id,
        frequency: donationTable.frequency,
        amountCents: donationTable.amountCents,
        currency: donationTable.currency,
        donorName: donationTable.donorName,
        donorEmail: donationTable.donorEmail,
        paidAt: donationTable.paidAt,
        projectId: donationTable.projectId,
        projectName: projectTable.name,
      })
      .from(donationTable)
      .leftJoin(projectTable, eq(donationTable.projectId, projectTable.id))
      .orderBy(desc(donationTable.paidAt))
  ),
});
