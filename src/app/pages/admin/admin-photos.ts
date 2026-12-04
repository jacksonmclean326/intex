// Shared photo selection helpers for the admin page editors.
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { FormField, form, maxLength, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import type { AdminPhoto } from '../../../shared/admin-photo';
import { AuthService } from '../../services/auth/auth.service';
import { fetchResult } from '../../services/fetchResult/fetchResult';
import {
  imageSelectionError,
  imageUploadAccept,
  uploadImage,
} from '../../services/file/image-upload';

export type PhotoDraft = { photo: AdminPhoto; changed: boolean };
export type AdminPhotoDialogData = {
  photo: AdminPhoto | null;
  kind: 'photo' | 'thumbnail';
  // A private copy of the original, for photos the public URL cannot serve.
  previewUrl?: string;
};

export function photoPayload(items: PhotoDraft[]) {
  return {
    photoFileKeys: items.map(item => item.photo.fileKey),
    photoChanges: items.filter(item => item.changed).map(item => item.photo),
  };
}

export function photoUrl(key: string): string {
  return '/api/files/' + encodeURIComponent(key);
}

// New uploads have no saved version yet and are not attached to a report.
function isAttached(photo: AdminPhoto): boolean {
  return photo.updatedAt !== null;
}

function optionalText(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  return text;
}

function consentCalendarDate(date?: Date | null): Date | null {
  if (!date) return null;
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

@Component({
  selector: 'app-admin-photo-dialog',
  imports: [
    FormField,
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './admin-photo.dialog.html',
})
export class AdminPhotoDialog {
  private readonly auth = inject(AuthService);
  private readonly ref =
    inject<MatDialogRef<AdminPhotoDialog, AdminPhoto>>(MatDialogRef);
  protected readonly data = inject<AdminPhotoDialogData>(MAT_DIALOG_DATA);
  protected readonly original = this.data.photo;
  protected readonly file = signal<File | null>(null);
  private readonly replacementUrl = signal('');
  protected readonly preview = computed(() => {
    const replacement = this.replacementUrl();
    if (replacement) return replacement;
    const original = this.original;
    if (!original) return '';
    return this.data.previewUrl ?? photoUrl(original.fileKey);
  });
  private readonly draft = signal({
    altText: this.original?.altText ?? '',
    consentGiven: this.original?.consentGiven ?? false,
    consentDate: consentCalendarDate(this.original?.consentGivenDate),
    firstName: this.original?.firstName ?? '',
    lastName: this.original?.lastName ?? '',
    guardianFirstName: this.original?.guardianFirstName ?? '',
    guardianLastName: this.original?.guardianLastName ?? '',
  });
  protected readonly fields = form(this.draft, path => {
    required(path.altText);
    maxLength(path.altText, 500);
    maxLength(path.firstName, 100);
    maxLength(path.lastName, 100);
    maxLength(path.guardianFirstName, 100);
    maxLength(path.guardianLastName, 100);
  });
  protected readonly canUsePhoto = computed(
    () => this.data.kind !== 'thumbnail' || this.fields.consentGiven().value()
  );
  protected readonly error = signal('');
  protected readonly uploading = signal(false);
  protected readonly accept = imageUploadAccept;

  constructor() {
    effect(onCleanup => {
      const file = this.file();
      if (!file) {
        this.replacementUrl.set('');
        return;
      }
      const url = URL.createObjectURL(file);
      this.replacementUrl.set(url);
      onCleanup(() => {
        URL.revokeObjectURL(url);
      });
    });
  }

  protected selectFile(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const file = event.target.files?.item(0);
    event.target.value = '';
    if (!file) return;
    const error = imageSelectionError(file);
    if (error) {
      this.error.set(error);
      return;
    }
    this.error.set('');
    this.draft.update(draft => ({
      ...draft,
      consentGiven: false,
      consentDate: null,
    }));
    this.file.set(file);
  }

  protected async save(): Promise<void> {
    const file = this.file();
    const {
      altText,
      consentDate,
      consentGiven,
      firstName,
      lastName,
      guardianFirstName,
      guardianLastName,
    } = this.draft();
    if (this.data.kind === 'thumbnail' && !consentGiven) {
      this.error.set('Confirm consent before using this public thumbnail.');
      return;
    }
    if (
      this.uploading() ||
      this.fields().invalid() ||
      !altText.trim() ||
      (!this.original && !file)
    )
      return;
    let fileKey = this.original?.fileKey;

    if (file) {
      this.error.set('');
      this.uploading.set(true);
      this.ref.disableClose = true;
      try {
        const result = await uploadImage(this.auth, file);
        if (!result.ok) {
          this.error.set(result.error);
          return;
        }
        fileKey = result.value;
      } finally {
        this.uploading.set(false);
        this.ref.disableClose = false;
      }
    }
    if (!fileKey) return;
    this.ref.close({
      fileKey,
      updatedAt: file ? null : (this.original?.updatedAt ?? null),
      altText: altText.trim(),
      consentGiven,
      consentGivenDate:
        consentGiven && consentDate
          ? new Date(
              Date.UTC(
                consentDate.getFullYear(),
                consentDate.getMonth(),
                consentDate.getDate()
              )
            )
          : null,
      firstName: optionalText(firstName),
      lastName: optionalText(lastName),
      guardianFirstName: optionalText(guardianFirstName),
      guardianLastName: optionalText(guardianLastName),
    });
  }
}

@Component({
  selector: 'app-admin-photos',
  imports: [MatButtonModule],
  template: `
    <section aria-label="Photos">
      <div class="admin-photo-heading">
        <h3>Photos</h3>
        <button mat-stroked-button type="button" (click)="edit()">
          New photo
        </button>
      </div>
      @if (photos().length) {
        <ul class="admin-photo-list">
          @for (item of photos(); track item.photo.fileKey) {
            <li>
              @if (imageUrl(item.photo); as src) {
                <img [src]="src" [alt]="item.photo.altText" loading="lazy" />
              } @else {
                <p role="status">Loading photo…</p>
              }
              <div>
                <strong>{{ item.photo.altText || 'Photo' }}</strong>
                <p>
                  {{
                    item.photo.consentGiven
                      ? 'Consent recorded'
                      : 'No consent recorded'
                  }}
                </p>
                <button mat-button type="button" (click)="edit(item.photo)">
                  Edit photo
                </button>
                <button
                  mat-button
                  type="button"
                  (click)="remove(item.photo.fileKey)">
                  Remove
                </button>
              </div>
            </li>
          }
        </ul>
      } @else {
        <p>No photos attached.</p>
      }
    </section>
  `,
})
export class AdminPhotos {
  private readonly dialog = inject(MatDialog);
  private readonly auth = inject(AuthService);
  readonly photos = model.required<PhotoDraft[]>();
  /**
   * Set for field reports: photos already attached to the report stay private
   * until approval, so they load with the reviewer's sign-in instead.
   */
  readonly entryId = input<string>();
  private readonly privateUrls = signal(new Map<string, string>());

  constructor() {
    effect(onCleanup => {
      const entryId = this.entryId();
      const keys = this.photos()
        .filter(item => isAttached(item.photo))
        .map(item => item.photo.fileKey);
      if (!entryId) return;
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      const loaded = untracked(this.privateUrls);
      void this.loadPrivate(
        entryId,
        keys.filter(key => !loaded.has(key)),
        () => cancelled
      );
    });
    inject(DestroyRef).onDestroy(() => {
      for (const url of this.privateUrls().values()) URL.revokeObjectURL(url);
    });
  }

  protected imageUrl(photo: AdminPhoto): string | undefined {
    if (!this.entryId() || !isAttached(photo)) return photoUrl(photo.fileKey);
    return this.privateUrls().get(photo.fileKey);
  }

  private async loadPrivate(
    entryId: string,
    keys: string[],
    cancelled: () => boolean
  ): Promise<void> {
    const token = await this.auth.accessToken();
    if (!token) return;
    for (const key of keys) {
      const result = await fetchResult(
        `/api/field-photos/${encodeURIComponent(entryId)}/${encodeURIComponent(key)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (cancelled() || !result.ok) continue;
      const url = URL.createObjectURL(await result.value.blob());
      this.privateUrls.update(urls => new Map(urls).set(key, url));
    }
  }

  protected async edit(photo?: AdminPhoto): Promise<void> {
    const updated = await firstValueFrom(
      this.dialog
        .open<AdminPhotoDialog, AdminPhotoDialogData, AdminPhoto>(
          AdminPhotoDialog,
          {
            data: {
              photo: photo ?? null,
              kind: 'photo',
              previewUrl: photo ? this.imageUrl(photo) : undefined,
            },
            width: '42rem',
          }
        )
        .afterClosed()
    );
    if (!updated) return;
    const item = { photo: updated, changed: true };
    this.photos.update(items =>
      photo
        ? items.map(previous =>
            previous.photo.fileKey === photo.fileKey ? item : previous
          )
        : [...items, item]
    );
  }

  protected remove(key: string): void {
    this.photos.update(items =>
      items.filter(item => item.photo.fileKey !== key)
    );
  }
}
