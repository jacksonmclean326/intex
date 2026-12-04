// These checks cover sign-in state, permissions, and offline field access.
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';

const staffUser = {
  id: 'test-staff',
  cognitoSub: 'test-subject',
  firstName: 'Field',
  lastName: 'Tester',
  email: null,
  roles: ['field_operator'],
  effectivePermissions: ['make_field_changes'],
};

describe('AuthService', () => {
  let session: unknown;

  beforeEach(() => {
    localStorage.clear();
    session = null;
    localStorage.setItem('dev_proxy_access_token', 'test-token');
    localStorage.setItem(
      'dev_proxy_access_expires',
      String(Date.now() + 3_600_000)
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (url: unknown) =>
          new Response(
            JSON.stringify(
              String(url) === '/sys/auth-config'
                ? { mode: 'dev-proxy' }
                : session
            ),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      )
    );
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('creates the service and denies an empty session', async () => {
    const service = TestBed.inject(AuthService);
    await service.ready();
    expect(service.authenticated()).toBe(false);
    expect(service.effectivePermissions().size).toBe(0);
  });

  it('accepts a valid staff session and enables offline field access', async () => {
    session = staffUser;
    const service = TestBed.inject(AuthService);
    await service.ready();
    expect(service.authenticated()).toBe(true);
    expect(service.effectivePermissions().has('make_field_changes')).toBe(true);
    expect(service.authorizeOfflineFieldAccess()).toBe(true);
  });

  it('ignores roles and permissions this app version does not know', async () => {
    session = {
      ...staffUser,
      roles: ['field_operator', 'role-added-later'],
      effectivePermissions: ['make_field_changes', 'permission-added-later'],
    };
    const service = TestBed.inject(AuthService);
    await service.ready();
    expect(service.authenticated()).toBe(true);
    expect([...service.roles()]).toEqual(['field_operator']);
    expect([...service.effectivePermissions()]).toEqual(['make_field_changes']);
    expect(service.authorizeOfflineFieldAccess()).toBe(true);
  });

  it('signs in a user whose only role is unknown without granting access', async () => {
    session = {
      ...staffUser,
      roles: ['role-added-later'],
      effectivePermissions: ['permission-added-later'],
    };
    const service = TestBed.inject(AuthService);
    await service.ready();
    expect(service.authenticated()).toBe(true);
    expect(service.roles().size).toBe(0);
    expect(service.effectivePermissions().size).toBe(0);
    expect(service.authorizeOfflineFieldAccess()).toBe(false);
  });

  it.each([
    { ...staffUser, roles: 'field_operator' },
    { ...staffUser, effectivePermissions: null },
    { ...staffUser, firstName: null },
  ])('denies malformed session data: %j', async invalid => {
    session = invalid;
    const service = TestBed.inject(AuthService);
    await service.ready();
    expect(service.authenticated()).toBe(false);
    expect(service.effectivePermissions().size).toBe(0);
    expect(service.authorizeOfflineFieldAccess()).toBe(false);
  });

  it('preserves offline access during an outage and expires it after seven days', async () => {
    session = staffUser;
    const service = TestBed.inject(AuthService);
    await service.ready();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
    await service.update();
    expect(service.fieldConnectionUnavailable()).toBe(true);
    expect(service.authorizeOfflineFieldAccess()).toBe(true);
    vi.spyOn(Date, 'now').mockReturnValue(
      Date.now() + 7 * 24 * 60 * 60 * 1000 + 1
    );
    expect(service.authorizeOfflineFieldAccess()).toBe(false);
  });
});
