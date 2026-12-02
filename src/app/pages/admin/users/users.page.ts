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
  Permission,
  permissionEnum,
  Role,
  roleEnum,
  userTable,
} from '../../../../db/schema/user';
import { ConfirmationDialog } from '../../../components/system/confirmation/confirmation.dialog';
import { trpcResource } from '../../../signals/trpcResource/trpcResource';
import { AuthService } from '../../../services/auth/auth.service';
import { trpcResult } from '../../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../../utils/trpc.client';

type UserRecord = typeof userTable.$inferSelect;
type UserDraft = {
  firstName: string;
  lastName: string;
  email: string;
  roles: Role[];
  permissions: Permission[];
};

const emptyDraft = (): UserDraft => ({
  firstName: '',
  lastName: '',
  email: '',
  roles: [],
  permissions: [],
});

@Component({
  selector: 'app-admin-users',
  imports: [
    DatePipe,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './users.page.html',
  styleUrl: './users.page.scss',
})
export class UsersAdminPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly auth = inject(AuthService);
  private readonly confirmation = inject(ConfirmationDialog);
  protected readonly resource = trpcResource(
    this.trpc.admin.users.list.query,
    () => ({}),
    { autoRefresh: true, defaultValue: [] }
  );
  protected readonly columns = [
    'name',
    'email',
    'roles',
    'lastLogin',
    'actions',
  ];
  protected readonly roles = roleEnum.enumValues;
  protected readonly permissions = permissionEnum.enumValues;
  protected readonly draft = signal<UserDraft>(emptyDraft());
  protected readonly userForm = form(this.draft);
  protected readonly editingId = signal<string | undefined>(undefined);
  protected readonly editorOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly currentUserId = this.auth.userId;

  protected create(): void {
    this.editingId.set(undefined);
    this.draft.set(emptyDraft());
    this.editorOpen.set(true);
    this.error.set(undefined);
  }

  protected edit(user: UserRecord): void {
    this.editingId.set(user.id);
    this.draft.set({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email ?? '',
      roles: user.roles,
      permissions: user.permissions,
    });
    this.editorOpen.set(true);
    this.error.set(undefined);
  }

  protected cancel(): void {
    this.editorOpen.set(false);
    this.editingId.set(undefined);
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(undefined);
    const id = this.editingId();
    const result = id
      ? await trpcResult(this.trpc.admin.users.update.mutate, {
          id,
          data: this.draft(),
        })
      : await trpcResult(this.trpc.admin.users.create.mutate, this.draft());
    this.saving.set(false);
    if (!result.ok) {
      this.error.set(
        'Could not save the user. Check the fields and try again.'
      );
      return;
    }
    await this.resource.refresh();
    this.cancel();
  }

  protected async remove(user: UserRecord): Promise<void> {
    if (user.id === this.currentUserId()) return;
    const confirmed = await firstValueFrom(
      this.confirmation
        .open({
          title: 'Delete user?',
          description: `Delete ${user.firstName} ${user.lastName} and their Cognito account? Their field reports will also be deleted.`,
        })
        .afterClosed()
    );
    if (confirmed !== true) return;
    const result = await trpcResult(this.trpc.admin.users.delete.mutate, {
      id: user.id,
    });
    if (!result.ok) {
      this.error.set('Could not delete the user. Please try again.');
      return;
    }
    await this.resource.refresh();
  }
}
