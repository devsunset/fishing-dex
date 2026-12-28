// Shared catch row helpers (always scoped to the logged-in user's own catches).
import { speciesTier } from './species.js';

export function catchRowToClient(r) {
  const pb = r.pb_cm == null ? null : Number(r.pb_cm);
  const len = r.length_cm == null ? null : Number(r.length_cm);
  return {
    id: r.id,
    species_id: r.species_id,
    species_slug: r.species_slug,
    species_name: r.species_name,
    species_name_en: r.species_name_en,
    water_type: r.water_type,
    category: r.category,
    silhouette_key: r.silhouette_key,
    min_size_cm: r.min_size_cm == null ? null : Number(r.min_size_cm),
    min_size_note: r.min_size_note || '',
    tier: speciesTier(r),
    caught_at: r.caught_at,
    length_cm: len,
    weight_kg: r.weight_kg == null ? null : Number(r.weight_kg),
    bait: r.bait,
    spot_name: r.spot_name,
    lat: r.lat == null ? null : Number(r.lat),
    lng: r.lng == null ? null : Number(r.lng),
    disposition: r.disposition,
    memo: r.memo,
    photo_key: r.photo_key || null,
    photo_url: r.photo_key ? `/api/photos/${r.photo_key}` : null,
    created_at: r.created_at,
    updated_at: r.updated_at,
    pb_cm: pb,
    is_pb: len != null && pb != null && len === pb,
    first_caught_at: r.first_caught_at || null,
  };
}

// pb_cm / first_caught_at are computed only over the same user's catches (c.user_id).
export const CATCH_SELECT_BASE = `
  SELECT c.id, c.species_id, c.caught_at, c.length_cm, c.weight_kg, c.bait, c.spot_name,
         c.lat, c.lng, c.disposition, c.memo, c.photo_key, c.created_at, c.updated_at,
         s.slug AS species_slug, s.name_ko AS species_name, s.name_en AS species_name_en,
         s.water_type, s.category, s.silhouette_key, s.min_size_cm, s.min_size_note,
         (SELECT MAX(c2.length_cm) FROM catches c2
            WHERE c2.species_id = c.species_id AND c2.user_id = c.user_id) AS pb_cm,
         (SELECT MIN(c2.caught_at) FROM catches c2
            WHERE c2.species_id = c.species_id AND c2.user_id = c.user_id) AS first_caught_at
  FROM catches c JOIN species s ON s.id = c.species_id
`;
