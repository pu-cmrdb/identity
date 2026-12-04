import { auth } from '@/server/auth/config';
import {
  clientError,
  getClientActor,
  hasSameOrigin,
} from '@/server/auth/client-policy';
import { BASELINE_SIGN_IN_SCOPES, oauthMutationUser } from '@/lib/oauth-policy';
import { validateOAuthRedirectUri } from '@/lib/oauth-redirect-uri';

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return new Response(null, { status: 403 });
  }
  const actor = await getClientActor(request);
  if (!actor) {
    return new Response(null, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return new Response(null, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const applicationType = input.applicationType;
  const authentication = input.clientAuthentication;
  const redirectUris = input.redirectUris;
  if (
    !name
    || name.length > 100
    || (applicationType !== 'web' && applicationType !== 'native')
    || (authentication !== 'public' && authentication !== 'confidential')
    || !Array.isArray(redirectUris)
    || redirectUris.length < 1
    || redirectUris.length > 10
    || redirectUris.some(
      (uri) =>
        typeof uri !== 'string'
        || validateOAuthRedirectUri(uri, applicationType),
    )
    || new Set(redirectUris).size !== redirectUris.length
  ) {
    return new Response(null, { status: 400 });
  }
  const normalizedUris = redirectUris.map((uri: string) => uri.trim());
  if (new Set(normalizedUris).size !== normalizedUris.length) {
    return new Response(null, { status: 400 });
  }

  try {
    const client = await oauthMutationUser.run(actor.id, () =>
      auth.api.createOAuthClient({
        body: {
          application_type: applicationType,
          client_name: name,
          grant_types:
            authentication === 'public'
              ? ['authorization_code', 'refresh_token']
              : ['authorization_code', 'refresh_token', 'client_credentials'],
          redirect_uris: normalizedUris,
          scope: BASELINE_SIGN_IN_SCOPES.join(' '),
          token_endpoint_auth_method:
            authentication === 'public' ? 'none' : 'client_secret_basic',
        },
        headers: request.headers,
      }),
    );
    return Response.json(client, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return clientError(error);
  }
}
