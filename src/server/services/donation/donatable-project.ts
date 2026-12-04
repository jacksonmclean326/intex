// Checks whether a project can still be selected for a donation.
import { eq } from 'drizzle-orm';
import db from '../../../db';
import { projectTable } from '../../../db/schema/project';

/**
 * A project that can receive gifts, or undefined. Every project is shown on
 * the public site today, so every project qualifies; change this one query
 * if projects gain an active/hidden setting.
 */
export async function findDonatableProject(projectId: string) {
  const [project] = await db
    .select({ id: projectTable.id, name: projectTable.name })
    .from(projectTable)
    .where(eq(projectTable.id, projectId));
  return project;
}
