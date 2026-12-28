import { json, fail } from '../_lib/http.js';

function pad2(n) { return String(n).padStart(2, '0'); }

// 통계는 항상 로그인 사용자 본인(user_id = me) 기준.
export async function onRequestGet(context) {
  const { env, data } = context;
  const me = data.user;
  try {
    const speciesTotals = await env.DB.prepare(
      'SELECT water_type, COUNT(*) AS total FROM species WHERE is_custom = 0 OR created_by = ? GROUP BY water_type'
    ).bind(me.id).all();
    const caughtSpecies = await env.DB.prepare(
      `SELECT s.water_type, COUNT(DISTINCT c.species_id) AS caught
       FROM catches c JOIN species s ON s.id = c.species_id
       WHERE c.user_id = ? GROUP BY s.water_type`
    ).bind(me.id).all();
    const byWaterDisp = await env.DB.prepare(
      `SELECT s.water_type, c.disposition, COUNT(*) AS n
       FROM catches c JOIN species s ON s.id = c.species_id
       WHERE c.user_id = ?
       GROUP BY s.water_type, c.disposition`
    ).bind(me.id).all();
    const totals = await env.DB.prepare(
      `SELECT COUNT(*) AS total,
              COUNT(DISTINCT species_id) AS species_caught,
              MAX(length_cm) AS max_length_cm,
              SUM(CASE WHEN disposition = 'released' THEN 1 ELSE 0 END) AS released,
              SUM(CASE WHEN disposition = 'kept' THEN 1 ELSE 0 END) AS kept
       FROM catches WHERE user_id = ?`
    ).bind(me.id).first();

    const pbTop = await env.DB.prepare(
      `SELECT c.id, c.length_cm, c.weight_kg, c.caught_at, c.spot_name, c.photo_key,
              s.slug AS species_slug, s.name_ko AS species_name, s.water_type, s.silhouette_key
       FROM catches c JOIN species s ON s.id = c.species_id
       WHERE c.user_id = ? AND c.length_cm IS NOT NULL
       ORDER BY c.length_cm DESC, c.caught_at ASC, c.id ASC LIMIT 5`
    ).bind(me.id).all();

    const monthlyRows = await env.DB.prepare(
      'SELECT substr(caught_at, 1, 7) AS ym, COUNT(*) AS n FROM catches WHERE user_id = ? GROUP BY ym'
    ).bind(me.id).all();
    const monthlyMap = new Map((monthlyRows.results || []).map((r) => [r.ym, Number(r.n)]));

    // last 12 months in KST
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    const curY = kst.getUTCFullYear();
    const curM = kst.getUTCMonth() + 1;
    const monthly = [];
    for (let i = 11; i >= 0; i--) {
      const idx = curY * 12 + (curM - 1) - i;
      const y = Math.floor(idx / 12);
      const m = (idx % 12) + 1;
      const ym = `${y}-${pad2(m)}`;
      monthly.push({ ym, year: y, month: m, count: monthlyMap.get(ym) || 0 });
    }

    const spotRows = await env.DB.prepare(
      `SELECT spot_name AS name, COUNT(*) AS n FROM catches
       WHERE user_id = ? AND trim(spot_name) <> '' GROUP BY spot_name ORDER BY n DESC, name COLLATE NOCASE ASC LIMIT 5`
    ).bind(me.id).all();

    const baitRows = await env.DB.prepare(
      "SELECT bait FROM catches WHERE user_id = ? AND trim(bait) <> ''"
    ).bind(me.id).all();
    const baitCount = new Map();
    for (const r of baitRows.results || []) {
      const tokens = String(r.bait || '').split(/[,，/·+]/).map((t) => t.trim()).filter(Boolean);
      for (const t of tokens) baitCount.set(t, (baitCount.get(t) || 0) + 1);
    }
    const topBaits = [...baitCount.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'))
      .slice(0, 5);

    const speciesTotal = { sea: 0, fresh: 0 };
    for (const r of speciesTotals.results || []) speciesTotal[r.water_type] = Number(r.total);
    const speciesCaught = { sea: 0, fresh: 0 };
    for (const r of caughtSpecies.results || []) speciesCaught[r.water_type] = Number(r.caught);

    const byWater = {
      sea: { total: 0, kept: 0, released: 0 },
      fresh: { total: 0, kept: 0, released: 0 },
    };
    for (const r of byWaterDisp.results || []) {
      const b = byWater[r.water_type];
      if (!b) continue;
      b[r.disposition] = Number(r.n);
      b.total += Number(r.n);
    }

    return json({
      ok: true,
      summary: {
        total_catches: Number(totals && totals.total) || 0,
        species_caught: Number(totals && totals.species_caught) || 0,
        max_length_cm: totals && totals.max_length_cm != null ? Number(totals.max_length_cm) : null,
        kept: Number(totals && totals.kept) || 0,
        released: Number(totals && totals.released) || 0,
      },
      collection: {
        sea: { total: speciesTotal.sea, caught: speciesCaught.sea },
        fresh: { total: speciesTotal.fresh, caught: speciesCaught.fresh },
        overall: {
          total: speciesTotal.sea + speciesTotal.fresh,
          caught: speciesCaught.sea + speciesCaught.fresh,
        },
      },
      by_water: byWater,
      pb_top: (pbTop.results || []).map((r) => ({
        id: r.id,
        species_slug: r.species_slug,
        species_name: r.species_name,
        water_type: r.water_type,
        silhouette_key: r.silhouette_key,
        length_cm: Number(r.length_cm),
        weight_kg: r.weight_kg == null ? null : Number(r.weight_kg),
        caught_at: r.caught_at,
        spot_name: r.spot_name,
        photo_url: r.photo_key ? `/api/photos/${r.photo_key}` : null,
      })),
      monthly,
      top_spots: (spotRows.results || []).map((r) => ({ name: r.name, count: Number(r.n) })),
      top_baits: topBaits,
    });
  } catch (err) {
    return fail(500, '통계를 불러오지 못했습니다.', { detail: String(err && err.message ? err.message : err) });
  }
}
