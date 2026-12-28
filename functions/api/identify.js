// POST /api/identify — 사진 속 어종을 Gemini Flash Vision 으로 판별한다.
//
// · 인증 필수 (_middleware.js 가 세션 확인 — 미인증 401)
// · 요청: multipart/form-data (file=사진, 선택 water=sea|fresh) 또는 JSON { imageBase64, mimeType?, water? }
// · 사진 상한 1.5MB (클라이언트가 1200px WebP/JPEG ~200KB 로 압축해 보낸다)
// · D1 species(기본 135종) 목록을 프롬프트에 넣고 JSON 스키마로만 응답하게 강제
// · 반환된 species_id 는 DB 실제 행으로 검증(없는 id 환각 차단) 후 내려준다
// · GEMINI_API_KEY · 원본 오류 상세는 클라이언트로 절대 내보내지 않는다

import { json, fail } from '../_lib/http.js';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const MAX_IMAGE_BYTES = 1_500_000;
const DEFAULT_API_BASE = 'https://generativelanguage.googleapis.com';
const UPSTREAM_TIMEOUT_MS = 25_000;
const MAX_REASON_CHARS = 120;
const MAX_NOT_IN_DEX_CHARS = 40;

const MESSAGES = {
  quota: '오늘 무료 AI 판별 한도를 잠시 초과했습니다. 잠시 후 다시 시도하거나 직접 선택해 주세요.',
  busy: '지금 AI 어종 판별이 잠시 붐비고 있습니다. 잠시 후 다시 시도하거나 직접 선택해 주세요.',
  upstream: 'AI 어종 판별에 연결하지 못했습니다. 잠시 후 다시 시도하거나 직접 선택해 주세요.',
  timeout: 'AI 판별 응답이 늦어지고 있습니다. 잠시 후 다시 시도하거나 직접 선택해 주세요.',
  notConfigured: 'AI 어종 판별이 아직 준비되지 않았습니다. 직접 어종을 선택해 주세요.',
  badImage: '사진을 읽지 못했습니다. 다른 사진(JPG · PNG · WebP)을 선택하거나 직접 선택해 주세요.',
};

/* ───────────────────────── 입력 이미지 검증 ───────────────────────── */

function sniffImageMime(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  const riff = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  const webp = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (riff && webp) return 'image/webp';
  return null;
}

function decodeBase64Image(raw) {
  if (typeof raw !== 'string') return null;
  let text = raw.trim();
  const dataUrl = /^data:([^;,]+)?(?:;[a-z0-9=_-]+)*;base64,/i.exec(text);
  if (dataUrl) text = text.slice(dataUrl[0].length);
  if (!text) return null;
  // 대략 크기 선검사 (base64 는 4자당 3바이트)
  if (text.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 64) {
    return { tooLarge: true, bytes: null, mime: null };
  }
  const clean = text.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
  try {
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return { tooLarge: bytes.length > MAX_IMAGE_BYTES, bytes, mime: sniffImageMime(bytes) };
  } catch {
    return null;
  }
}

/* ───────────────────────── 다시 판별 제외 목록 ───────────────────────── */

// exclude_ids — JSON 배열("[2,1]") · 콤마 구분("2,1") · 반복 필드 · JSON 본문 배열 모두 허용
function parseIdList(values) {
  const out = new Set();
  const push = (v) => {
    if (v == null) return;
    if (Array.isArray(v)) { v.forEach(push); return; }
    if (typeof v === 'number') { if (Number.isInteger(v) && v > 0) out.add(v); return; }
    if (typeof v !== 'string') return;
    const s = v.trim();
    if (!s) return;
    if (s.startsWith('[')) {
      try { const arr = JSON.parse(s); if (Array.isArray(arr)) { arr.forEach(push); return; } } catch { /* fall through */ }
    }
    s.split(/[\s,;]+/).forEach((t) => { const n = Number(t); if (Number.isInteger(n) && n > 0) out.add(n); });
  };
  (Array.isArray(values) ? values : [values]).forEach(push);
  return [...out].slice(0, 50);
}

// exclude_names — JSON 배열("[\"우럭\",\"광어\"]") · 콤마 구분 · 반복 필드 · JSON 본문 배열 모두 허용
function parseNameList(values) {
  const out = [];
  const seen = new Set();
  const push = (v) => {
    if (v == null) return;
    if (Array.isArray(v)) { v.forEach(push); return; }
    if (typeof v !== 'string') return;
    const s = v.trim();
    if (!s) return;
    if (s.startsWith('[')) {
      try { const arr = JSON.parse(s); if (Array.isArray(arr)) { arr.forEach(push); return; } } catch { /* fall through */ }
    }
    s.split(/[,;|]/).forEach((t) => {
      const nm = cleanText(t, 40);
      const k = compactName(nm);
      if (nm && k && !seen.has(k)) { seen.add(k); out.push(nm); }
    });
  };
  (Array.isArray(values) ? values : [values]).forEach(push);
  return out.slice(0, 50);
}

async function readIdentifyInput(request) {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  let bytes = null;
  let declaredMime = '';
  let water = '';
  let excludeIds = [];
  let excludeNames = [];

  if (contentType.startsWith('multipart/form-data')) {
    let form;
    try {
      form = await request.formData();
    } catch {
      return { ok: false, status: 400, error: '요청 형식이 올바르지 않습니다.' };
    }
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return { ok: false, status: 400, error: '사진 파일(file)이 필요합니다.' };
    }
    declaredMime = String(file.type || '').toLowerCase();
    if (declaredMime === 'image/jpg') declaredMime = 'image/jpeg';
    const waterField = form.get('water');
    water = typeof waterField === 'string' ? waterField.trim().toLowerCase() : '';
    excludeIds = parseIdList(form.getAll('exclude_ids'));
    excludeNames = parseNameList(form.getAll('exclude_names'));
    if (file.size > MAX_IMAGE_BYTES) {
      return { ok: false, status: 413, error: '사진 용량이 너무 큽니다. (최대 1.5MB)' };
    }
    bytes = new Uint8Array(await file.arrayBuffer());
  } else if (contentType.startsWith('application/json')) {
    let body;
    try {
      body = await request.json();
    } catch {
      return { ok: false, status: 400, error: 'JSON 형식이 올바르지 않습니다.' };
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { ok: false, status: 400, error: '요청 형식이 올바르지 않습니다.' };
    }
    declaredMime = String(body.mimeType || '').toLowerCase();
    if (declaredMime === 'image/jpg') declaredMime = 'image/jpeg';
    water = typeof body.water === 'string' ? body.water.trim().toLowerCase() : '';
    excludeIds = parseIdList(body.exclude_ids != null ? body.exclude_ids : []);
    excludeNames = parseNameList(body.exclude_names != null ? body.exclude_names : []);
    const dec = decodeBase64Image(body.imageBase64);
    if (!dec) return { ok: false, status: 400, error: '이미지(imageBase64)가 필요합니다.' };
    if (dec.tooLarge) return { ok: false, status: 413, error: '사진 용량이 너무 큽니다. (최대 1.5MB)' };
    bytes = dec.bytes;
  } else {
    return { ok: false, status: 415, error: '지원하지 않는 요청 형식입니다. (multipart/form-data · JSON)' };
  }

  if (!bytes || bytes.length === 0) {
    return { ok: false, status: 400, error: '빈 파일은 판별할 수 없습니다.' };
  }
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, status: 413, error: '사진 용량이 너무 큽니다. (최대 1.5MB)' };
  }
  const sniffed = sniffImageMime(bytes);
  if (!sniffed) {
    if (declaredMime.startsWith('image/')) {
      return { ok: false, status: 415, error: 'JPG · PNG · WebP 이미지만 판별할 수 있습니다.' };
    }
    return { ok: false, status: 400, error: '이미지 파일(JPG · PNG · WebP)이 필요합니다.' };
  }
  return { ok: true, bytes, mime: sniffed, water: water === 'sea' || water === 'fresh' ? water : '', excludeIds, excludeNames };
}

function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/* ───────────────────────── 프롬프트 · 스키마 ───────────────────────── */

function buildPrompt(rows, water, excludeNames = []) {
  const waterHint = water === 'sea' ? '바다(해수)' : water === 'fresh' ? '민물(담수)' : '없음 (사진으로 판단)';
  const list = rows.map((r) => `${r.id}: ${r.name_ko} · ${r.water_type === 'sea' ? '바다' : '민물'} · ${r.category}`).join('\n');
  const excluded = (Array.isArray(excludeNames) ? excludeNames : []).map((n) => cleanText(n, 40)).filter(Boolean);
  return [
    '당신은 한국 낚시 어종 감별 전문가입니다. 사진 속 수산 생물(물고기·오징어·문어·낙지·게·자라)의 어종을 아래 "한국 낚시 도감" 목록에서만 골라 판별하세요.',
    '',
    '규칙:',
    '1. 사진에 물고기(또는 위 수산 생물)가 보이면 detected_fish=true, 아니면 false로 하고 candidates는 빈 배열, not_in_dex_name은 null로 두세요.',
    '2. detected_fish=true 이면 candidates에 가능성 높은 순서로 최대 3개를 넣으세요. species_id는 반드시 아래 목록의 숫자만 쓰고, name_ko·water_type은 그 목록의 값을 그대로 쓰세요.',
    '3. confidence는 0~100 정수입니다. 사진에서 관찰한 근거가 약하면 낮게 주세요.',
    '4. reason은 사진에서 본 특징을 담은 짧은 한국어 한 줄입니다. (예: "등지느러미 가시와 검은 체측 무늬", "몸이 납작하고 두 눈이 한쪽에 모여 있음")',
    '5. 아래 목록에 없는 희귀 어종으로 보이면 가장 비슷한 후보를 낮은 confidence로 제시하고, 추정 한글 이름을 not_in_dex_name에 넣으세요. 해당하지 않으면 null.',
    '6. 확신이 없으면 후보를 억지로 채우지 말고 confidence를 낮추세요. 목록에 없는 species_id를 만들어 내지 마세요.',
    `7. 사용자가 고른 수역 힌트: ${waterHint}. 힌트와 사진이 다르면 사진을 우선하세요.`,
    '8. 반드시 지정된 JSON 스키마에 맞는 JSON만 출력하고 다른 설명은 쓰지 마세요.',
    ...(excluded.length ? [
      `9. 사용자가 이미 다음 후보들은 아니라고 확인했습니다: ${excluded.join(', ')}. 이 어종들은 절대 다시 추천하지 말고, 도감 내 다른 가능성이 높은 어종 최대 3개를 새로 추천해 주세요.`,
    ] : []),
    '',
    `[한국 낚시 도감 ${rows.length}종 — 번호: 이름 · 수역 · 분류]`,
    list,
  ].join('\n');
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    detected_fish: { type: 'boolean' },
    candidates: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          species_id: { type: 'integer' },
          name_ko: { type: 'string' },
          water_type: { type: 'string', enum: ['sea', 'fresh'] },
          confidence: { type: 'integer' },
          reason: { type: 'string' },
        },
        required: ['species_id', 'name_ko', 'water_type', 'confidence', 'reason'],
        propertyOrdering: ['species_id', 'name_ko', 'water_type', 'confidence', 'reason'],
      },
    },
    not_in_dex_name: { type: 'string', nullable: true },
  },
  required: ['detected_fish', 'candidates', 'not_in_dex_name'],
  propertyOrdering: ['detected_fish', 'candidates', 'not_in_dex_name'],
};

/* ───────────────────────── 응답 정리 ───────────────────────── */

function compactName(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, '');
}

function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function clampConfidence(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

function parseModelJson(text) {
  let s = String(text || '').trim();
  if (!s) return null;
  // 코드 펜스(```json ... ```)로 감싸 보내는 경우 방어
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(s);
  if (fence) s = fence[1].trim();
  try {
    const parsed = JSON.parse(s);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    const first = s.indexOf('{');
    const last = s.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        const parsed = JSON.parse(s.slice(first, last + 1));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
      } catch { /* ignore */ }
    }
    return null;
  }
}

export function normalizeIdentifyResult(raw, rows, opts = {}) {
  const byId = new Map();
  const byName = new Map();
  for (const r of rows || []) {
    byId.set(Number(r.id), r);
    byName.set(compactName(r.name_ko), r);
  }
  // 사용자가 '다시 판별'로 제외한 후보 — species_id 집합 + 이름 집합(도감 이름은 해당 id 로도 변환)
  const excludedIds = new Set((Array.isArray(opts.excludeIds) ? opts.excludeIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0));
  const excludedNames = new Set();
  for (const nm of (Array.isArray(opts.excludeNames) ? opts.excludeNames : [])) {
    const k = compactName(nm);
    if (!k) continue;
    excludedNames.add(k);
    const row = byName.get(k);
    if (row) excludedIds.add(Number(row.id));
  }
  const isExcluded = (row) => !row || excludedIds.has(Number(row.id)) || excludedNames.has(compactName(row.name_ko));
  const empty = { detected_fish: false, candidates: [], not_in_dex_name: null };
  if (!raw || typeof raw !== 'object') return empty;
  if (raw.detected_fish === false) return empty;

  const picked = new Map();
  const rawCands = Array.isArray(raw.candidates) ? raw.candidates.slice(0, 8) : [];
  for (const c of rawCands) {
    if (!c || typeof c !== 'object') continue;
    let row = byId.get(Number(c.species_id)) || null;
    if (!row) {
      // 환각 id 방어: 이름이 도감과 정확히 일치하면 그 행으로 교정
      const byNameHit = byName.get(compactName(c.name_ko));
      if (byNameHit) row = byNameHit;
    }
    if (!row) continue; // 도감에 없는 id — 버린다
    if (isExcluded(row)) continue; // 사용자가 제외한 후보 — Gemini 가 섞어 보내도 100% 걸러낸다
    const conf = clampConfidence(c.confidence);
    const prev = picked.get(row.id);
    if (prev && prev.confidence >= conf) continue;
    picked.set(row.id, {
      species_id: Number(row.id),
      name_ko: row.name_ko,
      water_type: row.water_type === 'fresh' ? 'fresh' : 'sea',
      confidence: conf,
      reason: cleanText(c.reason, MAX_REASON_CHARS),
    });
  }
  const candidates = [...picked.values()].sort((a, b) => b.confidence - a.confidence).slice(0, 3);

  let notInDex = cleanText(raw.not_in_dex_name, MAX_NOT_IN_DEX_CHARS) || null;
  if (notInDex) {
    // 이미 도감에 있는 이름이거나 제외한 이름이면 not_in_dex 에서 제외
    if (byName.has(compactName(notInDex)) || excludedNames.has(compactName(notInDex)) || candidates.some((c) => compactName(c.name_ko) === compactName(notInDex))) {
      notInDex = null;
    }
  }
  const detected = raw.detected_fish === true || candidates.length > 0 || !!notInDex;
  if (!detected) return empty;
  return { detected_fish: true, candidates, not_in_dex_name: notInDex };
}

/* ───────────────────────── Gemini 호출 ───────────────────────── */

async function callGemini({ apiBase, key, model, body }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(`${apiBase}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    const aborted = err && (err.name === 'AbortError' || err.name === 'TimeoutError');
    return { ok: false, status: aborted ? 0 : -1, data: null, aborted };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestPost(context) {
  const { request, env, data } = context;
  const me = data && data.user;
  if (!me) return fail(401, '로그인이 필요합니다.');

  const key = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  if (!key) {
    return fail(503, MESSAGES.notConfigured, { code: 'AI_NOT_CONFIGURED' });
  }

  const input = await readIdentifyInput(request);
  if (!input.ok) return fail(input.status, input.error, { code: 'AI_BAD_INPUT' });

  let rows;
  try {
    const { results } = await env.DB.prepare(
      'SELECT id, name_ko, water_type, category FROM species WHERE is_custom = 0 ORDER BY sort_order ASC, id ASC'
    ).all();
    rows = results || [];
  } catch {
    return fail(500, '어종 목록을 불러오지 못했습니다.', { code: 'AI_DB' });
  }
  if (!rows.length) return fail(503, MESSAGES.upstream, { code: 'AI_UPSTREAM' });

  // 제외 목록을 프롬프트용 이름으로 변환 — id 는 도감의 name_ko 로, 이름은 그대로 더한다(중복 제거).
  const excludedNamesForPrompt = [];
  {
    const seenEx = new Set();
    const excludedIdSet = new Set(input.excludeIds);
    for (const r of rows) {
      if (excludedIdSet.has(Number(r.id))) {
        const k = compactName(r.name_ko);
        if (!seenEx.has(k)) { seenEx.add(k); excludedNamesForPrompt.push(r.name_ko); }
      }
    }
    for (const nm of input.excludeNames) {
      const k = compactName(nm);
      if (k && !seenEx.has(k)) { seenEx.add(k); excludedNamesForPrompt.push(nm); }
    }
  }

  const apiBase = (typeof env.GEMINI_API_BASE === 'string' && env.GEMINI_API_BASE.trim()
    ? env.GEMINI_API_BASE.trim()
    : DEFAULT_API_BASE).replace(/\/+$/, '');
  const configuredModel = typeof env.GEMINI_MODEL === 'string' ? env.GEMINI_MODEL.trim() : '';
  const primaryModel = configuredModel || DEFAULT_GEMINI_MODEL;
  const modelsToTry = [primaryModel];
  if (!configuredModel && FALLBACK_GEMINI_MODEL !== primaryModel) modelsToTry.push(FALLBACK_GEMINI_MODEL);

  const body = {
    contents: [{
      role: 'user',
      parts: [
        { text: buildPrompt(rows, input.water, excludedNamesForPrompt) },
        { inlineData: { mimeType: input.mime, data: bytesToBase64(input.bytes) } },
      ],
    }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.2,
      maxOutputTokens: 1024,
    },
  };

  let usedModel = primaryModel;
  let upstream = null;
  for (let i = 0; i < modelsToTry.length; i += 1) {
    usedModel = modelsToTry[i];
    upstream = await callGemini({ apiBase, key, model: usedModel, body });
    if (upstream.ok) break;
    // 과부하(503)일 때만 다음 후보 모델로 폴백. 429(한도)·키 오류는 반복해도 소용없다.
    if (upstream.status === 503 && i + 1 < modelsToTry.length) continue;
    break;
  }

  if (!upstream || !upstream.ok) {
    const st = upstream ? upstream.status : -1;
    if (upstream && upstream.aborted) {
      return fail(504, MESSAGES.timeout, { code: 'AI_TIMEOUT' });
    }
    if (st === 429) {
      return fail(429, MESSAGES.quota, { code: 'AI_QUOTA' });
    }
    if (st === 503) {
      return fail(503, MESSAGES.busy, { code: 'AI_BUSY' });
    }
    return fail(502, MESSAGES.upstream, { code: 'AI_UPSTREAM' });
  }

  const d = upstream.data || {};
  const parts = d && d.candidates && d.candidates[0] && d.candidates[0].content
    && Array.isArray(d.candidates[0].content.parts) ? d.candidates[0].content.parts : [];
  const text = parts.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('');
  if (!text.trim()) {
    // 차단·빈 응답 — 물고기가 아닌 사진과 같은 담백한 결과로 처리 (클라이언트가 수동 선택 안내)
    return json({ ok: true, model: usedModel, detected_fish: false, candidates: [], not_in_dex_name: null });
  }
  const parsed = parseModelJson(text);
  if (!parsed) {
    return fail(502, MESSAGES.upstream, { code: 'AI_BAD_RESPONSE' });
  }
  const result = normalizeIdentifyResult(parsed, rows, { excludeIds: input.excludeIds, excludeNames: input.excludeNames });
  return json({ ok: true, model: usedModel, ...result });
}
