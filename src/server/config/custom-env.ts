// Loads and validates the environment before server configuration is used.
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
export const customEnv = z.object({
  TURNSTILE_SITE_KEY: z.string().min(1).optional(),
  TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.1-flash-lite'),
  GEMINI_FALLBACK_MODEL: z.string().min(1).default('gemini-3.8-flash'),
});
