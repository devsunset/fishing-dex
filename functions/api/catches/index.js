import { readJson, json, fail, round1 } from '../../_lib/http.js';
import { parseCatchPayload } from '../../_lib/validate.js';
import { catchRowToClient, CATCH_SELECT_BASE } from '../../_lib/catches.js';
import { syncBadges } from '../../_lib/badges.js';
import { raidBlockReason, WATER_LABEL } from '../../_lib/raids.js';

// 조과는 항상 user_id = 로그인 사용자 로 완전 격리한다.
export async function onRequestGet(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const url = new URL(request.url);
    const water = url.searchParams.get('water') || '';
    const disposition = url.searchParams.get('disposition') || '';
    const spot = url.searchParams.get('spot') || '';
    const speciesId = Number(url.searchParams.get('species_id') || 0);
    const speciesSlug = url.searchParams.get('species') || '';
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 200), 1), 500);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);

    const where = ['c.user_id = ?'];
    const binds = [me.id];
    if (water === 'sea' || water === 'fresh') { where.push('s.water_type = ?'); binds.push(water); }
    if (disposition === 'kept' || disposition === 'released') { where.push('c.disposition = ?'); binds.push(disposition); }
    if (spot) { where.push('c.spot_name = ?'); binds.push(spot); }
    if (Number.isInteger(speciesId) && speciesId > 0) { where.push('c.species_id = ?'); binds.push(speciesId); }
    if (speciesSlug) { where.push('s.slug = ?'); binds.push(speciesSlug); }
    const whereSql = ` WHERE ${where.join(' AND ')}`;

    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM catches c JOIN species s ON s.id = c.species_id${whereSql}`
    ).bind(...binds).first();

    const { results } = await env.DB.prepare(
      `${CATCH_SELECT_BASE}${whereSql} ORDER BY c.caught_at DESC, c.id DESC LIMIT ? OFFSET ?`
    ).bind(...binds, limit, offset).all();

    const { results: spotRows } = await env.DB.prepare(
      "SELECT DISTINCT spot_name FROM catches WHERE user_id = ? AND trim(spot_name) <> '' ORDER BY spot_name COLLATE NOCASE ASC"
    ).bind(me.id).all();

    return json({
      ok: true,
      items: (results || []).map(catchRowToClient),
      total: Number(countRow && countRow.n) || 0,
      spots: (spotRows || []).map((r) => r.spot_name),
    });
  } catch (err) {
    return fail(500, '기록을 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

export async function onRequestPost(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const p = parseCatchPayload(parsed.data);
    if (!p.ok) return fail(400, p.error, { field: p.field });
    const v = p.value;

    // 기본 어종 또는 본인이 만든 커스텀 어종만 선택 가능
    const species = await env.DB.prepare(
      'SELECT id, name_ko, water_type FROM species WHERE id = ? AND (is_custom = 0 OR created_by = ?)'
    ).bind(v.species_id, me.id).first();
    if (!species) return fail(400, '존재하지 않는 어종입니다.', { field: 'species_id' });

    if (v.photo_key) {
      const ph = await env.DB.prepare('SELECT key FROM catch_photos WHERE key = ?').bind(v.photo_key).first();
      const owned = await env.DB.prepare(
        'SELECT 1 AS n FROM catch_photos WHERE key = ? AND (uploaded_by = ? OR uploaded_by IS NULL)'
      ).bind(v.photo_key, me.id).first();
      if (!ph || !owned) return fail(400, '사진 업로드를 확인할 수 없습니다. 다시 시도해 주세요.', { field: 'photo_key' });
    }

    // (선택) raid_id — 레이드 멤버·진행 상태·수역 제한을 조과 저장 전에 검증한다.
    let raid = null;
    if (parsed.data.raid_id !== undefined && parsed.data.raid_id !== null && parsed.data.raid_id !== '') {
      const raidId = Number(parsed.data.raid_id);
      if (!Number.isInteger(raidId) || raidId <= 0) {
        return fail(400, '레이드 정보가 올바르지 않습니다.', { field: 'raid_id' });
      }
      raid = await env.DB.prepare('SELECT * FROM raids WHERE id = ?').bind(raidId).first();
      if (!raid) return fail(404, '레이드를 찾을 수 없습니다.', { field: 'raid_id' });
      const membership = await env.DB.prepare(
        'SELECT role FROM raid_members WHERE raid_id = ? AND user_id = ?'
      ).bind(raidId, me.id).first();
      if (!membership) return fail(403, '레이드 멤버만 조과를 등록할 수 있습니다.', { field: 'raid_id' });
      const blocked = raidBlockReason(raid);
      if (blocked) return fail(409, blocked, { field: 'raid_id' });
      if (raid.water_type !== 'all' && species.water_type !== raid.water_type) {
        return fail(400, `${WATER_LABEL[raid.water_type]} 레이드에는 ${WATER_LABEL[raid.water_type]} 어종만 등록할 수 있습니다.`, { field: 'species_id' });
      }
    }

    const prev = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt, MAX(length_cm) AS pb FROM catches WHERE species_id = ? AND user_id = ?'
    ).bind(v.species_id, me.id).first();
    const prevCount = Number(prev && prev.cnt) || 0;
    const prevPb = prev && prev.pb != null ? Number(prev.pb) : null;

    const nowIso = new Date().toISOString();
    // 기존 기록에 대해 아직 기록되지 않은 뱃지를 먼저 소급 기록해 둔다 — 이번 조과로 새로 딴 뱃지만 newly_earned_badges 로 돌려주기 위해.
    await syncBadges(env, me.id, { nowIso });
    const ins = await env.DB.prepare(`
      INSERT INTO catches (user_id, species_id, caught_at, length_cm, weight_kg, bait, spot_name, lat, lng, disposition, memo, photo_key, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING id
    `).bind(
      me.id, v.species_id, v.caught_at, v.length_cm, v.weight_kg, v.bait, v.spot_name, v.lat, v.lng,
      v.disposition, v.memo, v.photo_key, nowIso, nowIso
    ).first();
    const newId = ins && ins.id;

    // 한 번 등록으로 개인 도감 + 레이드 자동 연계 (raid_catches 삽입)
    let raidInfo = null;
    if (raid) {
      try {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO raid_catches (raid_id, catch_id, user_id, added_at) VALUES (?, ?, ?, ?)'
        ).bind(Number(raid.id), newId, me.id, nowIso).run();
        raidInfo = { id: Number(raid.id), code: raid.code, title: raid.title, metric: raid.metric, linked: true };
      } catch (err) {
        try { await env.DB.prepare('DELETE FROM catches WHERE id = ? AND user_id = ?').bind(newId, me.id).run(); } catch { /* ignore */ }
        throw err;
      }
    }

    const row = await env.DB.prepare(`${CATCH_SELECT_BASE} WHERE c.id = ? AND c.user_id = ?`).bind(newId, me.id).first();

    const firstCatch = prevCount === 0;
    const newPb = v.length_cm != null && (prevPb == null || v.length_cm > prevPb);
    const pbDelta = newPb && prevPb != null ? round1(v.length_cm - prevPb) : null;
    const pbNow = prevPb == null ? (v.length_cm ?? null) : Math.max(prevPb, v.length_cm ?? prevPb);
    const catchCount = prevCount + 1;

    // 이번 등록으로 새로 달성한 뱃지 (user_badges 에 이번 호출에서 기록된 것만)
    let newlyEarnedBadges = [];
    try {
      const badgeState = await syncBadges(env, me.id);
      newlyEarnedBadges = badgeState.newly_earned_badges || [];
    } catch { /* 뱃지 계산 실패가 조과 저장을 막지 않는다 */ }

    return json({
      ok: true,
      item: catchRowToClient(row),
      raid: raidInfo,
      newly_earned_badges: newlyEarnedBadges,
      result: {
        first_catch: firstCatch,
        new_pb: newPb,
        pb_delta: pbDelta,
        previous_pb_cm: prevPb,
        pb_cm: pbNow,
        catch_count: catchCount,
      },
    }, 201);
  } catch (err) {
    return fail(500, '기록을 저장하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
