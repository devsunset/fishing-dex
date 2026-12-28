import { json, fail } from '../../_lib/http.js';
import { matchesSpeciesQuery, speciesToClient } from '../../_lib/species.js';

const LIST_SQL = `
  SELECT s.*,
    COUNT(c.id) AS catch_count,
    MAX(c.length_cm) AS pb_cm,
    (SELECT c2.photo_key FROM catches c2
       WHERE c2.species_id = s.id AND c2.photo_key IS NOT NULL AND c2.photo_key <> ''
       ORDER BY COALESCE(c2.length_cm, -1) DESC, c2.caught_at DESC, c2.id DESC LIMIT 1) AS best_photo_key
  FROM species s
  LEFT JOIN catches c ON c.species_id = s.id
  GROUP BY s.id
  ORDER BY s.sort_order ASC, s.id ASC
`;

export async function onRequestGet(context) {
  const { request, env } = context;
  try {
    const url = new URL(request.url);
    const water = url.searchParams.get('water') || '';
    const q = url.searchParams.get('q') || '';
    const category = url.searchParams.get('category') || '';
    const status = url.searchParams.get('status') || 'all';

    const { results } = await env.DB.prepare(LIST_SQL).all();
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
