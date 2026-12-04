// The field app has its own route and provider setup for staff reporting.
import {
  ApplicationConfig,
  importProvidersFrom,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { isDevMode } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideTrpc } from '../app/utils/trpc.client';
import { FieldPage } from '../app/pages/field/field.page';
import { fieldGuard } from '../app/guards/system/permission/field.guard';

const routes = [{ path: '', component: FieldPage, canActivate: [fieldGuard] }];

export const fieldAppConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(routes),
    provideTrpc(),
    provideNativeDateAdapter(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      scope: '/field/',
      updateViaCache: 'none',
    }),
    importProvidersFrom(MatIconModule),
  ],
};
