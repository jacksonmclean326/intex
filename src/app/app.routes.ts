// The route table keeps public pages, staff tools, and field reporting in one place.
import { Routes } from '@angular/router';
import { permissionGuard } from './guards/system/permission/permission.guard';
import { fieldGuard } from './guards/system/permission/field.guard';
import { FieldPage } from './pages/field/field.page';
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
    path: 'auth/callback',
    loadComponent: () =>
      import('./pages/auth-callback/auth-callback.page').then(
        m => m.AuthCallbackPage
      ),
  },
  {
    path: 'field',
    component: FieldPage,
    canActivate: [fieldGuard],
  },
  {
    path: '',
    loadComponent: () =>
      import('./layouts/default/default.layout').then(m => m.DefaultLayout),
    children: [
      {
        path: 'donate',
        title: 'Donate',
        loadComponent: () =>
          import('./pages/donate/donate.page').then(m => m.DonatePage),
      },
      {
        path: 'consent-withdrawal',
        loadComponent: () =>
          import('./pages/field/consent-withdrawal.page').then(
            m => m.ConsentWithdrawalPage
          ),
      },
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./pages/home/home.page').then(m => m.HomePage),
      },
      {
        path: 'about',
        loadComponent: () =>
          import('./pages/about/about.page').then(m => m.AboutPage),
      },
      {
        path: 'get-involved',
        loadComponent: () =>
          import('./pages/get-involved/get-involved.page').then(
            m => m.GetInvolvedPage
          ),
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('./pages/contact/contact.page').then(m => m.ContactPage),
      },
      {
        path: 'inquiries',
        pathMatch: 'full',
        redirectTo: '/admin/inquiries',
      },
      {
        path: 'privacy-notice',
        loadComponent: () =>
          import('./pages/privacy/privacy.page').then(m => m.PrivacyPage),
      },
      {
        path: 'accountability-report',
        loadComponent: () =>
          import('./pages/accountability/accountability.page').then(
            m => m.AccountabilityPage
          ),
      },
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
        path: 'field-report/:reportId',
        loadComponent: () =>
          import('./pages/field-report-source/field-report-source.page').then(
            m => m.FieldReportSourcePage
          ),
      },
      {
        path: 'admin',
        loadComponent: () =>
          import('./layouts/admin/admin.layout').then(m => m.AdminLayout),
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
            path: 'donations',
            loadComponent: () =>
              import('./pages/admin/donations/donations.page').then(
                module => module.DonationsAdminPage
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
            path: 'newsletter',
            loadComponent: () =>
              import('./pages/admin/newsletter/newsletter.page').then(
                module => module.NewsletterAdminPage
              ),
            canActivate: [
              permissionGuard(
                ['manage_inquiries', 'approve_field_changes'],
                true
              ),
            ],
          },
          {
            path: 'audit-log',
            loadComponent: () =>
              import('./pages/admin/audit-log/audit-log.page').then(
                module => module.AuditLogAdminPage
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
      {
        path: '**',
        loadComponent: () =>
          import('./pages/system/system.page').then(m => m.SystemPage),
      },
    ],
  },
];
