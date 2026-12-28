// Validation / normalization for catch payloads.
import { round1, round2 } from './http.js';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})([T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;
const PHOTO_KEY_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function isRealDate(y, m, d) {
  if (y < 1900 || y > 2100) return false;
  if (m < 1 || m > 12) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function cleanText(v, max) {
  if (v == null) return '';
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\s+/g, ' ');
  if (s.length > max) return null;
  return s;
}

function parseOptionalNumber(v, { min, max, decimals, allowZero = false }) {
  if (v === undefined || v === null || v === '') return { ok: true, value: null };
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  if (!Number.isFinite(n)) return { ok: false };
  if (allowZero ? n < min : n <= min) return { ok: false };
  if (n > max) return { ok: false };
  return { ok: true, value: decimals === 1 ? round1(n) : round2(n) };
}

/**
 * @returns {{ok:true, value:object} | {ok:false, error:string, field?:string}}
 */
export function parseCatchPayload(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: '요청 형식이 올바르지 않습니다.' };

  const speciesId = Number(body.species_id);
  if (!Number.isInteger(speciesId) || speciesId <= 0) {
    return { ok: false, error: '어종을 선택해 주세요.', field: 'species_id' };
  }

  const caughtAtRaw = typeof body.caught_at === 'string' ? body.caught_at.trim() : '';
  const m = DATE_RE.exec(caughtAtRaw);
  if (!m) {
    return { ok: false, error: '날짜 형식이 올바르지 않습니다. (예: 2026-12-28 또는 2026-12-28T09:30)', field: 'caught_at' };
  }
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!isRealDate(y, mo, d)) return { ok: false, error: '존재하지 않는 날짜입니다.', field: 'caught_at' };
  if (m[5] !== undefined) {
    const hh = Number(m[5]);
    const mm = Number(m[6]);
    const ss = m[7] !== undefined ? Number(m[7]) : 0;
    if (hh > 23 || mm > 59 || ss > 59) return { ok: false, error: '시간이 올바르지 않습니다.', field: 'caught_at' };
  }
  let caughtAt = caughtAtRaw.replace(' ', 'T');
  if (m[5] === undefined) {
    // date only
  } else if (m[7] === undefined) {
    caughtAt = `${m[1]}-${m[2]}-${m[3]}T${m[5]}:${m[6]}`;
  } else {
    caughtAt = `${m[1]}-${m[2]}-${m[3]}T${m[5]}:${m[6]}:${m[7]}`;
  }

  const len = parseOptionalNumber(body.length_cm, { min: 0, max: 300, decimals: 1 });
  if (!len.ok) return { ok: false, error: '체장은 0보다 크고 300cm 이하인 숫자로 입력해 주세요.', field: 'length_cm' };

  const wt = parseOptionalNumber(body.weight_kg, { min: 0, max: 500, decimals: 2 });
  if (!wt.ok) return { ok: false, error: '무게는 0보다 크고 500kg 이하인 숫자로 입력해 주세요.', field: 'weight_kg' };

  const bait = cleanText(body.bait, 100);
  if (bait === null) return { ok: false, error: '채비/미끼는 100자 이내로 입력해 주세요.', field: 'bait' };

  const spotName = cleanText(body.spot_name, 80);
  if (spotName === null) return { ok: false, error: '포인트명은 80자 이내로 입력해 주세요.', field: 'spot_name' };

  const memo = cleanText(body.memo, 1000);
  if (memo === null) return { ok: false, error: '메모는 1000자 이내로 입력해 주세요.', field: 'memo' };

  // 하위호환: UI 에서는 처리(포획/방생)를 더 이상 받지 않는다. 보내지 않으면 기본 'kept'.
  const disposition = body.disposition === 'released' ? 'released' : body.disposition === 'kept' || body.disposition === 'keep' || body.disposition == null || body.disposition === '' ? 'kept' : null;
  if (!disposition) return { ok: false, error: '포획/방생 값이 올바르지 않습니다.', field: 'disposition' };

  const hasLat = !(body.lat === undefined || body.lat === null || body.lat === '');
  const hasLng = !(body.lng === undefined || body.lng === null || body.lng === '');
  let lat = null;
  let lng = null;
  if (hasLat || hasLng) {
    if (!hasLat || !hasLng) return { ok: false, error: '위도와 경도는 함께 입력해 주세요.', field: 'lat' };
    const la = Number(body.lat);
    const ln = Number(body.lng);
    if (!Number.isFinite(la) || !Number.isFinite(ln) || la < -90 || la > 90 || ln < -180 || ln > 180) {
      return { ok: false, error: '좌표 범위가 올바르지 않습니다.', field: 'lat' };
    }
    lat = Math.round(la * 1e6) / 1e6;
    lng = Math.round(ln * 1e6) / 1e6;
  }

  let photoKey = null;
  if (body.photo_key !== undefined && body.photo_key !== null && body.photo_key !== '') {
    if (typeof body.photo_key !== 'string' || !PHOTO_KEY_RE.test(body.photo_key)) {
      return { ok: false, error: '사진 키가 올바르지 않습니다.', field: 'photo_key' };
    }
    photoKey = body.photo_key;
  }

  return {
    ok: true,
    value: {
      species_id: speciesId,
      caught_at: caughtAt,
      length_cm: len.value,
      weight_kg: wt.value,
      bait,
      spot_name: spotName,
      lat,
      lng,
      disposition,
      memo,
      photo_key: photoKey,
    },
  };
}

export function isValidPhotoKey(key) {
  return typeof key === 'string' && PHOTO_KEY_RE.test(key);
}
