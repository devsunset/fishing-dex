import { json, fail, readJson } from '../../_lib/http.js';
import {
  parseRaidPayload, insertRaidWithUniqueCode, getMembership, buildRaidDetail,
  fetchRaidCatches, raidSummary,
} from '../../_lib/raids.js';

// GET /api/raids — 내가 참여 중인 레이드 목록 (진행 중 · 종료됨, 내 순위·마릿수·종수 포함)
export async function onRequestGet(context) {
  const { env, data } = context;
  const me = data.user;
  try {
    const { results: rows } = await env.DB.prepare(`
      SELECT r.*
      FROM raid_members rm JOIN raids r ON r.id = rm.raid_id
      WHERE rm.user_id = ?
    `).bind(me.id).all();

    const items = [];
    for (const r of rows || []) {
      const raidId = Number(r.id);
      const { results: memberRows } = await env.DB.prepare(
        'SELECT user_id, role FROM raid_members WHERE raid_id = ?'
      ).bind(raidId).all();
      const catches = await fetchRaidCatches(env, raidId);
      items.push(raidSummary(r, {
        memberCount: (memberRows || []).length,
        memberRows: memberRows || [],
        rows: catches,
        meId: me.id,
      }));
    }

    items.sort((a, b) => {
      if (a.ended !== b.ended) return a.ended ? 1 : -1;
      if (!a.ended) {
        if (a.ends_at !== b.ends_at) return a.ends_at < b.ends_at ? -1 : 1;
      } else {
        const ea = String(a.ended_at || a.ends_at || '');
        const eb = String(b.ended_at || b.ends_at || '');
        if (ea !== eb) return ea < eb ? 1 : -1;
      }
      return b.id - a.id;
    });

    return json({ ok: true, items, active_count: items.filter((x) => !x.ended).length, ended_count: items.filter((x) => x.ended).length });
  } catch (err) {
    return fail(500, '레이드 목록을 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// POST /api/raids — 새 레이드 생성 (6자리 초대 코드 자동 생성 · 생성자 자동 host 참가)
export async function onRequestPost(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const p = parseRaidPayload(parsed.data, { partial: false });
    if (!p.ok) return fail(400, p.error, { field: p.field });
    const v = p.value;

    const created = await insertRaidWithUniqueCode(env, {
      title: v.title,
      spot_name: v.spot_name || '',
      water_type: v.water_type,
      metric: v.metric,
      starts_at: v.starts_at,
      ends_at: v.ends_at,
      host_user_id: me.id,
    });

    const nowIso = new Date().toISOString();
    try {
      await env.DB.prepare(
        "INSERT INTO raid_members (raid_id, user_id, role, joined_at) VALUES (?, ?, 'host', ?)"
      ).bind(created.id, me.id, nowIso).run();
    } catch (err) {
      try { await env.DB.prepare('DELETE FROM raids WHERE id = ?').bind(created.id).run(); } catch { /* ignore */ }
      throw err;
    }

    const row = await env.DB.prepare('SELECT * FROM raids WHERE id = ?').bind(created.id).first();
    const membership = await getMembership(env, created.id, me.id);
    const detail = await buildRaidDetail(env, row, me.id, membership);
    return json({ ok: true, raid: detail.raid }, 201);
  } catch (err) {
    return fail(500, '레이드를 만들지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
