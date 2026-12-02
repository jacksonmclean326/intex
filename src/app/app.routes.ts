import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home.page';
import { DefaultLayout } from './layouts/default/default.layout';
import { SystemPage } from './pages/system/system.page';
import { AboutPage } from './pages/about/about.page';
import { AdminLayout } from './layouts/admin/admin.layout';
import { ManageInquiriesPage } from './pages/manage-inquiries/manage-inquiries.page';
import { permissionGuard } from './guards/system/permission/permission.guard';
import { GetInvolvedPage } from './pages/get-involved/get-involved.page';
import { ContactPage } from './pages/contact/contact.page';
import { OurWorkPage } from './pages/our-work/our-work.page';
import { ProjectPage } from './pages/project/project.page';
import { FieldPage } from './pages/field/field.page';
import { PrivacyPage } from './pages/privacy/privacy.page';
import { AccountabilityPage } from './pages/accountability/accountability.page';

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
      { path: 'our-work', component: OurWorkPage },
      { path: 'privacy-notice', component: PrivacyPage },
      { path: 'accountability-report', component: AccountabilityPage },
      { path: 'project/:projectId', component: ProjectPage },
      {
        path: 'admin',
        component: AdminLayout,
        children: [
          {
            path: 'inquiries',
            component: ManageInquiriesPage,
            canActivate: [permissionGuard(['manage_inquiries'])],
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
