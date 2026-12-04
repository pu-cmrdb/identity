import { eq } from 'drizzle-orm';
import { auth, oauthResource } from '@/server/auth/config';
import {
  clientError,
  getClientActor,
  getOwnedClient,
  hasSameOrigin,
} from '@/server/auth/client-policy';
import { db, schema } from '@/server/database';
import {
  IAM_RESOURCE,
  IAM_SCOPES,
  oauthMutationUser,
  SERVICE_SCOPES,
  SIGN_IN_SCOPES,
  validateScopes,
} from '@/lib/oauth-policy';
import { validateOAuthRedirectUri } from '@/lib/oauth-redirect-uri';

type Context = { params: Promise<{ id: string }> };

function validLogo(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1_400_000) {
    return false;
  }
  const match =
    /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) {
    return false;
  }
  const bytes = Buffer.from(match[2] ?? '', 'base64');
  if (bytes.length < 12 || bytes.length > 1024 * 1024) {
    return false;
  }
  const signature = bytes.subarray(0, 12).toString('hex');
  return (
    (match[1] === 'png' && signature.startsWith('89504e470d0a1a0a'))
    || (match[1] === 'jpeg' && signature.startsWith('ffd8ff'))
    || (match[1] === 'webp'
      && bytes.toString('ascii', 0, 4) === 'RIFF'
      && bytes.toString('ascii', 8, 12) === 'WEBP')
  );
}

export async function GET(request: Request, context: Context) {
  const actor = await getClientActor(request);
  if (!actor) {
    return new Response(null, { status: 401 });
  }
  const { id } = await context.params;
  const client = await getOwnedClient(id, actor.id);
  if (!client) {
    return new Response(null, { status: 404 });
  }
  const links = await db
    .select({ resourceId: schema.oauthClientResources.resourceId })
    .from(schema.oauthClientResources)
    .where(eq(schema.oauthClientResources.clientId, id));
  return Response.json(
    {
      applicationType: client.applicationType,
      authentication: client.tokenEndpointAuthMethod,
      disabled: client.disabled ?? false,
      isAdmin: actor.role === 'admin',
      resources: links.map((link) => link.resourceId),
      serviceScopes: client.clientCredentialsScopes ?? [],
      signInScopes: client.scopes ?? [],
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function PATCH(request: Request, context: Context) {
  if (!hasSameOrigin(request)) {
    return new Response(null, { status: 403 });
  }
  const actor = await getClientActor(request);
  if (!actor) {
    return new Response(null, { status: 401 });
  }
  const { id } = await context.params;
  const client = await getOwnedClient(id, actor.id);
  if (!client) {
    return new Response(null, { status: 404 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return new Response(null, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const allowedKeys = [
    'name',
    'redirectUris',
    'logoUri',
    'signInScopes',
    'serviceScopes',
    'disabled',
  ];
  if (Object.keys(input).some((key) => !allowedKeys.includes(key))) {
    return new Response(null, { status: 400 });
  }

  const update: Record<string, unknown> = {};
  if ('name' in input) {
    if (
      typeof input.name !== 'string'
      || !input.name.trim()
      || input.name.length > 100
    ) {
      return new Response(null, { status: 400 });
    }
    update.client_name = input.name.trim();
  }
  if ('redirectUris' in input) {
    const uris = input.redirectUris;
    const type = client.applicationType === 'native' ? 'native' : 'web';
    if (
      !Array.isArray(uris)
      || uris.length < 1
      || uris.length > 10
      || uris.some(
        (uri) => typeof uri !== 'string' || validateOAuthRedirectUri(uri, type),
      )
      || new Set(uris).size !== uris.length
    ) {
      return new Response(null, { status: 400 });
    }
    const normalizedUris = uris.map((uri: string) => uri.trim());
    if (new Set(normalizedUris).size !== normalizedUris.length) {
      return new Response(null, { status: 400 });
    }
    update.redirect_uris = normalizedUris;
  }
  if ('logoUri' in input) {
    if (!validLogo(input.logoUri)) {
      return Response.json({ error: 'invalid_icon' }, { status: 400 });
    }
    update.logo_uri = input.logoUri;
  }
  if ('signInScopes' in input) {
    if (
      !validateScopes(input.signInScopes, SIGN_IN_SCOPES)
      || !input.signInScopes.includes('openid')
    ) {
      return new Response(null, { status: 400 });
    }
    update.scope = input.signInScopes.join(' ');
  }
  let serviceScopes: string[] | undefined;
  if ('serviceScopes' in input) {
    if (client.tokenEndpointAuthMethod === 'none') {
      return new Response(null, { status: 400 });
    }
    const allowed =
      actor.role === 'admin'
        ? [...SERVICE_SCOPES, ...IAM_SCOPES]
        : [...SERVICE_SCOPES];
    if (!validateScopes(input.serviceScopes, allowed)) {
      return new Response(null, { status: 403 });
    }
    serviceScopes = input.serviceScopes;
    update.client_credentials_scopes = serviceScopes;
  }
  let disabled: boolean | undefined;
  if ('disabled' in input) {
    if (typeof input.disabled !== 'boolean') {
      return new Response(null, { status: 400 });
    }
    disabled = input.disabled;
  }
  if (Object.keys(update).length === 0 && disabled === undefined) {
    return new Response(null, { status: 400 });
  }

  try {
    await oauthMutationUser.run(actor.id, async () => {
      if (Object.keys(update).length > 0) {
        await auth.api.adminUpdateOAuthClient({
          body: { client_id: id, update },
          headers: request.headers,
        });
      }
      if (disabled !== undefined) {
        await db
          .update(schema.oauthClients)
          .set({ disabled, updatedAt: new Date() })
          .where(eq(schema.oauthClients.clientId, id));
      }
      if (serviceScopes) {
        const required = new Set<string>();
        if (
          serviceScopes.some((scope) =>
            SERVICE_SCOPES.includes(scope as (typeof SERVICE_SCOPES)[number]),
          )
        ) {
          required.add(oauthResource);
        }
        if (
          serviceScopes.some((scope) =>
            IAM_SCOPES.includes(scope as (typeof IAM_SCOPES)[number]),
          )
        ) {
          required.add(IAM_RESOURCE);
        }
        const links = await db
          .select({ resourceId: schema.oauthClientResources.resourceId })
          .from(schema.oauthClientResources)
          .where(eq(schema.oauthClientResources.clientId, id));
        for (const link of links) {
          if (!required.has(link.resourceId)) {
            await auth.api.adminUnlinkClientResource({
              headers: request.headers,
              params: { client_id: id, identifier: link.resourceId },
            });
          }
        }
        for (const resource of required) {
          if (!links.some((link) => link.resourceId === resource)) {
            await auth.api.adminLinkClientResource({
              headers: request.headers,
              params: { client_id: id, identifier: resource },
            });
          }
        }
      }
    });
    return Response.json({ ok: true });
  } catch (error) {
    return clientError(error);
  }
}
