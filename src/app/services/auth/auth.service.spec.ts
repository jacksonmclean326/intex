// fhss-synced-file

import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    // Mock fetch to avoid network calls during service construction.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: () => null }));

    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should reset auth state when whoAmI returns null', async () => {
    await service.update();
    expect(service.authenticated()).toBe(false);
    expect(service.effectivePermissions().size).toBe(0);
  });
});
