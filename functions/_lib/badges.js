// 업적 뱃지 18종 — 정의 · 진행률 계산 · user_badges 자동 기록(최초 획득 시각 1회)
//
// · 별도 관리자 부여 없이 기존 catches·species 기록에서 자동 계산한다.
// · 조건을 처음 달성하면 user_badges 에 (user_id, badge_key, earned_at) 를 1회 기록한다.
//   (이미 조건을 달성한 기존 사용자도 GET /api/badges · POST /api/catches · 랭킹 조회 시 자동 소급 획득)
// · 한 번 획득한 뱃지는 영구 보존한다(기록 삭제로 조건이 풀려도 획득 이력은 남는다).
//   progress 는 항상 현재 DB 기록 기준으로 정확히 계산한다.
//
// 메트릭(metric) 정의
//   total         누적 조과 수
//   species       서로 다른 어종(도감 등록) 수
//   sea_species   바다 어종 수
//   fresh_species 민물 어종 수
//   max_len       최고 체장(cm)
//   photo         사진을 첨부한 조과 수

export const TIERS = ['bronze', 'silver', 'gold', 'legend'];

export const BADGES = [
  { key: 'first_catch', title: '첫 포획', description: '첫 조과를 도감에 등록', group: 'start', group_label: '시작', tier: 'bronze', target: 1, metric: 'total' },
  { key: 'dex_5', title: '도감 입문', description: '서로 다른 어종 5종 등록', group: 'dex', group_label: '도감', tier: 'bronze', target: 5, metric: 'species' },
  { key: 'dex_10', title: '어종 탐색가', description: '서로 다른 어종 10종 등록', group: 'dex', group_label: '도감', tier: 'silver', target: 10, metric: 'species' },
  { key: 'dex_25', title: '도감 마니아', description: '서로 다른 어종 25종 등록', group: 'dex', group_label: '도감', tier: 'gold', target: 25, metric: 'species' },
  { key: 'dex_50', title: '컬렉터', description: '서로 다른 어종 50종 등록', group: 'dex', group_label: '도감', tier: 'gold', target: 50, metric: 'species' },
  { key: 'dex_75', title: '베테랑 앵글러', description: '서로 다른 어종 75종 등록', group: 'dex', group_label: '도감', tier: 'legend', target: 75, metric: 'species' },
  { key: 'dex_100', title: '그랜드 마스터', description: '서로 다른 어종 100종 등록', group: 'dex', group_label: '도감', tier: 'legend', target: 100, metric: 'species' },
  { key: 'dex_135', title: '올클리어', description: '기본 135종 모두 등록', group: 'dex', group_label: '도감', tier: 'legend', target: 135, metric: 'species' },
  { key: 'sea_10', title: '연안 조사', description: '바다 어종 10종 등록', group: 'sea', group_label: '바다', tier: 'silver', target: 10, metric: 'sea_species' },
  { key: 'sea_30', title: '바다 마스터', description: '바다 어종 30종 등록', group: 'sea', group_label: '바다', tier: 'gold', target: 30, metric: 'sea_species' },
  { key: 'sea_50', title: '심해의 제왕', description: '바다 어종 50종 등록', group: 'sea', group_label: '바다', tier: 'legend', target: 50, metric: 'sea_species' },
  { key: 'fresh_5', title: '계류 입문', description: '민물 어종 5종 등록', group: 'fresh', group_label: '민물', tier: 'bronze', target: 5, metric: 'fresh_species' },
  { key: 'fresh_15', title: '민물 조사', description: '민물 어종 15종 등록', group: 'fresh', group_label: '민물', tier: 'silver', target: 15, metric: 'fresh_species' },
  { key: 'fresh_30', title: '호수의 제왕', description: '민물 어종 30종 등록', group: 'fresh', group_label: '민물', tier: 'gold', target: 30, metric: 'fresh_species' },
  { key: 'big_50', title: '대물 사냥꾼', description: '체장 50cm 이상 한 마리 등록', group: 'big', group_label: '대물', tier: 'silver', target: 50, metric: 'max_len' },
  { key: 'big_100', title: '미터급 전설', description: '체장 100cm 이상 한 마리 등록', group: 'big', group_label: '대물', tier: 'legend', target: 100, metric: 'max_len' },
  { key: 'catch_20', title: '꾸준한 기록가', description: '누적 20마리 등록', group: 'record', group_label: '기록', tier: 'silver', target: 20, metric: 'total' },
  { key: 'photo_5', title: '사진 기록가', description: '사진과 함께 조과 5건 등록', group: 'record', group_label: '기록', tier: 'silver', target: 5, metric: 'photo' },
];

export const BADGE_TOTAL = BADGES.length; // 18
const BADGE_BY_KEY = new Map(BADGES.map((b) => [b.key, b]));

function emptyMetrics() {
  return { total: 0, species: 0, sea_species: 0, fresh_species: 0, max_len: 0, photos: 0 };
}

function metricsFromRow(row) {
  if (!row) return emptyMetrics();
  return {
    total: Number(row.total) || 0,
    species: Number(row.species) || 0,
    sea_species: Number(row.sea_species) || 0,
    fresh_species: Number(row.fresh_species) || 0,
    max_len: row.max_len != null ? Number(row.max_len) : 0,
    photos: Number(row.photos) || 0,
  };
}

const METRIC_SQL = `
  SELECT c.user_id AS user_id,
         COUNT(*) AS total,
         COUNT(DISTINCT c.species_id) AS species,
         COUNT(DISTINCT CASE WHEN s.water_type = 'sea' THEN c.species_id END) AS sea_species,
         COUNT(DISTINCT CASE WHEN s.water_type = 'fresh' THEN c.species_id END) AS fresh_species,
         MAX(CASE WHEN c.length_cm IS NOT NULL THEN c.length_cm END) AS max_len,
         SUM(CASE WHEN c.photo_key IS NOT NULL AND c.photo_key <> '' THEN 1 ELSE 0 END) AS photos
  FROM catches c JOIN species s ON s.id = c.species_id
`;

export async function badgeMetrics(env, userId) {
  const row = await env.DB.prepare(`${METRIC_SQL} WHERE c.user_id = ? GROUP BY c.user_id`).bind(userId).first();
  return metricsFromRow(row);
}

async function allMetrics(env) {
  const { results } = await env.DB.prepare(`${METRIC_SQL} GROUP BY c.user_id`).all();
  const map = new Map();
  for (const r of results || []) map.set(Number(r.user_id), metricsFromRow(r));
  return map;
}

function rawValue(metric, metrics) {
  const m = metrics || emptyMetrics();
  switch (metric) {
    case 'total': return m.total;
    case 'species': return m.species;
    case 'sea_species': return m.sea_species;
    case 'fresh_species': return m.fresh_species;
    case 'max_len': return Math.floor(Number(m.max_len) || 0);
    case 'photo': return m.photos;
    default: return 0;
  }
}

/** 진행률(목표에서 상한) · 조건 달성 여부 */
function evalBadge(def, metrics) {
  const raw = rawValue(def.metric, metrics);
  const progress = Math.max(0, Math.min(def.target, raw));
  return { progress, reached: raw >= def.target };
}

function toClientBadge(def, metrics, earnedAt) {
  const { progress, reached } = evalBadge(def, metrics);
  const earned = earnedAt !== null && earnedAt !== undefined;
  return {
    key: def.key,
    title: def.title,
    description: def.description,
    group: def.group,
    group_label: def.group_label,
    tier: def.tier,
    target: def.target,
    progress,
    earned,
    earned_at: earned ? (earnedAt || null) : null,
    // reached: 실제 기록이 조건을 채우는지(진행률은 현재 DB 기준). earned 는 영구 보존 이력.
    reached,
  };
}

function earnedKeySet(rows) {
  const map = new Map();
  for (const r of rows || []) map.set(String(r.badge_key), r.earned_at || '');
  return map;
}

/**
 * 한 사용자의 뱃지를 동기화하고 전체 18종 상태를 돌려준다.
 * 조건을 처음 달성한 뱃지는 user_badges 에 1회만 기록(INSERT OR IGNORE — earned_at 보존).
 */
export async function syncBadges(env, userId, { nowIso = new Date().toISOString() } = {}) {
  const metrics = await badgeMetrics(env, userId);
  const readEarned = async () => earnedKeySet((await env.DB.prepare(
    'SELECT badge_key, earned_at FROM user_badges WHERE user_id = ?'
  ).bind(userId).all()).results);

  const before = await readEarned();
  const toInsert = BADGES.filter((def) => !before.has(def.key) && evalBadge(def, metrics).reached);
  if (toInsert.length) {
    const stmts = toInsert.map((def) => env.DB.prepare(
      'INSERT OR IGNORE INTO user_badges (user_id, badge_key, earned_at) VALUES (?, ?, ?)'
    ).bind(userId, def.key, nowIso));
    try { await env.DB.batch(stmts); } catch { /* 동시 요청으로 이미 기록된 경우 무시 */ }
  }
  const after = toInsert.length ? await readEarned() : before;
  const insertedKeys = new Set([...after.keys()].filter((k) => !before.has(k)));
  const list = BADGES.map((def) => toClientBadge(def, metrics, after.has(def.key) ? after.get(def.key) : null));
  return {
    badges: list,
    earned_count: list.filter((b) => b.earned).length,
    total_count: BADGES.length,
    newly_earned_badges: list.filter((b) => insertedKeys.has(b.key)),
    metrics,
  };
}

export async function listBadges(env, userId) {
  return syncBadges(env, userId);
}

/**
 * 공개 랭킹용 — 모든 사용자의 뱃지를 한 번에 동기화하고 user_id → 보유 뱃지 수 맵을 돌려준다.
 * (기존 사용자가 아직 /api/badges 를 호출하지 않았어도 랭킹에 정확한 뱃지 수가 보이도록)
 */
export async function syncAllBadgeCounts(env, { nowIso = new Date().toISOString() } = {}) {
  const metricsMap = await allMetrics(env);
  const { results: rows } = await env.DB.prepare('SELECT user_id, badge_key FROM user_badges').all();
  const have = new Set((rows || []).map((r) => `${Number(r.user_id)}:${r.badge_key}`));
  const stmts = [];
  for (const [userId, metrics] of metricsMap.entries()) {
    for (const def of BADGES) {
      if (have.has(`${userId}:${def.key}`)) continue;
      if (!evalBadge(def, metrics).reached) continue;
      stmts.push(
        env.DB.prepare('INSERT OR IGNORE INTO user_badges (user_id, badge_key, earned_at) VALUES (?, ?, ?)')
          .bind(userId, def.key, nowIso)
      );
    }
  }
  if (stmts.length) {
    try { await env.DB.batch(stmts); } catch { /* ignore race */ }
  }
  const { results: counts } = await env.DB.prepare(
    'SELECT user_id, COUNT(*) AS n FROM user_badges GROUP BY user_id'
  ).all();
  const map = new Map();
  for (const r of counts || []) map.set(Number(r.user_id), Number(r.n) || 0);
  return map;
}

export function badgeByKey(key) {
  return BADGE_BY_KEY.get(key) || null;
}
