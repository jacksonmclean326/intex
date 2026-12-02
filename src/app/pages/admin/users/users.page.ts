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
import { EnumPipe } from '../../../pipes/enum.pipe';
import { matchesSearch } from '../../../../shared/admin-search';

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
    EnumPipe,
    FormField,
    MatDialogModule,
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
  private readonly dialog = inject(MatDialog);
  private readonly editorTemplate =
    viewChild.required<TemplateRef<unknown>>('editor');
  private editorRef?: MatDialogRef<unknown>;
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
  protected readonly filters = signal({
    search: '',
    email: '',
    role: '',
    login: '',
  });
  protected readonly filterForm = form(this.filters);
  protected readonly rows = computed(() => {
    const { search, email, role, login } = this.filters();
    return (this.resource.value() ?? []).filter(
      user =>
        (!role || user.roles.some(value => value === role)) &&
        (!login ||
          (login === 'never'
            ? user.lastLogin === null
            : user.lastLogin !== null)) &&
        matchesSearch(email, user.email) &&
        matchesSearch(search, user.firstName, user.lastName, user.email)
    );
  });
  protected readonly roles = roleEnum.enumValues;
  protected readonly permissions = permissionEnum.enumValues;
  protected readonly draft = signal<UserDraft>(emptyDraft());
  protected readonly userForm = form(this.draft);
  protected readonly editingId = signal<string | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly saveError = signal('');
  protected readonly currentUserId = this.auth.userId;

  private openEditor(): void {
    this.saveError.set('');
    this.editorRef = this.dialog.open(this.editorTemplate(), {
      width: '48rem',
    });
  }

  protected create(): void {
    this.editingId.set(undefined);
    this.draft.set(emptyDraft());
    this.openEditor();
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
    this.openEditor();
  }

  protected cancel(): void {
    this.editorRef?.close();
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    if (this.editorRef) this.editorRef.disableClose = true;
    const id = this.editingId();
    const { permissions, ...profile } = this.draft();
    const result = id
      ? await trpcResult(this.trpc.admin.users.update.mutate, {
          id,
          data: { ...profile, permissions },
        })
      : await trpcResult(this.trpc.admin.users.create.mutate, profile);
    this.saving.set(false);
    if (this.editorRef) this.editorRef.disableClose = false;
    if (!result.ok) {
      this.saveError.set(result.error.message);
      return;
    }
    this.cancel();
    await this.resource.refresh();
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
