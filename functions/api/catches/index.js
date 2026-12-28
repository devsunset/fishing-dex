import { readJson, json, fail, round1 } from '../../_lib/http.js';
import { parseCatchPayload } from '../../_lib/validate.js';
import { catchRowToClient, CATCH_SELECT_BASE } from '../../_lib/catches.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  try {
    const url = new URL(request.url);
    const water = url.searchParams.get('water') || '';
    const disposition = url.searchParams.get('disposition') || '';
    const spot = url.searchParams.get('spot') || '';
    const speciesId = Number(url.searchParams.get('species_id') || 0);
    const speciesSlug = url.searchParams.get('species') || '';
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 200), 1), 500);
    const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);

    const where = [];
    const binds = [];
    if (water === 'sea' || water === 'fresh') { where.push('s.water_type = ?'); binds.push(water); }
    if (disposition === 'kept' || disposition === 'released') { where.push('c.disposition = ?'); binds.push(disposition); }
    if (spot) { where.push('c.spot_name = ?'); binds.push(spot); }
    if (Number.isInteger(speciesId) && speciesId > 0) { where.push('c.species_id = ?'); binds.push(speciesId); }
    if (speciesSlug) { where.push('s.slug = ?'); binds.push(speciesSlug); }
    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';

    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM catches c JOIN species s ON s.id = c.species_id${whereSql}`
    ).bind(...binds).first();

    const { results } = await env.DB.prepare(
      `${CATCH_SELECT_BASE}${whereSql} ORDER BY c.caught_at DESC, c.id DESC LIMIT ? OFFSET ?`
    ).bind(...binds, limit, offset).all();

    const { results: spotRows } = await env.DB.prepare(
      "SELECT DISTINCT spot_name FROM catches WHERE trim(spot_name) <> '' ORDER BY spot_name COLLATE NOCASE ASC"
    ).all();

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
  const { request, env } = context;
  try {
    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const p = parseCatchPayload(parsed.data);
    if (!p.ok) return fail(400, p.error, { field: p.field });
    const v = p.value;

    const species = await env.DB.prepare('SELECT id, name_ko, water_type FROM species WHERE id = ?').bind(v.species_id).first();
    if (!species) return fail(400, '존재하지 않는 어종입니다.', { field: 'species_id' });

    if (v.photo_key) {
      const ph = await env.DB.prepare('SELECT key FROM catch_photos WHERE key = ?').bind(v.photo_key).first();
      if (!ph) return fail(400, '사진 업로드를 확인할 수 없습니다. 다시 시도해 주세요.', { field: 'photo_key' });
    }

    const prev = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt, MAX(length_cm) AS pb FROM catches WHERE species_id = ?'
    ).bind(v.species_id).first();
    const prevCount = Number(prev && prev.cnt) || 0;
    const prevPb = prev && prev.pb != null ? Number(prev.pb) : null;

    const nowIso = new Date().toISOString();
    const ins = await env.DB.prepare(`
      INSERT INTO catches (species_id, caught_at, length_cm, weight_kg, bait, spot_name, lat, lng, disposition, memo, photo_key, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING id
    `).bind(
      v.species_id, v.caught_at, v.length_cm, v.weight_kg, v.bait, v.spot_name, v.lat, v.lng,
      v.disposition, v.memo, v.photo_key, nowIso, nowIso
    ).first();
    const newId = ins && ins.id;

    const row = await env.DB.prepare(`${CATCH_SELECT_BASE} WHERE c.id = ?`).bind(newId).first();

    const firstCatch = prevCount === 0;
    const newPb = v.length_cm != null && (prevPb == null || v.length_cm > prevPb);
    const pbDelta = newPb && prevPb != null ? round1(v.length_cm - prevPb) : null;
    const pbNow = prevPb == null ? (v.length_cm ?? null) : Math.max(prevPb, v.length_cm ?? prevPb);
    const catchCount = prevCount + 1;

    return json({
      ok: true,
      item: catchRowToClient(row),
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
