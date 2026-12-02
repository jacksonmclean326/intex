import { inquiryRouter } from './inquiry.routes';
import { ourWorkRouter } from './our-work.routes';
import { router } from './trpc';

export const appRouter = router({
  inquiry: inquiryRouter,
  ourWork: ourWorkRouter,
});
