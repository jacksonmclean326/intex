import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { AuthService } from '../../services/auth/auth.service';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { fetchResult } from '../../services/fetchResult/fetchResult';
import {
  ABOUT_PAGE_CONTENT_ORDER,
  AboutPageContent,
  DEFAULT_ABOUT_PAGE_CONTENT,
  parseAboutPageContent,
} from '../../../shared/about-page';

@Component({
  selector: 'app-about',
  imports: [FormField, MatButtonModule],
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

  protected readonly content = computed(() => {
    const row = this.pageResource
      .value()
      ?.find(page => page.order === ABOUT_PAGE_CONTENT_ORDER);
    return row ? parseAboutPageContent(row.text) : undefined;
  });
  protected readonly editing = signal(false);
  protected readonly preview = signal(false);
  protected readonly draft = signal<AboutPageContent>(
    DEFAULT_ABOUT_PAGE_CONTENT
  );
  protected readonly aboutForm = form(this.draft);
  protected readonly saving = signal(false);
  protected readonly uploading = signal<number | undefined>(undefined);
  protected readonly error = signal<string | undefined>(undefined);

  protected startEditing(): void {
    this.draft.set(this.content() ?? DEFAULT_ABOUT_PAGE_CONTENT);
    this.error.set(undefined);
    this.editing.set(true);
    this.preview.set(false);
  }

  protected cancelEditing(): void {
    this.editing.set(false);
    this.preview.set(false);
    this.error.set(undefined);
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(undefined);
    const result = await trpcResult(this.trpc.admin.saveAboutPage.mutate, {
      content: this.draft(),
    });
    if (!result.ok) {
      this.error.set('Could not save changes. Please try again.');
      this.saving.set(false);
      return;
    }
    await this.pageResource.refresh();
    this.saving.set(false);
    this.editing.set(false);
    this.preview.set(false);
  }

  protected async uploadImage(founderIndex: number, event: Event) {
    if (!(event.target instanceof HTMLInputElement)) return;
    const input = event.target;
    const file = input.files?.item(0);
    input.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5_000_000
    ) {
      this.error.set('Choose a JPG, PNG, or WebP image up to 5 MB.');
      return;
    }

    this.uploading.set(founderIndex);
    this.error.set(undefined);
    const token = await this.auth.accessToken();
    if (!token) {
      this.error.set('Sign in again to upload a photo.');
      this.uploading.set(undefined);
      return;
    }
    const body = new FormData();
    body.append('file', file);
    const result = await fetchResult('/api/files', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    if (!result.ok) {
      this.error.set('Could not upload the photo. Please try again.');
      this.uploading.set(undefined);
      return;
    }

    const key = (await result.value.text()).trim().replace(/^"|"$/g, '');
    this.draft.update(content => ({
      ...content,
      founders: content.founders.map((founder, index) =>
        index === founderIndex ? { ...founder, imageKey: key } : founder
      ),
    }));
    this.uploading.set(undefined);
  }

  protected imageUrl(key: string): string {
    return `/api/files/${encodeURIComponent(key)}`;
  }

  protected contentForDisplay() {
    return this.preview() ? this.draft() : this.content();
  }
}
