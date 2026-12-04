// Shared security settings for browser requests and trusted origins.
import { Permission, Role } from './db/schema/user';

/**
 * Maps each user role to an array of permissions granted to that role.
 */
export const ROLE_PERMISSION_MAP: Record<Role, Permission[]> = {
  admin: [
    'manage_inquiries',
    'approve_field_changes',
    'edit_pages',
    'manage_users',
    'manage_newsletter',
  ],
  field_operator: ['make_field_changes'],
} as const;

/**
 * A map specifying to which route the user should
 * be directed to upon login, based upon their role.
 * priority will be given to the higher role when a user has multiple roles
 */
export const DEFAULT_HOME_PAGES: Partial<Record<Role, string>> = {
  admin: '/admin',
} as const;
