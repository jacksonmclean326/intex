// fhss-synced-file

import z from 'zod';
import { err, Result, ok } from '../../../../utils/result';
import {
  SimpleToken,
  TokenRequestError,
  statusToError,
  ClientRequestError,
  type ByuApiEnv,
} from './byu-api.types';
import { getBaseLogger } from '../../../utils/logger/logger';
import { getEnv } from '../../../../env';

export class ByuApiClient {
  private readonly apiUrl: string;
  private readonly credentialString: string;
  private _token: null | SimpleToken = null;

  constructor(env: ByuApiEnv) {
    const apiEnv = getEnv().ENVIRONMENT === 'prod' ? '' : '-sandbox';
    this.apiUrl = `https://api${apiEnv}.byu.edu`;
    this.credentialString = `${env.BYU_CLIENT_ID}:${env.BYU_CLIENT_SECRET}`;
  }

  /**
   * Requests a new BYU API OAuth token using client credentials.
   *
   * @returns A token payload without `created_time` on success, or a
   * `TokenRequestError` describing HTTP/status failures or unknown request errors.
   */
  private async requestApiToken(): Promise<
    Result<Omit<SimpleToken, 'created_time'>, TokenRequestError>
  > {
    try {
      const res = await fetch(`${this.apiUrl}/token`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${btoa(this.credentialString)}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
        }),
      });
      if (!res.ok) {
        return err(
          `"${statusToError(res.status)}" Error when requesting BYU api token` as const
        );
      }
      return ok(await res.json());
    } catch {
      return err(`"Unknown" Error when requesting BYU api token`);
    }
  }

  /**
   * Returns a valid access token for BYU API requests.
   *
   * Reuses the cached token while it is unexpired, otherwise requests a new token
   * and caches it with a local `created_time` for subsequent expiration checks.
   *
   * @returns A valid bearer token string or a propagated `TokenRequestError`.
   */
  private async getApiToken(): Promise<Result<string, TokenRequestError>> {
    if (
      this._token &&
      this._token.created_time + this._token.expires_in * 1000 > Date.now()
    ) {
      return ok(this._token.access_token);
    }

    const res = await this.requestApiToken();
    if (!res.ok) return res;

    this._token = { ...res.value, created_time: Date.now() };

    return ok(res.value.access_token);
  }

  async ping(): Promise<Result<void, TokenRequestError>> {
    const res = await this.requestApiToken();
    if (!res.ok) return err(res.error);
    return ok();
  }

  /**
   * Sends an authenticated GET request to a BYU API endpoint, validates the JSON
   * response with the provided Zod schema, and maps the validated payload into the
   * caller's desired return shape.
   *
   * This helper is used by account lookup methods that pass endpoint-specific
   * schemas and transformers (for example, selecting the first item or `null`).
   *
   * @typeParam S - Zod object schema used to validate the response body.
   * @typeParam T - Final transformed value returned on success.
   * @param url - Fully qualified BYU API URL to request.
   * @param schema - Zod schema expected for the response JSON body.
   * @param transformer - Function that converts validated response data into `T`.
   * @returns A `Result` containing transformed data or a `ClientRequestError`.
   * Returns token acquisition errors, HTTP status-derived errors, `'Bad Response Format'`
   * when validation fails, or `'Unknown'` for unexpected exceptions.
   */
  private async makeRequest<S extends z.ZodObject, T>(
    url: string,
    schema: S,
    transformer: (res: z.infer<S>) => T
  ): Promise<Result<T, ClientRequestError>> {
    const logger = getBaseLogger();
    try {
      const tokenRes = await this.getApiToken();
      if (!tokenRes.ok) return tokenRes;
      const headers = { Authorization: `Bearer ${tokenRes.value}` };

      logger.trace({ msg: 'Making BYU API request', url });
      const res = await fetch(url, { headers });
      if (!res.ok) {
        logger.error({
          msg: 'Error making BYU API request',
          status: `${res.status} ${res.statusText}`,
          url,
        });
        return err(statusToError(res.status));
      }

      const parseRes = schema.safeParse(await res.json());
      if (!parseRes.success) {
        logger.error({
          msg: 'Error parsing BYU API response',
          reason: parseRes.error.message,
        });
        return err('Bad Response Format');
      }

      const transformed = transformer(parseRes.data);
      return ok(transformed);
    } catch {
      return err('Unknown');
    }
  }

  async getStudentAccount(type: 'byu_id' | 'net_id', value: string) {
    return await this.makeRequest(
      `${this.apiUrl}/bdp/student_academics/records/active_student_contact/v1?${type}=${value}`,
      z.object({
        data: z.array(
          z.object({
            byu_id: z.string(),
            net_id: z.string(),
            preferred_name: z.string(),
            sort_name: z.string(),
            first_name: z.string(),
            last_name: z.string(),
            rest_of_name: z.string(),
            middle_name: z.string().nullable(),
            suffix: z.string().nullable(),
            preferred_last_name: z.string(),
            restricted_person_flag: z.boolean(),
            primary_phone_number: z.string(),
            primary_phone_number_country_code: z.string(),
            primary_phone_number_unlisted_flag: z.boolean(),
            student_email_address: z.string(),
            student_email_address_unlisted_flag: z.boolean(),
            updated_at: z.string(),
          })
        ),
      }),
      res => res.data.at(0) ?? null
    );
  }

  async getWorkerAccount(workerId: string) {
    return await this.makeRequest(
      `${this.apiUrl}/bdp/human_resources/worker/v1?worker_id=${workerId}`,
      z.object({
        data: z.array(
          z.object({
            worker_id: z.string(),
            first_name: z.string(),
            middle_name: z.string().nullable(),
            last_name: z.string(),
            preferred_first_name: z.string(),
            preferred_last_name: z.string(),
            company_id: z.string().nullable(),
            company_name: z.string().nullable(),
            worker_type_reference_id: z.string().nullable(),
            worker_type: z.string().nullable(),
            is_active: z.boolean().nullable(),
            continuous_service_date: z.string().nullable(),
            termination_date: z.string().nullable(),
            time_off_service_date: z.string().nullable(),
            work_phone_number: z.string().nullable(),
            work_email_address: z.string().nullable(),
            is_retired: z.boolean().nullable(),
            updated_at: z.string(),
          })
        ),
      }),
      res => res.data.at(0) ?? null
    );
  }

  async getPersonsAccount(type: 'byu_id' | 'net_id', value: string) {
    const valueSchema = z.object({ value: z.string() });
    return await this.makeRequest(
      `${this.apiUrl}/byuapi/persons/v4/?${type}s=${value}`,
      z.object({
        values: z.array(
          z.object({
            basic: z.object({
              byu_id: valueSchema.optional(),
              net_id: valueSchema,
              first_name: valueSchema,
              middle_name: valueSchema,
              surname: valueSchema,
              suffix: valueSchema,
              preferred_first_name: valueSchema,
              preferred_surname: valueSchema,
            }),
          })
        ),
      }),
      res => res.values.at(0)?.basic ?? null
    );
  }

  async getWorkerIdByuId(type: 'byu_id' | 'worker_id', value: string) {
    return await this.makeRequest(
      `${this.apiUrl}/bdp/iam/byuid_workerid/v1?${type}=${value}`,
      z.object({
        data: z.array(
          z.object({
            worker_id: z.string(),
            byu_id: z.string(),
          })
        ),
      }),
      res => res.data.at(0) ?? null
    );
  }

  async getWorkerNetId(workerId: string) {
    return await this.makeRequest(
      `${this.apiUrl}/bdp/iam/workerid_netid/v1?worker_id=${workerId}`,
      z.object({
        data: z.array(
          z.object({
            worker_id: z.string(),
            net_id: z.string(),
          })
        ),
      }),
      res => res.data.at(0) ?? null
    );
  }

  async getMajors(type: 'byu_id' | 'net_id', value: string) {
    return await this.makeRequest(
      `${this.apiUrl}/bdp/student_academics/records/student_prioritized_primary_program/v1/?${type}=${value}`,
      z.object({
        data: z.array(
          z.object({
            byu_id: z.string(),
            net_id: z.string(),
            preferred_name: z.string(),
            sort_name: z.string(),
            restricted_person_flag: z.boolean().nullable(),
            prioritized_primary_major: z.string().nullable(),
            prioritized_primary_major_emphasis: z.string().nullable(),
            applied_graduation_year_term: z.string().nullable(),
            cleared_to_graduate_flag: z.boolean().nullable(),
            updated_at: z.string(),
          })
        ),
      }),
      res => res.data
    );
  }

  async getClassEnrollment(type: 'byu_id' | 'net_id', value: string) {
    return await this.makeRequest(
      `${this.apiUrl}/bdp/student_academics/records/current_student_class_enrollments/v1/?${type}=${value}`,
      z.object({
        data: z.array(
          z.object({
            byu_id: z.string(),
            net_id: z.string(),
            preferred_name: z.string(),
            sort_name: z.string(),
            restricted_person_flag: z.boolean(),
            year_term: z.string(),
            curriculum_id: z.string(),
            title_code: z.string(),
            section_number: z.string(),
            teaching_area: z.string(),
            catalog_number: z.string(),
            catalog_suffix: z.string(),
            honors_flag: z.string(),
            semester_or_term: z.string(),
            credit_hours: z.string(),
            section_type: z.string(),
            lab_quiz_section: z.string(),
            withdraw_flag: z.boolean(),
            withdraw_date: z.string(),
            audit_flag: z.boolean(),
            class_repeated_flag: z.string(),
            date_added: z.string(),
            updated_at: z.string(),
          })
        ),
      }),
      res => res.data
    );
  }
}
