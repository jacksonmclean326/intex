import { inquiryRouter } from './inquiry.routes';
import { ourWorkRouter } from './our-work.routes';
import { getPageInfo } from './public/get-page-info';
import { saveAboutPage } from './admin/save-about-page';
import { router } from './trpc';

export const appRouter = router({
  inquiry: inquiryRouter,
  ourWork: ourWorkRouter,
  public: {
    getPageInfo,
  },
  admin: {
    saveAboutPage,
  },
});
