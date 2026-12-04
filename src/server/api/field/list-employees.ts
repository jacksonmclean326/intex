// Lists the employee records available to field staff for a project.
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import {
  benefittedEmployeeTable,
  projectEmployeeTable,
} from '../../../db/schema/project';
import { authorizedProcedure } from '../trpc';

export const listFieldEmployees = authorizedProcedure
  .meta({ requiredPermissions: ['make_field_changes'] })
  .input(z.uuid().optional())
  .query(({ input }) =>
    db
      .select({
        projectId: projectEmployeeTable.projectId,
        id: benefittedEmployeeTable.id,
        firstName: benefittedEmployeeTable.firstName,
        lastName: benefittedEmployeeTable.lastName,
      })
      .from(benefittedEmployeeTable)
      .innerJoin(
        projectEmployeeTable,
        eq(projectEmployeeTable.employeeId, benefittedEmployeeTable.id)
      )
      .where(input ? eq(projectEmployeeTable.projectId, input) : undefined)
      .orderBy(
        asc(benefittedEmployeeTable.firstName),
        asc(benefittedEmployeeTable.id)
      )
  );
