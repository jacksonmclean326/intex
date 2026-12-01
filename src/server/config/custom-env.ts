// fhss-config-file

import z from 'zod';

/**
 * This object can be used to parse custom variables from the env file.
 * Schema properties placed here will be included in the global env.
 *
 * @example
 * ```typescript
 * export const customEnv = z.object({
 *   DEADLINE: z.string(),
 *   APPLICATION_LIMIT: z.preprocess(val => Number(val), z.number()),
 * })
 */
export const customEnv = z.object({});
