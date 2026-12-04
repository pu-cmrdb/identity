import { notFound, redirect } from 'next/navigation';
import { db } from '@/server/database';
import { hashEmail } from '@/lib/utils';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: RouteContext<'/api/user/[id]/image'>,
) {
  const { id: userId } = await params;

  const result = await db.query.users.findFirst({
    columns: { email: true },
    where: { id: userId },
  });

  if (!result) {
    notFound();
  }

  const hash = await hashEmail(result.email);

  redirect(`https://www.gravatar.com/avatar/${hash}?d=identicon`);
}
