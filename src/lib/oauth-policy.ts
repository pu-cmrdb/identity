import { AsyncLocalStorage } from 'node:async_hooks';

/** Scopes describing the signed-in user. */
export const SIGN_IN_SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
] as const;

/** Scopes available to member-owned service clients. */
export const SERVICE_SCOPES = ['users:read'] as const;

/** Scopes reserved for administrator-owned service clients. */
export const IAM_SCOPES = ['iam:users:write', 'iam:clients:manage'] as const;

export const BASELINE_SIGN_IN_SCOPES = ['openid', 'profile', 'email'] as const;

export const IAM_RESOURCE = 'https://app.cmrdb.cs.pu.edu.tw/iam';

/** The user whose guarded request is changing an OAuth client. */
export const oauthMutationUser = new AsyncLocalStorage<string>();

export function validateScopes(
  selected: unknown,
  allowed: readonly string[],
): selected is string[] {
  return (
    Array.isArray(selected)
    && selected.every(
      (scope) => typeof scope === 'string' && allowed.includes(scope),
    )
    && new Set(selected).size === selected.length
  );
}
