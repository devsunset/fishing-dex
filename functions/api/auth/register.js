import { readJson, json, fail } from '../../_lib/http.js';
import { hashPassword, createSessionToken, buildSessionCookie, getSecret } from '../../_lib/auth.js';
import { parseRegisterPayload, userToClient, USER_PUBLIC_COLUMNS } from '../../_lib/users.js';

// POST /api/auth/register — 아이디 + 비밀번호(+ 선택 닉네임) 회원가입, 성공 시 즉시 세션 쿠키 발급
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!getSecret(env)) return fail(503, '서버에 SESSION_SECRET이 설정되지 않았습니다.');

  const parsed = await readJson(request);
  if (!parsed.ok) return fail(400, parsed.error);
  const p = parseRegisterPayload(parsed.data);
  if (!p.ok) return fail(400, p.error, { field: p.field });
  const v = p.value;

  try {
    const dup = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(v.username).first();
    if (dup) return fail(409, '이미 사용 중인 아이디입니다.', { field: 'username' });

    // 첫 번째 가입자는 admin, 이후는 user
    const first = await env.DB.prepare('SELECT 1 AS n FROM users LIMIT 1').first();
    const role = first ? 'user' : 'admin';

    const hash = await hashPassword(v.password);
    const nowIso = new Date().toISOString();
    let row;
    try {
      row = await env.DB.prepare(`
        INSERT INTO users (username, display_name, password_hash, role, show_in_ranking, created_at, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?)
        RETURNING ${USER_PUBLIC_COLUMNS}
      `).bind(v.username, v.display_name, hash, role, nowIso, nowIso).first();
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (/UNIQUE/i.test(msg)) return fail(409, '이미 사용 중인 아이디입니다.', { field: 'username' });
      throw err;
    }

    const token = await createSessionToken(env, row);
    return json(
      { ok: true, authenticated: true, user: userToClient(row) },
      201,
      { 'set-cookie': buildSessionCookie(request, token) }
    );
  } catch (err) {
    return fail(500, '회원가입을 처리하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
