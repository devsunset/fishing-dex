// Raid (프라이빗 낚시 내기방) shared helpers — validation, code generation, leaderboard math.
// 모든 집계는 요청 시점의 raid_catches 기준으로 실시간 계산하며, 좌표(lat/lng)·포인트명·메모는
// 레이드 응답에 절대 포함하지 않는다.

export const RAID_METRICS = ['species', 'bigfish', 'count'];
export const RAID_WATERS = ['all', 'sea', 'fresh'];
export const METRIC_UNIT = { species: '종', bigfish: 'cm', count: '마리' };
export const METRIC_LABEL = { species: '다종왕', bigfish: '대물왕', count: '조과왕' };
export const WATER_LABEL = { all: '전체', sea: '바다', fresh: '민물' };

// 혼동하기 쉬운 0·O·1·I 는 뺀 영대문자 24 + 숫자 8 = 32문자.
// 코드는 항상 영문 대문자 1개 이상 + 숫자 1개 이상을 포함한다 (예: K7M3P9).
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_DIGITS = '23456789';
const CODE_ALPHABET = CODE_LETTERS + CODE_DIGITS;
const CODE_RE = /^[A-Z0-9]{6}$/;
const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/;
const TITLE_MAX = 40;
const SPOT_MAX = 40;

function pad2(n) { return String(n).padStart(2, '0'); }

/** 현재 한국 시각(KST)을 'YYYY-MM-DDTHH:MM' 으로 — 저장 형식과 같은 로컬 시각 문자열. */
export function kstNowString() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function generateRaidCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const chars = [];
  for (let i = 0; i < 6; i++) chars.push(CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]);
  const letterIdx = bytes[6] % 6;
  let digitIdx = (letterIdx + 1 + (bytes[7] % 5)) % 6;
  if (!/[A-Z]/.test(chars[letterIdx])) chars[letterIdx] = CODE_LETTERS[bytes[0] % CODE_LETTERS.length];
  if (!/[0-9]/.test(chars[digitIdx])) chars[digitIdx] = CODE_DIGITS[bytes[1] % CODE_DIGITS.length];
  return chars.join('');
}

export function normalizeRaidCode(raw) {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

export function isValidRaidCode(code) {
  // 생성 코드는 항상 영문+숫자를 1개 이상 포함하지만, 입력 검증은 6자리 영대문자·숫자 형식만 본다
  // (형식이 맞는데 없는 코드면 400 이 아니라 404 로 안내하기 위해)
  return typeof code === 'string' && CODE_RE.test(code);
}

/** 'YYYY-MM-DD' 또는 'YYYY-MM-DDTHH:MM' → 'YYYY-MM-DDTHH:MM' (날짜만 있으면 시작 00:00 / 종료 23:59). */
export function parseRaidDateTime(raw, { endOfDay = false } = {}) {
  if (typeof raw !== 'string') return null;
  const m = DATETIME_RE.exec(raw.trim());
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  if (y < 2020 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  let hh = endOfDay ? 23 : 0;
  let mm = endOfDay ? 59 : 0;
  if (m[4] !== undefined) {
    hh = Number(m[4]); mm = Number(m[5]);
    if (hh > 23 || mm > 59) return null;
  }
  return `${m[1]}-${m[2]}-${m[3]}T${pad2(hh)}:${pad2(mm)}`;
}

function cleanText(v, max) {
  if (v == null) return '';
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\s+/g, ' ');
  return s.length > max ? null : s;
}

/**
 * 레이드 생성/수정 페이로드 검증. partial=true 이면 전달된 필드만 검사한다.
 * @returns {{ok:true, value:object} | {ok:false, error:string, field:string}}
 */
export function parseRaidPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: '요청 형식이 올바르지 않습니다.', field: 'body' };
  }
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined;
  const out = {};

  if (!partial || has('title')) {
    const title = cleanText(body.title, TITLE_MAX);
    if (title === null) return { ok: false, error: `레이드 제목은 ${TITLE_MAX}자 이내로 입력해 주세요.`, field: 'title' };
    if (!title) return { ok: false, error: '레이드 제목을 입력해 주세요.', field: 'title' };
    out.title = title;
  }

  if (!partial || has('spot_name')) {
    const spot = cleanText(body.spot_name, SPOT_MAX);
    if (spot === null) return { ok: false, error: `포인트명은 ${SPOT_MAX}자 이내로 입력해 주세요.`, field: 'spot_name' };
    out.spot_name = spot;
  }

  if (!partial || has('water_type')) {
    const w = has('water_type') ? body.water_type : 'all';
    if (!RAID_WATERS.includes(w)) return { ok: false, error: '수역은 전체·바다·민물 중 하나여야 합니다.', field: 'water_type' };
    out.water_type = w;
  }

  if (!partial || has('metric')) {
    const m = has('metric') ? body.metric : 'species';
    if (!RAID_METRICS.includes(m)) return { ok: false, error: '승부 기준은 다종왕·대물왕·조과왕 중 하나여야 합니다.', field: 'metric' };
    out.metric = m;
  }

  if (!partial || has('starts_at')) {
    const raw = has('starts_at') ? body.starts_at : '';
    if (raw === '' || raw == null) return { ok: false, error: '시작 일시를 선택해 주세요.', field: 'starts_at' };
    const s = parseRaidDateTime(raw, { endOfDay: false });
    if (!s) return { ok: false, error: '시작 일시 형식이 올바르지 않습니다.', field: 'starts_at' };
    out.starts_at = s;
  }

  if (!partial || has('ends_at')) {
    const raw = has('ends_at') ? body.ends_at : '';
    if (raw === '' || raw == null) return { ok: false, error: '종료 일시를 선택해 주세요.', field: 'ends_at' };
    const e = parseRaidDateTime(raw, { endOfDay: true });
    if (!e) return { ok: false, error: '종료 일시 형식이 올바르지 않습니다.', field: 'ends_at' };
    out.ends_at = e;
  }

  if (out.starts_at && out.ends_at && out.ends_at <= out.starts_at) {
    return { ok: false, error: '종료 일시는 시작 일시보다 뒤여야 합니다.', field: 'ends_at' };
  }
  return { ok: true, value: out };
}

export function raidEnded(row, now = kstNowString()) {
  return row.status === 'ended' || String(row.ends_at) <= now;
}

export function raidToClient(row, { isHost = false } = {}) {
  const now = kstNowString();
  const ended = raidEnded(row, now);
  const started = String(row.starts_at) <= now;
  return {
    id: Number(row.id),
    code: row.code,
    title: row.title,
    spot_name: row.spot_name || '',
    water_type: row.water_type,
    metric: row.metric,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    status: row.status,
    ended,
    started,
    accepting: !ended && started,
    is_host: !!isHost,
    host_user_id: Number(row.host_user_id),
    created_at: row.created_at || null,
    ended_at: row.ended_at || null,
  };
}

/** 조과 연결을 막아야 하는 이유 (없으면 ''). */
export function raidBlockReason(row, now = kstNowString()) {
  if (row.status === 'ended') return '종료된 레이드입니다.';
  if (String(row.ends_at) <= now) return '레이드 기간이 종료되었습니다.';
  if (String(row.starts_at) > now) return '아직 시작되지 않은 레이드입니다. 시작 일시 이후에 등록할 수 있습니다.';
  return '';
}

export function joinBlockReason(row, now = kstNowString()) {
  if (row.status === 'ended' || String(row.ends_at) <= now) return '종료된 레이드에는 참가할 수 없습니다.';
  return '';
}

export async function getRaidById(env, id) {
  return env.DB.prepare('SELECT * FROM raids WHERE id = ?').bind(id).first();
}

export async function getRaidByCode(env, code) {
  return env.DB.prepare('SELECT * FROM raids WHERE code = ?').bind(code).first();
}

export async function getMembership(env, raidId, userId) {
  return env.DB.prepare(
    'SELECT raid_id, user_id, role, joined_at FROM raid_members WHERE raid_id = ? AND user_id = ?'
  ).bind(raidId, userId).first();
}

export async function insertRaidWithUniqueCode(env, fields) {
  const nowIso = new Date().toISOString();
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = generateRaidCode();
    const taken = await env.DB.prepare('SELECT 1 AS n FROM raids WHERE code = ?').bind(code).first();
    if (taken) continue;
    try {
      const ins = await env.DB.prepare(`
        INSERT INTO raids (code, title, spot_name, water_type, metric, starts_at, ends_at, status, host_user_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
        RETURNING id
      `).bind(
        code, fields.title, fields.spot_name || '', fields.water_type, fields.metric,
        fields.starts_at, fields.ends_at, fields.host_user_id, nowIso
      ).first();
      return { id: Number(ins.id), code };
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (/UNIQUE/i.test(msg) && /code/i.test(msg)) continue; // 동시 생성 충돌 → 새 코드로 재시도
      throw err;
    }
  }
  throw new Error('RAID_CODE_EXHAUSTED');
}

function toRecord(r) {
  if (!r) return null;
  return {
    catch_id: Number(r.catch_id ?? r.id ?? 0),
    user_id: Number(r.user_id),
    species_id: Number(r.species_id),
    species_name: r.species_name || '',
    species_slug: r.species_slug || '',
    water_type: r.water_type || 'sea',
    category: r.category || '',
    silhouette_key: r.silhouette_key || 'fusiform',
    length_cm: r.length_cm == null ? null : Number(r.length_cm),
    weight_kg: r.weight_kg == null ? null : Number(r.weight_kg),
    caught_at: r.caught_at || '',
    photo_url: r.photo_key ? `/api/photos/${r.photo_key}` : null,
    added_at: r.added_at || '',
  };
}

function recordTime(r) {
  if (!r) return '';
  return String(r.caught_at || r.added_at || '');
}

/** 멤버별 대표 기록: 가장 긴 체장 → 이른 촬영 시각 → 작은 catch_id 순. */
function pickRep(list) {
  if (!list || !list.length) return null;
  return list.slice().sort((a, b) => {
    const la = a.length_cm == null ? -1 : Number(a.length_cm);
    const lb = b.length_cm == null ? -1 : Number(b.length_cm);
    if (lb !== la) return lb - la;
    const ca = String(a.caught_at || '');
    const cb = String(b.caught_at || '');
    if (ca !== cb) return ca < cb ? -1 : 1;
    return Number(a.catch_id ?? a.id ?? 0) - Number(b.catch_id ?? b.id ?? 0);
  })[0];
}

function firstAdded(list) {
  let min = '';
  for (const r of list) {
    const t = String(r.added_at || '');
    if (t && (!min || t < min)) min = t;
  }
  return min;
}

/**
 * 3기준 리더보드 계산. rows 는 이미 수역 필터가 적용된 raid_catches 행.
 * 동점은 공동 순위, 정렬은 대표 기록 촬영 시각 → 먼저 등록한 시각 → user_id.
 */
export function computeRaidBoards(members, rows, meId) {
  const boards = {};
  for (const metric of RAID_METRICS) {
    const stats = [];
    for (const m of members) {
      const uid = Number(m.user_id);
      const mine = rows.filter((r) => Number(r.user_id) === uid);
      let value = 0;
      let rep = null;
      if (metric === 'species') {
        value = new Set(mine.map((r) => Number(r.species_id))).size;
        rep = pickRep(mine);
      } else if (metric === 'bigfish') {
        const withLen = mine.filter((r) => r.length_cm != null && Number(r.length_cm) > 0);
        rep = pickRep(withLen);
        value = rep ? Math.round(Number(rep.length_cm) * 10) / 10 : 0;
      } else {
        value = mine.length;
        rep = pickRep(mine);
      }
      stats.push({
        user_id: uid,
        display_name: m.display_name || '낚시꾼',
        value,
        rep,
        firstAdded: firstAdded(mine),
        catches_count: mine.length,
      });
    }
    const active = stats.filter((s) => s.value > 0);
    active.sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      const ca = recordTime(a.rep);
      const cb = recordTime(b.rep);
      if (ca !== cb) return ca < cb ? -1 : 1;
      if (a.firstAdded !== b.firstAdded) return a.firstAdded < b.firstAdded ? -1 : 1;
      return a.user_id - b.user_id;
    });
    let prevVal = null;
    let prevRank = 0;
    const entries = active.map((s, idx) => {
      const rank = prevVal !== null && s.value === prevVal ? prevRank : idx + 1;
      prevVal = s.value;
      prevRank = rank;
      return {
        rank,
        user_id: s.user_id,
        display_name: s.display_name,
        is_me: s.user_id === meId,
        value: s.value,
        unit: METRIC_UNIT[metric],
        detail: { rep: toRecord(s.rep), catches_count: s.catches_count },
      };
    });
    const myStat = stats.find((s) => s.user_id === meId);
    const myEntry = entries.find((e) => e.is_me) || null;
    boards[metric] = {
      metric,
      label: METRIC_LABEL[metric],
      unit: METRIC_UNIT[metric],
      entries,
      me: { rank: myEntry ? myEntry.rank : null, value: myStat ? myStat.value : 0, unit: METRIC_UNIT[metric] },
    };
  }
  return boards;
}

export async function fetchRaidCatches(env, raidId) {
  const { results } = await env.DB.prepare(`
    SELECT rc.catch_id, rc.user_id, rc.added_at,
           c.species_id, c.caught_at, c.length_cm, c.weight_kg, c.photo_key,
           s.slug AS species_slug, s.name_ko AS species_name, s.name_en AS species_name_en,
           s.water_type, s.category, s.silhouette_key
    FROM raid_catches rc
    JOIN raid_members rm ON rm.raid_id = rc.raid_id AND rm.user_id = rc.user_id
    JOIN catches c ON c.id = rc.catch_id
    JOIN species s ON s.id = c.species_id
    WHERE rc.raid_id = ?
    ORDER BY rc.added_at DESC, rc.catch_id DESC
  `).bind(raidId).all();
  return results || [];
}

export async function buildRaidDetail(env, raidRow, meId, membership) {
  const raidId = Number(raidRow.id);
  const isHost = !!membership && membership.role === 'host';
  const { results: memberRows } = await env.DB.prepare(`
    SELECT rm.user_id, rm.role, rm.joined_at, u.display_name
    FROM raid_members rm JOIN users u ON u.id = rm.user_id
    WHERE rm.raid_id = ?
    ORDER BY CASE rm.role WHEN 'host' THEN 0 ELSE 1 END, rm.joined_at ASC, rm.user_id ASC
  `).bind(raidId).all();
  const allRows = await fetchRaidCatches(env, raidId);
  const rows = raidRow.water_type === 'all' ? allRows : allRows.filter((r) => r.water_type === raidRow.water_type);

  const members = (memberRows || []).map((m) => {
    const uid = Number(m.user_id);
    const mine = rows.filter((r) => Number(r.user_id) === uid);
    const ids = new Set(mine.map((r) => Number(r.species_id)));
    const big = pickRep(mine.filter((r) => r.length_cm != null && Number(r.length_cm) > 0));
    return {
      user_id: uid,
      display_name: m.display_name || '낚시꾼',
      role: m.role === 'host' ? 'host' : 'member',
      joined_at: m.joined_at || null,
      is_me: uid === meId,
      catches_count: mine.length,
      species_count: ids.size,
      biggest_cm: big ? Math.round(Number(big.length_cm) * 10) / 10 : null,
      best: toRecord(pickRep(mine)),
    };
  });
  const nameById = new Map(members.map((m) => [m.user_id, m.display_name]));
  const boards = computeRaidBoards(members, rows, meId);
  const feed = rows.slice(0, 60).map((r) => {
    const rec = toRecord(r);
    return { ...rec, display_name: nameById.get(rec.user_id) || '낚시꾼' };
  });
  return {
    raid: {
      ...raidToClient(raidRow, { isHost }),
      member_count: members.length,
      my_role: membership ? membership.role : null,
      my_joined_at: membership ? (membership.joined_at || null) : null,
    },
    members,
    boards,
    feed,
  };
}

export function raidSummary(row, { memberCount, memberRows, rows, meId }) {
  const rowsF = row.water_type === 'all' ? rows : rows.filter((r) => r.water_type === row.water_type);
  const members = (memberRows || []).map((m) => ({ user_id: Number(m.user_id), display_name: '' }));
  const board = computeRaidBoards(members, rowsF, meId)[row.metric];
  const mine = rowsF.filter((r) => Number(r.user_id) === meId);
  const lens = mine.map((r) => (r.length_cm == null ? null : Number(r.length_cm))).filter((v) => v != null);
  const isHost = memberRows ? memberRows.some((m) => Number(m.user_id) === meId && m.role === 'host') : false;
  return {
    ...raidToClient(row, { isHost }),
    member_count: memberCount,
    my_rank: board.me.rank,
    my_value: board.me.value,
    my_unit: board.me.unit,
    my_catches: mine.length,
    my_species: new Set(mine.map((r) => Number(r.species_id))).size,
    my_biggest_cm: lens.length ? Math.round(Math.max(...lens) * 10) / 10 : null,
  };
}
