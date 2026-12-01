import { Component, inject, computed } from '@angular/core';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { AuthService } from '../../services/auth/auth.service';

@Component({
  selector: 'app-about',
  imports: [],
  templateUrl: './about.page.html',
  styleUrl: './about.page.scss',
})
export class AboutPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly auth = inject(AuthService);

  protected readonly pageResource = trpcResource(
    this.trpc.public.getPageInfo.mutate,
    () => ({ route: 'about' }),
    { autoRefresh: true }
  );

  protected readonly canEdit = computed(() =>
    this.auth.effectivePermissions().has('edit_pages')
  );
}
