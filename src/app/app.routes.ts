import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home.page';
import { DefaultLayout } from './layouts/default/default.layout';
import { SystemPage } from './pages/system/system.page';
import { featureMatch } from './guards/system/feature/feature.match';
import { SeedingPage } from './pages/seeding/seeding.page';

export const routes: Routes = [
  {
    path: '',
    component: DefaultLayout,
    children: [
      { path: '', pathMatch: 'full', component: HomePage },
      {
        path: 'seed',
        component: SeedingPage,
        canMatch: [featureMatch('FEATURE_SEEDING')],
      },
      { path: '**', component: SystemPage },
    ],
  },
];
