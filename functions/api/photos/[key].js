import { fail, json, toUint8Array } from '../../_lib/http.js';

const KEY_RE = /^[a-zA-Z0-9_-]{8,64}$/;

// 사진 읽기 권한: ① 내가 업로드한 사진 ② 내 조과에 연결된 사진
// ③ 랭킹에 공개(show_in_ranking=1)된 사용자의 해당 어종 PB(대표 기록) 사진.
//    타인의 비공개 기록 사진은 403.
async function canReadPhoto(env, row, userId) {
  if (row.uploaded_by != null && Number(row.uploaded_by) === userId) return true;
  const own = await env.DB.prepare(
    'SELECT 1 AS n FROM catches WHERE photo_key = ? AND user_id = ? LIMIT 1'
  ).bind(row.key, userId).first();
  if (own) return true;
  const pub = await env.DB.prepare(`
    SELECT 1 AS n
    FROM catches c JOIN users u ON u.id = c.user_id
    WHERE c.photo_key = ? AND u.show_in_ranking = 1
      AND c.length_cm IS NOT NULL
      AND c.length_cm = (
        SELECT MAX(c2.length_cm) FROM catches c2
        WHERE c2.user_id = c.user_id AND c2.species_id = c.species_id
      )
    LIMIT 1
  `).bind(row.key).first();
  return !!pub;
}

export async function onRequestGet(context) {
  const { request, env, params, data } = context;
  const me = data.user;
  const key = String(params.key || '');
  if (!KEY_RE.test(key)) return fail(400, '잘못된 사진 키입니다.');
  try {
    const row = await env.DB.prepare(
      'SELECT key, mime, bytes, storage, data, uploaded_by FROM catch_photos WHERE key = ?'
    ).bind(key).first();
    if (!row) return fail(404, '사진을 찾을 수 없습니다.');

    const allowed = await canReadPhoto(env, row, me.id);
    if (!allowed) return fail(403, '이 사진을 볼 권한이 없습니다.');

    const headers = {
      'content-type': row.mime || 'application/octet-stream',
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-disposition': 'inline',
      etag: `"${key}"`,
    };

    if (request.headers.get('if-none-match') === `"${key}"`) {
      return new Response(null, { status: 304, headers });
    }

    let body;
    if (row.storage === 'r2') {
      if (!env.PHOTOS) return fail(500, 'R2 바인딩이 설정되지 않았습니다.');
      const obj = await env.PHOTOS.get(key);
      if (!obj) return fail(404, '사진 객체를 찾을 수 없습니다.');
      body = obj.body;
    } else {
      body = toUint8Array(row.data);
      if (!body) return fail(500, '사진 데이터가 비어 있습니다.');
    }
    headers['content-length'] = String(row.bytes || body.byteLength || 0);
    return new Response(body, { status: 200, headers });
  } catch (err) {
    return fail(500, '사진을 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// DELETE /api/photos/:key — 업로드한 본인만, 조과에 연결되지 않은 사진만 삭제할 수 있다.
export async function onRequestDelete(context) {
  const { env, params, data } = context;
  const me = data.user;
  const key = String(params.key || '');
  if (!KEY_RE.test(key)) return fail(400, '잘못된 사진 키입니다.');
  try {
    const row = await env.DB.prepare('SELECT key, storage, uploaded_by FROM catch_photos WHERE key = ?').bind(key).first();
    if (!row) return fail(404, '사진을 찾을 수 없습니다.');
    if (row.uploaded_by == null || Number(row.uploaded_by) !== me.id) {
      return fail(403, '본인이 업로드한 사진만 삭제할 수 있습니다.');
    }
    const ref = await env.DB.prepare('SELECT COUNT(*) AS n FROM catches WHERE photo_key = ?').bind(key).first();
    if (Number(ref && ref.n) > 0) return fail(409, '조과 기록에 연결된 사진은 삭제할 수 없습니다.');
    if (row.storage === 'r2' && env.PHOTOS) {
      try { await env.PHOTOS.delete(key); } catch { /* ignore */ }
    }
    await env.DB.prepare('DELETE FROM catch_photos WHERE key = ?').bind(key).run();
    return json({ ok: true, deleted: key });
  } catch (err) {
    return fail(500, '사진을 삭제하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
