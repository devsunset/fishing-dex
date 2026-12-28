import { json } from '../../_lib/http.js';
import { verifySession } from '../../_lib/auth.js';

// 로그인 여부 확인용 — 미로그인도 200 { authenticated: false } 로 응답한다.
export async function onRequestGet(context) {
  const user = await verifySession(context.env, context.request);
  if (!user) return json({ ok: true, authenticated: false });
  return json({
    ok: true,
    authenticated: true,
    user: { role: 'owner' },
    photo_storage: context.env.PHOTOS ? 'r2' : 'd1',
  });
}
