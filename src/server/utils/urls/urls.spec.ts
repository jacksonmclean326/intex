// fhss-synced-file

import { describe, it, expect } from 'vitest';
import { forceRelativeUri } from './urls';

describe('forceRelativeUri', () => {
  it('returns undefined for undefined input', () => {
    expect(forceRelativeUri(undefined)).toBeUndefined();
  });

  it('returns undefined for empty string', () => {
    expect(forceRelativeUri('')).toBeUndefined();
    expect(forceRelativeUri(' ')).toBeUndefined();
  });

  it('returns the same string for a simple relative path', () => {
    expect(forceRelativeUri('/foo/bar')).toBe('/foo/bar');
  });

  it('allows omitting the first "/"', () => {
    expect(forceRelativeUri('foo/bar')).toBe('/foo/bar');
  });

  it('returns the same string for a relative path with query and hash', () => {
    expect(forceRelativeUri('/foo/bar?baz=1#section')).toBe(
      '/foo/bar?baz=1#section'
    );
  });

  it('returns undefined for an absolute URL', () => {
    expect(forceRelativeUri('https://example.com/foo')).toBeUndefined();
    expect(forceRelativeUri('http://example.com/foo')).toBeUndefined();
  });

  it('returns undefined for protocol-relative URLs', () => {
    expect(forceRelativeUri('//example.com/foo')).toBeUndefined();
  });

  it('returns undefined for invalid URIs', () => {
    expect(forceRelativeUri('http://')).toBeUndefined();
    expect(forceRelativeUri('://invalid')).toBeUndefined();
  });

  it('blocks relative paths with dot segments', () => {
    expect(forceRelativeUri('./foo/bar')).toBeUndefined();
    expect(forceRelativeUri('../foo/bar')).toBeUndefined();
  });

  it('ignores home redirect', () => {
    expect(forceRelativeUri('/')).toBeUndefined();
    expect(forceRelativeUri('/ ')).toBeUndefined();
    expect(forceRelativeUri(' / ')).toBeUndefined();
  });
});
