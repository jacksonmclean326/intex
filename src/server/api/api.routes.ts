import { getPageInfo } from './public/get-page-info';
import { router } from './trpc';

export const appRouter = router({
  public: {
    getPageInfo,
  },
});
