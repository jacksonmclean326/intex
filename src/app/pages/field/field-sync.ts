// Queued field reports are uploaded here when the device is back online.
import { inject, Injectable, signal } from '@angular/core';
import { AuthService } from '../../services/auth/auth.service';
import { fetchResult } from '../../services/fetchResult/fetchResult';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { FieldDraftStore } from './field-draft-store';

@Injectable({ providedIn: 'root' })
export class FieldSync {
  private readonly store = inject(FieldDraftStore);
  private readonly auth = inject(AuthService);
  private readonly trpc = inject(TRPC_CLIENT);
  readonly running = signal(false);
  readonly message = signal('');

  async flush(): Promise<void> {
    if (this.running() || !navigator.onLine) return;
    const userId = this.auth.userId();
    if (!userId) return;
    this.running.set(true);
    this.message.set('');
    try {
      const { drafts } = await this.store.listDrafts(userId);
      const errors: string[] = [];
      for (const draft of drafts.filter(
        item => item.submissionState === 'queued'
      )) {
        if (this.auth.userId() !== userId) break;
        try {
          const report = draft.report;
          if (!report)
            throw new Error(
              'This queued report needs to be reopened before submission.'
            );
          // Check for a previous successful attempt whose response was lost.
          const status = await trpcResult(
            this.trpc.field.reportReceipt.query,
            draft.id
          );
          if (!status.ok)
            throw new Error('Connect and sign in to upload queued reports.');
          if (!status.value) {
            for (const photo of report.photos) {
              const image = draft.photos.find(item => item.id === photo.id);
              const token = await this.auth.accessToken();
              if (!image || !token || this.auth.userId() !== userId)
                throw new Error(
                  'Sign in again to finish uploading this report.'
                );
              const upload = await fetchResult(
                `/api/field-photos/${report.id}/${photo.id}/${photo.digest}`,
                {
                  method: 'PUT',
                  headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'image/jpeg',
                  },
                  body: image.image,
                }
              );
              if (
                !upload.ok &&
                !(upload.error.kind === 'http' && upload.error.code === 409)
              )
                throw new Error(
                  'Photo upload interrupted. The report remains queued for retry.'
                );
            }
            if (this.auth.userId() !== userId)
              throw new Error(
                'Sign in as the staff member who recorded these reports.'
              );
            const submitted = await trpcResult(
              this.trpc.field.submitReport.mutate,
              { ...report, recordedBy: userId }
            );
            if (!submitted.ok) {
              const code = submitted.error.data.code;
              if (code === 'BAD_REQUEST' || code === 'CONFLICT')
                await this.store.returnToDraft(draft);
              throw new Error(
                code === 'INTERNAL_SERVER_ERROR'
                  ? 'The server could not save this report yet. It remains on this device and will retry automatically.'
                  : submitted.error.message
              );
            }
          }
          await this.store.markSubmitted(draft);
        } catch (error) {
          errors.push(
            error instanceof Error
              ? error.message
              : 'A report could not be uploaded.'
          );
        }
      }
      this.message.set([...new Set(errors)].join(' '));
    } catch (error) {
      this.message.set(
        error instanceof Error
          ? error.message
          : 'Upload interrupted. Your reports remain on this device.'
      );
    } finally {
      this.running.set(false);
    }
  }
}
