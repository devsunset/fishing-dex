import { json, fail } from '../../_lib/http.js';
import { speciesToClient } from '../../_lib/species.js';

// 기본 어종(is_custom=0) 또는 내가 만든 커스텀 어종(created_by=me)만 보인다.
export async function onRequestGet(context) {
  const { env, params, data } = context;
  const me = data.user;
  try {
    const slug = String(params.slug || '');
    const row = await env.DB.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM catches c WHERE c.species_id = s.id AND c.user_id = ?) AS catch_count,
        (SELECT MAX(c.length_cm) FROM catches c WHERE c.species_id = s.id AND c.user_id = ?) AS pb_cm,
        (SELECT c.photo_key FROM catches c
           WHERE c.species_id = s.id AND c.user_id = ?
             AND c.photo_key IS NOT NULL AND c.photo_key <> ''
           ORDER BY COALESCE(c.length_cm, -1) DESC, c.caught_at DESC, c.id DESC LIMIT 1) AS best_photo_key
      FROM species s
      WHERE s.slug = ? AND (s.is_custom = 0 OR s.created_by = ?)
    `).bind(me.id, me.id, me.id, slug, me.id).first();

    if (!row) return fail(404, '어종을 찾을 수 없습니다.');

    const item = speciesToClient(row);
    const agg = await env.DB.prepare(`
      SELECT COUNT(*) AS catch_count, MAX(length_cm) AS pb_cm, MAX(weight_kg) AS pb_weight_kg,
             MIN(caught_at) AS first_caught_at, MAX(caught_at) AS last_caught_at
      FROM catches WHERE species_id = ? AND user_id = ?
    `).bind(row.id, me.id).first();

    const { results: hist } = await env.DB.prepare(`
      SELECT id, caught_at, length_cm, weight_kg, bait, spot_name, lat, lng, disposition, memo, photo_key
      FROM catches WHERE species_id = ? AND user_id = ?
      ORDER BY caught_at DESC, id DESC
    `).bind(row.id, me.id).all();

    const pb = agg && agg.pb_cm != null ? Number(agg.pb_cm) : null;
    const history = (hist || []).map((c) => ({
      id: c.id,
      caught_at: c.caught_at,
      length_cm: c.length_cm == null ? null : Number(c.length_cm),
      weight_kg: c.weight_kg == null ? null : Number(c.weight_kg),
      bait: c.bait,
      spot_name: c.spot_name,
      lat: c.lat,
      lng: c.lng,
      disposition: c.disposition,
      memo: c.memo,
      photo_key: c.photo_key || null,
      photo_url: c.photo_key ? `/api/photos/${c.photo_key}` : null,
      is_pb: c.length_cm != null && pb != null && Number(c.length_cm) === pb,
      first_catch: c.caught_at === (agg && agg.first_caught_at),
    }));

    return json({
      ok: true,
      item: {
        ...item,
        catch_count: Number(agg && agg.catch_count) || 0,
        pb_cm: pb,
        pb_weight_kg: agg && agg.pb_weight_kg != null ? Number(agg.pb_weight_kg) : null,
        first_caught_at: agg ? agg.first_caught_at || null : null,
        last_caught_at: agg ? agg.last_caught_at || null : null,
        history,
      },
    });
  } catch (err) {
    return fail(500, '어종 정보를 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// 내가 직접 추가한 어종(is_custom=1, created_by=me)만, 내 연결 조과가 0건일 때만 삭제할 수 있다.
export async function onRequestDelete(context) {
  const { env, params, data } = context;
  const me = data.user;
  try {
    const slug = String(params.slug || '');
    const row = await env.DB.prepare(
      'SELECT id, slug, name_ko, is_custom, created_by FROM species WHERE slug = ?'
    ).bind(slug).first();
    if (!row) return fail(404, '어종을 찾을 수 없습니다.');
    if (Number(row.is_custom || 0) !== 1) {
      return fail(403, '기본 어종은 삭제할 수 없습니다.');
    }
    if (row.created_by == null || Number(row.created_by) !== me.id) {
      // 다른 사용자의 커스텀 어종은 존재 자체를 노출하지 않는다
      return fail(404, '어종을 찾을 수 없습니다.');
    }
    const ref = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM catches WHERE species_id = ? AND user_id = ?'
    ).bind(row.id, me.id).first();
    if (Number(ref && ref.n) > 0) {
      return fail(409, '조과 기록이 있는 어종은 삭제할 수 없습니다.');
    }
    await env.DB.prepare('DELETE FROM species WHERE id = ?').bind(row.id).run();
    return json({ ok: true, deleted: slug });
  } catch (err) {
    return fail(500, '어종을 삭제하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
