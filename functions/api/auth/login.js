import { readJson, json, fail, clientIp } from '../../_lib/http.js';
import { verifyPassword, createSessionToken, buildSessionCookie, getSecret } from '../../_lib/auth.js';
import { normalizeUsername, userToClient, USER_PUBLIC_COLUMNS } from '../../_lib/users.js';

const WINDOW_SECONDS = 600; // 10 minutes
const MAX_FAILURES = 8;

// POST /api/auth/login — 아이디 + 비밀번호 로그인 (IP당 10분 내 8회 실패 시 429 잠금)
export async function onRequestPost(context) {
  const { request, env } = context;

  if (!getSecret(env)) {
    return fail(503, '서버에 SESSION_SECRET이 설정되지 않았습니다.');
  }

  const parsed = await readJson(request);
  if (!parsed.ok) return fail(400, parsed.error);
  const username = normalizeUsername(parsed.data.username);
  const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';
  if (!username || !password) {
    return fail(400, '아이디와 비밀번호를 모두 입력해 주세요.', { field: !username ? 'username' : 'password' });
  }

  const ip = clientIp(request);
  const now = Math.floor(Date.now() / 1000);

  // prune old attempts (cheap) and count recent failures for this IP
  await env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').bind(now - 86400).run();
  const lockRow = await env.DB.prepare(
    'SELECT COUNT(*) AS c FROM login_attempts WHERE ip = ? AND success = 0 AND attempted_at > ?'
  ).bind(ip, now - WINDOW_SECONDS).first();
  if ((lockRow && Number(lockRow.c)) >= MAX_FAILURES) {
    return fail(429, '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.');
  }

  let row = null;
  let ok = false;
  try {
    row = await env.DB.prepare(
      `SELECT id, username, display_name, role, show_in_ranking, created_at, updated_at, password_hash
       FROM users WHERE username = ?`
    ).bind(username).first();
    if (row) ok = await verifyPassword(password, row.password_hash);
  } catch (err) {
    return fail(500, '로그인을 처리하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }

  if (!ok || !row) {
    await env.DB.prepare('INSERT INTO login_attempts (ip, success, attempted_at) VALUES (?, 0, ?)').bind(ip, now).run();
    return fail(401, '아이디 또는 비밀번호가 올바르지 않습니다.');
  }

  await env.DB.prepare('INSERT INTO login_attempts (ip, success, attempted_at) VALUES (?, 1, ?)').bind(ip, now).run();
  // reset failures after a successful login
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ? AND success = 0').bind(ip).run();

  const user = userToClient(row);
  const token = await createSessionToken(env, row);
  return json(
    { ok: true, authenticated: true, user },
    200,
    { 'set-cookie': buildSessionCookie(request, token) }
  );
}

export { USER_PUBLIC_COLUMNS };
