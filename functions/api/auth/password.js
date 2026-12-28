import { json, fail, readJson } from '../../_lib/http.js';
import { hashPassword, createSessionToken, buildSessionCookie } from '../../_lib/auth.js';
import { parsePasswordChange, checkCurrentPassword } from '../../_lib/users.js';

// POST /api/auth/password — 현재 비밀번호 검증 후 새 비밀번호로 변경 (로그인 필요)
export async function onRequestPost(context) {
  const { request, env } = context;
  const user = context.data && context.data.user;
  if (!user) return fail(401, '로그인이 필요합니다.');

  const parsed = await readJson(request);
  if (!parsed.ok) return fail(400, parsed.error);
  const p = parsePasswordChange(parsed.data);
  if (!p.ok) return fail(400, p.error, { field: p.field });
  const v = p.value;

  try {
    const ok = await checkCurrentPassword(env, user.id, v.current_password);
    if (!ok) return fail(401, '현재 비밀번호가 올바르지 않습니다.', { field: 'current_password' });

    const hash = await hashPassword(v.new_password);
    await env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(hash, new Date().toISOString(), user.id).run();

    // 세션 400일 연장(같은 uid) — 기존 다른 기기 세션도 서명상 유효하므로 비밀번호가 바뀌어도 유지된다.
    const token = await createSessionToken(env, user);
    return json({ ok: true, changed: true }, 200, { 'set-cookie': buildSessionCookie(request, token) });
  } catch (err) {
    return fail(500, '비밀번호를 변경하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
