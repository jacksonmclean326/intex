// These checks cover the local sign-in proxy used during development.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import db from '../../../../db';
import { userTable } from '../../../../db/schema/user';
import { getAuthMode } from '../../../../env';
import { createDevProxyAccessToken } from '../../../services/system/auth/auth';
import { createDevProxySession, listDevProxyUsers } from './dev-proxy';

vi.mock('../../../../db', () => ({
  default: {
    select: vi.fn(),
  },
}));

vi.mock('../../../../env', () => ({
  getAuthMode: vi.fn(),
}));

vi.mock('../../../services/system/auth/auth', () => ({
  createDevProxyAccessToken: vi.fn(),
  DEV_PROXY_TOKEN_LIFETIME_SECONDS: 3600,
}));

describe('createDevProxySession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is unavailable when dev proxy mode is disabled', async () => {
    vi.mocked(getAuthMode).mockReturnValue('cognito');

    await expect(createDevProxySession('local-user')).resolves.toBeNull();

    expect(db.select).not.toHaveBeenCalled();
  });

  it('issues a token for the selected local user', async () => {
    vi.mocked(getAuthMode).mockReturnValue('dev-proxy');
    vi.mocked(createDevProxyAccessToken).mockResolvedValue('dev-token');

    const query = {
      from: vi.fn(() => query),
      where: vi.fn(() => query),
      then: (
        resolve: (value: unknown) => unknown,
        reject: (reason: unknown) => unknown
      ) =>
        Promise.resolve([{ cognitoSub: 'local-cognito-sub' }]).then(
          resolve,
          reject
        ),
    };
    vi.mocked(db.select).mockReturnValue(query as never);

    await expect(createDevProxySession('local-user')).resolves.toEqual({
      access_token: 'dev-token',
      expires_in: 3600,
    });

    expect(createDevProxyAccessToken).toHaveBeenCalledWith('local-cognito-sub');
  });
});

describe('listDevProxyUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns only each user's name and roles for the picker", async () => {
    const users = [
      {
        id: 'local-user',
        firstName: 'Alex',
        lastName: 'Example',
        roles: ['admin'],
      },
    ];
    const query = {
      from: vi.fn(() => query),
      orderBy: vi.fn(() => query),
      then: (
        resolve: (value: unknown) => unknown,
        reject: (reason: unknown) => unknown
      ) => Promise.resolve(users).then(resolve, reject),
    };
    vi.mocked(db.select).mockReturnValue(query as never);

    await expect(listDevProxyUsers()).resolves.toEqual(users);
    expect(db.select).toHaveBeenCalledWith({
      id: userTable.id,
      firstName: userTable.firstName,
      lastName: userTable.lastName,
      roles: userTable.roles,
    });
  });
});
