// Returns approved field results that are cleared for public display.
import { and, countDistinct, eq, max, sum } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import {
  fieldEntryEmployeeTable,
  fieldEntryTable,
} from '../../../db/schema/project';
import { publicProcedure } from '../trpc';
import { publishableFieldEntry } from './public-consent';

export const fieldPublicResults = publicProcedure
  .input(z.object({}))
  .query(async () => {
    const approved = and(
      eq(fieldEntryTable.review_status, 'approved'),
      publishableFieldEntry()
    );
    const entryColumns = {
      projects: countDistinct(fieldEntryTable.projectId),
      asOf: max(fieldEntryTable.dateOfEntry),
    };
    // Aggregate people and employees separately to avoid multiplying their rows.
    const [entries, pillars, people, pillarPeople, employees, pillarEmployees] =
      await Promise.all([
        db.select(entryColumns).from(fieldEntryTable).where(approved),
        db
          .select({ pillar: fieldEntryTable.pillar, ...entryColumns })
          .from(fieldEntryTable)
          .where(approved)
          .groupBy(fieldEntryTable.pillar),
        db
          .select({
            count: sum(fieldEntryTable.peopleServed),
          })
          .from(fieldEntryTable)
          .where(approved),
        db
          .select({
            pillar: fieldEntryTable.pillar,
            count: sum(fieldEntryTable.peopleServed),
          })
          .from(fieldEntryTable)
          .where(approved)
          .groupBy(fieldEntryTable.pillar),
        db
          .select({ count: countDistinct(fieldEntryEmployeeTable.employeeId) })
          .from(fieldEntryTable)
          .innerJoin(
            fieldEntryEmployeeTable,
            eq(fieldEntryEmployeeTable.fieldEntryId, fieldEntryTable.id)
          )
          .where(approved),
        db
          .select({
            pillar: fieldEntryTable.pillar,
            count: countDistinct(fieldEntryEmployeeTable.employeeId),
          })
          .from(fieldEntryTable)
          .innerJoin(
            fieldEntryEmployeeTable,
            eq(fieldEntryEmployeeTable.fieldEntryId, fieldEntryTable.id)
          )
          .where(approved)
          .groupBy(fieldEntryTable.pillar),
      ]);
    return {
      totals: {
        projects: entries[0]?.projects ?? 0,
        asOf: entries[0]?.asOf ?? null,
        people: Number(people[0]?.count ?? 0),
        employees: employees[0]?.count ?? 0,
      },
      perPillar: pillars.map(pillar => ({
        ...pillar,
        people: Number(
          pillarPeople.find(item => item.pillar === pillar.pillar)?.count ?? 0
        ),
        employees:
          pillarEmployees.find(item => item.pillar === pillar.pillar)?.count ??
          0,
      })),
    };
  });
