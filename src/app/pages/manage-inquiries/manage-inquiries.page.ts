import { Component, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import {
  givingRangeEnum,
  inquiryTypeEnum,
  pillarEnum,
  statusEnum,
  supportTypeEnum,
} from '../../../db/schema/enum';
import type { inquiryTable } from '../../../db/schema/core';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { ConfirmationDialog } from '../../components/system/confirmation/confirmation.dialog';

type InquiryRecord = typeof inquiryTable.$inferSelect;

type InquiryDraft = {
  type: (typeof inquiryTypeEnum.enumValues)[number];
  name: string;
  email: string;
  phone: string;
  organization: string;
  role: string;
  country: string;
  state: string;
  pillar: (typeof pillarEnum.enumValues)[number][];
  typeOfSupport: (typeof supportTypeEnum.enumValues)[number][];
  givingRange: (typeof givingRangeEnum.enumValues)[number] | '';
  university: string;
  program: string;
  message: string;
  newsletterOptIn: boolean;
  consentToContact: boolean;
  status: (typeof statusEnum.enumValues)[number];
  note: string;
  isSpam: boolean;
  sourcePage: string;
};

const emptyDraft = (): InquiryDraft => ({
  type: 'other',
  name: '',
  email: '',
  phone: '',
  organization: '',
  role: '',
  country: '',
  state: '',
  pillar: [],
  typeOfSupport: [],
  givingRange: '',
  university: '',
  program: '',
  message: '',
  newsletterOptIn: false,
  consentToContact: false,
  status: 'pending',
  note: '',
  isSpam: false,
  sourcePage: '/admin/inquiries',
});

@Component({
  selector: 'app-manage-inquiries',
  imports: [
    DatePipe,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './manage-inquiries.page.html',
  styleUrl: './manage-inquiries.page.scss',
})
export class ManageInquiriesPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly confirmation = inject(ConfirmationDialog);
  protected readonly search = signal('');
  protected readonly resource = trpcResource(
    this.trpc.admin.inquiries.list.query,
    () => ({ search: this.search() }),
    { autoRefresh: true, defaultValue: [] }
  );
  protected readonly displayedColumns = [
    'createdAt',
    'name',
    'email',
    'type',
    'status',
    'actions',
  ];
  protected readonly editingId = signal<string | undefined>(undefined);
  protected readonly editorOpen = signal(false);
  protected readonly draft = signal<InquiryDraft>(emptyDraft());
  protected readonly inquiryForm = form(this.draft);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly types = inquiryTypeEnum.enumValues;
  protected readonly statuses = statusEnum.enumValues;
  protected readonly pillars = pillarEnum.enumValues;
  protected readonly supportTypes = supportTypeEnum.enumValues;
  protected readonly givingRanges = givingRangeEnum.enumValues;

  protected create(): void {
    this.editingId.set(undefined);
    this.editorOpen.set(true);
    this.draft.set(emptyDraft());
    this.error.set(undefined);
  }

  protected edit(row: InquiryRecord): void {
    this.editingId.set(row.id);
    this.editorOpen.set(true);
    this.draft.set({
      type: row.type,
      name: row.name,
      email: row.email,
      phone: row.phone ?? '',
      organization: row.organization ?? '',
      role: row.role ?? '',
      country: row.country,
      state: row.state,
      pillar: row.pillar,
      typeOfSupport: row.typeOfSupport,
      university: row.university ?? '',
      program: row.program ?? '',
      message: row.message,
      newsletterOptIn: row.newsletter_opt_in,
      consentToContact: row.consent_to_contact,
      status: row.status,
      givingRange: row.givingRange ?? '',
      note: row.note ?? '',
      isSpam: row.isSpam,
      sourcePage: row.sourcePage,
    });
    this.error.set(undefined);
  }

  protected cancel(): void {
    this.editorOpen.set(false);
    this.editingId.set(undefined);
    this.error.set(undefined);
  }

  protected updateSearch(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.search.set(event.target.value);
    }
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(undefined);
    const draft = this.draft();
    const data = {
      ...draft,
      phone: draft.phone || null,
      organization: draft.organization || null,
      role: draft.role || null,
      university: draft.university || null,
      program: draft.program || null,
      givingRange: draft.givingRange || null,
      note: draft.note || null,
    };
    const id = this.editingId();
    const result = id
      ? await trpcResult(this.trpc.admin.inquiries.update.mutate, { id, data })
      : await trpcResult(this.trpc.admin.inquiries.create.mutate, data);
    this.saving.set(false);
    if (!result.ok) {
      this.error.set(
        'Could not save the inquiry. Check the fields and try again.'
      );
      return;
    }
    await this.resource.refresh();
    this.cancel();
  }

  protected async remove(row: InquiryRecord): Promise<void> {
    const confirmed = await firstValueFrom(
      this.confirmation
        .open({
          title: 'Delete inquiry?',
          description: `Delete the inquiry from ${row.name}? This cannot be undone.`,
        })
        .afterClosed()
    );
    if (confirmed !== true) return;
    const result = await trpcResult(this.trpc.admin.inquiries.delete.mutate, {
      id: row.id,
    });
    if (!result.ok) {
      this.error.set('Could not delete the inquiry. Please try again.');
      return;
    }
    await this.resource.refresh();
  }
}
