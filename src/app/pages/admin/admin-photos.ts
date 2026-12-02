import {
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { FormField, form, maxLength, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import { z } from 'zod';
import type { AdminPhoto } from '../../../shared/admin-photo';
import { AuthService } from '../../services/auth/auth.service';
import { fetchResult } from '../../services/fetchResult/fetchResult';

export type PhotoDraft = { photo: AdminPhoto; changed: boolean };

export function photoPayload(items: PhotoDraft[]) {
  return {
    photoFileKeys: items.map(item => item.photo.fileKey),
    photoChanges: items.filter(item => item.changed).map(item => item.photo),
  };
}

const mimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
const fileKeySchema = z.uuid();

function photoUrl(key: string): string {
  return '/api/files/' + encodeURIComponent(key);
}

function optionalText(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  return text;
}

@Component({
  selector: 'app-admin-photo-dialog',
  imports: [
    FormField,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './admin-photo.dialog.html',
})
class AdminPhotoDialog {
  private readonly auth = inject(AuthService);
  private readonly ref =
    inject<MatDialogRef<AdminPhotoDialog, AdminPhoto>>(MatDialogRef);
  protected readonly original = inject<AdminPhoto | null>(MAT_DIALOG_DATA);
  protected readonly file = signal<File | null>(null);
  private readonly replacementUrl = signal('');
  protected readonly preview = computed(() => {
    const replacement = this.replacementUrl();
    if (replacement) return replacement;
    const original = this.original;
    return original ? photoUrl(original.fileKey) : '';
  });
  private readonly draft = signal({
    altText: this.original?.altText ?? '',
    consentGiven: this.original?.consentGiven ?? false,
    consentDate:
      this.original?.consentGivenDate?.toISOString().slice(0, 10) ?? '',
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
  protected readonly error = signal('');
  protected readonly uploading = signal(false);
  protected readonly accept = mimeTypes.join(',');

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
    if (
      !mimeTypes.includes(file.type) ||
      file.size > 5_000_000 ||
      file.size === 0
    ) {
      this.error.set('Choose a JPG, PNG, or WebP image up to 5 MB.');
      return;
    }
    this.error.set('');
    this.draft.update(draft => ({
      ...draft,
      consentGiven: false,
      consentDate: '',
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
        const token = await this.auth.accessToken();
        if (!token) {
          this.error.set('Sign in again to upload a photo.');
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
          this.error.set('Could not upload the photo.');
          return;
        }
        const key = fileKeySchema.safeParse(
          (await result.value.text()).trim().replace(/^"|"$/g, '')
        );
        if (!key.success) {
          this.error.set('The upload did not return a valid photo key.');
          return;
        }
        fileKey = key.data;
      } catch {
        this.error.set('Could not upload the photo.');
        return;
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
          ? new Date(consentDate + 'T00:00:00Z')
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
        @let maximum = maxPhotos();
        @if (maximum === undefined || photos().length < maximum) {
          <button mat-stroked-button type="button" (click)="edit()">
            New photo
          </button>
        }
      </div>
      @if (photos().length) {
        <ul class="admin-photo-list">
          @for (item of photos(); track item.photo.fileKey) {
            <li>
              <img
                [src]="photoUrl(item.photo.fileKey)"
                [alt]="item.photo.altText"
                loading="lazy" />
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
  readonly photos = model.required<PhotoDraft[]>();
  readonly maxPhotos = input<number | undefined>();
  protected readonly photoUrl = photoUrl;

  protected async edit(photo?: AdminPhoto): Promise<void> {
    const maximum = this.maxPhotos();
    if (!photo && maximum !== undefined && this.photos().length >= maximum) {
      return;
    }
    const updated = await firstValueFrom(
      this.dialog
        .open<AdminPhotoDialog, AdminPhoto | null, AdminPhoto>(
          AdminPhotoDialog,
          {
            data: photo ?? null,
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
