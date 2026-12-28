import { json, fail, readJson } from '../../_lib/http.js';
import {
  verifySession,
  shouldRefreshSession,
  createSessionToken,
  buildSessionCookie,
} from '../../_lib/auth.js';
import { getUserById, userToClient, parseProfilePatch } from '../../_lib/users.js';

async function summaryFor(env, userId) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS total_catches, COUNT(DISTINCT species_id) AS species_caught
     FROM catches WHERE user_id = ?`
  ).bind(userId).first();
  return {
    total_catches: Number(row && row.total_catches) || 0,
    species_caught: Number(row && row.species_caught) || 0,
  };
}

// GET /api/auth/me — 미로그인도 200 { authenticated: false } 로 응답한다.
export async function onRequestGet(context) {
  const { env, request } = context;
  const session = await verifySession(env, request);
  if (!session) return json({ ok: true, authenticated: false });
  try {
    const row = await getUserById(env, session.uid);
    if (!row) return json({ ok: true, authenticated: false });
    // 슬라이딩 만료 연장: 남은 기간이 350일 미만이면(기존 30일 쿠키 포함) 400일 새 토큰을 Set-Cookie 로 재발급한다.
    // DB 에서 사용자 존재를 확인한 뒤에만 갱신한다.
    const headers = {};
    if (shouldRefreshSession(session)) {
      const token = await createSessionToken(env, row);
      headers['set-cookie'] = buildSessionCookie(request, token);
    }
    return json({
      ok: true,
      authenticated: true,
      user: userToClient(row),
      summary: await summaryFor(env, row.id),
      photo_storage: env.PHOTOS ? 'r2' : 'd1',
    }, 200, headers);
  } catch (err) {
    return fail(500, '사용자 정보를 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// PATCH /api/auth/me — 닉네임 변경 · 랭킹 공개 토글 (로그인 필요, _middleware 가 context.data.user 를 채운다)
export async function onRequestPatch(context) {
  const { request, env } = context;
  const user = context.data && context.data.user;
  if (!user) return fail(401, '로그인이 필요합니다.');
  const parsed = await readJson(request);
  if (!parsed.ok) return fail(400, parsed.error);
  const p = parseProfilePatch(parsed.data);
  if (!p.ok) return fail(400, p.error, { field: p.field });

  const v = p.value;
  const sets = [];
  const binds = [];
  if (v.display_name !== undefined) { sets.push('display_name = ?'); binds.push(v.display_name); }
  if (v.show_in_ranking !== undefined) { sets.push('show_in_ranking = ?'); binds.push(v.show_in_ranking ? 1 : 0); }
  sets.push('updated_at = ?');
  binds.push(new Date().toISOString());
  binds.push(user.id);

  try {
    await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
    const row = await getUserById(env, user.id);
    return json({ ok: true, user: userToClient(row), summary: await summaryFor(env, user.id) });
  } catch (err) {
    return fail(500, '프로필을 저장하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
