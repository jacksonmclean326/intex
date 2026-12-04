// The development proxy gives local work a sign-in flow without Cognito.
import { asc, eq } from 'drizzle-orm';
import z from 'zod';
import { getAuthMode } from '../../../../env';
import db from '../../../../db';
import { userTable } from '../../../../db/schema/user';
import {
  createDevProxyAccessToken,
  DEV_PROXY_TOKEN_LIFETIME_SECONDS,
} from '../../../services/system/auth/auth';
import pickerPage from './dev-proxy.html?raw';

const userSelectionSchema = z.object({
  userId: z.string().min(1),
});

export function isDevProxyEnabled() {
  return getAuthMode() === 'dev-proxy';
}

export const devProxyPage = pickerPage;
export const devProxyUserSelectionSchema = userSelectionSchema;

export async function listDevProxyUsers() {
  return db
    .select({
      id: userTable.id,
      firstName: userTable.firstName,
      lastName: userTable.lastName,
      roles: userTable.roles,
    })
    .from(userTable)
    .orderBy(asc(userTable.lastName), asc(userTable.firstName));
}

export async function createDevProxySession(userId: string) {
  if (!isDevProxyEnabled()) return null;
  const [user] = await db
    .select({ cognitoSub: userTable.cognitoSub })
    .from(userTable)
    .where(eq(userTable.id, userId));

  if (!user) return null;

  const accessToken = await createDevProxyAccessToken(user.cognitoSub);
  return {
    access_token: accessToken,
    expires_in: DEV_PROXY_TOKEN_LIFETIME_SECONDS,
  };
}
