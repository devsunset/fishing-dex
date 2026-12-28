// Korean initial-consonant (초성) search helpers shared by API routes.

const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JAMO = new Set(CHOSEONG.split(''));

export function chooseongOfChar(ch) {
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return CHOSEONG[Math.floor((code - 0xac00) / 588)];
  }
  return null;
}

export function toChoseong(str) {
  let out = '';
  for (const ch of String(str || '')) {
    const c = chooseongOfChar(ch);
    if (c) out += c;
  }
  return out;
}

function compact(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, '');
}

// Matches full Korean name, English name, slug, aliases, choseong (ㄱㅇ), and mixed forms (광ㅇ).
export function matchesSpeciesQuery(item, rawQuery) {
  const q = compact(rawQuery);
  if (!q) return true;

  const koNames = [item.name_ko, ...String(item.aliases || '').split(',')].map(compact).filter(Boolean);
  const allNames = [item.name_ko, item.name_en, item.slug, item.aliases].map(compact).filter(Boolean);

  if (allNames.some((n) => n.includes(q))) return true;

  for (const name of koNames) {
    if (name.includes(q)) return true;
    const cho = toChoseong(name);
    if (cho && cho.includes(q)) return true;
    if (q.length <= name.length) {
      let ok = true;
      for (let i = 0; i < q.length; i++) {
        const qc = q[i];
        if (JAMO.has(qc)) {
          if (cho[i] !== qc) { ok = false; break; }
        } else if (name[i] !== qc) {
          ok = false; break;
        }
      }
      if (ok) return true;
    }
  }
  return false;
}

export function speciesToClient(row) {
  const catchCount = Number(row.catch_count || 0);
  const pb = row.pb_cm == null ? null : Number(row.pb_cm);
  return {
    id: row.id,
    slug: row.slug,
    name_ko: row.name_ko,
    name_en: row.name_en,
    water_type: row.water_type,
    category: row.category,
    season_text: row.season_text,
    banned_period: row.banned_period,
    ban_start_mmdd: row.ban_start_mmdd || null,
    ban_end_mmdd: row.ban_end_mmdd || null,
    min_size_cm: row.min_size_cm == null ? null : Number(row.min_size_cm),
    min_size_note: row.min_size_note || '',
    typical_bait: row.typical_bait,
    description: row.description,
    silhouette_key: row.silhouette_key,
    aliases: row.aliases || '',
    sort_order: row.sort_order,
    catch_count: catchCount,
    pb_cm: pb,
    best_photo_key: row.best_photo_key || null,
    photo_url: row.best_photo_key ? `/api/photos/${row.best_photo_key}` : null,
    caught: catchCount > 0,
  };
}
