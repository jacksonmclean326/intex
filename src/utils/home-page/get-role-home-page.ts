// Chooses the first useful screen to show after sign-in.
import { Role } from '../../db/schema/user';
import { DEFAULT_HOME_PAGES } from '../../security';

/**
 * Finds the home page of the user's highest-access role.
 *
 * @param roles - An array of user role strings.
 * @returns The home page URI for the first matching role, or `undefined` if no match is found.
 */
export function getRoleHomePage(roles: Role[]): string | undefined {
  const userRoles = new Set(roles);
  const roleEntries = Object.entries(DEFAULT_HOME_PAGES) as [Role, string][];
  for (const [role, path] of roleEntries) {
    if (userRoles.has(role)) return path;
  }
  return undefined;
}
