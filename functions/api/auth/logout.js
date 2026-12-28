import { json } from '../../_lib/http.js';
import { buildClearedCookie } from '../../_lib/auth.js';

export async function onRequestPost(context) {
  return json({ ok: true }, 200, { 'set-cookie': buildClearedCookie(context.request) });
}
