import { inquiryRouter } from './inquiry.routes';
import { router } from './trpc';

export const appRouter = router({ inquiry: inquiryRouter });
