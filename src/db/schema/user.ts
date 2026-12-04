// User roles and permissions are defined alongside the user table.
import { pgEnum, snakeCase, text, timestamp } from 'drizzle-orm/pg-core';
import { tableDefault } from './default';
import { PERMISSIONS, ROLES } from '../../shared/user-access';

export const roleEnum = pgEnum('role', ROLES);
export type Role = (typeof roleEnum.enumValues)[number];
export const permissionEnum = pgEnum('permission', PERMISSIONS);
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
