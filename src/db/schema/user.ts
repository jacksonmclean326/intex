import { pgEnum, snakeCase, text, timestamp } from 'drizzle-orm/pg-core';
import { tableDefault } from './default';

export const byuAccountTypeEnum = pgEnum('byu_account_type', [
  'NonByu',
  'Student',
  'Employee',
  'ServiceAccount',
]);
export type ByuAccountType = (typeof byuAccountTypeEnum.enumValues)[number];
export const roleEnum = pgEnum('role', ['admin']);
export type Role = (typeof roleEnum.enumValues)[number];
export const permissionEnum = pgEnum('permission', ['do_stuff']);
export type Permission = (typeof permissionEnum.enumValues)[number];

export const userTable = snakeCase.table('user', {
  ...tableDefault,
  lastLogin: timestamp({ precision: 3 }),
  roles: roleEnum().array().default([]).notNull(),
  permissions: permissionEnum().array().default([]).notNull(),
  canProxyUntil: timestamp({ precision: 3 }),
  accountType: byuAccountTypeEnum().notNull(),
  netId: text().notNull().unique(),
  byuId: text().unique(),
  workerId: text().unique(),
  firstName: text().notNull(),
  middleName: text(),
  lastName: text().notNull(),
  suffix: text(),
  preferredFirstName: text().notNull(),
  preferredLastName: text().notNull(),
});
