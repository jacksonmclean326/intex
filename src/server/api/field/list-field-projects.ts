// Returns the project list the field app can keep available offline.
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { locationTable } from '../../../db/schema/core';
import { projectTable } from '../../../db/schema/project';
import { fieldProjectsSchema } from '../../../shared/field-project';
import { authorizedProcedure } from '../trpc';

export const listFieldProjects = authorizedProcedure
  .meta({ requiredPermissions: ['make_field_changes'] })
  .input(z.object({}))
  .output(fieldProjectsSchema)
  .query(() =>
    db
      .select({
        id: projectTable.id,
        name: projectTable.name,
        pillar: projectTable.pillar,
        location: locationTable.name,
        latitude: locationTable.latitude,
        longitude: locationTable.longitude,
      })
      .from(projectTable)
      .innerJoin(locationTable, eq(projectTable.locationId, locationTable.id))
      .orderBy(
        asc(projectTable.name),
        asc(locationTable.name),
        asc(projectTable.id)
      )
  );
