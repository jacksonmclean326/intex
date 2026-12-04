// Admin procedures for listing users and changing their permissions.
import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  CognitoIdentityProviderServiceException,
} from '@aws-sdk/client-cognito-identity-provider';
import { randomUUID } from 'node:crypto';
import { and, eq, ne, sql } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import db from '../../../db';
import { permissionEnum, roleEnum, userTable } from '../../../db/schema/user';
import { getAuthMode, getEnv } from '../../../env';
import { authorizedProcedure, router } from '../trpc';

const createUserInput = z.object({
  firstName: z.string().trim().min(1).max(200),
  lastName: z.string().trim().min(1).max(200),
  email: z.string().trim().pipe(z.email()),
  roles: z.array(z.enum(roleEnum.enumValues)),
});

const updateUserInput = createUserInput.extend({
  permissions: z.array(z.enum(permissionEnum.enumValues)),
});

const admin = authorizedProcedure.meta({
  requiredPermissions: ['manage_inquiries', 'approve_field_changes'],
  haveAll: true,
});

function cognitoConfig() {
  const issuerUrl = new URL(getEnv().COGNITO_ISSUER_URL ?? '');
  const hostParts = issuerUrl.hostname.split('.');
  const region = hostParts[1];
  const userPoolId = issuerUrl.pathname.split('/').filter(Boolean).at(-1);
  if (!region || !userPoolId) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Cognito user pool configuration is invalid.',
    });
  }
  return { region, userPoolId };
}

function cognitoClient() {
  return new CognitoIdentityProviderClient({
    region: cognitoConfig().region,
  });
}

/**
 * Writes the AWS error to stdout (web.stdout.log on Elastic Beanstalk), since
 * the client only receives a generic message.
 */
function logCognitoError(action: string, error: unknown) {
  const metadata =
    error instanceof CognitoIdentityProviderServiceException
      ? error.$metadata
      : undefined;
  console.error(`Cognito ${action} failed`, {
    name: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : String(error),
    requestId: metadata?.requestId,
    status: metadata?.httpStatusCode,
  });
  return metadata;
}

function cognitoError(action: string, error: unknown): TRPCError {
  logCognitoError(action, error);
  return new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message: `Cognito ${action} failed. Check the server logs for the AWS error.`,
  });
}

function cognitoCreateError(error: unknown): TRPCError {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const metadata = logCognitoError('AdminCreateUser', error);

  if (name === 'UsernameExistsException' || name === 'AliasExistsException') {
    return new TRPCError({
      code: 'CONFLICT',
      message: 'A Cognito account with that email already exists.',
    });
  }
  if (
    name === 'AccessDeniedException' ||
    name === 'NotAuthorizedException' ||
    name === 'CredentialsProviderError' ||
    metadata?.httpStatusCode === 403
  ) {
    return new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message:
        'The server cannot create Cognito accounts. Check the Elastic Beanstalk instance role and its Cognito permissions.',
    });
  }
  if (
    name === 'CodeDeliveryFailureException' ||
    name === 'InvalidEmailRoleAccessPolicyException'
  ) {
    return new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message:
        'Cognito could not send the invitation. Check the user pool email configuration.',
    });
  }
  if (name === 'InvalidParameterException') {
    return new TRPCError({
      code: 'BAD_REQUEST',
      message:
        'Cognito rejected the account details. Check the email and the user pool’s required attributes and sign-in settings.',
    });
  }
  return new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message:
      'Cognito could not create the account. Check the server logs for the AWS error.',
  });
}

export const usersAdminRouter = router({
  list: admin.input(z.object({})).query(async () => {
    return db
      .select({
        id: userTable.id,
        cognitoSub: userTable.cognitoSub,
        firstName: userTable.firstName,
        lastName: userTable.lastName,
        email: userTable.email,
        roles: userTable.roles,
        permissions: userTable.permissions,
        lastLogin: userTable.lastLogin,
        createdAt: userTable.createdAt,
      })
      .from(userTable)
      .orderBy(
        sql`case
          when 'admin' = any(${userTable.roles}) then 0
          when 'field_operator' = any(${userTable.roles}) then 1
          else 2
        end`,
        sql`lower(${userTable.lastName})`,
        sql`lower(${userTable.firstName})`,
        userTable.id
      );
  }),
  create: admin.input(createUserInput).mutation(async ({ input }) => {
    const [emailInUse] = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.email, input.email));
    if (emailInUse) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'A user with this email already exists.',
      });
    }

    let cognitoSub: string = randomUUID();
    let cognitoUserCreated = false;
    if (getAuthMode() === 'cognito') {
      const { userPoolId } = cognitoConfig();
      const response = await cognitoClient()
        .send(
          new AdminCreateUserCommand({
            UserPoolId: userPoolId,
            Username: input.email,
            DesiredDeliveryMediums: ['EMAIL'],
            UserAttributes: [
              { Name: 'email', Value: input.email },
              { Name: 'given_name', Value: input.firstName },
              { Name: 'family_name', Value: input.lastName },
            ],
          })
        )
        .catch((error: unknown) => {
          throw cognitoCreateError(error);
        });
      const sub = response.User?.Attributes?.find(
        attribute => attribute.Name === 'sub'
      )?.Value;
      if (!sub) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Cognito did not return a user identifier.',
        });
      }
      cognitoSub = sub;
      cognitoUserCreated = true;
    }

    try {
      const [created] = await db
        .insert(userTable)
        .values({
          ...input,
          cognitoSub,
        })
        .returning({
          id: userTable.id,
          cognitoSub: userTable.cognitoSub,
          firstName: userTable.firstName,
          lastName: userTable.lastName,
          email: userTable.email,
          roles: userTable.roles,
          permissions: userTable.permissions,
          lastLogin: userTable.lastLogin,
          createdAt: userTable.createdAt,
        });
      if (!created) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: 'User was not created.',
        });
      }
      return created;
    } catch (error) {
      if (cognitoUserCreated) {
        try {
          const { userPoolId } = cognitoConfig();
          await cognitoClient().send(
            new AdminDeleteUserCommand({
              UserPoolId: userPoolId,
              Username: input.email,
            })
          );
        } catch (cleanupError) {
          // Preserve the database error; log the orphaned Cognito account.
          logCognitoError('AdminDeleteUser (create cleanup)', cleanupError);
        }
      }
      throw error;
    }
  }),
  update: admin
    .input(z.object({ id: z.uuid(), data: updateUserInput }))
    .mutation(async ({ input }) => {
      const [existing] = await db
        .select()
        .from(userTable)
        .where(eq(userTable.id, input.id));
      if (!existing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' });
      }

      const [emailInUse] = await db
        .select({ id: userTable.id })
        .from(userTable)
        .where(
          and(eq(userTable.email, input.data.email), ne(userTable.id, input.id))
        );
      if (emailInUse) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'A user with this email already exists.',
        });
      }

      if (getAuthMode() === 'cognito') {
        const { userPoolId } = cognitoConfig();
        await cognitoClient()
          .send(
            new AdminUpdateUserAttributesCommand({
              UserPoolId: userPoolId,
              Username: existing.email ?? existing.cognitoSub,
              UserAttributes: [
                { Name: 'email', Value: input.data.email },
                { Name: 'given_name', Value: input.data.firstName },
                { Name: 'family_name', Value: input.data.lastName },
              ],
            })
          )
          .catch((error: unknown) => {
            throw cognitoError('AdminUpdateUserAttributes', error);
          });
      }

      const [updated] = await db
        .update(userTable)
        .set(input.data)
        .where(eq(userTable.id, input.id))
        .returning({
          id: userTable.id,
          cognitoSub: userTable.cognitoSub,
          firstName: userTable.firstName,
          lastName: userTable.lastName,
          email: userTable.email,
          roles: userTable.roles,
          permissions: userTable.permissions,
          lastLogin: userTable.lastLogin,
          createdAt: userTable.createdAt,
        });
      if (!updated) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' });
      }
      return updated;
    }),
  delete: admin
    .input(z.object({ id: z.uuid() }))
    .output(z.object({ deleted: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.userId === input.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'You cannot delete your own user account.',
        });
      }

      const [user] = await db
        .select({ cognitoSub: userTable.cognitoSub, email: userTable.email })
        .from(userTable)
        .where(eq(userTable.id, input.id));
      if (!user) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' });
      }

      if (getAuthMode() === 'cognito') {
        const { userPoolId } = cognitoConfig();
        await cognitoClient()
          .send(
            new AdminDeleteUserCommand({
              UserPoolId: userPoolId,
              Username: user.email ?? user.cognitoSub,
            })
          )
          .catch((error: unknown) => {
            throw cognitoError('AdminDeleteUser', error);
          });
      }

      await db.delete(userTable).where(eq(userTable.id, input.id));
      return { deleted: true };
    }),
});
