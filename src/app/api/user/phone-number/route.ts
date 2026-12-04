import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';

import { auth } from '@/server/auth/config';
import { db } from '@/server/database';
import { users } from '@/server/database/schema/auth';

export async function PATCH(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json(
      { error: 'Invalid request origin.' },
      { status: 403 },
    );
  }

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 },
    );
  }

  let phoneNumber: unknown;
  try {
    ({ phoneNumber } = await request.json());
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 },
    );
  }

  if (phoneNumber !== null && typeof phoneNumber !== 'string') {
    return NextResponse.json(
      { error: 'Invalid phone number.' },
      { status: 400 },
    );
  }

  const normalizedPhoneNumber =
    typeof phoneNumber === 'string' ? phoneNumber.trim() || null : null;
  if (normalizedPhoneNumber && normalizedPhoneNumber.length > 40) {
    return NextResponse.json(
      { error: 'Phone number is too long.' },
      { status: 400 },
    );
  }

  try {
    await db
      .update(users)
      .set({
        phoneNumber: normalizedPhoneNumber,
        phoneNumberVerified: false,
      })
      .where(eq(users.id, session.user.id));
  } catch {
    return NextResponse.json(
      { error: 'This phone number could not be saved.' },
      { status: 409 },
    );
  }

  return NextResponse.json({ success: true });
}
