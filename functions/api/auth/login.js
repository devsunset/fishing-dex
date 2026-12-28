import {
  readJson, json, fail, clientIp,
} from '../../_lib/http.js';
import {
  verifyPassword, createSessionToken, buildSessionCookie, getPassword, getSecret,
} from '../../_lib/auth.js';

const WINDOW_SECONDS = 600; // 10 minutes
const MAX_FAILURES = 8;

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!getPassword(env)) {
    return fail(503, '서버에 ADMIN_PASSWORD가 설정되지 않았습니다.');
  }
  if (!getSecret(env)) {
    return fail(503, '서버에 SESSION_SECRET이 설정되지 않았습니다.');
  }

  const parsed = await readJson(request);
  if (!parsed.ok) return fail(400, parsed.error);
  const password = parsed.data.password;

  const ip = clientIp(request);
  const now = Math.floor(Date.now() / 1000);

  // prune old attempts (cheap) and count recent failures for this IP
  await env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').bind(now - 86400).run();
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS c FROM login_attempts WHERE ip = ? AND success = 0 AND attempted_at > ?'
  ).bind(ip, now - WINDOW_SECONDS).first();
  if ((row && Number(row.c)) >= MAX_FAILURES) {
    return fail(429, '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.');
  }

  const check = await verifyPassword(env, password);
  if (!check.ok) {
    await env.DB.prepare('INSERT INTO login_attempts (ip, success, attempted_at) VALUES (?, 0, ?)').bind(ip, now).run();
    return fail(401, '비밀번호가 올바르지 않습니다.');
  }

  await env.DB.prepare('INSERT INTO login_attempts (ip, success, attempted_at) VALUES (?, 1, ?)').bind(ip, now).run();
  // reset failures after a successful login
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ? AND success = 0').bind(ip).run();

  const token = await createSessionToken(env);
  return json(
    { ok: true, authenticated: true },
    200,
    { 'set-cookie': buildSessionCookie(request, token) }
  );
}
