import { desc } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { donationTable } from '../../../db/schema/donation';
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
      })
      .from(donationTable)
      .orderBy(desc(donationTable.paidAt))
  ),
});
