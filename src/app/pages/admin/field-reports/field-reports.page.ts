import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../../../../server';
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
import { firstValueFrom } from 'rxjs';
import {
  entryTypeEnum,
  pillarEnum,
  reviewstatusEnum,
} from '../../../../db/schema/enum';
import { AuthService } from '../../../services/auth/auth.service';
import { ConfirmationDialog } from '../../../components/system/confirmation/confirmation.dialog';
import { trpcResource } from '../../../signals/trpcResource/trpcResource';
import { trpcResult } from '../../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../../utils/trpc.client';
import { EnumPipe } from '../../../pipes/enum.pipe';
import { matchesSearch } from '../../../../shared/admin-search';
import { AdminPhotos, photoPayload, type PhotoDraft } from '../admin-photos';
import { AdminRecordDialog, type NewRecord } from '../admin-record.dialog';

type FieldReportRecord =
  inferRouterOutputs<AppRouter>['admin']['fieldReports']['list'][number];

type FieldReportDraft = {
  projectId: string;
  pillar: (typeof pillarEnum.enumValues)[number];
  entryType: (typeof entryTypeEnum.enumValues)[number];
  dateOfEntry: string;
  locationId: string;
  peopleServed: number | null;
  hours: number | null;
  monthlyRevenue: number | null;
  note: string;
  reviewStatus: (typeof reviewstatusEnum.enumValues)[number];
  employeeIds: string[];
};

const emptyDraft = (): FieldReportDraft => ({
  projectId: '',
  pillar: 'education',
  entryType: 'visit',
  dateOfEntry: '',
  locationId: '',
  peopleServed: null,
  hours: null,
  monthlyRevenue: null,
  note: '',
  reviewStatus: 'pending',
  employeeIds: [],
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
    AdminPhotos,
    EnumPipe,
    FormField,
    MatDialogModule,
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
  private readonly auth = inject(AuthService);
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly dialog = inject(MatDialog);
  private readonly editorTemplate =
    viewChild.required<TemplateRef<unknown>>('editor');
  private editorRef?: MatDialogRef<unknown>;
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
  protected readonly filters = signal({
    search: '',
    type: '',
    project: '',
    location: '',
    status: '',
  });
  protected readonly filterForm = form(this.filters);
  protected readonly rows = computed(() => {
    const filters = this.filters();
    return (this.resource.value() ?? []).filter(
      row =>
        (!filters.type || row.entryType === filters.type) &&
        (!filters.project || row.projectId === filters.project) &&
        (!filters.location || row.locationId === filters.location) &&
        (!filters.status || row.reviewStatus === filters.status) &&
        matchesSearch(
          filters.search,
          row.fieldOperatorName,
          row.fieldOperatorEmail,
          row.projectName,
          row.locationName,
          row.note
        )
    );
  });
  protected readonly pillars = pillarEnum.enumValues;
  protected readonly entryTypes = entryTypeEnum.enumValues;
  protected readonly reviewStatuses = reviewstatusEnum.enumValues;
  protected readonly draft = signal<FieldReportDraft>(emptyDraft());
  protected readonly reportForm = form(this.draft);
  protected readonly selected = signal<FieldReportRecord | undefined>(
    undefined
  );
  protected readonly reviewer = computed(() => {
    const report = this.selected();
    return report && report.reviewStatus !== this.draft().reviewStatus
      ? this.auth.preferredName()
      : (report?.reviewerName ?? '—');
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly saveError = signal('');
  protected readonly photos = signal<PhotoDraft[]>([]);

  private openEditor(): void {
    this.saveError.set('');
    this.editorRef = this.dialog.open(this.editorTemplate(), {
      width: '48rem',
    });
  }

  protected edit(report: FieldReportRecord): void {
    this.selected.set(report);
    this.draft.set({
      projectId: report.projectId,
      pillar: report.pillar,
      entryType: report.entryType,
      dateOfEntry: dateInput(report.dateOfEntry),
      locationId: report.locationId,
      peopleServed: report.peopleServed,
      hours: report.hours,
      monthlyRevenue: report.monthlyRevenue,
      note: report.note ?? '',
      reviewStatus: report.reviewStatus,
      employeeIds: report.employees.map(employee => employee.employeeId),
    });
    this.photos.set(report.photos.map(photo => ({ photo, changed: false })));
    this.openEditor();
  }

  protected async addRecord(kind: NewRecord): Promise<void> {
    const id = await firstValueFrom(
      this.dialog
        .open<AdminRecordDialog, NewRecord, string>(AdminRecordDialog, {
          data: kind,
          width: '34rem',
        })
        .afterClosed()
    );
    if (!id) return;
    if (!(await this.options.refresh())) {
      this.saveError.set(
        'The ' + kind + ' was added, but the options could not be refreshed.'
      );
      return;
    }
    this.draft.update(draft =>
      kind === 'location'
        ? { ...draft, locationId: id }
        : { ...draft, employeeIds: [...draft.employeeIds, id] }
    );
  }

  protected cancel(): void {
    this.editorRef?.close();
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    const report = this.selected();
    if (!report || this.saving()) return;
    if (!draft.projectId || !draft.locationId) {
      this.saveError.set('Choose a project and location.');
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    if (this.editorRef) this.editorRef.disableClose = true;
    const data = {
      ...draft,
      dateOfEntry:
        draft.dateOfEntry === dateInput(report.dateOfEntry)
          ? report.dateOfEntry
          : draft.dateOfEntry
            ? new Date(draft.dateOfEntry)
            : null,
      reviewStatus:
        draft.reviewStatus === report.reviewStatus
          ? undefined
          : draft.reviewStatus,
      note: draft.note || null,
      ...photoPayload(this.photos()),
    };
    const result = await trpcResult(
      this.trpc.admin.fieldReports.update.mutate,
      { id: report.id, data }
    );
    this.saving.set(false);
    if (this.editorRef) this.editorRef.disableClose = false;
    if (!result.ok) {
      this.saveError.set(
        'Could not save the field report. Check the fields and try again.'
      );
      return;
    }
    this.cancel();
    await this.resource.refresh();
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
