// Creates the browser tRPC client used by the app’s resource helpers.
import { inject, InjectionToken, PLATFORM_ID } from '@angular/core';
import { createTRPCClient, httpLink } from '@trpc/client';
import SuperJSON from 'superjson';
import type { AppRouter } from '../../server';
import { isPlatformBrowser } from '@angular/common';
import { AuthService } from '../services/auth/auth.service';

const getClient = () => {
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  const auth = isBrowser ? inject(AuthService) : undefined;
  return createTRPCClient<AppRouter>({
    links: [
      httpLink({
        url: `${isBrowser ? window.location.origin : 'server'}/api`,
        transformer: SuperJSON,
        headers: async () => {
          const token = await auth?.accessToken();
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
      }),
    ],
  });
};

export const TRPC_CLIENT = new InjectionToken<ReturnType<typeof getClient>>(
  'TRPC_CLIENT'
);

export const provideTrpc = () => ({
  provide: TRPC_CLIENT,
  useFactory: getClient,
});
