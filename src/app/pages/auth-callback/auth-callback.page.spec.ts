// These checks cover the handoff back from the sign-in provider.
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth/auth.service';
import { AuthCallbackPage } from './auth-callback.page';

describe('AuthCallbackPage', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    TestBed.resetTestingModule();
  });

  it('navigates to the requested route after authentication', async () => {
    const navigateByUrl = vi.fn().mockResolvedValue(true);
    const ready = vi.fn(async () => {
      window.history.replaceState({}, '', '/field?from=login');
      return {
        id: 'staff-id',
        cognitoSub: 'staff-sub',
        firstName: 'Field',
        lastName: 'Tester',
        email: null,
        roles: ['field_operator'],
        effectivePermissions: ['make_field_changes'],
      };
    });

    await TestBed.configureTestingModule({
      imports: [AuthCallbackPage],
      providers: [
        { provide: AuthService, useValue: { ready } },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    }).compileComponents();
    window.history.replaceState({}, '', '/auth/callback?code=test');

    const fixture = TestBed.createComponent(AuthCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(navigateByUrl).toHaveBeenCalledWith('/field?from=login');
  });

  it('navigates to the system login error when the session is rejected', async () => {
    const navigateByUrl = vi.fn().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [AuthCallbackPage],
      providers: [
        {
          provide: AuthService,
          useValue: { ready: vi.fn().mockResolvedValue(null) },
        },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AuthCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(navigateByUrl).toHaveBeenCalledWith('/auth-error');
  });

  it('navigates to the system login error when callback processing fails', async () => {
    const navigateByUrl = vi.fn().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [AuthCallbackPage],
      providers: [
        {
          provide: AuthService,
          useValue: {
            ready: vi.fn().mockRejectedValue(new Error('Invalid callback')),
          },
        },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AuthCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(navigateByUrl).toHaveBeenCalledWith('/auth-error');
  });
});
