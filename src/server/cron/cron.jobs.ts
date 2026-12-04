// Scheduled jobs are registered here so startup can decide which ones to run.
import { CronJob } from 'cron';

export const cronJobFactories: (() => CronJob)[] = [];
