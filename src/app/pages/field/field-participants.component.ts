import { Component, inject, input, output, signal } from '@angular/core';
import { z } from 'zod';
import { fieldNewParticipantSchema } from '../../../shared/field-report';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import {
  participantCodeAlphabet,
  participantRegistrationSchema,
  participantSearchSchema,
} from '../../../shared/field-participant';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';

function newParticipantCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte =>
    participantCodeAlphabet.charAt(byte % participantCodeAlphabet.length)
  ).join('');
}

@Component({
  selector: 'app-field-participants',
  imports: [FormField, MatButton, MatFormField, MatInput, MatLabel],
  templateUrl: './field-participants.component.html',
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
    }
    mat-form-field {
      inline-size: 100%;
    }
    summary {
      cursor: pointer;
      margin-block-end: 0.75rem;
    }
    ul {
      padding-inline-start: 1.25rem;
    }
    li button {
      max-inline-size: 100%;
      min-block-size: 2.75rem;
      block-size: auto;
      padding-block: 0.5rem;
      text-align: start;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  `,
})
export class FieldParticipantsComponent {
  readonly online = input(true);
  readonly registered = output<z.infer<typeof fieldNewParticipantSchema>>();
  readonly codeSelected = output<string>();
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly searchTerm = signal<string | undefined>(undefined);
  private readonly values = signal({
    search: '',
    displayName: '',
    username: '',
    email: '',
  });
  private code = newParticipantCode();
  protected readonly fields = form(this.values);
  protected readonly matches = trpcResource(
    this.trpc.field.findParticipants.query,
    this.searchTerm,
    { autoRefresh: true }
  );
  protected readonly issuing = signal(false);
  protected readonly issueMessage = signal('');

  protected search(event?: Event): void {
    event?.preventDefault();
    const search = participantSearchSchema.safeParse(this.values().search);
    if (!search.success) return;
    if (search.data === this.searchTerm()) {
      void this.matches.refresh();
    } else {
      this.searchTerm.set(search.data);
    }
  }

  protected async issue(): Promise<void> {
    if (this.issuing()) return;
    const { displayName, username, email } = this.values();
    const result = participantRegistrationSchema.safeParse({
      code: this.code,
      displayName,
      username,
      email,
    });
    if (!result.success) {
      this.issueMessage.set(
        'Enter a name and check the email address if provided.'
      );
      return;
    }

    this.issuing.set(true);
    this.issueMessage.set('');
    try {
      if (!this.online()) {
        this.registered.emit(result.data);
        this.codeSelected.emit(result.data.code);
        this.issueMessage.set(
          `Give ${result.data.code} to the participant. Registration will upload with this report.`
        );
        this.values.update(values => ({
          ...values,
          displayName: '',
          username: '',
          email: '',
        }));
        this.code = newParticipantCode();
        return;
      }
      const response = await trpcResult(
        this.trpc.field.registerParticipant.mutate,
        { code: this.code, displayName, username, email }
      );
      if (!response.ok) {
        this.issueMessage.set(
          'The code could not be issued. Search for the participant or try again.'
        );
        return;
      }
      this.codeSelected.emit(response.value.code);
      this.issueMessage.set(
        `Give ${response.value.code} to the participant to reuse on future visits.`
      );
      this.values.update(values => ({
        ...values,
        displayName: '',
        username: '',
        email: '',
      }));
      this.code = newParticipantCode();
    } finally {
      this.issuing.set(false);
    }
  }

  protected select(code: string): void {
    this.codeSelected.emit(code);
  }
}
