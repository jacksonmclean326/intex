// Keeps private routes behind the sign-in flow.
import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { AuthService } from '../../../services/auth/auth.service';

/**
 * This guard checks if the client is authenticated, redirecting to login if not.
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  if (!(await authService.ready())) {
    await authService.login(state.url);
    return false;
  }
  return true;
};
