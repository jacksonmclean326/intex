// The callback page finishes sign-in and returns people to where they started.
import { isPlatformBrowser } from '@angular/common';
import { Component, inject, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth/auth.service';

@Component({
  selector: 'app-auth-callback',
  template: '<main><p aria-live="polite">Completing sign-in...</p></main>',
})
export class AuthCallbackPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  constructor() {
    if (this.isBrowser) void this.finish();
  }

  private async finish(): Promise<void> {
    try {
      const user = await this.auth.ready();
      if (!user) {
        await this.router.navigateByUrl('/auth-error');
        return;
      }

      const destination = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (!(await this.router.navigateByUrl(destination))) {
        await this.router.navigateByUrl('/auth-error');
      }
    } catch {
      await this.router.navigateByUrl('/auth-error');
    }
  }
}
