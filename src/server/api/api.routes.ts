import { inquiryRouter } from './inquiry.routes';
import { getPageInfo } from './public/get-page-info';
import { router } from './trpc';

export const appRouter = router({
  inquiry: inquiryRouter,
  public: {
    getPageInfo,
  },
});
