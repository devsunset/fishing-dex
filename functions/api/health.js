import { json, fail } from '../_lib/http.js';

// 식별 모델 기본값 (functions/api/identify.js 와 동일하게 유지)
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export async function onRequestGet(context) {
  try {
    const row = await context.env.DB.prepare('SELECT COUNT(*) AS n FROM species').first();
    const env = context.env;
    const aiEnabled = typeof env.GEMINI_API_KEY === 'string' && env.GEMINI_API_KEY.trim().length > 0;
    const aiModel = (typeof env.GEMINI_MODEL === 'string' && env.GEMINI_MODEL.trim()) || DEFAULT_GEMINI_MODEL;
    return json({
      ok: true,
      app: 'fishing-dex',
      species: Number(row && row.n) || 0,
      photo_storage: env.PHOTOS ? 'r2' : 'd1',
      ai_identify: aiEnabled,
      ai_model: aiEnabled ? aiModel : null,
      time: new Date().toISOString(),
    });
  } catch (err) {
    return fail(500, 'DB 연결을 확인할 수 없습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
