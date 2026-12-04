// This page lets someone withdraw consent for a field report or photo.
import { afterNextRender, Component, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../utils/trpc.client';

@Component({
  selector: 'app-consent-withdrawal',
  imports: [FormField, MatButton, MatFormField, MatLabel, MatInput],
  template: `
    <main>
      <h1>Withdraw consent</h1>
      @if (token()) {
        <p>
          Confirm to withdraw permission for this item to appear on SRCA’s
          public website.
        </p>
        <button
          matButton="filled"
          type="button"
          [disabled]="busy() || withdrawn()"
          (click)="confirm()">
          Withdraw my consent
        </button>
      } @else {
        <p>
          Enter the email recorded when you or your guardian gave consent. We’ll
          email a confirmation link for the associated records.
        </p>
        <form (submit)="request($event)">
          <mat-form-field appearance="outline"
            ><mat-label>Email</mat-label
            ><input matInput type="email" [formField]="fields.email"
          /></mat-form-field>
          <button matButton="filled" type="submit" [disabled]="busy()">
            Send confirmation email
          </button>
        </form>
        <p>
          If an email was not recorded, contact an SRCA staff member to withdraw
          consent.
        </p>
      }
      <p role="status">{{ message() }}</p>
    </main>
  `,
  styles: `
    main {
      max-inline-size: 40rem;
      margin: auto;
      padding: 2rem 1rem;
    }
    h1 {
      font-size: 2rem;
      font-weight: 700;
      color: #0051ba;
    }
    p {
      margin-block: 1rem;
      line-height: 1.5;
    }
    form {
      display: grid;
      justify-items: start;
      gap: 1rem;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ConsentWithdrawalPage {
  private readonly trpc = inject(TRPC_CLIENT);
  protected readonly token = signal('');
  protected readonly fields = form(signal({ email: '' }));
  protected readonly busy = signal(false);
  protected readonly withdrawn = signal(false);
  protected readonly message = signal('');
  constructor() {
    afterNextRender(() => {
      const token = window.location.hash.slice(1);
      if (/^[a-f0-9]{64}$/.test(token)) {
        this.token.set(token);
        history.replaceState({}, '', window.location.pathname);
      }
    });
  }
  protected async request(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    const result = await trpcResult(
      this.trpc.public.requestConsentWithdrawal.mutate,
      { email: this.fields.email().value().trim() }
    );
    this.message.set(
      result.ok
        ? 'If this email matches a consent record, a confirmation email has been sent. Please also check your spam folder.'
        : 'The request could not be completed. Check your email address or try again later.'
    );
    this.busy.set(false);
  }
  protected async confirm(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    const result = await trpcResult(
      this.trpc.public.confirmConsentWithdrawal.mutate,
      { token: this.token() }
    );
    this.withdrawn.set(result.ok);
    this.message.set(
      result.ok
        ? 'Your consent has been withdrawn. The item is no longer available on the public website.'
        : 'This link could not be confirmed. Request another confirmation email.'
    );
    this.busy.set(false);
  }
}
