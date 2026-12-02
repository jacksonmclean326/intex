import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';

import {
  DEFAULT_HOME_PAGE_CONTENT,
  HOME_PAGE_CONTENT_ORDER,
  HOME_PAGE_ROUTE,
  homePageContentSchema,
  parseHomePageContent,
} from '../../../shared/home-page';
import { AuthService } from '../../services/auth/auth.service';
import { fetchResult } from '../../services/fetchResult/fetchResult';
import { trpcResult } from '../../services/trpcResult/trpcResult';

@Component({
  selector: 'app-home',
  imports: [DecimalPipe, FormField, MatButton, RouterLink],
  templateUrl: './home-reference.page.html',
  styleUrl: './home-reference.page.scss',
})
export class HomePage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly auth = inject(AuthService);
  protected readonly homeContent = trpcResource(
    this.trpc.public.getPageInfo.mutate,
    () => ({ route: HOME_PAGE_ROUTE }),
    { autoRefresh: true }
  );
  private readonly impact = trpcResource(
    this.trpc.public.getHomeImpact.query,
    () => ({}),
    { autoRefresh: true }
  );

  protected readonly impactStats = computed(() => {
    const totals = this.impact.value();
    return [
      { value: totals?.projects, label: 'Projects', icon: 'projects' },
      { value: totals?.jobs, label: 'Jobs Created', icon: 'jobs' },
      { value: totals?.donors, label: 'Donors', icon: 'donations' },
    ];
  });

  protected readonly canEdit = computed(() => this.auth.roles().has('admin'));
  protected readonly editing = signal(false);
  protected readonly preview = signal(false);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly error = signal('');
  protected readonly draft = signal(DEFAULT_HOME_PAGE_CONTENT);
  protected readonly homeForm = form(this.draft);
  protected readonly content = computed(() => {
    if (this.editing() && this.preview() && this.canEdit()) return this.draft();
    const row = this.homeContent
      .value()
      ?.find(row => row.order === HOME_PAGE_CONTENT_ORDER);
    return (row && parseHomePageContent(row.text)) ?? DEFAULT_HOME_PAGE_CONTENT;
  });
  protected readonly photoUrl = computed(() => {
    const key = this.content().photoKey;
    return key
      ? '/api/files/' + encodeURIComponent(key)
      : '/system/SolomonProject.png';
  });

  protected startEditing() {
    this.draft.set(this.content());
    this.error.set('');
    this.preview.set(false);
    this.editing.set(true);
  }

  protected cancelEditing() {
    this.editing.set(false);
    this.preview.set(false);
    this.error.set('');
  }

  protected async save() {
    if (!this.canEdit() || this.saving() || this.uploading()) return;
    const validated = homePageContentSchema.safeParse(this.draft());
    if (!validated.success) {
      this.error.set('Check the required fields and their length limits.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const result = await trpcResult(this.trpc.admin.saveHomePage.mutate, {
      content: validated.data,
    });
    if (result.ok) {
      await this.homeContent.refresh();
      this.cancelEditing();
    } else {
      this.error.set('Could not save homepage changes. Please try again.');
    }
    this.saving.set(false);
  }

  protected async uploadPhoto(event: Event) {
    if (
      !this.canEdit() ||
      this.saving() ||
      this.uploading() ||
      !(event.target instanceof HTMLInputElement)
    )
      return;
    const file = event.target.files?.item(0);
    event.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5_000_000
    ) {
      this.error.set('Choose a JPG, PNG, or WebP image up to 5 MB.');
      return;
    }

    this.uploading.set(true);
    this.error.set('');
    try {
      const token = await this.auth.accessToken();
      if (!token) {
        this.error.set('Sign in again to upload an image.');
        return;
      }

      const body = new FormData();
      body.append('file', file);
      const result = await fetchResult('/api/files', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      if (!result.ok) throw new Error('Homepage photo upload failed');
      const photoKey = (await result.value.text()).trim().replace(/^"|"$/g, '');
      this.draft.update(content => ({ ...content, photoKey }));
    } catch {
      this.error.set('Could not upload the image. Please try again.');
    } finally {
      this.uploading.set(false);
    }
  }
}
