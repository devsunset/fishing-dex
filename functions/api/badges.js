import { json, fail } from '../_lib/http.js';
import { listBadges } from '../_lib/badges.js';

// GET /api/badges — 로그인 필수. 본인 기록(catches·species) 기준 업적 뱃지 18종 상태.
// 조건을 처음 달성한 뱃지는 user_badges 에 자동 소급 기록된다(최초 획득 시각 1회 보존).
export async function onRequestGet(context) {
  const { env, data } = context;
  const me = data.user;
  try {
    const res = await listBadges(env, me.id);
    return json({
      ok: true,
      earned_count: res.earned_count,
      total_count: res.total_count,
      badges: res.badges,
    });
  } catch (err) {
    return fail(500, '뱃지 정보를 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
