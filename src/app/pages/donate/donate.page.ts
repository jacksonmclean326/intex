// The donate page collects a gift choice and starts the secure checkout flow.
import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { form, FormField, max, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { z } from 'zod';
import type { DonationFrequency } from '../../../db/schema/enum';
import {
  DONATION_MAX_CENTS,
  DONATION_MIN_CENTS,
  DONATION_PRESET_DOLLARS,
} from '../../../shared/donation';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';

const projectIdSchema = z.uuid();

type DonationDraft = {
  frequency: DonationFrequency;
  amount: number | null;
  newsletterOptIn: boolean;
};

@Component({
  selector: 'app-donate',
  imports: [
    FormField,
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
  ],
  templateUrl: './donate.page.html',
  styleUrl: './donate.page.scss',
})
export class DonatePage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly document = inject(DOCUMENT);

  /** Set by Stripe's return URLs: `success` or `canceled`. */
  readonly status = input<string>();
  /** A project id from "Donate to this project" links. */
  readonly project = input<string>();

  private readonly projectId = computed(() => {
    const result = projectIdSchema.safeParse(this.project());
    return result.success ? result.data.toLowerCase() : undefined;
  });
  protected readonly projectLookup = trpcResource(
    this.trpc.public.getDonationProject.query,
    this.projectId,
    { autoRefresh: true }
  );
  /** The project this gift supports, once confirmed by the server. */
  protected readonly selectedProject = computed(() => {
    const project = this.projectLookup.value();
    return project && project.id === this.projectId() ? project : undefined;
  });
  /** A project link that is broken or names a project not taking gifts. */
  protected readonly projectUnavailable = computed(
    () =>
      this.project() !== undefined &&
      !this.projectLookup.isLoading() &&
      !this.selectedProject()
  );

  protected readonly presets = DONATION_PRESET_DOLLARS;
  protected readonly minDollars = DONATION_MIN_CENTS / 100;
  protected readonly draft = signal<DonationDraft>({
    frequency: 'one_time',
    amount: 50,
    newsletterOptIn: false,
  });
  protected readonly donationForm = form(this.draft, path => {
    required(path.amount);
    min(path.amount, DONATION_MIN_CENTS / 100);
    max(path.amount, DONATION_MAX_CENTS / 100);
  });
  protected readonly submitting = signal(false);
  protected readonly error = signal('');

  protected readonly submitLabel = computed(() => {
    const { amount, frequency } = this.draft();
    if (amount === null || this.donationForm().invalid()) return 'Donate';
    const formatted = amount.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    });
    return `Donate ${formatted}${frequency === 'monthly' ? ' monthly' : ''}`;
  });

  protected chooseAmount(amount: number): void {
    this.draft.update(draft => ({ ...draft, amount }));
  }

  protected async donate(event: Event): Promise<void> {
    event.preventDefault();
    const { amount, frequency, newsletterOptIn } = this.draft();
    if (
      amount === null ||
      this.donationForm().invalid() ||
      this.submitting() ||
      this.projectLookup.isLoading()
    )
      return;

    this.submitting.set(true);
    this.error.set('');
    const result = await trpcResult(
      this.trpc.public.createDonationCheckout.mutate,
      {
        amountCents: Math.round(amount * 100),
        frequency,
        projectId: this.selectedProject()?.id ?? null,
        newsletterOptIn,
      }
    );
    if (!result.ok) {
      this.error.set(
        result.error.message ||
          'Could not start the donation. Please try again.'
      );
      this.submitting.set(false);
      return;
    }
    this.document.location.assign(result.value.url);
  }
}
