import { fail, toUint8Array } from '../../_lib/http.js';

const KEY_RE = /^[a-zA-Z0-9_-]{8,64}$/;

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const key = String(params.key || '');
  if (!KEY_RE.test(key)) return fail(400, '잘못된 사진 키입니다.');
  try {
    const row = await env.DB.prepare('SELECT key, mime, bytes, storage, data FROM catch_photos WHERE key = ?').bind(key).first();
    if (!row) return fail(404, '사진을 찾을 수 없습니다.');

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
