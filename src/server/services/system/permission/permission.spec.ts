// fhss-synced-file

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { effectivePermissions } from './permission';
import type { Permission, Role } from '../../../../db/schema/user';

const Role = { admin: 'admin' } as const satisfies Record<string, Role>;

const Permission = { doStuff: 'do_stuff' } as const satisfies Record<
  string,
  Permission
>;

let mockRolePermissionMap: Record<Role, Permission[]> = {
  admin: [],
};

vi.mock('../../../../security', () => ({
  get ROLE_PERMISSION_MAP() {
    return mockRolePermissionMap;
  },
}));

describe('effectivePermissions', () => {
  beforeEach(() => {
    mockRolePermissionMap = {
      admin: [],
    };
  });

  it('returns an empty Set when roles and permissions are both empty', () => {
    const result = effectivePermissions([], []);
    expect(result).toEqual(new Set());
  });

  it('returns a Set instance', () => {
    const result = effectivePermissions([], []);
    expect(result).toBeInstanceOf(Set);
  });

  it('returns an empty Set for a role with no mapped permissions', () => {
    const result = effectivePermissions([Role.admin], []);
    expect(result).toEqual(new Set());
  });

  it('returns permissions derived from a single role', () => {
    mockRolePermissionMap.admin = [Permission.doStuff];
    const result = effectivePermissions([Role.admin], []);
    expect(result).toEqual(new Set([Permission.doStuff]));
  });

  it('returns additional permissions when roles are empty', () => {
    const result = effectivePermissions([], [Permission.doStuff]);
    expect(result).toEqual(new Set([Permission.doStuff]));
  });

  it('combines role permissions with additional permissions', () => {
    mockRolePermissionMap.admin = [Permission.doStuff];
    const result = effectivePermissions([Role.admin], [Permission.doStuff]);
    expect(result).toEqual(new Set([Permission.doStuff]));
  });

  it('deduplicates permissions that appear in both roles and additional permissions', () => {
    mockRolePermissionMap.admin = [Permission.doStuff];
    const result = effectivePermissions([Role.admin], [Permission.doStuff]);
    expect(result.size).toBe(1);
    expect(result).toEqual(new Set([Permission.doStuff]));
  });

  it('deduplicates repeated mapped permissions', () => {
    mockRolePermissionMap.admin = [Permission.doStuff, Permission.doStuff];
    const result = effectivePermissions([Role.admin], []);
    expect(result.size).toBe(1);
    expect(result).toEqual(new Set([Permission.doStuff]));
  });
});
