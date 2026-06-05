import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

const REQUEST_ID_HEADER = 'x-request-id';
// 22-char base64-ish, URL-safe. Uses Web Crypto so this runs in the
// Edge runtime where the middleware lives.
function newRequestId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function middleware(request: NextRequest) {
  const requestId = request.headers.get(REQUEST_ID_HEADER) ?? newRequestId();

  // Forward the id to downstream handlers via the request headers.
  request.headers.set(REQUEST_ID_HEADER, requestId);

  const response = await updateSession(request);

  // Also surface it on the response so clients (and support) see it.
  response.headers.set(REQUEST_ID_HEADER, requestId);

  return response;
}

export { NextResponse };

export const config = {
  matcher: [
    // Match all paths except static assets, _next, and image optimisation.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
