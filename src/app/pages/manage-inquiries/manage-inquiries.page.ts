import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import {
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import type { inferRouterOutputs } from '@trpc/server';
import { firstValueFrom } from 'rxjs';
import { inquiryTypeEnum, statusEnum } from '../../../db/schema/enum';
import type { AppRouter } from '../../../server';
import { ConfirmationDialog } from '../../components/system/confirmation/confirmation.dialog';
import { EnumPipe } from '../../pipes/enum.pipe';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { matchesSearch } from '../admin/admin-search';

type InquiryRecord =
  inferRouterOutputs<AppRouter>['admin']['inquiries']['list'][number];
type InquiryDraft = { status: InquiryRecord['status']; note: string };

@Component({
  selector: 'app-manage-inquiries',
  imports: [
    DatePipe,
    EnumPipe,
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './manage-inquiries.page.html',
  styleUrl: './manage-inquiries.page.scss',
})
export class ManageInquiriesPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly dialog = inject(MatDialog);
  private readonly confirmation = inject(ConfirmationDialog);
  private readonly details =
    viewChild.required<TemplateRef<unknown>>('details');
  private detailsRef?: MatDialogRef<unknown>;
  protected readonly resource = trpcResource(
    this.trpc.admin.inquiries.list.query,
    () => ({}),
    { autoRefresh: true, defaultValue: [] }
  );
  protected readonly types = inquiryTypeEnum.enumValues;
  protected readonly statuses = statusEnum.enumValues;
  protected readonly columns = [
    'createdAt',
    'name',
    'email',
    'type',
    'status',
    'actions',
  ];
  protected readonly filters = signal({
    search: '',
    email: '',
    type: '',
    status: '',
  });
  protected readonly filterForm = form(this.filters);
  protected readonly rows = computed(() => {
    const { search, email, type, status } = this.filters();
    return (this.resource.value() ?? []).filter(
      row =>
        (!type || row.type === type) &&
        (!status || row.status === status) &&
        matchesSearch(email, row.email) &&
        matchesSearch(
          search,
          row.name,
          row.email,
          row.organization,
          row.message
        )
    );
  });
  protected readonly selected = signal<InquiryRecord | undefined>(undefined);
  private readonly draft = signal<InquiryDraft>({
    status: 'pending',
    note: '',
  });
  protected readonly detailsForm = form(this.draft);
  private readonly changes = computed(() => {
    const row = this.selected();
    if (!row) return undefined;
    const { status, note } = this.draft();
    return {
      id: row.id,
      status: status === row.status ? undefined : status,
      note: note === (row.note ?? '') ? undefined : note,
    };
  });
  protected readonly hasChanges = computed(() => {
    const changes = this.changes();
    return (
      changes !== undefined &&
      (changes.status !== undefined || changes.note !== undefined)
    );
  });
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly saveError = signal('');

  protected open(row: InquiryRecord): void {
    this.selected.set(row);
    this.draft.set({ status: row.status, note: row.note ?? '' });
    this.saveError.set('');
    this.detailsRef = this.dialog.open(this.details(), { width: '40rem' });
  }

  protected emailLink(email: string): string {
    return 'mailto:' + encodeURIComponent(email).replaceAll('%40', '@');
  }

  protected async save(): Promise<void> {
    const changes = this.changes();
    if (!changes || !this.hasChanges() || this.saving()) return;
    this.saving.set(true);
    if (this.detailsRef) this.detailsRef.disableClose = true;
    this.saveError.set('');
    const result = await trpcResult(
      this.trpc.admin.inquiries.update.mutate,
      changes
    );
    this.saving.set(false);
    if (this.detailsRef) this.detailsRef.disableClose = false;
    if (!result.ok) {
      this.saveError.set('Could not save the inquiry changes.');
      return;
    }
    this.detailsRef?.close();
    await this.resource.refresh();
  }

  protected async remove(row: InquiryRecord): Promise<void> {
    const confirmed = await firstValueFrom(
      this.confirmation
        .open({
          title: 'Delete inquiry?',
          description: 'Permanently delete the inquiry from ' + row.name + '?',
        })
        .afterClosed()
    );
    if (confirmed !== true) return;
    this.error.set('');
    const result = await trpcResult(this.trpc.admin.inquiries.delete.mutate, {
      id: row.id,
    });
    if (!result.ok) {
      this.error.set('Could not delete the inquiry.');
      return;
    }
    await this.resource.refresh();
  }
}
