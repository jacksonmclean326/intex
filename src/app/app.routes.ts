import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home.page';
import { DefaultLayout } from './layouts/default/default.layout';
import { SystemPage } from './pages/system/system.page';
import { AboutPage } from './pages/about/about.page';
import { AdminLayout } from './layouts/admin/admin.layout';
import { permissionGuard } from './guards/system/permission/permission.guard';
import { GetInvolvedPage } from './pages/get-involved/get-involved.page';
import { ContactPage } from './pages/contact/contact.page';
import { FieldPage } from './pages/field/field.page';
import { PrivacyPage } from './pages/privacy/privacy.page';
import { AccountabilityPage } from './pages/accountability/accountability.page';
import { FieldReportsAdminPage } from './pages/admin/field-reports/field-reports.page';
import { ProjectsAdminPage } from './pages/admin/projects/projects.page';
import { UsersAdminPage } from './pages/admin/users/users.page';
import { pillars } from './pages/our-work/pillars';

const loadPillarPage = () =>
  import('./pages/pillar/pillar.page').then(m => m.PillarPage);

const pillarRoutes: Routes = Object.values(pillars).map(({ slug, name }) => ({
  path: slug,
  title: name,
  data: { pillarSlug: slug },
  loadComponent: loadPillarPage,
}));

export const routes: Routes = [
  {
    path: 'field',
    component: FieldPage,
    canActivate: [permissionGuard(['make_field_changes'])],
  },
  {
    path: '',
    component: DefaultLayout,
    children: [
      { path: '', pathMatch: 'full', component: HomePage },
      { path: 'about', component: AboutPage },
      { path: 'get-involved', component: GetInvolvedPage },
      { path: 'contact', component: ContactPage },
      { path: 'privacy-notice', component: PrivacyPage },
      { path: 'accountability-report', component: AccountabilityPage },
      ...pillarRoutes,
      {
        path: 'our-work',
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./pages/our-work/our-work.page').then(m => m.OurWorkPage),
          },
          {
            path: 'privacy-notice',
            pathMatch: 'full',
            redirectTo: '/privacy-notice',
          },
          {
            path: 'accountability-report',
            pathMatch: 'full',
            redirectTo: '/accountability-report',
          },
          {
            path: ':pillarSlug',
            loadComponent: loadPillarPage,
          },
        ],
      },
      {
        path: 'project/:projectId',
        loadComponent: () =>
          import('./pages/project/project.page').then(m => m.ProjectPage),
      },
      {
        path: 'admin',
        component: AdminLayout,
        children: [
          {
            path: 'inquiries',
            loadComponent: () =>
              import('./pages/manage-inquiries/manage-inquiries.page').then(
                module => module.ManageInquiriesPage
              ),
            canActivate: [permissionGuard(['manage_inquiries'])],
          },
          {
            path: 'field-reports',
            loadComponent: () =>
              import('./pages/admin/field-reports/field-reports.page').then(
                module => module.FieldReportsAdminPage
              ),
            canActivate: [permissionGuard(['approve_field_changes'])],
          },
          {
            path: 'projects',
            loadComponent: () =>
              import('./pages/admin/projects/projects.page').then(
                module => module.ProjectsAdminPage
              ),
            canActivate: [permissionGuard(['approve_field_changes'])],
          },
          {
            path: 'users',
            loadComponent: () =>
              import('./pages/admin/users/users.page').then(
                module => module.UsersAdminPage
              ),
            canActivate: [
              permissionGuard(
                ['manage_inquiries', 'approve_field_changes'],
                true
              ),
            ],
          },
          {
            path: '',
            pathMatch: 'full',
            redirectTo: 'inquiries',
          },
        ],
      },
      { path: '**', component: SystemPage },
    ],
  },
];
