// Sends signed-in users to the right starting page for their role.
import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AuthService } from '../../../services/auth/auth.service';
import { getRoleHomePage } from '../../../../utils/home-page/get-role-home-page';

/**
 * Guard factory that returns a CanActivateFn which redirects an authenticated user
 * to their default "home" page based on their role, or to a provided fallback.
 *
 * @param fallbackRedirect - Route path string or UrlTree to use when no role matches or no user is present.
 * @returns A CanActivateFn that resolves to an UrlTree to perform the redirect.
 */
export function homeRedirectGuard(
  fallbackRedirect: string | UrlTree
): CanActivateFn {
  return async () => {
    const router = inject(Router);
    const auth = inject(AuthService);
    const user = await auth.ready();

    if (user) {
      const path = getRoleHomePage(user.roles);
      if (path !== undefined) return router.parseUrl(path);
    }

    return typeof fallbackRedirect === 'string'
      ? router.parseUrl(fallbackRedirect)
      : fallbackRedirect;
  };
}
