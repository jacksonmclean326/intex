// Provides the location and employee options used by admin forms.
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../../db';
import { locationTable } from '../../../db/schema/core';
import { benefittedEmployeeTable } from '../../../db/schema/project';
import { authorizedProcedure, router } from '../trpc';

const admin = authorizedProcedure.meta({
  requiredPermissions: ['approve_field_changes'],
});
const name = z.string().trim().min(1).max(150);

export const recordOptionsAdminRouter = router({
  createEmployee: admin
    .input(z.object({ firstName: name, lastName: name }))
    .mutation(async ({ input }) => {
      const [employee] = await db
        .insert(benefittedEmployeeTable)
        .values(input)
        .returning();
      if (!employee)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Employee was not created.',
        });
      return employee;
    }),
  createLocation: admin
    .input(
      z.object({
        name,
        address: z.string().trim().min(1).max(500),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
    )
    .mutation(async ({ input }) => {
      const [location] = await db
        .insert(locationTable)
        .values({
          ...input,
          latitude: String(input.latitude),
          longitude: String(input.longitude),
        })
        .returning();
      if (!location)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Location was not created.',
        });
      return location;
    }),
});
