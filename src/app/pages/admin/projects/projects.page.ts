import { Component, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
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

type ProjectRecord = {
  id: string;
  name: string;
  pillar: (typeof pillarEnum.enumValues)[number];
  description: string;
  locationId: string;
  locationName: string;
  address: string;
  latitude: string;
  longitude: string;
  employees: {
    employeeId: string;
    firstName: string | null;
    lastName: string | null;
  }[];
  photos: { fileKey: string; altText: string }[];
};

type ProjectDraft = {
  name: string;
  pillar: (typeof pillarEnum.enumValues)[number];
  description: string;
  locationId: string;
  employeeIds: string[];
  photoFileKeys: string[];
};

const emptyDraft = (): ProjectDraft => ({
  name: '',
  pillar: 'education',
  description: '',
  locationId: '',
  employeeIds: [],
  photoFileKeys: [],
});

@Component({
  selector: 'app-admin-projects',
  imports: [
    FormField,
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
    'photos',
    'actions',
  ];
  protected readonly pillars = pillarEnum.enumValues;
  protected readonly draft = signal<ProjectDraft>(emptyDraft());
  protected readonly projectForm = form(this.draft);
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

  protected edit(project: ProjectRecord): void {
    this.editingId.set(project.id);
    this.draft.set({
      name: project.name,
      pillar: project.pillar,
      description: project.description,
      locationId: project.locationId,
      employeeIds: project.employees.map(employee => employee.employeeId),
      photoFileKeys: project.photos.map(photo => photo.fileKey),
    });
    this.editorOpen.set(true);
    this.error.set(undefined);
  }

  protected cancel(): void {
    this.editorOpen.set(false);
    this.editingId.set(undefined);
  }

  protected async save(): Promise<void> {
    const data = this.draft();
    if (!data.locationId) {
      this.error.set('Choose a project location.');
      return;
    }
    this.saving.set(true);
    this.error.set(undefined);
    const id = this.editingId();
    const result = id
      ? await trpcResult(this.trpc.admin.projects.update.mutate, { id, data })
      : await trpcResult(this.trpc.admin.projects.create.mutate, data);
    this.saving.set(false);
    if (!result.ok) {
      this.error.set(
        'Could not save the project. Check the fields and try again.'
      );
      return;
    }
    await this.resource.refresh();
    this.cancel();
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
