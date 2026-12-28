import { json, fail, readJson } from '../../../_lib/http.js';
import {
  getRaidById, getMembership, buildRaidDetail, parseRaidPayload, raidEnded,
} from '../../../_lib/raids.js';

function parseId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/raids/:id — 멤버 전용 상세 (실시간 리더보드 3기준 + 멤버 + 조과 피드)
export async function onRequestGet(context) {
  const { env, params, data } = context;
  const me = data.user;
  const id = parseId(params);
  if (!id) return fail(400, '잘못된 레이드 번호입니다.');
  try {
    const row = await getRaidById(env, id);
    if (!row) return fail(404, '레이드를 찾을 수 없습니다.');
    const membership = await getMembership(env, id, me.id);
    if (!membership) return fail(403, '레이드 멤버만 볼 수 있습니다.');
    const detail = await buildRaidDetail(env, row, me.id, membership);
    return json({ ok: true, ...detail, generated_at: new Date().toISOString() });
  } catch (err) {
    return fail(500, '레이드를 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// PATCH /api/raids/:id — 방장 전용 (action:'end' 종료 처리 · 제목/수역/기준/기간 수정)
export async function onRequestPatch(context) {
  const { request, env, params, data } = context;
  const me = data.user;
  const id = parseId(params);
  if (!id) return fail(400, '잘못된 레이드 번호입니다.');
  try {
    const row = await getRaidById(env, id);
    if (!row) return fail(404, '레이드를 찾을 수 없습니다.');
    const membership = await getMembership(env, id, me.id);
    if (!membership) return fail(403, '레이드 멤버만 접근할 수 있습니다.');
    if (membership.role !== 'host') return fail(403, '방장만 레이드를 수정할 수 있습니다.');

    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const body = parsed.data;
    const nowIso = new Date().toISOString();

    if (body.action !== undefined && body.action !== 'end') {
      return fail(400, '지원하지 않는 동작입니다.', { field: 'action' });
    }

    if (body.action === 'end') {
      if (!raidEnded(row) || row.status !== 'ended') {
        await env.DB.prepare("UPDATE raids SET status = 'ended', ended_at = ? WHERE id = ?").bind(nowIso, id).run();
      }
      const updated = await getRaidById(env, id);
      const detail = await buildRaidDetail(env, updated, me.id, membership);
      return json({ ok: true, ...detail });
    }

    const p = parseRaidPayload(body, { partial: true });
    if (!p.ok) return fail(400, p.error, { field: p.field });
    const v = p.value;
    const keys = Object.keys(v).filter((k) => ['title', 'spot_name', 'water_type', 'metric', 'starts_at', 'ends_at'].includes(k));
    if (!keys.length) return fail(400, '변경할 내용이 없습니다.');

    const merged = {
      title: v.title !== undefined ? v.title : row.title,
      spot_name: v.spot_name !== undefined ? v.spot_name : row.spot_name,
      water_type: v.water_type !== undefined ? v.water_type : row.water_type,
      metric: v.metric !== undefined ? v.metric : row.metric,
      starts_at: v.starts_at !== undefined ? v.starts_at : row.starts_at,
      ends_at: v.ends_at !== undefined ? v.ends_at : row.ends_at,
    };
    if (merged.ends_at <= merged.starts_at) {
      return fail(400, '종료 일시는 시작 일시보다 뒤여야 합니다.', { field: 'ends_at' });
    }
    await env.DB.prepare(`
      UPDATE raids SET title = ?, spot_name = ?, water_type = ?, metric = ?, starts_at = ?, ends_at = ?
      WHERE id = ?
    `).bind(merged.title, merged.spot_name, merged.water_type, merged.metric, merged.starts_at, merged.ends_at, id).run();

    const updated = await getRaidById(env, id);
    const detail = await buildRaidDetail(env, updated, me.id, membership);
    return json({ ok: true, ...detail });
  } catch (err) {
    return fail(500, '레이드를 수정하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// DELETE /api/raids/:id — 방장 전용 레이드 삭제 (조과 자체는 개인 도감에 그대로 남는다)
export async function onRequestDelete(context) {
  const { env, params, data } = context;
  const me = data.user;
  const id = parseId(params);
  if (!id) return fail(400, '잘못된 레이드 번호입니다.');
  try {
    const row = await getRaidById(env, id);
    if (!row) return fail(404, '레이드를 찾을 수 없습니다.');
    const membership = await getMembership(env, id, me.id);
    if (!membership) return fail(403, '레이드 멤버만 접근할 수 있습니다.');
    if (membership.role !== 'host') return fail(403, '방장만 레이드를 삭제할 수 있습니다.');
    await env.DB.prepare('DELETE FROM raids WHERE id = ?').bind(id).run();
    return json({ ok: true, deleted: id });
  } catch (err) {
    return fail(500, '레이드를 삭제하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
