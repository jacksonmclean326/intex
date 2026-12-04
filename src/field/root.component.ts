// Root component for the standalone field reporting app.
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'field-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class FieldAppComponent {}
