import {
  admin,
  emailOTP,
  jwt,
  openAPI,
  phoneNumber,
  username,
} from 'better-auth/plugins';
import { apiKey } from '@better-auth/api-key';
import { auditLog } from 'better-auth-audit-logs';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { eq } from 'drizzle-orm';
import { oauthProvider } from '@better-auth/oauth-provider';
import { passkey } from '@better-auth/passkey';
import * as authSchema from '@/server/database/schema/auth';
import { db } from '@/server/database';
import { env } from '@/env';

import { ac, roles } from './access';
import { normalizeUsername } from './utils';
import { sendPlainTextEmail } from '@/server/email';
import {
  BASELINE_SIGN_IN_SCOPES,
  IAM_RESOURCE,
  IAM_SCOPES,
  oauthMutationUser,
  SERVICE_SCOPES,
  SIGN_IN_SCOPES,
} from '@/lib/oauth-policy';

export const oauthResource = 'https://app.cmrdb.cs.pu.edu.tw';
export const oauthIssuer = new URL('/api/auth', env.BETTER_AUTH_URL).toString();
export const oauthJwksUrl = new URL(
  '/api/auth/jwks',
  env.BETTER_AUTH_URL,
).toString();

export const auth = betterAuth({
  account: {
    accountLinking: {
      allowDifferentEmails: true,
    },
  },
  appName: '行雲身分管理系統',
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: 'sqlite',
    schema: authSchema,
    usePlural: true,
  }),
  databaseHooks: {
    session: {
      create: {
        after: async (session) => {
          if (!session.userAgent) {
            return;
          }

          const previousSessions = await db
            .select({
              id: authSchema.sessions.id,
              ipAddress: authSchema.sessions.ipAddress,
              userAgent: authSchema.sessions.userAgent,
            })
            .from(authSchema.sessions)
            .where(eq(authSchema.sessions.userId, session.userId));
          const hasSeenDevice = previousSessions.some(
            (previous) =>
              previous.id !== session.id
              && previous.userAgent === session.userAgent
              && previous.ipAddress === session.ipAddress,
          );

          if (hasSeenDevice) {
            return;
          }

          const user = await db.query.users.findFirst({
            where: { id: session.userId },
          });
          if (!user) {
            return;
          }

          const text = [
            '行雲身分管理系統偵測到新的裝置登入。',
            '',
            `時間：${new Date().toISOString()}`,
            `IP 位址：${session.ipAddress ?? '無法取得'}`,
            `裝置：${session.userAgent}`,
            '',
            '如果這不是你本人操作，請立即變更密碼並聯絡系統管理員。',
          ].join('\n');

          void sendPlainTextEmail({
            subject: '行雲身分管理系統新裝置登入通知',
            text,
            to: user.email,
          }).catch((error: unknown) => {
            console.error(
              'Failed to send new-device login notification.',
              error,
            );
          });
        },
      },
    },
  },
  emailAndPassword: {
    disableSignUp: true,
    enabled: true,
    requireEmailVerification: true,
  },
  emailVerification: {
    autoSignInAfterVerification: true,
  },
  plugins: [
    admin({
      ac,
      roles,
    }),
    auditLog(),
    emailOTP({
      overrideDefaultEmailVerification: true,
      sendVerificationOTP: async ({ email, otp, type }) => {
        const purpose = {
          'change-email': '確認變更電子郵件',
          'email-verification': '驗證電子郵件',
          'forget-password': '重設密碼',
          'sign-in': '登入',
        }[type];
        await sendPlainTextEmail({
          subject: `${purpose}｜行雲身分管理系統驗證碼`,
          text: [
            `你的${purpose}驗證碼是：${otp}`,
            '',
            '此驗證碼將於 5 分鐘後失效。若你沒有提出此要求，請忽略這封郵件。',
          ].join('\n'),
          to: email,
        });
      },
      storeOTP: 'plain',
    }),
    oauthProvider({
      allowDynamicClientRegistration: false,
      // Client apps can run locally even when this provider runs in production.
      allowInsecureRedirectUri: (url) =>
        url.protocol === 'http:'
        && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
      clientPrivileges: ({ action, user }) =>
        action === 'read' || action === 'list'
          ? Boolean(user)
          : Boolean(user?.id && oauthMutationUser.getStore() === user.id),
      clientRegistrationDefaultScopes: [...BASELINE_SIGN_IN_SCOPES],
      consentPage: '/oauth2/authorize',
      enforcePerClientResources: true,
      extensions: [
        {
          claims: {
            accessToken: async ({ client, grantType, scopes }) => {
              if (grantType !== 'client_credentials') {
                return {};
              }
              if (
                scopes.some((scope) =>
                  IAM_SCOPES.includes(scope as (typeof IAM_SCOPES)[number]),
                )
              ) {
                const owner = client.userId
                  ? await db.query.users.findFirst({
                      columns: { role: true },
                      where: { id: client.userId },
                    })
                  : null;
                if (owner?.role !== 'admin') {
                  throw new APIError('FORBIDDEN', {
                    message:
                      'IAM scopes require a current administrator owner.',
                  });
                }
              }
              return { token_use: 'service' };
            },
          },
        },
      ],
      loginPage: '/login',
      resourcePrivileges: async ({ action, resourceId, user }) => {
        if (!user?.id) {
          return false;
        }
        if (action === 'read' || action === 'list') {
          const actor = await db.query.users.findFirst({
            columns: { role: true },
            where: { id: user.id },
          });
          return actor?.role === 'admin';
        }
        return (
          (action === 'link' || action === 'unlink')
          && oauthMutationUser.getStore() === user.id
          && (resourceId === oauthResource || resourceId === IAM_RESOURCE)
        );
      },
      resourceSeedMode: 'insertOnly',
      resourceSeedScope: 'process',
      // Schema generation runs before the OAuth tables exist, so skip resource seeding there.
      resources:
        process.env.BETTER_AUTH_SCHEMA_GENERATION === '1'
          ? []
          : [
              {
                accessTokenTtl: 300,
                allowedScopes: [...SERVICE_SCOPES],
                identifier: oauthResource,
              },
              {
                accessTokenTtl: 300,
                allowedScopes: [...IAM_SCOPES],
                identifier: IAM_RESOURCE,
              },
            ],
      scopes: [...SIGN_IN_SCOPES, ...SERVICE_SCOPES, ...IAM_SCOPES],
    }),
    username({
      usernameNormalization: normalizeUsername,
    }),
    apiKey({
      defaultPrefix: 'cmrdb_',
      enableSessionForAPIKeys: true,
      rateLimit: {
        enabled: true,
        maxRequests: 1000,
        timeWindow: 1000 * 60 * 60, // 1 hour
      },
    }),
    passkey(),
    phoneNumber({
      // The phone number is stored in the user profile. Add an SMS provider
      // before enabling phone-number verification flows.
      sendOTP: () => {
        throw new Error('SMS delivery is not configured.');
      },
    }),
    jwt(),
    openAPI({
      path: '/reference',
      theme: 'alternate',
    }),
  ],
  socialProviders:
    env.BETTER_AUTH_DISCORD_CLIENT_ID && env.BETTER_AUTH_DISCORD_CLIENT_SECRET
      ? {
          discord: {
            clientId: env.BETTER_AUTH_DISCORD_CLIENT_ID,
            clientSecret: env.BETTER_AUTH_DISCORD_CLIENT_SECRET,
          },
        }
      : {},
  trustedOrigins: ['http://localhost:*', 'https://*.cmrdb.cs.pu.edu.tw'],
  user: {
    additionalFields: {
      department: {
        required: false,
        type: 'string',
      },
      displayUsername: {
        required: false,
        type: 'string',
      },
      firstName: {
        required: false,
        type: 'string',
      },
      lastName: {
        required: false,
        type: 'string',
      },
      role: {
        required: false,
        type: 'string',
      },
      studentId: {
        required: false,
        type: 'string',
      },
      username: {
        required: false,
        type: 'string',
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
