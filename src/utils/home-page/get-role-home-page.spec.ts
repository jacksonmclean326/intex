// fhss-synced-file

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '../../db/schema/user';
import { getRoleHomePage } from './get-role-home-page';

let mockDefaultHomePages: Partial<Record<Role, string>>;

vi.mock('../../security', () => ({
  get DEFAULT_HOME_PAGES() {
    return mockDefaultHomePages;
  },
}));

describe('getRoleHomePage', () => {
  beforeEach(() => {
    mockDefaultHomePages = {
      admin: '/admin',
    };
  });

  it('returns the home page for a matching role', () => {
    expect(getRoleHomePage(['admin'])).toBe('/admin');
  });

  it('returns undefined if roles array is empty', () => {
    expect(getRoleHomePage([])).toBeUndefined();
  });

  it('returns undefined if role has no configured home page', () => {
    mockDefaultHomePages = {};

    expect(getRoleHomePage(['admin'])).toBeUndefined();
  });

  it('handles duplicate roles', () => {
    expect(getRoleHomePage(['admin', 'admin'])).toBe('/admin');
  });

  it('uses the configured home page path', () => {
    mockDefaultHomePages = {
      admin: '/dashboard/admin',
    };

    expect(getRoleHomePage(['admin'])).toBe('/dashboard/admin');
  });
});
