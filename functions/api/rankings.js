import { json, fail } from '../_lib/http.js';
import { syncAllBadgeCounts } from '../_lib/badges.js';

/*
 * GET /api/rankings?type=collection|bigfish|count&water=all|sea|fresh&period=all|year|month&species_id=<id>
 * - show_in_ranking = 1 인 사용자의 공개 집계만 반환 (비밀번호·아이디·좌표·포인트명 등 민감 정보 절대 금지)
 * - top: 상위 30명 / me: 내 순위·수치·상위 % (30위 밖이거나 기록이 없어도 명확히 표시)
 */

const TYPES = ['collection', 'bigfish', 'count'];
const WATERS = ['all', 'sea', 'fresh'];
const PERIODS = ['all', 'year', 'month'];
const TOP_LIMIT = 30;

function pad2(n) { return String(n).padStart(2, '0'); }
function kstParts() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}
function dateOnly(s) { return String(s || '').slice(0, 10); }

function mapBigRow(r) {
  return {
    user_id: Number(r.user_id),
    value: Number(r.value) || 0,
    catch_id: r.catch_id,
    caught_at: r.caught_at,
    photo_key: r.photo_key || null,
    species_id: r.species_id != null ? Number(r.species_id) : null,
    species_slug: r.species_slug,
    species_name: r.species_name,
    water_type: r.water_type,
    silhouette_key: r.silhouette_key,
  };
}

export async function onRequestGet(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const url = new URL(request.url);
    const typeRaw = url.searchParams.get('type') || 'collection';
    const type = TYPES.includes(typeRaw) ? typeRaw : 'collection';
    const waterRaw = url.searchParams.get('water') || 'all';
    const water = WATERS.includes(waterRaw) ? waterRaw : 'all';
    const periodRaw = url.searchParams.get('period') || 'all';
    const period = PERIODS.includes(periodRaw) ? periodRaw : 'all';
    const speciesIdNum = Number(url.searchParams.get('species_id') || 0);
    const speciesId = Number.isInteger(speciesIdNum) && speciesIdNum > 0 ? speciesIdNum : null;

    let species = null;
    if (type === 'bigfish' && speciesId) {
      species = await env.DB.prepare(
        'SELECT id, slug, name_ko, name_en, water_type, silhouette_key, category FROM species WHERE id = ? AND (is_custom = 0 OR created_by = ?)'
      ).bind(speciesId, me.id).first();
      if (!species) return fail(400, '존재하지 않는 어종입니다.', { field: 'species_id' });
    }

    const { results: userRows } = await env.DB.prepare(
      'SELECT id, display_name, show_in_ranking FROM users'
    ).all();
    const users = new Map((userRows || []).map((u) => [Number(u.id), {
      id: Number(u.id),
      display_name: u.display_name || '낚시꾼',
      isPublic: Number(u.show_in_ranking) === 1,
    }]));

    const { year, month } = kstParts();
    let agg = [];

    if (type === 'collection') {
      // 수집왕 — 등록(포획)한 어종 수 (물고기 종류 DISTINCT)
      const sql = `
        SELECT c.user_id AS user_id,
               COUNT(DISTINCT c.species_id) AS value,
               COUNT(DISTINCT CASE WHEN s.water_type = 'sea' THEN c.species_id END) AS sea_count,
               COUNT(DISTINCT CASE WHEN s.water_type = 'fresh' THEN c.species_id END) AS fresh_count,
               MAX(c.caught_at) AS last_caught_at
        FROM catches c JOIN species s ON s.id = c.species_id
        ${water === 'all' ? '' : 'WHERE s.water_type = ?'}
        GROUP BY c.user_id
      `;
      const st = water === 'all' ? env.DB.prepare(sql) : env.DB.prepare(sql).bind(water);
      const res = await st.all();
      agg = (res.results || []).map((r) => ({
        user_id: Number(r.user_id),
        value: Number(r.value) || 0,
        sea_count: Number(r.sea_count) || 0,
        fresh_count: Number(r.fresh_count) || 0,
        last_caught_at: r.last_caught_at || null,
      }));
    } else if (type === 'bigfish') {
      // 대물왕 — 사용자별 최고 체장 한 마리 (동률이면 먼저 잡은 기록)
      const where = ['c.length_cm IS NOT NULL'];
      const binds = [];
      if (speciesId) { where.push('c.species_id = ?'); binds.push(speciesId); }
      // 수역 필터(water)와 어종 필터(species_id)는 독립적인 AND 조건 — 어종을 골라도 수역 조건을 무시하지 않는다.
      if (water !== 'all') { where.push('s.water_type = ?'); binds.push(water); }
      const sql = `
        SELECT * FROM (
          SELECT c.user_id AS user_id, c.id AS catch_id, c.length_cm AS value, c.caught_at, c.photo_key,
                 s.id AS species_id, s.slug AS species_slug, s.name_ko AS species_name,
                 s.water_type, s.silhouette_key,
                 ROW_NUMBER() OVER (
                   PARTITION BY c.user_id
                   ORDER BY c.length_cm DESC, c.caught_at ASC, c.id ASC
                 ) AS rn
          FROM catches c JOIN species s ON s.id = c.species_id
          WHERE ${where.join(' AND ')}
        ) WHERE rn = 1
      `;
      const res = await env.DB.prepare(sql).bind(...binds).all();
      agg = (res.results || []).map(mapBigRow);
    } else {
      // 조과왕 — 누적 마릿수 (전체 / 올해 / 이번 달, 수역 필터)
      const where = [];
      const binds = [];
      if (water !== 'all') { where.push('s.water_type = ?'); binds.push(water); }
      if (period === 'year') { where.push('substr(c.caught_at, 1, 4) = ?'); binds.push(String(year)); }
      else if (period === 'month') { where.push('substr(c.caught_at, 1, 7) = ?'); binds.push(`${year}-${pad2(month)}`); }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await env.DB.prepare(`
        SELECT c.user_id AS user_id, COUNT(*) AS value, MAX(c.caught_at) AS last_caught_at
        FROM catches c JOIN species s ON s.id = c.species_id
        ${whereSql}
        GROUP BY c.user_id
      `).bind(...binds).all();
      agg = (res.results || []).map((r) => ({
        user_id: Number(r.user_id),
        value: Number(r.value) || 0,
        last_caught_at: r.last_caught_at || null,
      }));
    }

    const unit = type === 'collection' ? '종' : type === 'bigfish' ? 'cm' : '마리';
    const valueOf = (row) => (type === 'bigfish'
      ? Math.round(Number(row.value) * 10) / 10
      : Number(row.value) || 0);

    const aggByUser = new Map(agg.map((r) => [r.user_id, r]));

    // show_in_ranking = 1 이고 기록(value > 0)이 있는 사용자만 공개 랭킹에 포함
    const publicRows = agg.filter((r) => {
      const u = users.get(r.user_id);
      return !!u && u.isPublic && valueOf(r) > 0;
    });

    publicRows.sort((a, b) => {
      const dv = valueOf(b) - valueOf(a);
      if (dv !== 0) return dv;
      const da = String(a.caught_at || a.last_caught_at || '9999');
      const db = String(b.caught_at || b.last_caught_at || '9999');
      if (da !== db) return da < db ? -1 : 1;
      return a.user_id - b.user_id;
    });

    // 공동 순위 (동점은 같은 순위)
    const ranked = [];
    let prevVal = null;
    let prevRank = 0;
    publicRows.forEach((row, idx) => {
      const val = valueOf(row);
      const rank = prevVal !== null && val === prevVal ? prevRank : idx + 1;
      prevVal = val;
      prevRank = rank;
      ranked.push({ rank, row });
    });

    const buildDetail = (row) => {
      if (type === 'collection') {
        return water === 'all'
          ? { sea: row.sea_count || 0, fresh: row.fresh_count || 0 }
          : { sea: water === 'sea' ? valueOf(row) : 0, fresh: water === 'fresh' ? valueOf(row) : 0 };
      }
      if (type === 'bigfish') {
        return {
          species_id: row.species_id ?? (species ? Number(species.id) : null),
          species_slug: row.species_slug,
          species_name: row.species_name,
          water_type: row.water_type,
          silhouette_key: row.silhouette_key,
          caught_at: dateOnly(row.caught_at),
          photo_url: row.photo_key ? `/api/photos/${row.photo_key}` : null,
        };
      }
      return { last_caught_at: dateOnly(row.last_caught_at) };
    };

    // 공개 랭킹에 포함된 사용자들의 뱃지 수도 함께 돌려준다 (아직 /api/badges 를 호출하지 않은 사용자도 자동 소급 기록).
    let badgeCounts = new Map();
    try { badgeCounts = await syncAllBadgeCounts(env); } catch { /* 뱃지 수 실패가 랭킹을 막지 않는다 */ }

    const allEntries = ranked.map(({ rank, row }) => {
      const u = users.get(row.user_id);
      return {
        rank,
        user_id: row.user_id,
        display_name: u ? u.display_name : '낚시꾼',
        value: valueOf(row),
        unit,
        is_me: row.user_id === me.id,
        badge_count: badgeCounts.get(row.user_id) || 0,
        detail: buildDetail(row),
      };
    });

    const top = allEntries.slice(0, TOP_LIMIT);
    const total = ranked.length;

    const myAgg = aggByUser.get(me.id);
    const myValue = myAgg ? valueOf(myAgg) : 0;
    const myEntry = allEntries.find((e) => e.is_me) || null;
    const showPublic = !!me.show_in_ranking;

    const meOut = {
      in_ranking: !!(showPublic && myValue > 0),
      show_in_ranking: showPublic,
      rank: myEntry ? myEntry.rank : null,
      value: myValue,
      unit,
      badge_count: badgeCounts.get(me.id) || 0,
      top_percent: myEntry && total > 0 ? Math.max(1, Math.ceil((myEntry.rank / total) * 100)) : null,
      total_participants: total,
      in_top: top.some((e) => e.is_me),
      display_name: me.display_name,
      detail: myEntry ? myEntry.detail : (showPublic && myAgg ? buildDetail(myAgg) : null),
    };

    return json({
      ok: true,
      type,
      water,
      period: type === 'count' ? period : 'all',
      species_id: speciesId,
      species: species ? {
        id: Number(species.id),
        slug: species.slug,
        name_ko: species.name_ko,
        water_type: species.water_type,
      } : null,
      unit,
      top,
      me: meOut,
      total_participants: total,
      top_limit: TOP_LIMIT,
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    return fail(500, '랭킹을 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
