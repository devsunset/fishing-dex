import { json, fail, readJson } from '../../../_lib/http.js';
import {
  getRaidById, getMembership, raidBlockReason, WATER_LABEL,
} from '../../../_lib/raids.js';

function parseId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// POST /api/raids/:id/catches — 내 기존 조과({ catch_id })를 레이드에 연결
export async function onRequestPost(context) {
  const { request, env, params, data } = context;
  const me = data.user;
  const raidId = parseId(params);
  if (!raidId) return fail(400, '잘못된 레이드 번호입니다.');
  try {
    const raid = await getRaidById(env, raidId);
    if (!raid) return fail(404, '레이드를 찾을 수 없습니다.');
    const membership = await getMembership(env, raidId, me.id);
    if (!membership) return fail(403, '레이드 멤버만 조과를 연결할 수 있습니다.');

    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const catchId = Number(parsed.data.catch_id);
    if (!Number.isInteger(catchId) || catchId <= 0) {
      return fail(400, '연결할 조과를 선택해 주세요.', { field: 'catch_id' });
    }

    const blocked = raidBlockReason(raid);
    if (blocked) return fail(409, blocked);

    const c = await env.DB.prepare(`
      SELECT c.id, c.species_id, s.water_type
      FROM catches c JOIN species s ON s.id = c.species_id
      WHERE c.id = ? AND c.user_id = ?
    `).bind(catchId, me.id).first();
    if (!c) return fail(404, '조과 기록을 찾을 수 없습니다.');
    if (raid.water_type !== 'all' && c.water_type !== raid.water_type) {
      return fail(400, `${WATER_LABEL[raid.water_type]} 레이드에는 ${WATER_LABEL[raid.water_type]} 어종만 연결할 수 있습니다.`, { field: 'catch_id' });
    }

    const existing = await env.DB.prepare(
      'SELECT 1 AS n FROM raid_catches WHERE raid_id = ? AND catch_id = ?'
    ).bind(raidId, catchId).first();
    if (existing) {
      return json({ ok: true, already_linked: true, raid_id: raidId, catch_id: catchId });
    }

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO raid_catches (raid_id, catch_id, user_id, added_at) VALUES (?, ?, ?, ?)'
    ).bind(raidId, catchId, me.id, nowIso).run();
    return json({ ok: true, linked: true, raid_id: raidId, catch_id: catchId }, 201);
  } catch (err) {
    return fail(500, '조과를 레이드에 연결하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
