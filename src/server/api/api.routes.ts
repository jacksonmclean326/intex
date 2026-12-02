import { inquiryRouter } from './inquiry.routes';
import { ourWorkRouter } from './our-work.routes';
import { getPageInfo } from './public/get-page-info';
import { saveAboutPage } from './admin/save-about-page';
import { inquiriesAdminRouter } from './admin/inquiries.routes';
import { fieldReportsAdminRouter } from './admin/field-reports.routes';
import { projectsAdminRouter } from './admin/projects.routes';
import { usersAdminRouter } from './admin/users.routes';
import { router } from './trpc';

export const appRouter = router({
  inquiry: inquiryRouter,
  ourWork: ourWorkRouter,
  public: {
    getPageInfo,
  },
  admin: {
    saveAboutPage,
    inquiries: inquiriesAdminRouter,
    fieldReports: fieldReportsAdminRouter,
    projects: projectsAdminRouter,
    users: usersAdminRouter,
  },
});
