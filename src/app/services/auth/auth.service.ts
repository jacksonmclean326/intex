// Sign-in state and offline field access are shared through this service.
import { computed, Injectable, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import {
  type Permission,
  PERMISSIONS,
  type Role,
  ROLES,
} from '../../../shared/user-access';

type AuthUser = {
  id: string;
  cognitoSub: string;
  firstName: string;
  lastName: string;
  email: string | null;
  roles: Role[];
  effectivePermissions: Permission[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// The database enums share these lists, so new roles need no frontend change.
function isRole(value: unknown): value is Role {
  return ROLES.some(role => role === value);
}

function isPermission(value: unknown): value is Permission {
  return PERMISSIONS.some(permission => permission === value);
}

function parseAuthUser(value: unknown): AuthUser {
  if (!isRecord(value)) throw new Error('Invalid authentication response');
  const {
    id,
    cognitoSub,
    firstName,
    lastName,
    email,
    roles,
    effectivePermissions,
  } = value;
  if (
    typeof id !== 'string' ||
    typeof cognitoSub !== 'string' ||
    typeof firstName !== 'string' ||
    typeof lastName !== 'string' ||
    (email !== null && typeof email !== 'string') ||
    !Array.isArray(roles) ||
    !Array.isArray(effectivePermissions)
  )
    throw new Error('Invalid authentication response');
  // An installed app can be older than the server. Ignore names it does not
  // know instead of refusing the whole session; the server still enforces access.
  return {
    id,
    cognitoSub,
    firstName,
    lastName,
    email,
    roles: roles.filter(isRole),
    effectivePermissions: effectivePermissions.filter(isPermission),
  };
}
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
const FIELD_ACCESS = 'intex.field.access';
const FIELD_ACCESS_DURATION = 7 * 24 * 60 * 60 * 1000;

class AuthConnectionError extends Error {}

async function fetchAuthSession(
  url: string | URL,
  options?: RequestInit
): Promise<Response> {
  const response = await fetch(url, options).catch(() => {
    throw new AuthConnectionError('Authentication server is unreachable');
  });
  if (response.status >= 500) {
    throw new AuthConnectionError('Authentication server is unavailable');
  }
  return response;
}

function safeNextUri(nextUri?: string) {
  // Keep sign-in redirects on this site; external URLs aren't valid return pages.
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
  private readonly authConnectionUnavailable = signal(false);
  readonly fieldConnectionUnavailable =
    this.authConnectionUnavailable.asReadonly();
  private readonly offlineFieldUser = signal<string | undefined>(undefined);
  readonly fieldUserId = computed(() =>
    this.effectivePermissions().has('make_field_changes')
      ? this.userId()
      : this.offlineFieldUser()
  );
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

  private cachedFieldUser(): string | undefined {
    try {
      const raw = localStorage.getItem(FIELD_ACCESS);
      if (!raw) return undefined;
      const cache: unknown = JSON.parse(raw);
      if (!isRecord(cache)) return undefined;
      const userId = cache['userId'];
      const expiresAt = cache['expiresAt'];
      return typeof userId === 'string' &&
        typeof expiresAt === 'number' &&
        Number.isFinite(expiresAt) &&
        expiresAt > Date.now()
        ? userId
        : undefined;
    } catch {
      return undefined;
    }
  }

  authorizeOfflineFieldAccess(): boolean {
    const userId = this.cachedFieldUser();
    this.offlineFieldUser.set(userId);
    return userId !== undefined;
  }

  canUseFieldStorage(userId: string): boolean {
    return navigator.onLine && !this.fieldConnectionUnavailable()
      ? this.userId() === userId &&
          this.effectivePermissions().has('make_field_changes')
      : this.cachedFieldUser() === userId;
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
    this.offlineFieldUser.set(undefined);
    if (user.effectivePermissions.includes('make_field_changes')) {
      try {
        localStorage.setItem(
          FIELD_ACCESS,
          JSON.stringify({
            userId: user.id,
            expiresAt: Date.now() + FIELD_ACCESS_DURATION,
          })
        );
      } catch {
        // The current online session can still use the field app.
      }
    } else {
      this.clearFieldAccess();
    }
  }

  private clearFieldAccess(): void {
    this.offlineFieldUser.set(undefined);
    try {
      localStorage.removeItem(FIELD_ACCESS);
    } catch {
      // Storage may be disabled by the browser.
    }
  }

  private async config(): Promise<AuthConfig> {
    this.authConfigPromise ??= (async () => {
      const response = await fetchAuthSession('/sys/auth-config');
      if (!response.ok)
        throw new Error('Authentication configuration unavailable');
      return response.json() as Promise<AuthConfig>;
    })().catch((error: unknown) => {
      this.authConfigPromise = undefined;
      throw error;
    });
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
    this.clearFieldAccess();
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
    const expiresAt = Number(localStorage.getItem(expiresKey) ?? 0);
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
      const response = await fetchAuthSession(
        new URL('/oauth2/token', config.domain),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'refresh_token',
            client_id: config.clientId,
            refresh_token: refreshToken,
          }),
        }
      );
      if (!response.ok) {
        if (response.status === 400 || response.status === 401) {
          localStorage.removeItem(ACCESS_TOKEN);
          localStorage.removeItem(REFRESH_TOKEN);
          this.clearFieldAccess();
        }
        return null;
      }
      const tokens = (await response.json()) as TokenResponse;
      localStorage.setItem(ACCESS_TOKEN, tokens.access_token);
      localStorage.setItem(
        COGNITO_ACCESS_EXPIRES,
        String(Date.now() + tokens.expires_in * 1000)
      );
      token = tokens.access_token;
      return token;
    } catch (error) {
      if (error instanceof AuthConnectionError) throw error;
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
    const code = params.get('code');
    if (!code || !state || params.get('state') !== state || !verifier)
      throw new Error('Invalid sign-in response');
    const response = await fetch(new URL('/oauth2/token', config.domain), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        code,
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
    const next = sessionStorage.getItem('cognito_next') ?? '/';
    sessionStorage.removeItem('cognito_next');
    window.history.replaceState({}, '', next);
  }

  private async getSession(): Promise<AuthUser | null> {
    this.authConnectionUnavailable.set(false);
    try {
      const token = await this.accessToken();
      if (!token) {
        this.reset();
        return null;
      }
      const response = await fetchAuthSession('/auth/session', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403)
          this.clearFieldAccess();
        this.reset();
        return null;
      }
      const user = parseAuthUser(await response.json());
      this.setUser(user);
      return user;
    } catch (error) {
      this.authConnectionUnavailable.set(error instanceof AuthConnectionError);
      this.reset();
      return null;
    }
  }
}
