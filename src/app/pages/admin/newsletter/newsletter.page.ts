// Newsletter controls and send history for the admin screen.
import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { WorkPhotoComponent } from '../../../components/work-photo/work-photo.component';
import { trpcResource } from '../../../signals/trpcResource/trpcResource';
import { trpcResult } from '../../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../../utils/trpc.client';

type NewsletterForm = {
  startDate: Date | null;
  endDate: Date | null;
  subject: string;
  body: string;
};

function periodDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatNewsletterDate(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : date.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

@Component({
  selector: 'app-admin-newsletter',
  imports: [
    DatePipe,
    FormField,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    WorkPhotoComponent,
  ],
  templateUrl: './newsletter.page.html',
  styleUrl: './newsletter.page.scss',
})
export class NewsletterAdminPage {
  private readonly trpc = inject(TRPC_CLIENT);
  protected readonly draftPending = signal(false);
  protected readonly markSentPending = signal(false);
  protected readonly emailOpened = signal(false);
  protected readonly error = signal('');
  protected readonly draftNotice = signal('');
  private readonly values = signal<NewsletterForm>({
    startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    endDate: new Date(),
    subject: 'A little news from the field',
    body: '',
  });
  protected readonly editor = form(this.values);
  private readonly period = computed(() => {
    const { startDate, endDate } = this.values();
    if (!startDate || !endDate) return undefined;
    const start = periodDate(startDate);
    const end = periodDate(endDate);
    return start <= end ? { startDate: start, endDate: end } : undefined;
  });
  protected readonly resource = trpcResource(
    this.trpc.admin.newsletter.data.query,
    () => this.period(),
    { autoRefresh: true }
  );
  protected readonly recipientCount = computed(
    () => this.resource.value()?.recipientEmails.length ?? 0
  );
  protected readonly projectPhotos = computed(() => {
    const reports = this.resource.value()?.reports ?? [];
    const projects = new Map<
      string,
      {
        id: string;
        name: string;
        photo: NonNullable<(typeof reports)[number]['projectPhoto']>;
      }
    >();
    for (const report of reports) {
      if (report.projectPhoto && !projects.has(report.projectId)) {
        projects.set(report.projectId, {
          id: report.projectId,
          name: report.projectName,
          photo: report.projectPhoto,
        });
      }
    }
    return [...projects.values()];
  });

  protected async generate() {
    this.error.set('');
    this.draftNotice.set('');
    const period = this.period();
    if (!period) {
      this.error.set('Choose a valid report period.');
      return;
    }
    const data = this.resource.value();
    if (!data) {
      this.error.set('Wait for the approved report data to finish loading.');
      return;
    }
    this.draftPending.set(true);
    try {
      const result = await trpcResult(
        this.trpc.admin.newsletter.draft.mutate,
        period
      );
      if (!result.ok) {
        this.error.set(
          result.error.message || 'Could not generate a newsletter draft.'
        );
        return;
      }
      if (!Array.isArray(result.value.summaries)) {
        this.error.set(
          'The server returned an outdated draft format. Restart the app server, refresh this page, and try again.'
        );
        return;
      }
      const origin = window.location.origin;
      const projectGroups = new Map<
        string,
        {
          id: string;
          name: string;
          summary: string;
          reports: typeof data.reports;
        }
      >();
      for (const summary of result.value.summaries) {
        const projectReports = data.reports.filter(
          report => report.projectId === summary.projectId
        );
        const first = projectReports[0];
        if (!first) continue;
        projectGroups.set(summary.projectId, {
          id: summary.projectId,
          name: first.projectName,
          summary: summary.summary,
          reports: projectReports,
        });
      }
      if (projectGroups.size === 0) {
        this.error.set(
          'The server returned no project summaries for the selected period. Try another report period.'
        );
        return;
      }
      const body = [
        'SRCA FIELD NEWS',
        `Project updates for ${new Date(`${period.startDate}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })} – ${new Date(`${period.endDate}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })}`,
        ...[...projectGroups.values()].map(project => {
          const highlights = project.reports.flatMap(report => {
            const details = [
              report.peopleServed === null
                ? ''
                : `${report.peopleServed} people served`,
              report.hours === null ? '' : `${report.hours} hours contributed`,
              report.revenueCents === null
                ? ''
                : `$${(report.revenueCents / 100).toFixed(2)} revenue reported`,
            ].filter(Boolean);
            return details.length
              ? [
                  `- ${formatNewsletterDate(report.date)}: ${details.join(' · ')}`,
                ]
              : [];
          });
          return [
            project.name.toUpperCase(),
            project.summary,
            ...(highlights.length
              ? ['FIELD REPORT HIGHLIGHTS', ...highlights]
              : []),
            `See all project details, field updates, and photos:\n${origin}/project/${project.id}`,
          ].join('\n\n');
        }),
      ].join('\n\n');
      this.values.update(value => ({ ...value, body }));
      if (result.value.usedOfflineSummary) {
        this.draftNotice.set(
          'Gemini was unavailable, so this draft uses approved report text and project descriptions. Please review and edit it before sending.'
        );
      } else if (result.value.usedFallback) {
        this.draftNotice.set(
          'The primary Gemini model was busy, so the draft was created with the fallback model.'
        );
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Unexpected browser error';
      console.error('Newsletter draft assembly failed', { message });
      this.error.set(`The newsletter draft could not be assembled: ${message}`);
    } finally {
      this.draftPending.set(false);
    }
  }

  protected openEmail() {
    const data = this.resource.value();
    const value = this.values();
    if (!data || data.recipientEmails.length === 0 || !value.body.trim())
      return;

    const body = value.body.trim().replace(/\r?\n/g, '\r\n');
    const mailto = [
      `bcc=${encodeURIComponent(data.recipientEmails.join(','))}`,
      `subject=${encodeURIComponent(value.subject)}`,
      `body=${encodeURIComponent(body)}`,
    ].join('&');
    this.emailOpened.set(true);
    window.location.href = `mailto:?${mailto}`;
  }

  protected async markSent() {
    this.error.set('');
    this.markSentPending.set(true);
    const result = await trpcResult(
      this.trpc.admin.newsletter.markSent.mutate,
      {}
    );
    this.markSentPending.set(false);
    if (!result.ok) {
      this.error.set(
        'Could not record the newsletter as sent. Please try again.'
      );
      return;
    }
    this.emailOpened.set(false);
    await this.resource.refresh();
  }
}
