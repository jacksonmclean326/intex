// Writes audit log entries for staff changes and exports.
import { z } from 'zod';
import db from '../../../../db';
import { auditLogTable } from '../../../../db/schema/audit-log';
import { userTable } from '../../../../db/schema/user';
import type { AuditDetails } from '../../../../shared/audit-log';

type Actor = typeof userTable.$inferSelect;

type AuditEntry = {
  actor: Actor;
  action: string;
  recordId?: string;
  details?: AuditDetails;
};

/**
 * Inserts one audit entry. Returns false instead of throwing when the write
 * fails, so each caller decides whether that should block the request.
 */
export async function recordAudit(entry: AuditEntry): Promise<boolean> {
  const { actor, action, recordId, details } = entry;
  try {
    await db.insert(auditLogTable).values({
      actorId: actor.id,
      actorName: `${actor.firstName} ${actor.lastName}`.trim(),
      actorEmail: actor.email,
      action,
      recordId: recordId ?? null,
      details: details && Object.keys(details).length ? details : null,
    });
    return true;
  } catch (error) {
    // Log the database's own error, not Drizzle's wrapper message, which
    // repeats the query parameters (the staff member's name and email).
    const cause =
      error instanceof Error && error.cause instanceof Error
        ? error.cause
        : error;
    console.error('Audit log write failed', {
      action,
      cause: cause instanceof Error ? cause.message : 'Unknown error',
    });
    return false;
  }
}

// Only these input fields are copied into an entry: they describe the kind of
// change without repeating names, messages, notes, or other personal content.
const safeFields = z.object({
  status: z.string().optional(),
  reviewStatus: z.string().optional(),
  route: z.string().optional(),
  roles: z.array(z.string()).optional(),
  permissions: z.array(z.string()).optional(),
});
const mutationInput = safeFields.extend({
  id: z.string().optional(),
  data: safeFields.optional(),
});
const mutationOutput = z.object({ id: z.string() });

/**
 * Records a successful staff mutation. The record id comes from the input
 * (updates and deletes) or from the returned row (creates).
 */
export async function recordStaffMutation(
  actor: Actor,
  action: string,
  input: unknown,
  output: unknown
): Promise<void> {
  const parsedInput = mutationInput.safeParse(input);
  const parsedOutput = mutationOutput.safeParse(output);
  const fields: z.infer<typeof mutationInput> = parsedInput.success
    ? parsedInput.data
    : {};
  const { id, data, ...topLevel } = fields;
  // Zod leaves absent optional fields out entirely, so only values that were
  // actually sent end up in the details.
  const details: AuditDetails = { ...data, ...topLevel };
  await recordAudit({
    actor,
    action,
    recordId: id ?? (parsedOutput.success ? parsedOutput.data.id : undefined),
    details,
  });
}
