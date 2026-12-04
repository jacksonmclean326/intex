// Checks the route’s required permissions before letting navigation continue.
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../../services/auth/auth.service';
import { inject } from '@angular/core';
import { Permission } from '../../../../db/schema/user';
/**
 * A permission-based route guard.
 *
 * This guard checks if the current user has the required permissions to access a route.
 * If the user is not authenticated, they are redirected to the login page.
 * If the user lacks the necessary permissions, they are redirected to the `/forbidden` page.
 *
 * @param requiredPermissions - An array of permission strings that the user must have.
 * @param haveAll - If `true`, the user must have all required permissions. If `false` or omitted, the user must have at least one of the required permissions.
 * @returns A `CanActivateFn` function to be used as a route guard.
 *
 * @example
 * ```typescript
 * const routes: Routes = [
 *   {
 *     path: 'admin',
 *     component: AdminPage,
 *     canActivate: [permissionGuard(['manage_users', 'see_data'], true)],
 *   },
 * ];
 * ```
 */
export const permissionGuard: (
  requiredPermissions: Permission[],
  haveAll?: boolean
) => CanActivateFn = (reqPerms, haveAll) => {
  return async (_route, state) => {
    const router = inject(Router);
    const authService = inject(AuthService);

    if (!(await authService.ready())) {
      await authService.login(state.url);
      return false;
    }

    const hasAccess = reqPerms[haveAll ? 'every' : 'some'](role =>
      authService.effectivePermissions().has(role)
    );

    return hasAccess || router.parseUrl('/forbidden');
  };
};
