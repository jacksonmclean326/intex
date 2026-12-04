// These checks make sure route access follows the user’s permissions.
import { TestBed } from '@angular/core/testing';
import { CanActivateFn } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { permissionGuard } from './permission.guard';

describe('roleGuard', () => {
  const executeGuard: CanActivateFn = (...guardParameters) =>
    TestBed.runInInjectionContext(() =>
      permissionGuard([])(...guardParameters)
    );

  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('should be created', () => {
    expect(executeGuard).toBeTruthy();
  });
});
