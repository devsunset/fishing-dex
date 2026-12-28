import { json, fail, toUint8Array } from '../../_lib/http.js';

const MAX_BYTES = 1_500_000; // 1.5MB hard guard (client resizes to <= ~700KB)
const MIME_EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

function decodeDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) return null;
  try {
    const bin = atob(m[2].replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { mime: m[1], bytes };
  } catch {
    return null;
  }
}

export async function onRequestPost(context) {
  const { request, env, data } = context;
  const me = data && data.user;
  if (!me) return fail(401, '로그인이 필요합니다.');
  try {
    const contentType = (request.headers.get('content-type') || '').toLowerCase();
    let mime = '';
    let bytes = null;
    let clientName = '';

    if (contentType.startsWith('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') return fail(400, '사진 파일(file)이 필요합니다.');
      mime = String(file.type || '').toLowerCase();
      bytes = new Uint8Array(await file.arrayBuffer());
      clientName = String(file.name || '').slice(0, 80);
    } else if (contentType.startsWith('application/json')) {
      let body;
      try { body = await request.json(); } catch { return fail(400, 'JSON 형식이 올바르지 않습니다.'); }
      const dec = decodeDataUrl(body && body.dataUrl);
      if (!dec) return fail(400, '이미지 data URL(data:image/...;base64,...)이 필요합니다.');
      mime = dec.mime;
      bytes = dec.bytes;
    } else if (contentType.startsWith('image/')) {
      mime = contentType.split(';')[0].trim();
      bytes = new Uint8Array(await request.arrayBuffer());
    } else {
      return fail(415, '지원하지 않는 업로드 형식입니다. (multipart/form-data · JSON data URL · image/*)');
    }

    if (mime === 'image/jpg') mime = 'image/jpeg';
    if (!MIME_EXT[mime]) return fail(415, 'WebP · JPEG · PNG 이미지만 업로드할 수 있습니다.');
    if (!bytes || bytes.length === 0) return fail(400, '빈 파일은 업로드할 수 없습니다.');
    if (bytes.length > MAX_BYTES) {
      return fail(413, `사진 용량이 너무 큽니다. (${(bytes.length / 1024).toFixed(0)}KB / 최대 1500KB)`);
    }

    const key = crypto.randomUUID().replace(/-/g, '');
    const useR2 = !!(env.PHOTOS && typeof env.PHOTOS.put === 'function');

    if (useR2) {
      await env.PHOTOS.put(key, bytes, {
        httpMetadata: { contentType: mime, cacheControl: 'private, max-age=31536000, immutable' },
      });
      await env.DB.prepare(
        "INSERT INTO catch_photos (key, mime, bytes, storage, data, uploaded_by) VALUES (?, ?, ?, 'r2', NULL, ?)"
      ).bind(key, mime, bytes.length, me.id).run();
    } else {
      await env.DB.prepare(
        "INSERT INTO catch_photos (key, mime, bytes, storage, data, uploaded_by) VALUES (?, ?, ?, 'd1', ?, ?)"
      ).bind(key, mime, bytes.length, bytes, me.id).run();
    }

    return json({
      ok: true,
      key,
      url: `/api/photos/${key}`,
      mime,
      bytes: bytes.length,
      storage: useR2 ? 'r2' : 'd1',
      name: clientName || null,
    }, 201);
  } catch (err) {
    return fail(500, '사진을 저장하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
