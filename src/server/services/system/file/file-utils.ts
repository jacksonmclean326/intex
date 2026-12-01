// fhss-synced-file

/**
 * Determines if the provided error object represents an S3 "Not Found" error.
 *
 * This function checks if the error object has a `name` property equal to `'NotFound'`
 * or a `$metadata.httpStatusCode` property equal to `404`, which are common indicators
 * of a "Not Found" error from AWS S3 SDK responses.
 *
 * @param err - The error object to check.
 * @returns `true` if the error is identified as an S3 "Not Found" error, otherwise `false`.
 */
export function isS3NotFoundError(
  err: unknown
): err is { name?: string; $metadata?: { httpStatusCode?: number } } {
  if (typeof err !== 'object' || err === null) return false;

  const maybeErr = err as Record<string, unknown>;

  const name =
    typeof maybeErr['name'] === 'string' ? maybeErr['name'] : undefined;

  const isNameNotFound = name === 'NotFound' || name === 'NoSuchKey';

  const status = (() => {
    const meta = maybeErr['$metadata'];
    if (typeof meta !== 'object' || meta === null) return undefined;
    const code = (meta as Record<string, unknown>)['httpStatusCode'];
    return typeof code === 'number' ? code : undefined;
  })();

  const isStatus404 = status === 404;

  return isNameNotFound || isStatus404;
}
