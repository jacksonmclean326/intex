import { CronJob } from 'cron';

export const cronJobFactories: (() => CronJob)[] = [];
