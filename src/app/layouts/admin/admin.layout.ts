// The admin layout builds the staff navigation from the permissions a user has.
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { map } from 'rxjs';

@Component({
  selector: 'app-admin-layout',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatSidenavModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './admin.layout.html',
  styleUrl: './admin.layout.scss',
})
export class AdminLayout {
  protected readonly isMobile = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 52rem)')
      .pipe(map(state => state.matches)),
    { initialValue: false }
  );
  protected readonly mobileNavOpen = signal(false);

  protected readonly sections = [
    { label: 'Inquiries', path: 'inquiries', icon: 'mail' },
    { label: 'Field reports', path: 'field-reports', icon: 'assignment' },
    { label: 'Projects', path: 'projects', icon: 'map' },
    { label: 'Users', path: 'users', icon: 'people' },
    { label: 'Generate Newsletter', path: 'newsletter', icon: 'campaign' },
    { label: 'Audit log', path: 'audit-log', icon: 'history' },
  ];

  protected closeNav(): void {
    if (this.isMobile()) this.mobileNavOpen.set(false);
  }
}
