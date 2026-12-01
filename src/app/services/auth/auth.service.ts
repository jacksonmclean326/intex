import { computed, Injectable, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { z } from 'zod';
import {
  Permission,
  permissionEnum,
  Role,
  roleEnum,
} from '../../../db/schema/user';

const authUserSchema = z.object({
  id: z.string(),
  cognitoSub: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string().nullable(),
  roles: z.enum(roleEnum.enumValues).array(),
  effectivePermissions: z.enum(permissionEnum.enumValues).array(),
});
type AuthUser = z.infer<typeof authUserSchema>;
type AuthConfig = {
  mode: 'cognito' | 'dev-proxy';
  domain?: string;
  clientId?: string;
  redirectUri?: string;
  logoutUri?: string;
};
type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
};
const ACCESS_TOKEN = 'cognito_access_token';
const REFRESH_TOKEN = 'cognito_refresh_token';
const DEV_PROXY_ACCESS_TOKEN = 'dev_proxy_access_token';
const DEV_PROXY_ACCESS_EXPIRES = 'dev_proxy_access_expires';
const COGNITO_ACCESS_EXPIRES = 'cognito_access_expires';

function safeNextUri(nextUri?: string) {
  return nextUri?.startsWith('/') &&
    !nextUri.startsWith('//') &&
    !nextUri.includes('\\')
    ? nextUri
    : '/';
}

function assertCognitoConfig(
  config: AuthConfig
): asserts config is AuthConfig & {
  domain: string;
  clientId: string;
  redirectUri: string;
  logoutUri: string;
} {
  if (
    config.mode !== 'cognito' ||
    !config.domain ||
    !config.clientId ||
    !config.redirectUri ||
    !config.logoutUri
  ) {
    throw new Error('Cognito configuration unavailable');
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly readyPromise: Promise<AuthUser | null>;
  private authConfigPromise?: Promise<AuthConfig>;
  readonly authenticated = signal(false);
  readonly userId = signal<string | undefined>(undefined);
  readonly cognitoSub = signal<string | undefined>(undefined);
  readonly email = signal<string | undefined>(undefined);
  readonly firstName = signal<string | undefined>(undefined);
  readonly lastName = signal<string | undefined>(undefined);
  readonly roles = signal(new Set<Role>());
  readonly effectivePermissions = signal(new Set<Permission>());
  readonly preferredName = computed(
    () =>
      `${this.firstName() ?? ''}${this.lastName() ? ` ${this.lastName()}` : ''}`
  );

  constructor() {
    this.readyPromise = this.initialize();
  }

  ready() {
    return this.readyPromise;
  }
  update() {
    return this.getSession();
  }

  private reset() {
    this.authenticated.set(false);
    this.userId.set(undefined);
    this.cognitoSub.set(undefined);
    this.email.set(undefined);
    this.firstName.set(undefined);
    this.lastName.set(undefined);
    this.roles.set(new Set());
    this.effectivePermissions.set(new Set());
  }

  private setUser(user: AuthUser) {
    this.authenticated.set(true);
    this.userId.set(user.id);
    this.cognitoSub.set(user.cognitoSub);
    this.email.set(user.email ?? undefined);
    this.firstName.set(user.firstName);
    this.lastName.set(user.lastName);
    this.roles.set(new Set(user.roles));
    this.effectivePermissions.set(new Set(user.effectivePermissions));
  }

  private async config(): Promise<AuthConfig> {
    this.authConfigPromise ??= (async () => {
      const response = await fetch('/sys/auth-config');
      if (!response.ok)
        throw new Error('Authentication configuration unavailable');
      return response.json() as Promise<AuthConfig>;
    })();
    return this.authConfigPromise;
  }

  static async login(nextUri?: string): Promise<void> {
    const response = await fetch('/sys/auth-config');
    if (!response.ok)
      throw new Error('Authentication configuration unavailable');
    const config = (await response.json()) as AuthConfig;
    if (config.mode === 'dev-proxy') {
      const next = encodeURIComponent(safeNextUri(nextUri));
      window.location.assign(`/auth/dev-proxy?next_uri=${next}`);
      return;
    }
    assertCognitoConfig(config);
    const verifier = Array.from(crypto.getRandomValues(new Uint8Array(32)), b =>
      b.toString(16).padStart(2, '0')
    ).join('');
    const challengeBytes = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(verifier)
    );
    const challenge = btoa(
      String.fromCharCode(...new Uint8Array(challengeBytes))
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const state = crypto.randomUUID();
    sessionStorage.setItem('cognito_pkce_verifier', verifier);
    sessionStorage.setItem('cognito_state', state);
    sessionStorage.setItem('cognito_next', safeNextUri(nextUri));
    const url = new URL('/oauth2/authorize', config.domain);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      scope: 'openid email profile',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    }).toString();
    window.location.assign(url.toString());
  }

  login(nextUri?: string): Promise<void> {
    return AuthService.login(nextUri);
  }

  logout() {
    this.reset();
    localStorage.removeItem(ACCESS_TOKEN);
    localStorage.removeItem(REFRESH_TOKEN);
    localStorage.removeItem(DEV_PROXY_ACCESS_TOKEN);
    localStorage.removeItem(DEV_PROXY_ACCESS_EXPIRES);
    localStorage.removeItem(COGNITO_ACCESS_EXPIRES);
    void this.config().then(config => {
      if (config.mode === 'dev-proxy') {
        window.location.assign('/');
        return;
      }
      assertCognitoConfig(config);
      const url = new URL('/logout', config.domain);
      url.search = new URLSearchParams({
        client_id: config.clientId,
        logout_uri: config.logoutUri,
      }).toString();
      window.location.assign(url.toString());
    });
  }

  async accessToken(): Promise<string | null> {
    if (!this.isBrowser) return null;
    const config = await this.config();
    const tokenKey =
      config.mode === 'dev-proxy' ? DEV_PROXY_ACCESS_TOKEN : ACCESS_TOKEN;
    const expiresKey =
      config.mode === 'dev-proxy'
        ? DEV_PROXY_ACCESS_EXPIRES
        : COGNITO_ACCESS_EXPIRES;
    let token = localStorage.getItem(tokenKey);
    const expiresAt = Number(localStorage.getItem(expiresKey) || 0);
    if (token && expiresAt > Date.now() + 60_000) return token;
    if (config.mode === 'dev-proxy') {
      localStorage.removeItem(DEV_PROXY_ACCESS_TOKEN);
      localStorage.removeItem(DEV_PROXY_ACCESS_EXPIRES);
      return null;
    }
    const refreshToken = localStorage.getItem(REFRESH_TOKEN);
    if (!refreshToken) return null;
    try {
      assertCognitoConfig(config);
      const response = await fetch(new URL('/oauth2/token', config.domain), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: config.clientId,
          refresh_token: refreshToken,
        }),
      });
      if (!response.ok) throw new Error('Token refresh failed');
      const tokens = (await response.json()) as TokenResponse;
      localStorage.setItem(ACCESS_TOKEN, tokens.access_token);
      localStorage.setItem(
        COGNITO_ACCESS_EXPIRES,
        String(Date.now() + tokens.expires_in * 1000)
      );
      token = tokens.access_token;
      return token;
    } catch {
      localStorage.removeItem(ACCESS_TOKEN);
      localStorage.removeItem(REFRESH_TOKEN);
      return null;
    }
  }

  private async initialize(): Promise<AuthUser | null> {
    if (!this.isBrowser) return null;
    if (window.location.pathname === '/auth/callback') {
      await this.completeLogin();
    }
    return this.getSession();
  }

  private async completeLogin() {
    const params = new URLSearchParams(window.location.search);
    const config = await this.config();
    assertCognitoConfig(config);
    const state = sessionStorage.getItem('cognito_state');
    const verifier = sessionStorage.getItem('cognito_pkce_verifier');
    if (
      !params.get('code') ||
      !state ||
      params.get('state') !== state ||
      !verifier
    )
      throw new Error('Invalid sign-in response');
    const response = await fetch(new URL('/oauth2/token', config.domain), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        code: params.get('code')!,
        code_verifier: verifier,
      }),
    });
    if (!response.ok) throw new Error('Cognito token exchange failed');
    const tokens = (await response.json()) as TokenResponse;
    localStorage.setItem(ACCESS_TOKEN, tokens.access_token);
    if (tokens.refresh_token)
      localStorage.setItem(REFRESH_TOKEN, tokens.refresh_token);
    localStorage.setItem(
      COGNITO_ACCESS_EXPIRES,
      String(Date.now() + tokens.expires_in * 1000)
    );
    sessionStorage.removeItem('cognito_state');
    sessionStorage.removeItem('cognito_pkce_verifier');
    const next = sessionStorage.getItem('cognito_next') || '/';
    sessionStorage.removeItem('cognito_next');
    window.history.replaceState({}, '', next);
  }

  private async getSession(): Promise<AuthUser | null> {
    try {
      const token = await this.accessToken();
      if (!token) {
        this.reset();
        return null;
      }
      const response = await fetch('/auth/session', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        this.reset();
        return null;
      }
      const user = authUserSchema.parse(await response.json());
      this.setUser(user);
      return user;
    } catch {
      this.reset();
      return null;
    }
  }
}
