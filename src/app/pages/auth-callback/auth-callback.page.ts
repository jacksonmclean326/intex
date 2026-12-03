import { isPlatformBrowser } from '@angular/common';
import { Component, inject, PLATFORM_ID, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth/auth.service';

@Component({
  selector: 'app-auth-callback',
  template: `
    <main>
      @if (failed()) {
        <p role="alert">
          Sign-in could not be completed. Please return to the site and try
          again.
        </p>
      } @else {
        <p aria-live="polite">Completing sign-in...</p>
      }
    </main>
  `,
})
export class AuthCallbackPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly failed = signal(false);

  constructor() {
    if (this.isBrowser) void this.finish();
  }

  private async finish(): Promise<void> {
    try {
      const user = await this.auth.ready();
      if (!user) {
        this.failed.set(true);
        return;
      }

      const destination = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (!(await this.router.navigateByUrl(destination))) {
        this.failed.set(true);
      }
    } catch {
      this.failed.set(true);
    }
  }
}
