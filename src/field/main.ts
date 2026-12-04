// Starts the field reporting app in the browser.
import { bootstrapApplication } from '@angular/platform-browser';
import { FieldAppComponent } from './root.component';
import { fieldAppConfig } from './app.config';

bootstrapApplication(FieldAppComponent, fieldAppConfig).catch(
  (error: unknown) => {
    console.error(error);
  }
);
