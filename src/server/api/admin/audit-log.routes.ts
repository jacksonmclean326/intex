// Admin-only, read-only access to the audit log. Entries are never edited or
// deleted from the app.
import { desc } from 'drizzle-orm';
import { z } from 'zod';
import db from '../../../db';
import { auditLogTable } from '../../../db/schema/audit-log';
import { authorizedProcedure, router } from '../trpc';

// The newest entries cover the questions staff usually ask; older history
// stays in the database and can be queried directly (see the runbook).
const LIST_LIMIT = 500;

const admin = authorizedProcedure.meta({
  requiredPermissions: ['manage_inquiries', 'approve_field_changes'],
  haveAll: true,
});

export const auditLogAdminRouter = router({
  list: admin.input(z.object({})).query(() =>
    db
      .select({
        id: auditLogTable.id,
        createdAt: auditLogTable.createdAt,
        actorName: auditLogTable.actorName,
        actorEmail: auditLogTable.actorEmail,
        action: auditLogTable.action,
        recordId: auditLogTable.recordId,
        details: auditLogTable.details,
      })
      .from(auditLogTable)
      .orderBy(desc(auditLogTable.createdAt))
      .limit(LIST_LIMIT)
  ),
});
