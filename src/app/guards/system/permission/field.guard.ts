// The field app can use a valid saved staff session when the connection drops.
import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../../services/auth/auth.service';

export const fieldGuard: CanActivateFn = async (_route, state) => {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return false;
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!navigator.onLine) {
    return auth.authorizeOfflineFieldAccess() || router.parseUrl('/forbidden');
  }
  const user = await auth.ready();
  if (user) {
    return (
      user.effectivePermissions.includes('make_field_changes') ||
      router.parseUrl('/forbidden')
    );
  }
  if (auth.fieldConnectionUnavailable()) {
    return auth.authorizeOfflineFieldAccess() || router.parseUrl('/forbidden');
  }
  await auth.login(state.url);
  return false;
};
