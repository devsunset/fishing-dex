import { json, fail, readJson } from '../../_lib/http.js';
import {
  normalizeRaidCode, isValidRaidCode, getRaidByCode, getMembership,
  raidEnded, joinBlockReason, kstNowString,
} from '../../_lib/raids.js';

// GET /api/raids/join?code=XXXXXX — 초대 코드 확인 화면용 미리보기 (멤버 명단·조과는 노출하지 않는다)
export async function onRequestGet(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const url = new URL(request.url);
    const code = normalizeRaidCode(url.searchParams.get('code') || '');
    if (!code) return fail(400, '초대 코드를 입력해 주세요.', { field: 'code' });
    if (!isValidRaidCode(code)) return fail(400, '초대 코드는 영문 대문자와 숫자 6자리입니다.', { field: 'code' });

    const row = await env.DB.prepare(`
      SELECT r.*, u.display_name AS host_name,
             (SELECT COUNT(*) FROM raid_members rm WHERE rm.raid_id = r.id) AS member_count
      FROM raids r JOIN users u ON u.id = r.host_user_id
      WHERE r.code = ?
    `).bind(code).first();
    if (!row) return fail(404, '초대 코드를 찾을 수 없습니다. 코드를 다시 확인해 주세요.');

    const membership = await getMembership(env, Number(row.id), me.id);
    const now = kstNowString();
    return json({
      ok: true,
      raid: {
        id: Number(row.id),
        code: row.code,
        title: row.title,
        spot_name: row.spot_name || '',
        water_type: row.water_type,
        metric: row.metric,
        starts_at: row.starts_at,
        ends_at: row.ends_at,
        status: row.status,
        ended: raidEnded(row, now),
        host_name: row.host_name || '낚시꾼',
        member_count: Number(row.member_count) || 0,
        already_member: !!membership,
      },
    });
  } catch (err) {
    return fail(500, '초대 정보를 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// POST /api/raids/join — { code } 로 참가 (이미 멤버면 200 idempotent · 없는 코드 404)
export async function onRequestPost(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const code = normalizeRaidCode(parsed.data.code || '');
    if (!code) return fail(400, '초대 코드를 입력해 주세요.', { field: 'code' });
    if (!isValidRaidCode(code)) return fail(400, '초대 코드는 영문 대문자와 숫자 6자리입니다.', { field: 'code' });

    const row = await getRaidByCode(env, code);
    if (!row) return fail(404, '초대 코드를 찾을 수 없습니다. 코드를 다시 확인해 주세요.');

    const existing = await getMembership(env, Number(row.id), me.id);
    if (existing) {
      return json({ ok: true, already_member: true, raid_id: Number(row.id), code: row.code, title: row.title });
    }
    const blocked = joinBlockReason(row);
    if (blocked) return fail(409, blocked);

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO raid_members (raid_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)"
    ).bind(Number(row.id), me.id, nowIso).run();
    return json({
      ok: true,
      already_member: false,
      raid_id: Number(row.id),
      code: row.code,
      title: row.title,
    }, 201);
  } catch (err) {
    return fail(500, '레이드에 참가하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
