import { readJson, json, fail, round1 } from '../../_lib/http.js';
import { parseCatchPayload } from '../../_lib/validate.js';
import { catchRowToClient, CATCH_SELECT_BASE } from '../../_lib/catches.js';

function parseId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function deletePhotoIfOrphan(env, key) {
  if (!key) return;
  const ref = await env.DB.prepare('SELECT COUNT(*) AS n FROM catches WHERE photo_key = ?').bind(key).first();
  if (Number(ref && ref.n) > 0) return;
  const ph = await env.DB.prepare('SELECT key, storage FROM catch_photos WHERE key = ?').bind(key).first();
  if (ph && ph.storage === 'r2' && env.PHOTOS) {
    try { await env.PHOTOS.delete(key); } catch { /* ignore */ }
  }
  await env.DB.prepare('DELETE FROM catch_photos WHERE key = ?').bind(key).run();
}

export async function onRequestGet(context) {
  const { env, params, data } = context;
  const me = data.user;
  const id = parseId(params);
  if (!id) return fail(400, '잘못된 기록 번호입니다.');
  try {
    const row = await env.DB.prepare(`${CATCH_SELECT_BASE} WHERE c.id = ? AND c.user_id = ?`).bind(id, me.id).first();
    if (!row) return fail(404, '기록을 찾을 수 없습니다.');
    return json({ ok: true, item: catchRowToClient(row) });
  } catch (err) {
    return fail(500, '기록을 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

async function handleUpdate(context) {
  const { request, env, params, data } = context;
  const me = data.user;
  const id = parseId(params);
  if (!id) return fail(400, '잘못된 기록 번호입니다.');
  try {
    // 내 기록만 수정 가능 (타인 기록 ID는 404)
    const old = await env.DB.prepare('SELECT * FROM catches WHERE id = ? AND user_id = ?').bind(id, me.id).first();
    if (!old) return fail(404, '기록을 찾을 수 없습니다.');

    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const p = parseCatchPayload(parsed.data);
    if (!p.ok) return fail(400, p.error, { field: p.field });
    const v = p.value;

    const species = await env.DB.prepare(
      'SELECT id, water_type FROM species WHERE id = ? AND (is_custom = 0 OR created_by = ?)'
    ).bind(v.species_id, me.id).first();
    if (!species) return fail(400, '존재하지 않는 어종입니다.', { field: 'species_id' });

    if (v.photo_key && v.photo_key !== old.photo_key) {
      const ph = await env.DB.prepare(
        'SELECT key FROM catch_photos WHERE key = ? AND (uploaded_by = ? OR uploaded_by IS NULL)'
      ).bind(v.photo_key, me.id).first();
      if (!ph) return fail(400, '사진 업로드를 확인할 수 없습니다. 다시 시도해 주세요.', { field: 'photo_key' });
    }

    // PB / first-catch are judged against the same user's other catches of the same species (excluding this one)
    const others = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt, MAX(length_cm) AS pb FROM catches WHERE species_id = ? AND user_id = ? AND id <> ?'
    ).bind(v.species_id, me.id, id).first();
    const otherCount = Number(others && others.cnt) || 0;
    const otherPb = others && others.pb != null ? Number(others.pb) : null;

    const nowIso = new Date().toISOString();
    await env.DB.prepare(`
      UPDATE catches SET species_id = ?, caught_at = ?, length_cm = ?, weight_kg = ?, bait = ?,
        spot_name = ?, lat = ?, lng = ?, disposition = ?, memo = ?, photo_key = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).bind(
      v.species_id, v.caught_at, v.length_cm, v.weight_kg, v.bait, v.spot_name, v.lat, v.lng,
      v.disposition, v.memo, v.photo_key, nowIso, id, me.id
    ).run();

    if (old.photo_key && old.photo_key !== v.photo_key) {
      await deletePhotoIfOrphan(env, old.photo_key);
    }

    // 바다/민물 전용 레이드와 수역이 달라진 조과는 레이드 연결만 해제한다 (개인 기록은 유지)
    await env.DB.prepare(`
      DELETE FROM raid_catches
      WHERE catch_id = ?
        AND raid_id IN (SELECT id FROM raids WHERE water_type <> 'all' AND water_type <> ?)
    `).bind(id, species.water_type).run();

    const row = await env.DB.prepare(`${CATCH_SELECT_BASE} WHERE c.id = ? AND c.user_id = ?`).bind(id, me.id).first();

    const firstCatch = otherCount === 0;
    const newPb = v.length_cm != null && (otherPb == null || v.length_cm > otherPb);
    const pbDelta = newPb && otherPb != null ? round1(v.length_cm - otherPb) : null;
    const pbNow = otherPb == null ? (v.length_cm ?? null) : Math.max(otherPb, v.length_cm ?? otherPb);

    return json({
      ok: true,
      item: catchRowToClient(row),
      result: {
        first_catch: firstCatch,
        new_pb: newPb,
        pb_delta: pbDelta,
        previous_pb_cm: otherPb,
        pb_cm: pbNow,
        catch_count: otherCount + 1,
      },
    });
  } catch (err) {
    return fail(500, '기록을 수정하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

export const onRequestPut = handleUpdate;
export const onRequestPatch = handleUpdate;

export async function onRequestDelete(context) {
  const { env, params, data } = context;
  const me = data.user;
  const id = parseId(params);
  if (!id) return fail(400, '잘못된 기록 번호입니다.');
  try {
    const old = await env.DB.prepare('SELECT id, photo_key FROM catches WHERE id = ? AND user_id = ?').bind(id, me.id).first();
    if (!old) return fail(404, '기록을 찾을 수 없습니다.');
    await env.DB.prepare('DELETE FROM catches WHERE id = ? AND user_id = ?').bind(id, me.id).run();
    if (old.photo_key) await deletePhotoIfOrphan(env, old.photo_key);
    return json({ ok: true, deleted: id });
  } catch (err) {
    return fail(500, '기록을 삭제하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
