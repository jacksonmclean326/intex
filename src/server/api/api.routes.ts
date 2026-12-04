// The root router connects public procedures with staff and field routers.
import { recordOptionsAdminRouter } from './admin/record-options.routes';
import { inquiryRouter } from './inquiry.routes';
import { listFieldProjects } from './field/list-field-projects';
import { ourWorkRouter } from './our-work.routes';
import { getHomeImpact } from './public/get-home-impact';
import { createDonationCheckout } from './public/create-donation-checkout';
import { getDonationProject } from './public/get-donation-project';
import { donationsAdminRouter } from './admin/donations.routes';
import { getPageInfo } from './public/get-page-info';
import { saveAboutPage } from './admin/save-about-page';
import { saveHomePage } from './admin/save-home-page';
import { saveWorkPage } from './admin/save-work-page';
import { inquiriesAdminRouter } from './admin/inquiries.routes';
import { fieldReportsAdminRouter } from './admin/field-reports.routes';
import { projectsAdminRouter } from './admin/projects.routes';
import { usersAdminRouter } from './admin/users.routes';
import { newsletterAdminRouter } from './admin/newsletter.routes';
import { auditLogAdminRouter } from './admin/audit-log.routes';
import { saveGetInvolvedPage } from './admin/save-get-involved-page';
import { router } from './trpc';
import { submitFieldReport } from './field/submit-report';
import { listFieldReports } from './field/list-reports';
import { listFieldEmployees } from './field/list-employees';
import { getFieldReport } from './field/get-report';
import { fieldReportReceipt } from './field/report-receipt';
import { fieldPublicResults } from './field/public-results';
import {
  requestConsentWithdrawal,
  confirmConsentWithdrawal,
} from './field/consent-withdrawal';

export const appRouter = router({
  field: {
    getReport: getFieldReport,
    reportReceipt: fieldReportReceipt,
    submitReport: submitFieldReport,
    listReports: listFieldReports,
    listEmployees: listFieldEmployees,
    listProjects: listFieldProjects,
  },
  inquiry: inquiryRouter,
  ourWork: ourWorkRouter,
  public: {
    getHomeImpact,
    createDonationCheckout,
    getDonationProject,
    requestConsentWithdrawal,
    confirmConsentWithdrawal,
    fieldResults: fieldPublicResults,
    getPageInfo,
  },
  admin: {
    saveAboutPage,
    saveHomePage,
    saveWorkPage,
    inquiries: inquiriesAdminRouter,
    donations: donationsAdminRouter,
    fieldReports: fieldReportsAdminRouter,
    projects: projectsAdminRouter,
    recordOptions: recordOptionsAdminRouter,
    users: usersAdminRouter,
    newsletter: newsletterAdminRouter,
    auditLog: auditLogAdminRouter,
    saveGetInvolvedPage,
  },
});
