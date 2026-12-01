import { pgEnum, snakeCase, text, timestamp } from 'drizzle-orm/pg-core';
import { tableDefault } from './default';

export const roleEnum = pgEnum('role', ['admin', 'field_operator']);
export type Role = (typeof roleEnum.enumValues)[number];
export const permissionEnum = pgEnum('permission', [
  'manage_inquiries',
  'approve_field_changes',
  'make_field_changes',
  'edit_pages',
]);
export type Permission = (typeof permissionEnum.enumValues)[number];

export const userTable = snakeCase.table('user', {
  ...tableDefault,
  lastLogin: timestamp({ precision: 3 }),
  cognitoSub: text().notNull().unique(),
  roles: roleEnum().array().default([]).notNull(),
  permissions: permissionEnum().array().default([]).notNull(),
  firstName: text().notNull(),
  lastName: text().notNull(),
  email: text().unique(),
});
