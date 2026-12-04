import { auth } from '@/server/auth/config';
import {
  clientError,
  getClientActor,
  getOwnedClient,
  hasSameOrigin,
} from '@/server/auth/client-policy';
import { oauthMutationUser } from '@/lib/oauth-policy';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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
  if (client.tokenEndpointAuthMethod === 'none') {
    return new Response(null, { status: 400 });
  }
  try {
    const result = await oauthMutationUser.run(actor.id, () =>
      auth.api.rotateClientSecret({
        body: { client_id: id },
        headers: request.headers,
      }),
    );
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return clientError(error);
  }
}
