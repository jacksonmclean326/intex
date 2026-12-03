import { and, countDistinct, eq, max } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import {
  fieldEntryEmployeeTable,
  fieldEntryParticipantTable,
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
            count: countDistinct(fieldEntryParticipantTable.participantCode),
          })
          .from(fieldEntryTable)
          .innerJoin(
            fieldEntryParticipantTable,
            eq(fieldEntryParticipantTable.fieldEntryId, fieldEntryTable.id)
          )
          .where(approved),
        db
          .select({
            pillar: fieldEntryTable.pillar,
            count: countDistinct(fieldEntryParticipantTable.participantCode),
          })
          .from(fieldEntryTable)
          .innerJoin(
            fieldEntryParticipantTable,
            eq(fieldEntryParticipantTable.fieldEntryId, fieldEntryTable.id)
          )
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
        people: people[0]?.count ?? 0,
        employees: employees[0]?.count ?? 0,
      },
      perPillar: pillars.map(pillar => ({
        ...pillar,
        people:
          pillarPeople.find(item => item.pillar === pillar.pillar)?.count ?? 0,
        employees:
          pillarEmployees.find(item => item.pillar === pillar.pillar)?.count ??
          0,
      })),
    };
  });
