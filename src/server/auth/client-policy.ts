import { auth } from '@/server/auth/config';
import { db } from '@/server/database';
import { env } from '@/env';

export function hasSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  return origin !== null && origin === new URL(env.BETTER_AUTH_URL).origin;
}

export async function getClientActor(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return null;
  }
  const user = await db.query.users.findFirst({
    columns: { id: true, role: true },
    where: { id: session.user.id },
  });
  return user ?? null;
}

export async function getOwnedClient(clientId: string, userId: string) {
  const client = await db.query.oauthClients.findFirst({
    where: { clientId },
  });
  return client?.userId === userId ? client : null;
}

export function clientError(error: unknown) {
  console.error('OAuth client operation failed.', error);
  return Response.json({ error: 'client_operation_failed' }, { status: 400 });
}
