// Project editing, filters, and business details for the admin table.
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '../../../../server';
import {
  Component,
  computed,
  inject,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { FormField, form, maxLength } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import {
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';
import { pillarEnum } from '../../../../db/schema/enum';
import { ConfirmationDialog } from '../../../components/system/confirmation/confirmation.dialog';
import { trpcResource } from '../../../signals/trpcResource/trpcResource';
import { trpcResult } from '../../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../../utils/trpc.client';
import { EnumPipe } from '../../../pipes/enum.pipe';
import { matchesSearch } from '../../../../shared/admin-search';
import type { AdminPhoto } from '../../../../shared/admin-photo';
import {
  AdminPhotoDialog,
  photoUrl,
  type AdminPhotoDialogData,
  type PhotoDraft,
} from '../admin-photos';
import { AdminRecordDialog, type NewRecord } from '../admin-record.dialog';

type ProjectRecord =
  inferRouterOutputs<AppRouter>['admin']['projects']['list'][number];

type ProjectDraft = {
  name: string;
  pillar: (typeof pillarEnum.enumValues)[number];
  description: string;
  businessStartDate: Date | null;
  selfSustainingProgress: string;
  locationId: string;
  employeeIds: string[];
};

const emptyDraft = (): ProjectDraft => ({
  name: '',
  pillar: 'education',
  description: '',
  businessStartDate: null,
  selfSustainingProgress: '',
  locationId: '',
  employeeIds: [],
});

function parseBusinessDate(value: string | null): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    return null;
  }
  return new Date(year, month - 1, day);
}

function serializeBusinessDate(value: Date | null): string | null {
  if (!value) return null;
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

@Component({
  selector: 'app-admin-projects',
  imports: [
    EnumPipe,
    FormField,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './projects.page.html',
  providers: [provideNativeDateAdapter()],
})
export class ProjectsAdminPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly dialog = inject(MatDialog);
  private readonly editorTemplate =
    viewChild.required<TemplateRef<unknown>>('editor');
  private editorRef?: MatDialogRef<unknown>;
  private readonly confirmation = inject(ConfirmationDialog);
  protected readonly resource = trpcResource(
    this.trpc.admin.projects.list.query,
    () => ({}),
    { autoRefresh: true, defaultValue: [] }
  );
  protected readonly options = trpcResource(
    this.trpc.admin.projects.options.query,
    () => ({}),
    { autoRefresh: true }
  );
  protected readonly columns = [
    'name',
    'pillar',
    'location',
    'employees',
    'actions',
  ];
  protected readonly filters = signal({ search: '', pillar: '', location: '' });
  protected readonly filterForm = form(this.filters);
  protected readonly pageTitle = computed(() =>
    this.filters().pillar === 'job_creation' ? 'Our Businesses' : 'Projects'
  );
  protected readonly rows = computed(() => {
    const { search, pillar, location } = this.filters();
    return (this.resource.value() ?? []).filter(
      row =>
        (!pillar || row.pillar === pillar) &&
        (!location || row.locationId === location) &&
        matchesSearch(
          search,
          row.name,
          row.description,
          row.locationName,
          row.address
        )
    );
  });
  // Keep the table filter focused on locations that have a project row.
  protected readonly projectLocations = computed(() => {
    const locations = new Map<string, { id: string; name: string }>();
    for (const project of this.resource.value() ?? []) {
      locations.set(project.locationId, {
        id: project.locationId,
        name: project.locationName,
      });
    }
    return [...locations.values()].sort((left, right) =>
      left.name.localeCompare(right.name)
    );
  });
  protected readonly pillars = pillarEnum.enumValues;
  protected readonly draft = signal<ProjectDraft>(emptyDraft());
  protected readonly projectForm = form(this.draft, path => {
    maxLength(path.selfSustainingProgress, 2000);
  });
  protected readonly editingId = signal<string | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly saveError = signal('');
  protected readonly thumbnail = signal<PhotoDraft | null>(null);
  protected readonly photoUrl = photoUrl;

  private openEditor(): void {
    this.saveError.set('');
    this.editorRef = this.dialog.open(this.editorTemplate(), {
      width: '48rem',
    });
  }

  protected create(): void {
    this.editingId.set(undefined);
    const filteredPillar = this.filters().pillar;
    this.draft.set({
      ...emptyDraft(),
      ...(filteredPillar === 'job_creation' ? { pillar: filteredPillar } : {}),
    });
    this.thumbnail.set(null);
    this.openEditor();
  }

  protected edit(project: ProjectRecord): void {
    this.editingId.set(project.id);
    this.draft.set({
      name: project.name,
      pillar: project.pillar,
      description: project.description,
      businessStartDate: parseBusinessDate(project.businessStartDate),
      selfSustainingProgress: project.selfSustainingProgress ?? '',
      locationId: project.locationId,
      employeeIds: project.employees.map(employee => employee.employeeId),
    });
    this.thumbnail.set({ photo: project.thumbnail, changed: false });
    this.openEditor();
  }

  protected async editThumbnail(): Promise<void> {
    const photo = await firstValueFrom(
      this.dialog
        .open<AdminPhotoDialog, AdminPhotoDialogData, AdminPhoto>(
          AdminPhotoDialog,
          {
            data: { photo: this.thumbnail()?.photo ?? null, kind: 'thumbnail' },
            width: '42rem',
          }
        )
        .afterClosed()
    );
    if (photo) this.thumbnail.set({ photo, changed: true });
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
    if (this.saving()) return;
    if (this.projectForm().invalid()) {
      this.saveError.set(
        'The sustainability progress update must be 2,000 characters or fewer.'
      );
      return;
    }
    const draft = this.draft();
    if (draft.pillar === 'job_creation' && !draft.businessStartDate) {
      this.saveError.set('Enter the business start date.');
      return;
    }
    if (!draft.locationId) {
      this.saveError.set('Choose a project location.');
      return;
    }
    const thumbnail = this.thumbnail();
    if (!thumbnail) {
      this.saveError.set('Choose a project thumbnail.');
      return;
    }
    const data = {
      ...draft,
      businessStartDate: serializeBusinessDate(draft.businessStartDate),
      selfSustainingProgress: draft.selfSustainingProgress.trim() || null,
      thumbnailFileKey: thumbnail.photo.fileKey,
      thumbnailChange: thumbnail.changed ? thumbnail.photo : undefined,
    };
    this.saving.set(true);
    this.saveError.set('');
    if (this.editorRef) this.editorRef.disableClose = true;
    const id = this.editingId();
    const result = id
      ? await trpcResult(this.trpc.admin.projects.update.mutate, { id, data })
      : await trpcResult(this.trpc.admin.projects.create.mutate, data);
    this.saving.set(false);
    if (this.editorRef) this.editorRef.disableClose = false;
    if (!result.ok) {
      this.saveError.set(
        'Could not save the project. Check the fields and try again.'
      );
      return;
    }
    this.cancel();
    await this.resource.refresh();
  }

  protected async remove(project: ProjectRecord): Promise<void> {
    const confirmed = await firstValueFrom(
      this.confirmation
        .open({
          title: 'Delete project?',
          description: `Delete ${project.name}? The database will also delete linked field reports and association records.`,
        })
        .afterClosed()
    );
    if (confirmed !== true) return;
    const result = await trpcResult(this.trpc.admin.projects.delete.mutate, {
      id: project.id,
    });
    if (!result.ok) {
      this.error.set(
        'Could not delete the project. Check whether its location is still in use.'
      );
      return;
    }
    await this.resource.refresh();
    if (
      !this.projectLocations().some(
        location => location.id === project.locationId
      )
    ) {
      this.filters.update(filters => ({ ...filters, location: '' }));
    }
  }
}
