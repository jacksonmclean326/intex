// The field report dialog groups the report details before submission.
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { AuthService } from '../../services/auth/auth.service';
import { fetchResult } from '../../services/fetchResult/fetchResult';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { fieldEntryLabels } from './field-draft';

@Component({
  selector: 'app-field-report-dialog',
  imports: [
    DatePipe,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
  ],
  templateUrl: './field-report.dialog.html',
  styles: `
    dl {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.5rem 1rem;
    }
    dt {
      font-weight: 700;
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    h3 {
      margin-block: 1.5rem 0.5rem;
      font-weight: 700;
    }
    p {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    img {
      display: block;
      max-inline-size: 100%;
      block-size: auto;
      margin-block: 0.5rem;
    }
  `,
})
export class FieldReportDialog {
  private readonly data = inject<{ id: string }>(MAT_DIALOG_DATA);
  private readonly auth = inject(AuthService);
  private readonly owner = this.auth.userId();
  private readonly dialog = inject(MatDialogRef<FieldReportDialog>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly images = new Map<string, string>();
  private destroyed = false;
  protected readonly labels = fieldEntryLabels;
  protected readonly detail = trpcResource(
    inject(TRPC_CLIENT).field.getReport.query,
    () => this.data.id,
    { autoRefresh: true }
  );
  protected readonly previews = signal(new Map<string, string>());
  protected readonly loadingPhotos = signal(new Set<string>());
  protected readonly photoMessage = signal('');

  constructor() {
    effect(() => {
      if (this.auth.userId() !== this.owner) this.dialog.close();
    });
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      for (const url of this.images.values()) URL.revokeObjectURL(url);
    });
  }

  protected async viewPhoto(key: string): Promise<void> {
    if (this.loadingPhotos().has(key)) return;
    this.loadingPhotos.update(keys => new Set([...keys, key]));
    this.photoMessage.set('');
    try {
      const token = await this.auth.accessToken();
      if (!token || this.auth.userId() !== this.owner) return;
      const result = await fetchResult(
        `/api/field-photos/${this.data.id}/${key}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!result.ok) {
        this.photoMessage.set(
          'The photo could not be loaded. Try again when connected.'
        );
        return;
      }
      const image = await result.value.blob();
      if (this.destroyed || this.auth.userId() !== this.owner) return;
      const url = URL.createObjectURL(image);
      this.images.set(key, url);
      this.previews.set(new Map(this.images));
    } catch {
      this.photoMessage.set(
        'The photo could not be loaded. Try again when connected.'
      );
    } finally {
      this.loadingPhotos.update(keys => {
        const remaining = new Set(keys);
        remaining.delete(key);
        return remaining;
      });
    }
  }
}
