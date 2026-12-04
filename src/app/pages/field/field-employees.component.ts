// Staff can add and review the people connected to a field report here.
import { Component, effect, inject, input, model, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { z } from 'zod';
import { fieldEmployeeSchema } from '../../../shared/field-report';
import { AuthService } from '../../services/auth/auth.service';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { FieldDraftStore } from './field-draft-store';

type Employee = z.infer<typeof fieldEmployeeSchema>;

@Component({
  selector: 'app-field-employees',
  imports: [
    FormField,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatLabel,
    MatInput,
  ],
  template: `
    <fieldset>
      <legend>Employees who worked on this project</legend>
      @for (employee of combinedRoster(); track employee.id) {
        <mat-checkbox
          [checked]="selected(employee.id)"
          (change)="toggle(employee, $event.checked)">
          {{ employee.firstName }} {{ employee.lastName }}
        </mat-checkbox>
      }
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      <details>
        <summary>Add an employee for review</summary>
        <mat-form-field
          appearance="outline"
          [class.required-field-invalid]="
            message() === 'Required field: Please fill out this box.'
          "
          ><mat-label>First name</mat-label
          ><input matInput [formField]="fields.firstName"
        /></mat-form-field>
        <mat-form-field appearance="outline"
          ><mat-label>Last name</mat-label
          ><input matInput [formField]="fields.lastName"
        /></mat-form-field>
        <button matButton type="button" (click)="add()">
          Add to this report
        </button>
      </details>
    </fieldset>
  `,
  styles: `
    fieldset {
      display: grid;
      gap: 0.5rem;
      border: 0;
      padding: 0;
      margin: 0;
      min-inline-size: 0;
    }
    legend {
      font-weight: 700;
    }
    mat-checkbox {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    details {
      margin-block: 0.5rem;
    }
    summary {
      cursor: pointer;
      margin-block-end: 1rem;
    }
    mat-form-field {
      display: block;
    }
    mat-form-field.required-field-invalid {
      border-radius: 0.375rem;
      outline: 2px solid #e61744;
      outline-offset: -1px;
    }
  `,
})
export class FieldEmployeesComponent {
  readonly projectId = input.required<string>();
  readonly employees = model<Employee[]>([]);
  private readonly auth = inject(AuthService);
  private readonly store = inject(FieldDraftStore);
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly roster = signal<Employee[]>([]);
  private readonly names = signal({ firstName: '', lastName: '' });
  protected readonly fields = form(this.names);
  protected readonly message = signal('');

  constructor() {
    effect(onCleanup => {
      const project = this.projectId();
      const user = this.auth.fieldUserId();
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      this.roster.set([]);
      this.message.set('');
      if (!user || !project) return;
      void this.load(user, project)
        .then(roster => {
          if (!cancelled) {
            this.roster.set(roster);
            if (!roster.length)
              this.message.set(
                'No employees are in the saved roster for this project. You can add an employee for review.'
              );
          }
        })
        .catch(() => {
          if (!cancelled)
            this.message.set(
              'The roster is unavailable. Add the people who worked to this report.'
            );
        });
    });
  }

  protected combinedRoster(): Employee[] {
    return [
      ...new Map(
        [...this.roster(), ...this.employees()].map(employee => [
          employee.id,
          employee,
        ])
      ).values(),
    ];
  }
  protected selected(id: string): boolean {
    return this.employees().some(employee => employee.id === id);
  }
  protected toggle(employee: Employee, checked: boolean): void {
    this.employees.update(employees =>
      checked
        ? [...employees.filter(item => item.id !== employee.id), employee]
        : employees.filter(item => item.id !== employee.id)
    );
  }
  protected add(): void {
    const parsed = fieldEmployeeSchema.safeParse({
      id: crypto.randomUUID(),
      ...this.names(),
    });
    if (!parsed.success) {
      this.message.set(
        this.names().firstName.trim()
          ? 'Check the employee details and try again.'
          : 'Required field: Please fill out this box.'
      );
      return;
    }
    this.toggle(parsed.data, true);
    this.names.set({ firstName: '', lastName: '' });
    this.message.set(
      'The administrator will review this employee with the report.'
    );
  }
  private async load(userId: string, projectId: string): Promise<Employee[]> {
    if (navigator.onLine) {
      const result = await trpcResult(
        this.trpc.field.listEmployees.query,
        projectId
      );
      if (result.ok) {
        const roster = result.value.map(employee => ({
          ...employee,
          firstName: employee.firstName ?? 'Unnamed employee',
          lastName: employee.lastName ?? '',
        }));
        await this.store.saveRoster(userId, projectId, roster);
        return roster;
      }
    }
    return this.store.loadRoster(userId, projectId);
  }
}
