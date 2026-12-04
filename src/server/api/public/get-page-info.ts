// Returns the editable page content needed by public screens.
import { z } from 'zod';
import { publicProcedure } from '../trpc';
import { eq } from 'drizzle-orm';
import db from '../../../db';
import { pageTable } from '../../../db/schema/core';

const input = z.object({
  route: z.string(),
});

const output = z.array(
  z.object({
    text: z.string(),
    order: z.number(),
    id: z.string(),
  })
);

export const getPageInfo = publicProcedure
  .input(input)
  .output(output)
  .mutation(async opts => {
    return await db
      .select()
      .from(pageTable)
      .where(eq(pageTable.route, opts.input.route))
      .orderBy(pageTable.order);
  });
