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

type PhotoTarget = number | 'team';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_UPLOAD_LIMIT = 5_000_000;
const PHOTO_SOURCE_LIMIT = 20_000_000;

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
    if (!PHOTO_TYPES.includes(file.type)) {
      this.uploadError.set({
        target,
        message: 'Choose a JPG, PNG, or WebP photo.',
      });
      return;
    }
    if (file.size > PHOTO_SOURCE_LIMIT) {
      this.uploadError.set({ target, message: 'Choose a photo up to 20 MB.' });
      return;
    }

    this.uploading.set({ target, fileName: file.name });
    try {
      const token = await this.auth.accessToken();
      if (!token) {
        this.uploadError.set({
          target,
          message: 'Sign in again to upload a photo.',
        });
        return;
      }

      const photo = await this.preparePhoto(file);
      if (!photo || photo.size > PHOTO_UPLOAD_LIMIT) {
        this.uploadError.set({
          target,
          message: 'This photo could not be resized. Try a smaller photo.',
        });
        return;
      }
      const body = new FormData();
      body.append('file', photo, file.name);
      const result = await fetchResult('/api/files', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      if (!result.ok) {
        const code =
          result.error.kind === 'http' ? result.error.code : undefined;
        const message =
          code === 401 || code === 403
            ? 'Your session could not be verified. Sign in again to upload a photo.'
            : code === 413
              ? 'The server could not accept a photo this large. Try a smaller photo.'
              : 'Could not upload the photo. Please try again.';
        this.uploadError.set({ target, message });
        return;
      }

      const key = (await result.value.text()).trim().replace(/^"|"$/g, '');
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
    } catch {
      this.uploadError.set({
        target,
        message: 'Could not upload the photo. Please try again.',
      });
    } finally {
      this.uploading.set(undefined);
    }
  }

  private async preparePhoto(file: File): Promise<Blob | null> {
    if (file.size <= PHOTO_UPLOAD_LIMIT) return file;
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob | null>(resolve => {
        canvas.toBlob(resolve, 'image/webp', 0.85);
      });
    } finally {
      bitmap.close();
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
