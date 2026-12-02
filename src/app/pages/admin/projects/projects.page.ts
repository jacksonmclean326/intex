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
  locationId: string;
  employeeIds: string[];
};

const emptyDraft = (): ProjectDraft => ({
  name: '',
  pillar: 'education',
  description: '',
  locationId: '',
  employeeIds: [],
});

@Component({
  selector: 'app-admin-projects',
  imports: [
    EnumPipe,
    FormField,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './projects.page.html',
  styleUrl: './projects.page.scss',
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
    'thumbnail',
    'actions',
  ];
  protected readonly filters = signal({ search: '', pillar: '', location: '' });
  protected readonly filterForm = form(this.filters);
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
  protected readonly pillars = pillarEnum.enumValues;
  protected readonly draft = signal<ProjectDraft>(emptyDraft());
  protected readonly projectForm = form(this.draft);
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
    this.draft.set(emptyDraft());
    this.thumbnail.set(null);
    this.openEditor();
  }

  protected edit(project: ProjectRecord): void {
    this.editingId.set(project.id);
    this.draft.set({
      name: project.name,
      pillar: project.pillar,
      description: project.description,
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
    const draft = this.draft();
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
  }
}
