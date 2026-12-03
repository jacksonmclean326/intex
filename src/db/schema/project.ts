import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  primaryKey,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { tableDefault } from './default';
import {
  entryTypeEnum,
  fieldConsentScopeEnum,
  pillarEnum,
  reviewstatusEnum,
} from './enum';
import { locationTable, photoTable } from './core';
import { userTable } from './user';

export const projectTable = snakeCase.table('project', {
  ...tableDefault,
  name: text().notNull(),
  pillar: pillarEnum().notNull(),
  description: text().notNull(),
  businessStartDate: date({ mode: 'string' }),
  selfSustainingProgress: text(),
  thumbnailFileKey: uuid()
    .notNull()
    .references(() => photoTable.fileKey, {
      onDelete: 'restrict',
      onUpdate: 'cascade',
    }),
  locationId: uuid()
    .notNull()
    .references(() => locationTable.id, {
      onDelete: 'restrict',
      onUpdate: 'cascade',
    }),
});

export const fieldEntryTable = snakeCase.table(
  'field_entry',
  {
    ...tableDefault,
    projectId: uuid()
      .notNull()
      .references(() => projectTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    fieldOperatorId: uuid()
      .notNull()
      .references(() => userTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    pillar: pillarEnum().notNull(),
    entryType: entryTypeEnum().notNull(),
    dateOfEntry: timestamp({ precision: 3 }),
    locationId: uuid()
      .notNull()
      .references(() => locationTable.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade',
      }),
    peopleServed: integer(),
    hours: integer(),
    workedMinutes: integer(),
    monthly_revenue: integer(),
    note: text(),
    review_status: reviewstatusEnum().notNull().default('pending'),
    reviewerId: uuid().references(() => userTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    replacesEntryId: uuid(),
  },
  table => [
    foreignKey({
      columns: [table.replacesEntryId],
      foreignColumns: [table.id],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
    check(
      'field_entry_replaces_different_entry',
      sql`${table.replacesEntryId} <> ${table.id}`
    ),
    check(
      'field_entry_worked_quarter_hours',
      sql`${table.workedMinutes} >= 0 AND ${table.workedMinutes} % 15 = 0`
    ),
    uniqueIndex('field_entry_one_pending_correction')
      .on(table.replacesEntryId)
      .where(sql`${table.review_status} = 'pending'`),
  ]
);

export const fieldEntryPhotoTable = snakeCase.table(
  'field_entry_photo',
  {
    photoFileKey: uuid()
      .notNull()
      .references(() => photoTable.fileKey, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    fieldEntryId: uuid()
      .notNull()
      .references(() => fieldEntryTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
  },
  table => [
    primaryKey({
      columns: [table.fieldEntryId, table.photoFileKey],
    }),
  ]
);

export const fieldConsentTable = snakeCase.table(
  'field_consent',
  {
    ...tableDefault,
    fieldEntryId: uuid()
      .notNull()
      .references(() => fieldEntryTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    scope: fieldConsentScopeEnum().notNull(),
    photoFileKey: uuid(),
    subjectName: text().notNull(),
    isMinor: boolean().notNull(),
    guardianName: text(),
    consentedOn: date().notNull(),
    withdrawalEmail: text(),
    withdrawnAt: timestamp({ precision: 3, withTimezone: true }),
  },
  table => [
    foreignKey({
      name: 'field_consent_entry_photo_fkey',
      columns: [table.fieldEntryId, table.photoFileKey],
      foreignColumns: [
        fieldEntryPhotoTable.fieldEntryId,
        fieldEntryPhotoTable.photoFileKey,
      ],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
    check(
      'field_consent_photo_scope',
      sql`(${table.scope} = 'photo') = (${table.photoFileKey} IS NOT NULL)`
    ),
    check('field_consent_subject_name', sql`btrim(${table.subjectName}) <> ''`),
    check(
      'field_consent_guardian_name',
      sql`(NOT ${table.isMinor} OR ${table.guardianName} IS NOT NULL)
          AND (${table.guardianName} IS NULL OR btrim(${table.guardianName}) <> '')`
    ),
    index().on(table.fieldEntryId, table.scope, table.photoFileKey),
    index('field_consent_withdrawal_email_index').on(
      sql`lower(${table.withdrawalEmail})`
    ),
  ]
);

export const fieldConsentWithdrawalTable = snakeCase.table(
  'field_consent_withdrawal',
  {
    consentId: uuid()
      .primaryKey()
      .references(() => fieldConsentTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    tokenHash: text().notNull().unique(),
    expiresAt: timestamp({ precision: 3, withTimezone: true }).notNull(),
    consumedAt: timestamp({ precision: 3, withTimezone: true }),
  },
  table => [
    check(
      'field_consent_withdrawal_token_hash',
      sql`${table.tokenHash} ~ '^[a-f0-9]{64}$'`
    ),
    check(
      'field_consent_withdrawal_consumed_before_expiry',
      sql`${table.consumedAt} <= ${table.expiresAt}`
    ),
  ]
);

export const fieldParticipantTable = snakeCase.table(
  'field_participant',
  {
    code: text().primaryKey(),
    // Existing reports may only have a code for this participant.
    displayName: text(),
    username: text(),
    email: text(),
  },
  table => [
    check(
      'field_participant_code_nonblank',
      sql`${table.code} = btrim(${table.code}) AND ${table.code} <> ''`
    ),
    uniqueIndex('field_participant_username_unique').on(
      sql`lower(${table.username})`
    ),
    index('field_participant_email_index').on(sql`lower(${table.email})`),
  ]
);

export const fieldEntryParticipantTable = snakeCase.table(
  'field_entry_participant',
  {
    fieldEntryId: uuid()
      .notNull()
      .references(() => fieldEntryTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    participantCode: text().notNull(),
  },
  table => [
    primaryKey({ columns: [table.fieldEntryId, table.participantCode] }),
    foreignKey({
      name: 'field_entry_participant_code_fkey',
      columns: [table.participantCode],
      foreignColumns: [fieldParticipantTable.code],
    })
      .onDelete('restrict')
      .onUpdate('cascade'),
    check(
      'field_entry_participant_code_nonblank',
      sql`${table.participantCode} = btrim(${table.participantCode}) AND ${table.participantCode} <> ''`
    ),
  ]
);

export const benefittedEmployeeTable = snakeCase.table('benefitted_employee', {
  ...tableDefault,
  firstName: text(),
  lastName: text(),
});

export const projectEmployeeTable = snakeCase.table(
  'project_employee',
  {
    employeeId: uuid()
      .notNull()
      .references(() => benefittedEmployeeTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    projectId: uuid()
      .notNull()
      .references(() => projectTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
  },
  table => [
    primaryKey({
      columns: [table.projectId, table.employeeId],
    }),
  ]
);

export const fieldEntryEmployeeTable = snakeCase.table(
  'field_entry_employee',
  {
    employeeId: uuid()
      .notNull()
      .references(() => benefittedEmployeeTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    fieldEntryId: uuid()
      .notNull()
      .references(() => fieldEntryTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
  },
  table => [
    primaryKey({
      columns: [table.fieldEntryId, table.employeeId],
    }),
  ]
);
