// All /api routes pass through here: same-origin check + session auth.
// Only /api/auth/login and /api/health are public.
import { verifySession } from '../_lib/auth.js';
import { fail } from '../_lib/http.js';

const PUBLIC_PATHS = new Set(['/api/auth/login', '/api/auth/me', '/api/health']);

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  // CSRF guard: state-changing requests from another origin are rejected.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) {
      return fail(403, '허용되지 않은 출처의 요청입니다.');
    }
  }

  if (PUBLIC_PATHS.has(path)) return context.next();

  const user = await verifySession(env, request);
  if (!user) return fail(401, '로그인이 필요합니다.');
  context.data.user = user;
  return context.next();
}
