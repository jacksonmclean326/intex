// Staff can review, approve, and correct submitted field reports here.
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../../../../server';
import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { FormField, form, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import {
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import {
  entryTypeEnum,
  pillarEnum,
  reviewstatusEnum,
} from '../../../../db/schema/enum';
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
  reviewStatus: (typeof reviewstatusEnum.enumValues)[number];
  entryDate: Date | null;
  entryTime: string;
  locationId: string;
  peopleServed: number | null;
  // Shown in hours and dollars; stored as quarter-hour minutes and cents.
  hoursWorked: number | null;
  revenueDollars: number | null;
  note: string;
  employeeIds: string[];
};

const emptyDraft = (): FieldReportDraft => ({
  projectId: '',
  pillar: 'education',
  entryType: 'visit',
  reviewStatus: 'pending',
  entryDate: null,
  entryTime: '',
  locationId: '',
  peopleServed: null,
  hoursWorked: null,
  revenueDollars: null,
  note: '',
  employeeIds: [],
});

function hoursFrom(report: FieldReportRecord): number | null {
  // Older reports store whole hours; field app reports store minutes.
  return report.workedMinutes === null
    ? report.hours
    : report.workedMinutes / 60;
}

function toQuarterMinutes(hours: number | null): number | null {
  return hours === null ? null : Math.round(hours * 4) * 15;
}

function toCents(dollars: number | null): number | null {
  return dollars === null ? null : Math.round(dollars * 100);
}

// Entry dates are stored as UTC (the field app saves the reported calendar
// day at midnight UTC), so the editor shows and saves them in UTC rather
// than the reviewer's time zone, matching the rest of the site.
function entryCalendarDate(value: Date | null): Date | null {
  if (!value) return null;
  return new Date(
    value.getUTCFullYear(),
    value.getUTCMonth(),
    value.getUTCDate()
  );
}

function entryTimeInput(value: Date | null): string {
  return value ? value.toISOString().slice(11, 16) : '';
}

function entryTimestamp(
  date: Date | null,
  time: string,
  original: Date | null
): Date | null {
  if (!date) return null;
  if (
    date.toDateString() === entryCalendarDate(original)?.toDateString() &&
    time === entryTimeInput(original)
  )
    return original;

  return new Date(
    Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      Number(time.slice(0, 2)),
      Number(time.slice(3, 5))
    )
  );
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
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './field-reports.page.html',
  styleUrl: './field-reports.page.scss',
})
export class FieldReportsAdminPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly route = inject(ActivatedRoute);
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
    year: new Date().getFullYear(),
    type: '',
    project: '',
    location: '',
    status: '',
  });
  private readonly sourceApplied = signal(false);
  protected readonly filterForm = form(this.filters);
  protected readonly years = computed(() => {
    const currentYear = new Date().getFullYear();
    return [
      ...new Set([
        currentYear,
        ...(this.resource.value() ?? []).map(row =>
          (row.dateOfEntry ?? row.createdAt).getFullYear()
        ),
      ]),
    ].sort((left, right) => right - left);
  });
  protected readonly rows = computed(() => {
    const filters = this.filters();
    return (this.resource.value() ?? []).filter(
      row =>
        (row.dateOfEntry ?? row.createdAt).getFullYear() === filters.year &&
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
  protected readonly reportForm = form(this.draft, path => {
    required(path.entryTime, {
      when: ({ valueOf }) => valueOf(path.entryDate) !== null,
    });
    min(path.peopleServed, 0);
    min(path.hoursWorked, 0);
    min(path.revenueDollars, 0);
  });
  protected readonly withdrawnConsents = computed(
    () =>
      this.selected()?.consents.filter(consent => consent.withdrawnAt !== null)
        .length ?? 0
  );
  protected readonly selected = signal<FieldReportRecord | undefined>(
    undefined
  );
  protected readonly reviewer = computed(
    () => this.selected()?.reviewerName ?? '—'
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly saveError = signal('');

  constructor() {
    effect(() => {
      if (this.sourceApplied()) return;
      const sourceId = this.route.snapshot.queryParamMap.get('source');
      if (!sourceId) return;
      const source = this.resource.value()?.find(row => row.id === sourceId);
      if (!source) return;
      this.sourceApplied.set(true);
      this.filters.update(filters => ({
        ...filters,
        year: (source.dateOfEntry ?? source.createdAt).getFullYear(),
      }));
    });
  }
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
      reviewStatus: report.reviewStatus,
      entryDate: entryCalendarDate(report.dateOfEntry),
      entryTime: entryTimeInput(report.dateOfEntry),
      locationId: report.locationId,
      peopleServed: report.peopleServed,
      hoursWorked: hoursFrom(report),
      revenueDollars:
        report.monthlyRevenue === null ? null : report.monthlyRevenue / 100,
      note: report.note ?? '',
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
          width: kind === 'location' ? '44rem' : '34rem',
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
    const { entryDate, entryTime, ...draft } = this.draft();
    const report = this.selected();
    if (!report || this.saving()) return;
    if (!draft.projectId || !draft.locationId) {
      this.saveError.set('Choose a project and location.');
      return;
    }
    if (this.reportForm().invalid()) {
      this.saveError.set('Fix the highlighted fields before saving.');
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    if (this.editorRef) this.editorRef.disableClose = true;
    const { hoursWorked, revenueDollars, ...fields } = draft;
    const data = {
      ...fields,
      workedMinutes: toQuarterMinutes(hoursWorked),
      monthlyRevenue: toCents(revenueDollars),
      dateOfEntry: entryTimestamp(entryDate, entryTime, report.dateOfEntry),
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

  protected async review(
    report: FieldReportRecord,
    status: 'approved' | 'rejected'
  ): Promise<void> {
    const result = await trpcResult(
      this.trpc.admin.fieldReports.review.mutate,
      {
        id: report.id,
        status,
      }
    );
    if (!result.ok) {
      this.error.set(`Could not ${status} the field report. Please try again.`);
      return;
    }
    await this.resource.refresh();
  }
}
