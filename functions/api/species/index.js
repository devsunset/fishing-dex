import { json, fail, readJson } from '../../_lib/http.js';
import {
  matchesSpeciesQuery, speciesToClient,
  parseCustomSpeciesPayload, findDuplicateSpecies,
} from '../../_lib/species.js';

// 기본 135종(is_custom=0, 공용) + 현재 로그인 사용자의 커스텀 어종(created_by = me)만 조회.
// 조과 집계(catch_count / pb_cm / best_photo_key)도 항상 본인(user_id = me) 기준.
const LIST_SQL = `
  SELECT s.*,
    COUNT(c.id) AS catch_count,
    MAX(c.length_cm) AS pb_cm,
    (SELECT c2.photo_key FROM catches c2
       WHERE c2.species_id = s.id AND c2.user_id = ?
         AND c2.photo_key IS NOT NULL AND c2.photo_key <> ''
       ORDER BY COALESCE(c2.length_cm, -1) DESC, c2.caught_at DESC, c2.id DESC LIMIT 1) AS best_photo_key
  FROM species s
  LEFT JOIN catches c ON c.species_id = s.id AND c.user_id = ?
  WHERE s.is_custom = 0 OR s.created_by = ?
  GROUP BY s.id
  ORDER BY s.sort_order ASC, s.id ASC
`;

function randomHex(n = 4) {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const url = new URL(request.url);
    const water = url.searchParams.get('water') || '';
    const q = url.searchParams.get('q') || '';
    const category = url.searchParams.get('category') || '';
    const status = url.searchParams.get('status') || 'all';

    const { results } = await env.DB.prepare(LIST_SQL).bind(me.id, me.id, me.id).all();
    const all = (results || []).map(speciesToClient);

    const summary = {
      sea: { total: 0, caught: 0 },
      fresh: { total: 0, caught: 0 },
      total: { total: all.length, caught: 0 },
    };
    const categories = { sea: [], fresh: [] };
    for (const s of all) {
      const bucket = summary[s.water_type];
      if (bucket) {
        bucket.total += 1;
        if (s.caught) bucket.caught += 1;
      }
      if (s.caught) summary.total.caught += 1;
      const cats = categories[s.water_type];
      if (cats && !cats.includes(s.category)) cats.push(s.category);
    }

    let items = all;
    if (water === 'sea' || water === 'fresh') items = items.filter((s) => s.water_type === water);
    if (category) items = items.filter((s) => s.category === category);
    if (status === 'caught') items = items.filter((s) => s.caught);
    else if (status === 'uncaught') items = items.filter((s) => !s.caught);
    if (q.trim()) items = items.filter((s) => matchesSpeciesQuery(s, q));

    return json({ ok: true, items, count: items.length, summary, categories });
  } catch (err) {
    return fail(500, '어종 목록을 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}

// 사용자 직접 추가 어종 — 내 도감(기본 + 내가 만든 커스텀)에만 노출되고, 다른 사용자의 커스텀 어종과는 충돌·노출되지 않는다.
export async function onRequestPost(context) {
  const { request, env, data } = context;
  const me = data.user;
  try {
    const parsed = await readJson(request);
    if (!parsed.ok) return fail(400, parsed.error);
    const p = parseCustomSpeciesPayload(parsed.data);
    if (!p.ok) return fail(400, p.error, { field: p.field });
    const v = p.value;

    // 내게 보이는 어종(기본 + 내 커스텀) 안에서만 이름·별칭 중복 체크 → 409
    const { results: existingRows } = await env.DB.prepare(
      'SELECT id, slug, name_ko, aliases FROM species WHERE is_custom = 0 OR created_by = ?'
    ).bind(me.id).all();
    const dup = findDuplicateSpecies(existingRows, v.name_ko);
    if (dup) {
      return fail(409, `이미 도감에 있는 어종입니다: ${dup.name_ko}`, { existing: { id: dup.id, slug: dup.slug, name_ko: dup.name_ko } });
    }

    // 유니크 slug 생성: custom-<timestamp>-<short>
    let slug = '';
    for (let i = 0; i < 6; i += 1) {
      const candidate = `custom-${Date.now().toString(36)}-${randomHex(2)}`;
      const hit = await env.DB.prepare('SELECT 1 AS n FROM species WHERE slug = ?').bind(candidate).first();
      if (!hit) { slug = candidate; break; }
    }
    if (!slug) return fail(500, '어종 번호를 생성하지 못했습니다. 다시 시도해 주세요.');

    const maxRow = await env.DB.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM species').first();
    const sortOrder = Number(maxRow && maxRow.m) + 1;

    const ins = await env.DB.prepare(`
      INSERT INTO species (slug, name_ko, name_en, water_type, category, season_text,
        banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note,
        typical_bait, description, silhouette_key, aliases, sort_order, is_custom, created_by)
      VALUES (?, ?, ?, ?, ?, '', '', NULL, NULL, NULL, '', '', ?, ?, '', ?, 1, ?)
    `).bind(
      slug, v.name_ko, v.name_en, v.water_type, v.category,
      v.description, v.silhouette_key, sortOrder, me.id
    ).run();

    const newId = ins && ins.meta && ins.meta.last_row_id
      ? Number(ins.meta.last_row_id)
      : Number((await env.DB.prepare('SELECT id FROM species WHERE slug = ?').bind(slug).first()).id);

    const row = await env.DB.prepare(`
      SELECT s.*, 0 AS catch_count, NULL AS pb_cm, NULL AS best_photo_key
      FROM species s WHERE s.id = ?
    `).bind(newId).first();

    return json({ ok: true, item: speciesToClient(row) }, 201);
  } catch (err) {
    return fail(500, '어종을 추가하지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
