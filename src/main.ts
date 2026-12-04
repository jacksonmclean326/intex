// INTeX project, Fall 2026 — Solomon Rising and Care.
// Authors: Drew Gladwell, Adam Halliday, Jackson McLean, and Ashby Richardson.
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, appConfig).catch((err: unknown) => {
  console.error(err);
});
