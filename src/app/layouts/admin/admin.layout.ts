import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { AuthService } from '../../services/auth/auth.service';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../utils/trpc.client';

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
  private readonly auth = inject(AuthService);
  private readonly trpc = inject(TRPC_CLIENT);
  protected readonly canSeedSite = computed(() => {
    const permissions = this.auth.effectivePermissions();
    return (
      permissions.has('edit_pages') && permissions.has('approve_field_changes')
    );
  });
  protected readonly seeding = signal(false);
  protected readonly seeded = signal(false);
  protected readonly setupError = signal('');

  protected readonly sections = [
    { label: 'Inquiries', path: 'inquiries', icon: 'mail' },
    { label: 'Field reports', path: 'field-reports', icon: 'assignment' },
    { label: 'Projects', path: 'projects', icon: 'map' },
    { label: 'Users', path: 'users', icon: 'people' },
  ];

  protected async seedSite(): Promise<void> {
    if (this.seeding()) return;
    this.seeding.set(true);
    this.setupError.set('');
    try {
      const result = await trpcResult(this.trpc.admin.seedSite.mutate, {});
      if (!result.ok) {
        this.setupError.set('Could not seed site data. Try again.');
        return;
      }
      this.seeded.set(true);
    } finally {
      this.seeding.set(false);
    }
  }
}
