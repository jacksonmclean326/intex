// This dialog handles the small records admins add while managing projects.
import { Component, inject, signal } from '@angular/core';
import { FormField, form, max, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { LocationMap } from './location-map';

export type NewRecord = 'employee' | 'location';

@Component({
  selector: 'app-admin-record-dialog',
  imports: [
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    LocationMap,
  ],
  templateUrl: './admin-record.dialog.html',
})
export class AdminRecordDialog {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly ref =
    inject<MatDialogRef<AdminRecordDialog, string>>(MatDialogRef);
  protected readonly kind = inject<NewRecord>(MAT_DIALOG_DATA);
  private readonly employee = signal({ firstName: '', lastName: '' });
  private readonly location = signal<{
    name: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
  }>({ name: '', address: '', latitude: null, longitude: null });
  protected readonly employeeForm = form(this.employee, path => {
    required(path.firstName);
    required(path.lastName);
  });
  protected readonly locationForm = form(this.location, path => {
    required(path.name);
    required(path.address);
    required(path.latitude);
    required(path.longitude);
    min(path.latitude, -90);
    max(path.latitude, 90);
    min(path.longitude, -180);
    max(path.longitude, 180);
  });
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected placePin(coordinates: {
    latitude: number;
    longitude: number;
  }): void {
    this.location.update(location => ({ ...location, ...coordinates }));
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    const { name, address, latitude, longitude } = this.location();
    this.error.set('');
    this.saving.set(true);
    this.ref.disableClose = true;
    try {
      const result =
        this.kind === 'employee'
          ? await trpcResult(
              this.trpc.admin.recordOptions.createEmployee.mutate,
              this.employee()
            )
          : latitude !== null && longitude !== null
            ? await trpcResult(
                this.trpc.admin.recordOptions.createLocation.mutate,
                { name, address, latitude, longitude }
              )
            : undefined;
      if (!result?.ok) {
        this.error.set(
          'Could not add the ' + this.kind + '. Check the fields and try again.'
        );
        return;
      }
      this.ref.close(result.value.id);
    } finally {
      this.saving.set(false);
      this.ref.disableClose = false;
    }
  }
}
