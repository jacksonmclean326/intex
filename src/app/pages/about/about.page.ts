// About page content, editing, and photo updates live here.
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { ScrollRevealDirective } from '../../directives/scroll-reveal.directive';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { AuthService } from '../../services/auth/auth.service';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { uploadImage } from '../../services/file/image-upload';
import {
  ABOUT_PAGE_CONTENT_ORDER,
  AboutPageContent,
  DEFAULT_ABOUT_PAGE_CONTENT,
  parseAboutPageContent,
} from '../../../shared/about-page';

type PhotoTarget = number | 'team';

@Component({
  selector: 'app-about',
  imports: [FormField, MatButtonModule, ScrollRevealDirective],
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
  protected readonly uploading = signal<
    { target: PhotoTarget; fileName: string } | undefined
  >(undefined);
  protected readonly error = signal<string | undefined>(undefined);
  private readonly uploadError = signal<
    { target: PhotoTarget; message: string } | undefined
  >(undefined);
  private readonly photoFileNames = signal(new Map<string, string>());

  protected startEditing(): void {
    this.draft.set(this.content() ?? DEFAULT_ABOUT_PAGE_CONTENT);
    this.error.set(undefined);
    this.uploadError.set(undefined);
    this.editing.set(true);
    this.preview.set(false);
  }

  protected cancelEditing(): void {
    this.editing.set(false);
    this.preview.set(false);
    this.error.set(undefined);
    this.uploadError.set(undefined);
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

  protected addFounder(): void {
    if (this.uploading() !== undefined) return;
    this.draft.update(content =>
      content.founders.length >= 20
        ? content
        : {
            ...content,
            founders: [
              ...content.founders,
              { name: 'New founder', bio: '', imageKey: '' },
            ],
          }
    );
  }

  protected removeFounder(founderIndex: number): void {
    if (this.uploading() !== undefined) return;
    this.uploadError.set(undefined);
    this.draft.update(content => ({
      ...content,
      founders: content.founders.filter((_, index) => index !== founderIndex),
    }));
  }

  protected clearImage(target: PhotoTarget): void {
    if (this.uploading() !== undefined) return;
    this.uploadError.set(undefined);
    this.draft.update(content =>
      target === 'team'
        ? { ...content, teamImageKey: '' }
        : {
            ...content,
            founders: content.founders.map((founder, index) =>
              index === target ? { ...founder, imageKey: '' } : founder
            ),
          }
    );
  }

  protected async uploadImage(
    target: PhotoTarget,
    event: Event
  ): Promise<void> {
    if (this.uploading() || !(event.target instanceof HTMLInputElement)) return;
    const input = event.target;
    const file = input.files?.item(0);
    input.value = '';
    if (!file) return;
    this.uploadError.set(undefined);

    this.uploading.set({ target, fileName: file.name });
    try {
      const result = await uploadImage(this.auth, file);
      if (!result.ok) {
        this.uploadError.set({ target, message: result.error });
        return;
      }

      const key = result.value;
      this.photoFileNames.update(names => new Map(names).set(key, file.name));
      this.draft.update(content =>
        target === 'team'
          ? { ...content, teamImageKey: key }
          : {
              ...content,
              founders: content.founders.map((founder, index) =>
                index === target ? { ...founder, imageKey: key } : founder
              ),
            }
      );
    } finally {
      this.uploading.set(undefined);
    }
  }

  protected photoUploadMessage(target: PhotoTarget): string | undefined {
    const error = this.uploadError();
    return error?.target === target ? error.message : undefined;
  }

  protected photoFileLabel(target: PhotoTarget, imageKey: string): string {
    const upload = this.uploading();
    if (upload?.target === target) return `Uploading ${upload.fileName}…`;
    if (imageKey) return this.photoFileNames().get(imageKey) ?? 'Current photo';
    return target === 'team' ? 'Default background photo' : 'No photo selected';
  }

  protected founderParagraphs(biography: string): string[] {
    return biography
      .trim()
      .split(/\r?\n(?:[ \t]*\r?\n)+/)
      .filter(Boolean);
  }

  protected imageUrl(key: string): string {
    return `/api/files/${encodeURIComponent(key)}`;
  }

  protected backgroundPhotoUrl(key: string): string {
    return key ? this.imageUrl(key) : '/system/SolomonProject.png';
  }

  protected contentForDisplay() {
    return this.preview() ? this.draft() : this.content();
  }
}
