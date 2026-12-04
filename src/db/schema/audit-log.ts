// The audit log records which staff member changed or exported what, and when.
import { index, jsonb, snakeCase, text, uuid } from 'drizzle-orm/pg-core';
import type { AuditDetails } from '../../shared/audit-log';
import { tableDefault } from './default';
import { userTable } from './user';

export const auditLogTable = snakeCase.table(
  'audit_log',
  {
    ...tableDefault,
    // Null once the staff member is deleted; the name and email snapshots
    // below keep the entry readable after that.
    actorId: uuid().references(() => userTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    actorName: text().notNull(),
    actorEmail: text(),
    // The tRPC procedure path (for example 'admin.inquiries.update') or a
    // custom endpoint action such as 'inquiries.export'.
    action: text().notNull(),
    recordId: text(),
    details: jsonb().$type<AuditDetails>(),
  },
  table => [index('audit_log_created_at_index').on(table.createdAt)]
);
