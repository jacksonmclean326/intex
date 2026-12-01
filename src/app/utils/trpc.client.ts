// fhss-synced-file

import { inject, InjectionToken, PLATFORM_ID } from '@angular/core';
import { createTRPCClient, httpLink, TRPCLink } from '@trpc/client';
import SuperJSON from 'superjson';
import type { AppRouter } from '../../server';
import { isPlatformBrowser } from '@angular/common';
import { observable } from '@trpc/server/observable';
import { AuthService } from '../services/auth/auth.service';

let refreshPromise: Promise<boolean> | null = null;
function refreshSession(): Promise<boolean> {
  refreshPromise ??= fetch('/auth/refresh', {
    method: 'POST',
  })
    .then(res => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

const getClient = () => {
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  return createTRPCClient<AppRouter>({
    links: [
      authRetryLink,
      httpLink({
        url: `${isBrowser ? window.location.origin : 'server'}/api`,
        transformer: SuperJSON,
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

export const authRetryLink: TRPCLink<AppRouter> = () => {
  return ({ op, next }) => {
    return observable(observer => {
      let retried = false;
      let innerSub: { unsubscribe: () => void } | undefined;

      const run = () => {
        innerSub = next(op).subscribe({
          next(value) {
            observer.next(value);
          },
          error(err) {
            const isInvalidAccessToken =
              err.data?.code === 'UNAUTHORIZED' &&
              err.message === 'INVALID_ACCESS_TOKEN';

            if (!retried && isInvalidAccessToken) {
              retried = true;

              refreshSession().then(refreshResult => {
                if (refreshResult) {
                  run();
                  return;
                } else {
                  AuthService.login(window.location.pathname);
                }
              });
              return;
            }
            observer.error(err);
          },
          complete() {
            observer.complete();
          },
        });
      };

      run();

      return () => {
        innerSub?.unsubscribe();
      };
    });
  };
};
