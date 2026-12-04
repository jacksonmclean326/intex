// Wraps fetch calls in a result shape so pages can handle failures consistently.
import { err, ok, Result } from '../../../utils/result';
import { FetchError } from './fetchResult.types';

const REFRESH_URL = '/auth/refresh';
let refreshPromise: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  refreshPromise ??= fetch(REFRESH_URL, {
    method: 'POST',
  })
    .then(res => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

async function toHttpError(res: Response): Promise<FetchError> {
  const message = await res.text().catch(() => res.statusText);
  return { kind: 'http', code: res.status, message };
}

export async function fetchResult(
  input: string | URL | Request,
  init?: RequestInit
): Promise<Result<Response, FetchError>> {
  try {
    const retryInput = input instanceof Request ? input.clone() : input;

    let response = await fetch(input, init);

    if (response.status === 401 && (await refreshSession())) {
      response = await fetch(retryInput, init);
    }

    return response.ok ? ok(response) : err(await toHttpError(response));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return err({ kind: 'aborted', message: 'Request aborted' });
    }
    return err({
      kind: 'network',
      message:
        error instanceof Error ? error.message : 'Network request failed',
    });
  }
}
