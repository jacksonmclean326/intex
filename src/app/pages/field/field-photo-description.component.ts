// Photo descriptions stay attached to the right image while a report is edited.
import { Component, model } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';

@Component({
  selector: 'app-field-photo-description',
  imports: [FormField, MatFormField, MatInput, MatLabel],
  template: `<mat-form-field appearance="outline"
    ><mat-label>Photo description</mat-label
    ><input matInput [formField]="field"
  /></mat-form-field>`,
  styles: `
    :host,
    mat-form-field {
      display: block;
      inline-size: 100%;
    }
  `,
})
export class FieldPhotoDescriptionComponent {
  readonly description = model('');
  protected readonly field = form(this.description);
}
