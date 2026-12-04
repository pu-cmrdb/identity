import {
  verifyAccessTokenRequest,
  requestToResourceInput,
} from 'better-auth/oauth2';
import { count } from 'drizzle-orm';

import { oauthIssuer, oauthJwksUrl, oauthResource } from '@/server/auth/config';
import { db, schema } from '@/server/database';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function parseNonNegativeInteger(value: string | null, fallback: number) {
  if (value === null) {
    return fallback;
  }
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export async function GET(request: Request) {
  try {
    const token = await verifyAccessTokenRequest(
      requestToResourceInput(request),
      {
        jwksUrl: oauthJwksUrl,
        requiredScopes: ['users:read'],
        verifyOptions: {
          audience: oauthResource,
          issuer: oauthIssuer,
        },
      },
    );
    if (token.token_use !== 'service') {
      throw new Error('A service token is required.');
    }
  } catch {
    return Response.json(
      {
        error: 'unauthorized',
        message: 'A valid users:read access token is required.',
      },
      {
        headers: {
          'WWW-Authenticate': 'Bearer realm="users", error="invalid_token"',
        },
        status: 401,
      },
    );
  }

  const url = new URL(request.url);
  const cursor = parseNonNegativeInteger(url.searchParams.get('cursor'), 0);
  const requestedLimit = parseNonNegativeInteger(
    url.searchParams.get('limit'),
    DEFAULT_LIMIT,
  );

  if (
    cursor === null
    || requestedLimit === null
    || requestedLimit < 1
    || requestedLimit > MAX_LIMIT
  ) {
    return Response.json(
      {
        error: 'invalid_request',
        message:
          'cursor must be a non-negative integer and limit must be between 1 and 100.',
      },
      { status: 400 },
    );
  }

  const limit = requestedLimit;
  const [users, total] = await Promise.all([
    db.query.users.findMany({
      columns: {
        displayUsername: true,
        id: true,
        image: true,
        name: true,
        username: true,
      },
      limit,
      offset: cursor,
      orderBy: { id: 'asc' },
    }),
    db.select({ count: count() }).from(schema.users),
  ]);

  const totalItems = total[0]?.count ?? 0;
  const hasNextPage = cursor + users.length < totalItems;

  return Response.json({
    data: users.map((user) => ({
      ...user,
      username: user.username ?? '',
    })),
    meta: {
      currentCursor: cursor,
      currentPage: totalItems === 0 ? 0 : Math.floor(cursor / limit) + 1,
      hasNextPage,
      hasPreviousPage: cursor > 0,
      nextCursor: hasNextPage ? cursor + users.length : null,
      perPage: limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    },
  });
}
