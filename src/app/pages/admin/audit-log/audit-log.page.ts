// The audit log view shows, read-only, which staff member changed or exported what.
import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { matchesSearch } from '../../../../shared/admin-search';
import {
  auditActionLabel,
  auditDetailsText,
} from '../../../../shared/audit-log';
import { trpcResource } from '../../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../../utils/trpc.client';

@Component({
  selector: 'app-admin-audit-log',
  imports: [
    DatePipe,
    FormField,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './audit-log.page.html',
})
export class AuditLogAdminPage {
  private readonly trpc = inject(TRPC_CLIENT);
  protected readonly resource = trpcResource(
    this.trpc.admin.auditLog.list.query,
    () => ({}),
    { autoRefresh: true, defaultValue: [] }
  );
  protected readonly columns = ['when', 'who', 'action', 'record', 'details'];
  protected readonly filters = signal({ who: '', action: '' });
  protected readonly filterForm = form(this.filters);

  private readonly entries = computed(() =>
    (this.resource.value() ?? []).map(entry => ({
      ...entry,
      actionLabel: auditActionLabel(entry.action),
      detailsText: auditDetailsText(entry.details),
    }))
  );
  protected readonly actions = computed(() =>
    [...new Set(this.entries().map(entry => entry.actionLabel))].sort()
  );
  protected readonly rows = computed(() => {
    const { who, action } = this.filters();
    return this.entries().filter(
      entry =>
        (!action || entry.actionLabel === action) &&
        matchesSearch(who, entry.actorName, entry.actorEmail)
    );
  });
}
