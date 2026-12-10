import { NextRequest, NextResponse } from 'next/server';
import {
  verifyAdminPassword,
  createAdminToken,
  isAdminAuthenticated,
  isAdminEnabled,
  COOKIE_NAME,
  SESSION_DURATION_MS,
  MAX_PASSWORD_LENGTH,
} from '@/lib/admin/auth';
import { checkRateLimit, getClientIp, retryAfterSeconds } from '@/lib/rate-limit';
import { isHttpsRequest } from '@/lib/auth';
import { getConfigOrNull } from '@/lib/config';
import { pickPublicLoginPhoto } from '@/lib/admin/loginPhoto';

/** Admin login attempts per minute per IP — the highest-value credential in the app. */
const ADMIN_AUTH_RPM = 5;

/** POST: Login with admin password. */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`admin-auth:${ip}`, ADMIN_AUTH_RPM);
  if (!rl.success) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfterSeconds(rl.resetAt)) },
      },
    );
  }

  if (!isAdminEnabled()) {
    return NextResponse.json(
      { error: 'Admin panel is not enabled. Set ADMIN_PASSWORD in your environment.' },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body?.password || typeof body.password !== 'string') {
    return NextResponse.json({ error: 'Password is required' }, { status: 400 });
  }
  // Reject before hashing rather than after: nothing downstream should have to
  // carry an unbounded request body.
  if (body.password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json({ error: 'Password is too long' }, { status: 400 });
  }

  if (!(await verifyAdminPassword(body.password))) {
    return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
  }

  const token = createAdminToken();
  const response = NextResponse.json({ success: true });

  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttpsRequest(request),
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_DURATION_MS / 1000,
  });

  return response;
}

/** GET: Check session status. */
export async function GET() {
  if (!isAdminEnabled()) {
    return NextResponse.json({ authenticated: false, enabled: false });
  }

  const authenticated = await isAdminAuthenticated();
  if (authenticated) {
    return NextResponse.json({ authenticated: true, enabled: true });
  }

  const loginPhotoUrl = await pickPublicLoginPhoto(getConfigOrNull());
  return NextResponse.json({
    authenticated: false,
    enabled: true,
    ...(loginPhotoUrl ? { loginPhotoUrl } : {}),
  });
}

/** DELETE: Logout. */
export async function DELETE(request: NextRequest) {
  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: isHttpsRequest(request),
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
  return response;
}
