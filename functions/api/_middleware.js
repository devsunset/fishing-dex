// All /api routes pass through here: same-origin check + multi-user session auth.
// Public: POST /api/auth/login · POST /api/auth/register · GET /api/auth/me · GET /api/health
import { verifySession } from '../_lib/auth.js';
import { fail } from '../_lib/http.js';
import { getUserById, userToClient } from '../_lib/users.js';

const ALWAYS_PUBLIC = new Set(['/api/auth/login', '/api/auth/register', '/api/health']);

function isPublic(path, method) {
  if (ALWAYS_PUBLIC.has(path)) return true;
  if (path === '/api/auth/me' && method === 'GET') return true;
  return false;
}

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

  if (isPublic(path, request.method)) return context.next();

  const session = await verifySession(env, request);
  if (!session) return fail(401, '로그인이 필요합니다.');
  try {
    const row = await getUserById(env, session.uid);
    if (!row) return fail(401, '로그인이 필요합니다.');
    context.data.user = userToClient(row);
  } catch (err) {
    return fail(500, '로그인 정보를 확인하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
  return context.next();
}
