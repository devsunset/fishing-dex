import { json, fail } from '../_lib/http.js';

export async function onRequestGet(context) {
  try {
    const row = await context.env.DB.prepare('SELECT COUNT(*) AS n FROM species').first();
    return json({
      ok: true,
      app: 'fishing-dex',
      species: Number(row && row.n) || 0,
      photo_storage: context.env.PHOTOS ? 'r2' : 'd1',
      time: new Date().toISOString(),
    });
  } catch (err) {
    return fail(500, 'DB 연결을 확인할 수 없습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
