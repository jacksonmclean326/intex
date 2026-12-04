// Shows the public source details for a field report and its approved photos.
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { z } from 'zod';
import { WorkPhotoComponent } from '../../components/work-photo/work-photo.component';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';

const idSchema = z.uuid();

@Component({
  selector: 'app-field-report-source',
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    MatButton,
    RouterLink,
    WorkPhotoComponent,
  ],
  templateUrl: './field-report-source.page.html',
  styles: `
    :host {
      display: block;
    }
    main {
      width: min(100% - 2rem, 52rem);
      margin: 2rem auto;
    }
    .report-card {
      padding: clamp(1rem, 3vw, 2rem);
      border: 1px solid #dbe2eb;
      border-radius: 1rem;
      background: #fff;
    }
    .report-facts {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem 2rem;
      padding: 0;
    }
    .report-facts div {
      min-width: 8rem;
    }
    dt {
      color: #566174;
      font-size: 0.9rem;
    }
    dd {
      margin: 0.25rem 0 0;
      font-size: 1.1rem;
      font-weight: 600;
    }
    .report-note {
      white-space: pre-wrap;
    }
    .report-photos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
      gap: 1rem;
    }
  `,
})
export class FieldReportSourcePage {
  readonly reportId = input<string>();
  private readonly validId = computed(() => {
    const parsed = idSchema.safeParse(this.reportId());
    return parsed.success ? parsed.data : undefined;
  });
  protected readonly resource = trpcResource(
    inject(TRPC_CLIENT).ourWork.fieldReport.query,
    this.validId,
    { autoRefresh: true }
  );
}
