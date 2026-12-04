// Permission helpers keep server authorization checks consistent.
import { Permission, Role } from '../../../../db/schema/user';
import { ROLE_PERMISSION_MAP } from '../../../../security';

/**
 * Calculates the effective permissions for a user based on their roles and any additional permissions.
 *
 * @param roles - An array of roles assigned to the user
 * @param permissions - An optional array of additional permissions to include (defaults to empty array)
 * @returns A Set containing all unique permissions derived from the roles and additional permissions
 */
export function effectivePermissions(
  roles: Role[],
  permissions: Permission[]
): Set<Permission> {
  const permissionsFromRoles = roles.flatMap(role => ROLE_PERMISSION_MAP[role]);
  return new Set(permissionsFromRoles.concat(permissions));
}
