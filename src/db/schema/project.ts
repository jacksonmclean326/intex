import {
  snakeCase,
  uuid,
  text,
  timestamp,
  integer,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { tableDefault } from './default';
import { entryTypeEnum, pillarEnum, reviewstatusEnum } from './enum';
import { locationTable, photoTable } from './core';
import { userTable } from './user';

export const projectTable = snakeCase.table('project', {
  ...tableDefault,
  name: text().notNull(),
  pillar: pillarEnum().notNull(),
  description: text().notNull(),
  locationId: uuid()
    .notNull()
    .references(() => locationTable.id, {
      onDelete: 'restrict',
      onUpdate: 'cascade',
    }),
});

export const fieldEntryTable = snakeCase.table('field_entry', {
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
  monthly_revenue: integer(),
  note: text(),
  review_status: reviewstatusEnum().notNull().default('pending'),
  reviewerId: uuid()
    .notNull()
    .references(() => projectTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
});

export const projectPhotoTable = snakeCase.table(
  'project_photo',
  {
    photoFileKey: uuid()
      .notNull()
      .references(() => photoTable.fileKey, {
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
      columns: [table.projectId, table.photoFileKey],
    }),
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
