import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';
import {
  entryTypeEnum,
  pillarEnum,
  reviewstatusEnum,
} from '../../../../db/schema/enum';
import { ConfirmationDialog } from '../../../components/system/confirmation/confirmation.dialog';
import { trpcResource } from '../../../signals/trpcResource/trpcResource';
import { trpcResult } from '../../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../../utils/trpc.client';

type FieldReportRecord = {
  id: string;
  projectId: string;
  projectName: string;
  fieldOperatorId: string;
  fieldOperatorName: string;
  pillar: (typeof pillarEnum.enumValues)[number];
  entryType: (typeof entryTypeEnum.enumValues)[number];
  dateOfEntry: Date | null;
  locationId: string;
  locationName: string;
  locationAddress: string;
  peopleServed: number | null;
  hours: number | null;
  monthlyRevenue: number | null;
  note: string | null;
  reviewStatus: (typeof reviewstatusEnum.enumValues)[number];
  reviewerId: string | null;
  employees: {
    employeeId: string;
    firstName: string | null;
    lastName: string | null;
  }[];
  photos: { fileKey: string; altText: string }[];
};

type FieldReportDraft = {
  projectId: string;
  fieldOperatorId: string;
  pillar: (typeof pillarEnum.enumValues)[number];
  entryType: (typeof entryTypeEnum.enumValues)[number];
  dateOfEntry: string;
  locationId: string;
  peopleServed: number | null;
  hours: number | null;
  monthlyRevenue: number | null;
  note: string;
  reviewStatus: (typeof reviewstatusEnum.enumValues)[number];
  reviewerId: string;
  employeeIds: string[];
  photoFileKeys: string[];
};

const emptyDraft = (): FieldReportDraft => ({
  projectId: '',
  fieldOperatorId: '',
  pillar: 'education',
  entryType: 'visit',
  dateOfEntry: '',
  locationId: '',
  peopleServed: null,
  hours: null,
  monthlyRevenue: null,
  note: '',
  reviewStatus: 'pending',
  reviewerId: '',
  employeeIds: [],
  photoFileKeys: [],
});

function dateInput(value: Date | null): string {
  if (!value) return '';
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

@Component({
  selector: 'app-admin-field-reports',
  imports: [
    DatePipe,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './field-reports.page.html',
  styleUrl: './field-reports.page.scss',
})
export class FieldReportsAdminPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly confirmation = inject(ConfirmationDialog);
  protected readonly resource = trpcResource(
    this.trpc.admin.fieldReports.list.query,
    () => ({}),
    { autoRefresh: true, defaultValue: [] }
  );
  protected readonly options = trpcResource(
    this.trpc.admin.fieldReports.options.query,
    () => ({}),
    { autoRefresh: true }
  );
  protected readonly columns = [
    'date',
    'type',
    'project',
    'location',
    'operator',
    'status',
    'actions',
  ];
  protected readonly pillars = pillarEnum.enumValues;
  protected readonly entryTypes = entryTypeEnum.enumValues;
  protected readonly reviewStatuses = reviewstatusEnum.enumValues;
  protected readonly draft = signal<FieldReportDraft>(emptyDraft());
  protected readonly reportForm = form(this.draft);
  protected readonly editingId = signal<string | undefined>(undefined);
  protected readonly editorOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  protected create(): void {
    this.editingId.set(undefined);
    this.draft.set(emptyDraft());
    this.editorOpen.set(true);
    this.error.set(undefined);
  }

  protected edit(report: FieldReportRecord): void {
    this.editingId.set(report.id);
    this.draft.set({
      projectId: report.projectId,
      fieldOperatorId: report.fieldOperatorId,
      pillar: report.pillar,
      entryType: report.entryType,
      dateOfEntry: dateInput(report.dateOfEntry),
      locationId: report.locationId,
      peopleServed: report.peopleServed,
      hours: report.hours,
      monthlyRevenue: report.monthlyRevenue,
      note: report.note ?? '',
      reviewStatus: report.reviewStatus,
      reviewerId: report.reviewerId ?? '',
      employeeIds: report.employees.map(employee => employee.employeeId),
      photoFileKeys: report.photos.map(photo => photo.fileKey),
    });
    this.editorOpen.set(true);
    this.error.set(undefined);
  }

  protected cancel(): void {
    this.editorOpen.set(false);
    this.editingId.set(undefined);
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (!draft.projectId || !draft.fieldOperatorId || !draft.locationId) {
      this.error.set('Choose a project, field operator, and location.');
      return;
    }
    this.saving.set(true);
    this.error.set(undefined);
    const data = {
      ...draft,
      dateOfEntry: draft.dateOfEntry ? new Date(draft.dateOfEntry) : null,
      note: draft.note || null,
      reviewerId: draft.reviewerId || null,
    };
    const id = this.editingId();
    const result = id
      ? await trpcResult(this.trpc.admin.fieldReports.update.mutate, {
          id,
          data,
        })
      : await trpcResult(this.trpc.admin.fieldReports.create.mutate, data);
    this.saving.set(false);
    if (!result.ok) {
      this.error.set(
        'Could not save the field report. Check the fields and try again.'
      );
      return;
    }
    await this.resource.refresh();
    this.cancel();
  }

  protected async remove(report: FieldReportRecord): Promise<void> {
    const confirmed = await firstValueFrom(
      this.confirmation
        .open({
          title: 'Delete field report?',
          description:
            'Delete this report and its linked photos and employee records?',
        })
        .afterClosed()
    );
    if (confirmed !== true) return;
    const result = await trpcResult(
      this.trpc.admin.fieldReports.delete.mutate,
      { id: report.id }
    );
    if (!result.ok) {
      this.error.set('Could not delete the field report. Please try again.');
      return;
    }
    await this.resource.refresh();
  }
}
