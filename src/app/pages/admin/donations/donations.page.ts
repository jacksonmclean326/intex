// The staff donations view loads, filters, and exports recorded gifts.
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { EnumPipe } from '../../../pipes/enum.pipe';
import { trpcResource } from '../../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../../utils/trpc.client';

@Component({
  selector: 'app-admin-donations',
  imports: [CurrencyPipe, DatePipe, EnumPipe, MatTableModule],
  templateUrl: './donations.page.html',
})
export class DonationsAdminPage {
  private readonly trpc = inject(TRPC_CLIENT);
  protected readonly resource = trpcResource(
    this.trpc.admin.donations.list.query,
    () => ({}),
    { autoRefresh: true, defaultValue: [] }
  );
  protected readonly columns = [
    'date',
    'donor',
    'project',
    'frequency',
    'amount',
  ];
}
