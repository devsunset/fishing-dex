import { json, fail } from '../../../../_lib/http.js';
import { getRaidById, getMembership } from '../../../../_lib/raids.js';

function parsePositiveInt(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// DELETE /api/raids/:id/members/:userId — 방장 강퇴 또는 본인 나가기
// (방장 본인은 나갈 수 없고, 레이드 종료/삭제로 정리한다)
export async function onRequestDelete(context) {
  const { env, params, data } = context;
  const me = data.user;
  const raidId = parsePositiveInt(params.id);
  const targetId = parsePositiveInt(params.userId);
  if (!raidId) return fail(400, '잘못된 레이드 번호입니다.');
  if (!targetId) return fail(400, '잘못된 사용자 번호입니다.');
  try {
    const raid = await getRaidById(env, raidId);
    if (!raid) return fail(404, '레이드를 찾을 수 없습니다.');
    const mine = await getMembership(env, raidId, me.id);
    if (!mine) return fail(403, '레이드 멤버만 접근할 수 있습니다.');

    if (targetId === me.id) {
      if (mine.role === 'host') {
        return fail(400, '방장은 나갈 수 없습니다. 레이드를 종료하거나 삭제해 주세요.');
      }
      await env.DB.prepare('DELETE FROM raid_catches WHERE raid_id = ? AND user_id = ?').bind(raidId, me.id).run();
      await env.DB.prepare('DELETE FROM raid_members WHERE raid_id = ? AND user_id = ?').bind(raidId, me.id).run();
      return json({ ok: true, left: true, raid_id: raidId, user_id: me.id });
    }

    if (mine.role !== 'host') return fail(403, '방장만 멤버를 내보낼 수 있습니다.');
    const target = await getMembership(env, raidId, targetId);
    if (!target) return fail(404, '멤버를 찾을 수 없습니다.');
    if (target.role === 'host') return fail(400, '방장은 내보낼 수 없습니다.');

    await env.DB.prepare('DELETE FROM raid_catches WHERE raid_id = ? AND user_id = ?').bind(raidId, targetId).run();
    await env.DB.prepare('DELETE FROM raid_members WHERE raid_id = ? AND user_id = ?').bind(raidId, targetId).run();
    return json({ ok: true, removed: targetId, raid_id: raidId });
  } catch (err) {
    return fail(500, '멤버를 정리하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
