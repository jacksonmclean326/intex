import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home.page';
import { DefaultLayout } from './layouts/default/default.layout';
import { SystemPage } from './pages/system/system.page';
import { AboutPage } from './pages/about/about.page';
import { AdminLayout } from './layouts/admin/admin.layout';
import { ManageInquiriesPage } from './pages/manage-inquiries/manage-inquiries.page';
import { permissionGuard } from './guards/system/permission/permission.guard';

export const routes: Routes = [
  {
    path: '',
    component: DefaultLayout,
    children: [
      { path: '', pathMatch: 'full', component: HomePage },
      { path: 'about', component: AboutPage },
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
