// fishing-dex — 낚시도감 프런트엔드 (바닐라 ES 모듈)
import { renderSilhouette } from './silhouettes.js?v=20261229c';
import { readExifFromFile } from './exif.js?v=20261229c';
import { renderBadgeEmblem, TIER_LABEL, TIER_ORDER } from './badges.js?v=20261229c';

/* ───────────────────────── 기본 유틸 ───────────────────────── */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const WATER_LABEL = { sea: '바다', fresh: '민물' };

/* 기수·회유어 — 바다와 민물을 오가는 어종(황어·은어·연어·뱀장어)에 '기수·회유어' 태그를 표시한다 */
const MIGRATORY_TAG = '기수·회유어';
const MIGRATORY_SLUGS = new Set(['hwang-eo', 'eun-eo', 'yeon-eo', 'baemjang-eo']);
const isMigratory = (sp) => !!(sp && MIGRATORY_SLUGS.has(sp.slug));
const spWaterBadge = (sp) => `<span class="sp-water-badge ${sp.water_type}">${WATER_LABEL[sp.water_type] || ''}</span>`;
const spMigratoryTag = (sp) => (isMigratory(sp) ? `<span class="sp-tag is-migratory">${MIGRATORY_TAG}</span>` : '');

/* 레이드(프라이빗 낚시 내기방) 3기준 */
const RAID_METRICS = [
  { id: 'species', label: '다종왕', unit: '종', short: '가장 많은 어종 수', desc: '잡은 어종 수가 많은 사람이 이깁니다' },
  { id: 'bigfish', label: '대물왕', unit: 'cm', short: '가장 큰 한 마리', desc: '가장 큰 체장 한 마리로 이깁니다' },
  { id: 'count', label: '조과왕', unit: '마리', short: '가장 많은 마릿수', desc: '총 마릿수가 많은 사람이 이깁니다' },
];
const RAID_WATER_LABEL = { all: '전체 수역', sea: '바다', fresh: '민물' };
function raidMetricMeta(id) { return RAID_METRICS.find((m) => m.id === id) || RAID_METRICS[0]; }

/* ───────────────────────── 화면 스킨 (라이트·아이보리·다크·딥 오션) ───────────────────────── */

const THEMES = [
  { id: 'light', label: '라이트', color: '#FFFFFF' },
  { id: 'ivory', label: '아이보리', color: '#FAF6EE' },
  { id: 'dark', label: '다크', color: '#0F1318' },
  { id: 'ocean', label: '딥 오션', color: '#0B1822' },
];
const THEME_STORAGE_KEY = 'fdx_theme';
function normalizeTheme(v) {
  return THEMES.some((t) => t.id === v) ? v : 'light';
}
function readStoredTheme() {
  try { return localStorage.getItem(THEME_STORAGE_KEY); } catch { return null; }
}
function currentTheme() {
  return normalizeTheme(document.documentElement.dataset.theme || readStoredTheme());
}
function themeMeta(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}
function applyTheme(id, { persist = true } = {}) {
  const t = normalizeTheme(id);
  const meta = themeMeta(t);
  document.documentElement.dataset.theme = t;
  document.documentElement.style.colorScheme = (t === 'dark' || t === 'ocean') ? 'dark' : 'light';
  if (persist) { try { localStorage.setItem(THEME_STORAGE_KEY, t); } catch { /* ignore */ } }
  const mc = document.querySelector('meta[name="theme-color"]');
  if (mc) mc.setAttribute('content', meta.color);
  const lbl = document.getElementById('login-theme-label');
  if (lbl) lbl.textContent = meta.label;
  const ltBtn = document.getElementById('login-theme-btn');
  if (ltBtn) ltBtn.setAttribute('aria-label', `화면 스킨 바꾸기 (지금: ${meta.label})`);
  $$('[data-theme-opt]').forEach((btn) => {
    const on = btn.dataset.themeOpt === t;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  return t;
}
function cycleTheme() {
  const idx = THEMES.findIndex((t) => t.id === currentTheme());
  return applyTheme(THEMES[(idx + 1) % THEMES.length].id);
}

/* 한국어 받침 판별 조사 (은/는, 이/가, 을/를, 과/와) */
function hasBatchim(word) {
  const s = String(word ?? '').trim();
  if (!s) return false;
  const ch = s.charAt(s.length - 1);
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (ch >= '0' && ch <= '9') return '013678'.includes(ch);
  if (/[a-zA-Z]/.test(ch)) return /[bcdklmnprstxz]/i.test(ch);
  return false;
}
function josa(word, forms) {
  const [withBatchim, withoutBatchim] = String(forms).split('/');
  return hasBatchim(word) ? withBatchim : withoutBatchim;
}
function withJosa(word, forms) {
  return `${word}${josa(word, forms)}`;
}

const ICONS = {
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.2-2h5l1.2 2h1.8A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.4"/></svg>',
  warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 15H3z"/><path d="M12 10v4.5M12 17.2v.3"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.4"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6.5-5.4 6.5-10.5A6.5 6.5 0 0 0 5.5 10.5C5.5 15.6 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M18 14v4a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18V7a1.5 1.5 0 0 1 1.5-1.5H10"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.1A10 10 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3.2 3.9M6.2 7.1A16 16 0 0 0 2.5 12S6 18 12 18a9.6 9.6 0 0 0 4.2-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
};

function fmtCm(n) { return Number(n).toFixed(1); }
function fmtKg(n) {
  const v = Number(n);
  return (Math.round(v * 100) / 100).toString();
}
function dateParts(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(s || ''));
  if (!m) return { date: String(s || ''), time: '' };
  return { date: `${m[1]}.${m[2]}.${m[3]}`, time: m[4] ? `${m[4]}:${m[5]}` : '' };
}
function nowLocalDatetime() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function normalizeDatetimeLocal(v) {
  const s = String(v || '');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return s.slice(0, 16);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T12:00`;
  return nowLocalDatetime();
}

/* 초성 검색 (서버 functions/_lib/species.js 와 같은 규칙) */
const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JAMO = new Set(CHOSEONG.split(''));
function toChoseong(str) {
  let out = '';
  for (const ch of String(str || '')) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) out += CHOSEONG[Math.floor((code - 0xac00) / 588)];
  }
  return out;
}
const compact = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
function matchesSpeciesQuery(item, rawQuery) {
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
        if (JAMO.has(qc)) { if (cho[i] !== qc) { ok = false; break; } }
        else if (name[i] !== qc) { ok = false; break; }
      }
      if (ok) return true;
    }
  }
  return false;
}

/* 금어기·금지체장 참고 판정 */
function mmddInRange(mmdd, start, end) {
  if (!mmdd || !start || !end) return false;
  if (start <= end) return mmdd >= start && mmdd <= end;
  return mmdd >= start || mmdd <= end;
}
function evaluateLegal(species, caughtAtValue, lengthValue) {
  const out = { warnings: [], infos: [] };
  if (!species) return out;
  const dateStr = String(caughtAtValue || '').slice(0, 10);
  const mmdd = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr.slice(5) : null;
  const len = lengthValue === '' || lengthValue == null ? null : Number(lengthValue);
  const name = species.name_ko;

  if (species.ban_start_mmdd && species.ban_end_mmdd && mmdd) {
    if (mmddInRange(mmdd, species.ban_start_mmdd, species.ban_end_mmdd)) {
      out.warnings.push({
        type: 'ban', title: '금어기',
        text: `${withJosa(name, '은/는')} 선택한 날짜 ${dateStr} 기준 금어기(${species.banned_period || `${species.ban_start_mmdd}~${species.ban_end_mmdd}`})에 해당합니다.`,
      });
    }
  } else if (species.banned_period) {
    out.infos.push({ type: 'ban-info', title: '금어기 참고', text: `${name} 금어기: ${species.banned_period}` });
  }

  if (species.min_size_cm != null) {
    const basis = species.min_size_note ? ` (${species.min_size_note})` : '';
    if (len != null && Number.isFinite(len) && len > 0 && len <= species.min_size_cm) {
      out.warnings.push({
        type: 'size', title: '금지체장 미만',
        text: `${withJosa(name, '은/는')} ${species.min_size_cm}cm 이하${basis} 포획이 금지됩니다. 입력한 체장은 ${fmtCm(len)}cm입니다.`,
      });
    }
  }
  return out;
}

/* ───────────── 시즌(제철·금어기) · 희귀도/난이도 매핑 ───────────── */

function currentKstMonth() {
  // 브라우저 로컬 시각 기준 (한국 사용자 = KST)
  return new Date().getMonth() + 1;
}
function currentKstMmdd() {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const SEASON_WORD_MONTHS = { 봄: [3, 4, 5], 여름: [6, 7, 8], 가을: [9, 10, 11], 겨울: [12, 1, 2] };
const SEASON_MOD_MONTHS = {
  초봄: [3], 늦봄: [5], 초여름: [6], 늦여름: [8],
  초가을: [9], 늦가을: [11], 초겨울: [12], 늦겨울: [2],
};
function addMonthRange(set, start, end) {
  let cur = start;
  for (let i = 0; i < 12; i++) {
    set.add(cur);
    if (cur === end) break;
    cur = (cur % 12) + 1;
  }
}
/** season_text(예: "가을~초겨울 (10~12월)", "봄·가을 (4~5월, 10~11월)") → 월 배열 */
function parseSeasonMonths(text) {
  const raw = String(text || '');
  if (!raw.trim()) return [];
  if (/사계절/.test(raw)) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const months = new Set();
  const paren = /\(([^)]*)\)/.exec(raw);
  if (paren && /\d/.test(paren[1])) {
    const re = /(\d{1,2})\s*~\s*(\d{1,2})\s*월|(\d{1,2})\s*월/g;
    let m;
    while ((m = re.exec(paren[1]))) {
      if (m[1]) addMonthRange(months, Number(m[1]), Number(m[2]));
      else months.add(Number(m[3]));
    }
    if (months.size) return [...months].sort((a, b) => a - b);
  }
  const words = raw.replace(/\([^)]*\)/g, '').replace(/성수기/g, '').trim();
  const tokenMonths = (tok) => {
    for (const key of Object.keys(SEASON_MOD_MONTHS)) if (tok.includes(key)) return SEASON_MOD_MONTHS[key];
    for (const key of Object.keys(SEASON_WORD_MONTHS)) if (tok.includes(key)) return SEASON_WORD_MONTHS[key];
    return [];
  };
  for (const seg of words.split(/[·,/]/)) {
    const parts = seg.split('~').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) continue;
    if (parts.length === 1) {
      tokenMonths(parts[0]).forEach((m) => months.add(m));
    } else {
      const a = tokenMonths(parts[0]);
      const b = tokenMonths(parts[parts.length - 1]);
      if (a.length && b.length) addMonthRange(months, a[0], b[b.length - 1]);
    }
  }
  return [...months].sort((x, y) => x - y);
}
function isInSeason(sp, month = currentKstMonth()) {
  return parseSeasonMonths(sp && sp.season_text).includes(month);
}
function isBannedNow(sp, mmdd = currentKstMmdd()) {
  if (!sp || !sp.ban_start_mmdd || !sp.ban_end_mmdd) return false;
  return mmddInRange(mmdd, sp.ban_start_mmdd, sp.ban_end_mmdd);
}
function tierDots(tier) {
  const t = Math.min(3, Math.max(1, Number(tier) || 1));
  return `${'●'.repeat(t)}${'○'.repeat(3 - t)}`;
}

/* ───────────────────────── 상태 ───────────────────────── */

const state = {
  authed: false,
  me: null,
  meSummary: { total_catches: 0, species_caught: 0 },
  rankSummary: null,
  species: [],
  summary: null,
  categories: { sea: [], fresh: [] },
  dex: { water: 'sea', status: 'all', category: '', q: '' },
  records: { water: '', disposition: '', spot: '' },
  rank: { type: 'collection', water: 'all', period: 'all', speciesId: '' },
  raids: { detail: null, board: null, list: null },
  raidDraft: null,
  catches: [],
  catchSpots: [],
  statsDirty: true,
  badges: null,
  badgeFilter: 'all',
  statsFocusBadges: false,
  form: null,
  lastWater: 'sea',
  closeModalFn: null,
};

/* ───────────────────────── API ───────────────────────── */

async function api(path, opts = {}) {
  const { noAuthRedirect, ...rest } = opts;
  const init = { credentials: 'same-origin', ...rest };
  if (rest.body && !(rest.body instanceof FormData) && typeof rest.body !== 'string') {
    init.body = JSON.stringify(rest.body);
    init.headers = { 'content-type': 'application/json', ...(rest.headers || {}) };
  }
  const res = await fetch(path, init);
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  if (!res.ok) {
    const err = new Error((data && data.error) || `요청을 처리하지 못했습니다. (${res.status})`);
    err.status = res.status;
    err.data = data;
    if (res.status === 401 && !noAuthRedirect && !path.startsWith('/api/auth/')) showLogin();
    throw err;
  }
  return data;
}

async function loadSpecies() {
  const res = await api('/api/species');
  state.species = res.items || [];
  state.summary = res.summary || null;
  state.categories = res.categories || { sea: [], fresh: [] };
}

/* ───────────────────────── 토스트 · 모달 ───────────────────────── */

function toast(msg, ms = 3200) {
  const root = $('#toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function closeModal() {
  const root = $('#modal-root');
  root.hidden = true;
  root.innerHTML = '';
  root.onclick = null;
  state.closeModalFn = null;
  if (!$('#drawer-backdrop') || $('#drawer-backdrop').hidden) document.body.classList.remove('no-scroll');
}

function openConfirm({ title, message, targetName = '', targetMeta = '', confirmLabel = '확인', cancelLabel = '취소', danger = false }) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    root.innerHTML = `
      <div class="modal-card confirm-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <h2 class="result-title">${esc(title)}</h2>
        ${(targetName || targetMeta) ? `<div class="confirm-target"><strong class="ct-name">${esc(targetName)}</strong>${targetMeta ? `<span class="ct-meta num">${esc(targetMeta)}</span>` : ''}</div>` : ''}
        <p class="confirm-msg">${esc(message)}</p>
        <div class="confirm-actions">
          <button type="button" class="btn btn-quiet" data-cf="cancel">${esc(cancelLabel)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-cf="ok">${esc(confirmLabel)}</button>
        </div>
      </div>`;
    root.hidden = false;
    document.body.classList.add('no-scroll');
    const finish = (val) => { state.closeModalFn = null; root.hidden = true; root.innerHTML = ''; root.onclick = null; document.body.classList.remove('no-scroll'); resolve(val); };
    state.closeModalFn = () => finish(false);
    root.querySelector('[data-cf="ok"]').addEventListener('click', () => finish(true));
    root.querySelector('[data-cf="cancel"]').addEventListener('click', () => finish(false));
    root.onclick = (e) => { if (e.target === root) finish(false); };
    root.querySelector('[data-cf="ok"]').focus();
  });
}

/* 잘못 등록한 기록 삭제 확인 — 어종명 · 체장 · 날짜를 함께 보여 주는 통일된 커스텀 확인 모달 */
function openDeleteConfirm(c) {
  const d = dateParts(c && c.caught_at);
  const meta = [
    c && c.length_cm != null ? `${fmtCm(c.length_cm)}cm` : '',
    d.date ? `${d.date}${d.time ? ` ${d.time}` : ''}` : '',
    c && c.spot_name ? c.spot_name : '',
  ].filter(Boolean).join(' · ');
  return openConfirm({
    title: '기록을 삭제할까요?',
    targetName: (c && (c.species_name || '')) || '',
    targetMeta: meta,
    message: '삭제하면 되돌릴 수 없습니다. 도감 수집률 · PB · 통계 · 랭킹이 즉시 다시 계산됩니다.',
    confirmLabel: '삭제', cancelLabel: '취소', danger: true,
  });
}

/* ───────────────────────── 업적 뱃지 ───────────────────────── */

async function fetchBadges() {
  const res = await api('/api/badges');
  state.badges = res;
  return res;
}

function badgeProgressPct(b) {
  if (!b || !b.target) return 0;
  return Math.max(0, Math.min(100, Math.round((b.progress / b.target) * 100)));
}

function fmtEarnedDate(s) {
  const d = dateParts(s);
  return d.date || '';
}

function openBadgeModal(badge) {
  if (!badge) return;
  const root = $('#modal-root');
  if (!root) return;
  const pct = badgeProgressPct(badge);
  const d = fmtEarnedDate(badge.earned_at);
  const statusHtml = badge.earned
    ? `<p class="bm-status is-earned">획득 완료${d ? ` · <span class="num">${esc(d)}</span>` : ''}</p>`
    : `<p class="bm-status">미획득 · 목표까지 <b class="num">${Math.max(0, badge.target - badge.progress)}</b> 남음</p>`;
  root.innerHTML = `
    <div class="modal-card badge-modal ${badge.earned ? 'is-earned' : 'is-locked'}" role="dialog" aria-modal="true" aria-label="${esc(badge.title)} 뱃지 상세">
      <button type="button" class="icon-btn bm-close" id="badge-modal-close" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      <div class="bm-emblem">${renderBadgeEmblem(badge.key, { earned: !!badge.earned, tier: badge.tier, group: badge.group, size: 128 })}</div>
      <p class="bm-meta">${esc(`${TIER_LABEL[badge.tier] || badge.tier}${badge.group_label ? ` · ${badge.group_label}` : ''}`)}</p>
      <h2 class="bm-title">${esc(badge.title)}</h2>
      <p class="bm-desc">${esc(badge.description)}</p>
      <div class="bm-progress">
        <div class="bm-progress-row"><span>진행률</span><span class="num"><b>${badge.progress}</b> / ${badge.target}</span></div>
        <div class="progress bm-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span class="progress-fill" style="width:${pct}%"></span></div>
      </div>
      ${statusHtml}
      <button type="button" class="btn btn-primary btn-block" id="badge-modal-ok">닫기</button>
    </div>`;
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = closeModal;
  root.onclick = (e) => { if (e.target === root) closeModal(); };
  $('#badge-modal-close', root).addEventListener('click', closeModal);
  $('#badge-modal-ok', root).addEventListener('click', closeModal);
  $('#badge-modal-ok', root).focus();
}

function openResultModal(res, species, photoUrl) {
  const r = res.result || {};
  const item = res.item || {};
  const len = item.length_cm == null ? null : Number(item.length_cm);
  let kicker = '등록 완료';
  let kickerCls = '';
  let title = species.name_ko;
  let detail = '도감에 기록했습니다.';

  if (r.first_catch) {
    kicker = '첫 포획';
    kickerCls = 'is-first';
    title = len != null ? `${species.name_ko} ${fmtCm(len)}cm` : species.name_ko;
    detail = '도감에 새로 등록했습니다.' + (len != null ? ` 첫 기록 PB는 <b>${fmtCm(len)}cm</b>입니다.` : ' 체장을 기록하면 PB가 됩니다.');
  } else if (r.new_pb) {
    kicker = '신기록';
    kickerCls = 'is-record';
    title = r.pb_delta != null ? `+${fmtCm(r.pb_delta)}cm` : `${fmtCm(len)}cm`;
    detail = `이전 PB ${fmtCm(r.previous_pb_cm)}cm → <b>${fmtCm(len)}cm</b> · ${esc(species.name_ko)}`;
  } else if (len != null && r.pb_cm != null) {
    detail = `PB ${fmtCm(r.pb_cm)}cm 유지 · 이번 기록 ${fmtCm(len)}cm`;
  } else if (len != null) {
    detail = `체장 ${fmtCm(len)}cm로 기록했습니다.`;
  }

  const newBadges = Array.isArray(res.newly_earned_badges) ? res.newly_earned_badges : [];
  const badgeShowcase = newBadges.length
    ? `<div class="new-badges" id="new-badges" aria-label="새 뱃지 획득">
        <p class="nb-title">새 뱃지 획득 <span class="nb-count num">${newBadges.length}</span></p>
        <div class="nb-list">
          ${newBadges.map((b) => `<button type="button" class="nb-item tier-${esc(b.tier)}" data-new-badge="${esc(b.key)}">
            <span class="nb-emblem">${renderBadgeEmblem(b.key, { earned: true, tier: b.tier, group: b.group, size: 58 })}</span>
            <span class="nb-name">${esc(b.title)}</span>
            <span class="nb-tier">${esc(TIER_LABEL[b.tier] || b.tier)}</span>
          </button>`).join('')}
        </div>
      </div>`
    : '';

  const raidLinkNote = res.raid && res.raid.id
    ? `<p class="result-raid-note">레이드 <b>${esc(res.raid.title || '')}</b>에 자동으로 반영되었습니다. <button type="button" class="link-btn" data-result="raid">레이드 보기</button></p>`
    : '';

  const root = $('#modal-root');
  const art = photoUrl
    ? `<img src="${esc(photoUrl)}" alt="">`
    : renderSilhouette(species.silhouette_key, species.slug);
  root.innerHTML = `
    <div class="modal-card result-modal accent-${species.water_type}" role="dialog" aria-modal="true" aria-label="등록 결과">
      <button type="button" class="icon-btn modal-x" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      <span class="result-kicker ${kickerCls}">${esc(kicker)}</span>
      <div class="result-art">${art}</div>
      <h2 class="result-title">${esc(title)}</h2>
      <p class="result-detail">${detail}</p>
      ${raidLinkNote}
      ${badgeShowcase}
      <div class="result-actions">
        <button type="button" class="btn btn-primary btn-block" data-result="records">기록 보기</button>
        <button type="button" class="btn btn-outline btn-block" data-result="share" id="result-share-btn">인증 카드 저장</button>
        <button type="button" class="btn btn-outline btn-block" data-result="dex">도감에서 보기</button>
        <button type="button" class="btn btn-quiet btn-block" data-result="again">계속 등록</button>
      </div>
      <div class="result-quick">
        <button type="button" class="link-btn" data-result="edit">기록 수정</button>
        <span class="rq-sep" aria-hidden="true">·</span>
        <button type="button" class="link-btn is-danger" data-result="delete">방금 기록 삭제</button>
      </div>
    </div>`;
  // 닫기(× 버튼 · 배경 탭 · Escape) → 도감 탭(#/dex)으로 이동한다. (`계속 등록`만 #/add 유지)
  const goToDex = () => {
    state.dex.water = species.water_type;
    state.dex.status = 'all';
    state.dex.category = '';
    state.dex.q = '';
    closeModal();
    if (location.hash === '#/dex') route();
    else location.hash = '#/dex';
  };
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = goToDex;
  root.onclick = (e) => { if (e.target === root) goToDex(); };
  const resultClose = root.querySelector('.modal-x');
  if (resultClose) resultClose.addEventListener('click', goToDex);
  root.querySelectorAll('[data-new-badge]').forEach((el) => {
    el.addEventListener('click', () => {
      const b = newBadges.find((x) => x.key === el.dataset.newBadge);
      if (b) openBadgeModal(b);
    });
  });
  root.querySelectorAll('[data-result]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.result;
      if (action === 'share') {
        const shareBtn = btn;
        const original = shareBtn.textContent;
        shareBtn.disabled = true;
        shareBtn.textContent = '인증 카드 만드는 중…';
        try {
          await downloadShareCard(buildShareModel({
            item,
            species,
            firstCatch: !!r.first_catch,
            isPb: !!r.new_pb || !!(item && item.is_pb),
          }));
          toast('인증 카드를 PNG로 저장했습니다.');
        } catch (err) {
          toast(err.message || '인증 카드를 저장하지 못했습니다.');
        } finally {
          shareBtn.disabled = false;
          shareBtn.textContent = original;
        }
        return;
      }
      if (action === 'delete') {
        const ok = await openDeleteConfirm(item);
        if (!ok) { openResultModal(res, species, photoUrl); return; }
        try {
          await api(`/api/catches/${item.id}`, { method: 'DELETE' });
          state.statsDirty = true;
          state.badges = null;
          state.catchSpots = [];
          await loadSpecies();
          refreshRankSummary();
          closeModal();
          toast('방금 등록한 기록을 삭제했습니다.');
        } catch (err) {
          toast(err.message || '삭제하지 못했습니다.');
          openResultModal(res, species, photoUrl);
        }
        return;
      }
      if (action === 'edit') {
        closeModal();
        location.hash = `#/add?edit=${item.id}`;
        return;
      }
      if (action === 'raid') {
        closeModal();
        location.hash = `#/raids/${res.raid.id}`;
        return;
      }
      if (action === 'records') {
        closeModal();
        location.hash = '#/records';
        return;
      }
      if (action === 'dex') { goToDex(); return; }
      // 'again' → 모달만 닫고 초기화된 등록 폼(#/add)에 머문다
      closeModal();
    });
  });
  root.querySelector('[data-result="records"]').focus();
}

/* ───────────────────────── 로그인 / 회원가입 / 부팅 ───────────────────────── */

function setFieldError(inputId, errorId, msg) {
  const errEl = document.getElementById(errorId);
  const inputEl = document.getElementById(inputId);
  if (errEl) { errEl.textContent = msg || ''; errEl.hidden = !msg; }
  if (inputEl) inputEl.classList.toggle('is-invalid', !!msg);
}

function clearAuthErrors() {
  ['login-username-error', 'login-password-error', 'reg-username-error', 'reg-display-name-error', 'reg-password-error'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.hidden = true; el.textContent = ''; }
  });
  ['login-username', 'login-password', 'reg-username', 'reg-display-name', 'reg-password'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('is-invalid');
  });
  ['login-error', 'register-error'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.hidden = true; el.textContent = ''; }
  });
}

function setAuthTab(tab) {
  const isLogin = tab !== 'register';
  $('#auth-tab-login').classList.toggle('is-active', isLogin);
  $('#auth-tab-register').classList.toggle('is-active', !isLogin);
  $('#auth-tab-login').setAttribute('aria-selected', isLogin ? 'true' : 'false');
  $('#auth-tab-register').setAttribute('aria-selected', !isLogin ? 'true' : 'false');
  $('#login-form').hidden = !isLogin;
  $('#register-form').hidden = isLogin;
  clearAuthErrors();
}

function pendingRaidInviteCode() {
  const m = /^#\/raids\/join\/([A-Za-z0-9]{6})/.exec(location.hash || '');
  return m ? m[1].toUpperCase() : '';
}

function updateLoginInviteHint() {
  const el = document.getElementById('login-invite-hint');
  if (!el) return;
  const code = pendingRaidInviteCode();
  el.hidden = !code;
  el.textContent = code ? `레이드 초대 링크로 들어왔습니다 (초대 코드 ${code}) · 로그인하거나 가입하면 참가 확인 화면으로 이동합니다.` : '';
}

function showLogin() {
  state.authed = false;
  state.me = null;
  closeDrawer();
  closeModal();
  fillLoginCollage();
  $('#app-shell').hidden = true;
  $('#login-view').hidden = false;
  document.body.classList.remove('no-scroll');
  setAuthTab('login');
  updateLoginInviteHint();
}

function updateProfileHeader() {
  const me = state.me;
  const name = (me && me.display_name) || '내 계정';
  const av = $('#profile-avatar');
  const nm = $('#profile-name');
  if (av) av.textContent = String(name).trim().charAt(0) || '?';
  if (nm) nm.textContent = name;
  const btn = $('#profile-btn');
  if (btn && me) btn.setAttribute('aria-label', `${me.display_name} 프로필 설정`);
}

async function refreshMe() {
  const res = await api('/api/auth/me', { noAuthRedirect: true });
  if (res && res.authenticated && res.user) {
    state.me = res.user;
    state.meSummary = res.summary || state.meSummary;
    updateProfileHeader();
  }
  return res;
}

async function refreshRankSummary() {
  try {
    const res = await api('/api/rankings?type=collection', { noAuthRedirect: true });
    state.rankSummary = res.me || null;
  } catch { /* ignore */ }
  updateDexRankLink();
}

function updateDexRankLink() {
  const el = $('#dex-rank-link');
  if (!el) return;
  const me = state.rankSummary;
  let full = '수집왕 랭킹 →';
  let short = '랭킹 →';
  if (me) {
    if (!me.show_in_ranking) { full = '수집왕 랭킹 비공개 · 설정 →'; short = '랭킹 설정 →'; }
    else if (me.rank != null) { full = `수집왕 ${me.rank}위 · ${formatRankValue(me.value, '종')} →`; short = `수집왕 ${me.rank}위 →`; }
    else { full = '수집왕 랭킹 도전 →'; short = '랭킹 도전 →'; }
  }
  el.innerHTML = `<span class="rl-full">${esc(full)}</span><span class="rl-short">${esc(short)}</span>`;
}

async function enterApp() {
  state.authed = true;
  $('#login-view').hidden = true;
  $('#app-shell').hidden = false;
  await refreshMe();
  updateProfileHeader();
  await loadSpecies();
  refreshRankSummary();
  if (!location.hash || location.hash === '#' || location.hash === '#/') {
    history.replaceState(null, '', '#/dex');
  }
  route();
}

async function onLoginSubmit(e) {
  e.preventDefault();
  clearAuthErrors();
  const uEl = $('#login-username');
  const pEl = $('#login-password');
  const username = uEl.value.trim().toLowerCase();
  const pw = pEl.value;
  let ok = true;
  if (!username) { setFieldError('login-username', 'login-username-error', '아이디를 입력해 주세요.'); ok = false; }
  if (!pw) { setFieldError('login-password', 'login-password-error', '비밀번호를 입력해 주세요.'); ok = false; }
  if (!ok) { (username ? pEl : uEl).focus(); return; }
  const btn = $('#login-submit');
  btn.disabled = true;
  btn.textContent = '로그인 중…';
  try {
    await api('/api/auth/login', { method: 'POST', body: { username, password: pw }, noAuthRedirect: true });
    pEl.value = '';
    await enterApp();
  } catch (err) {
    const field = err.data && err.data.field;
    if (field === 'username') setFieldError('login-username', 'login-username-error', err.message);
    else if (field === 'password') setFieldError('login-password', 'login-password-error', err.message);
    else {
      const el = $('#login-error');
      el.textContent = err.message || '로그인하지 못했습니다.';
      el.hidden = false;
    }
    pEl.select();
  } finally {
    btn.disabled = false;
    btn.textContent = '로그인';
  }
}

async function onRegisterSubmit(e) {
  e.preventDefault();
  clearAuthErrors();
  const uEl = $('#reg-username');
  const nEl = $('#reg-display-name');
  const pEl = $('#reg-password');
  const username = uEl.value.trim().toLowerCase();
  const displayName = nEl.value.trim();
  const password = pEl.value;
  let ok = true;
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    setFieldError('reg-username', 'reg-username-error', '아이디는 영문 소문자·숫자·밑줄(_) 3~20자로 입력해 주세요.');
    ok = false;
  }
  if (displayName.length > 20) {
    setFieldError('reg-display-name', 'reg-display-name-error', '닉네임은 20자 이내로 입력해 주세요.');
    ok = false;
  }
  if (password.length < 6) {
    setFieldError('reg-password', 'reg-password-error', '비밀번호는 6자 이상 입력해 주세요.');
    ok = false;
  }
  if (!ok) return;
  const btn = $('#register-submit');
  btn.disabled = true;
  btn.textContent = '가입 중…';
  try {
    const payload = { username, password };
    if (displayName) payload.display_name = displayName;
    await api('/api/auth/register', { method: 'POST', body: payload, noAuthRedirect: true });
    uEl.value = '';
    nEl.value = '';
    pEl.value = '';
    toast('회원가입이 완료됐습니다. 환영합니다!');
    await enterApp();
  } catch (err) {
    const field = err.data && err.data.field;
    if (field === 'username') setFieldError('reg-username', 'reg-username-error', err.message);
    else if (field === 'display_name') setFieldError('reg-display-name', 'reg-display-name-error', err.message);
    else if (field === 'password') setFieldError('reg-password', 'reg-password-error', err.message);
    else {
      const el = $('#register-error');
      el.textContent = err.message || '회원가입을 처리하지 못했습니다.';
      el.hidden = false;
    }
  } finally {
    btn.disabled = false;
    btn.textContent = '회원가입';
  }
}

async function onLogout() {
  try { await api('/api/auth/logout', { method: 'POST', noAuthRedirect: true }); } catch { /* ignore */ }
  state.species = [];
  state.catches = [];
  state.rankSummary = null;
  state.statsDirty = true;
  state.me = null;
  state.raids = { detail: null, board: null, list: null };
  state.raidDraft = null;
  state.badges = null;
  state.badgeFilter = 'all';
  history.replaceState(null, '', location.pathname);
  showLogin();
  toast('로그아웃했습니다.');
}

/* ───────────────────────── 라우팅 ───────────────────────── */

function setActiveTab(tab) {
  $$('.top-tab, .bottom-tab').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.tab === tab);
    if (el.dataset.tab === tab) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
}

function parseRoute() {
  const raw = (location.hash || '#/dex').replace(/^#/, '');
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  let tab = 'dex';
  let raidRoute = null;
  if (path.startsWith('/add')) tab = 'add';
  else if (path.startsWith('/records')) tab = 'records';
  else if (path.startsWith('/rankings')) tab = 'rankings';
  else if (path.startsWith('/stats')) tab = 'stats';
  else if (path === '/raids' || path.startsWith('/raids/')) {
    tab = 'raids';
    const segs = path.split('/').filter(Boolean);
    if (segs.length <= 1) raidRoute = { kind: 'list' };
    else if (segs[1] === 'join') raidRoute = { kind: 'join', code: sanitizeRaidCode(decodeURIComponent(segs[2] || '')) };
    else raidRoute = { kind: 'detail', id: Number(segs[1]) };
  }
  return { tab, params, path, raidRoute };
}

function route() {
  if (!state.authed) return;
  const { tab, params, raidRoute } = parseRoute();
  setActiveTab(tab);
  const views = { dex: '#view-dex', add: '#view-add', records: '#view-records', raids: '#view-raids', rankings: '#view-rankings', stats: '#view-stats' };
  Object.entries(views).forEach(([k, sel]) => { $(sel).hidden = k !== tab; });
  closeDrawer();
  window.scrollTo(0, 0);
  if (tab === 'dex') mountDex();
  else if (tab === 'add') mountAdd(params);
  else if (tab === 'records') mountRecords();
  else if (tab === 'stats') mountStats();
  else if (tab === 'rankings') mountRankings();
  else if (tab === 'raids') {
    if (!raidRoute || raidRoute.kind === 'list') mountRaids();
    else if (raidRoute.kind === 'detail') mountRaidDetail(raidRoute.id);
    else if (raidRoute.kind === 'join') mountRaidJoin(raidRoute.code);
  }
}

/* ───────────────────────── 도감 탭 ───────────────────────── */

function speciesArtHtml(sp, { thumb = false } = {}) {
  if (sp.caught && sp.photo_url) {
    return `<img src="${esc(sp.photo_url)}" alt="${esc(sp.name_ko)} 대표 사진" loading="lazy">`;
  }
  return renderSilhouette(sp.silhouette_key, sp.slug);
}

/* 도감 어종 카드 — crossWater 를 주면 반대 수역 카드로 보고 수역 배지(민물/바다)를 붙인다 */
function speciesCardHtml(sp, { crossWater = false } = {}) {
  const cls = `species-card ${sp.water_type} ${sp.caught ? 'is-caught' : 'is-uncaught'}`;
  const meta = sp.caught
    ? `${sp.pb_cm != null ? `PB ${fmtCm(sp.pb_cm)}cm · ` : ''}${sp.catch_count}마리`
    : '';
  const cat = [sp.category, sp.is_custom ? '직접 추가' : ''].filter(Boolean).join(' · ');
  const bannedNow = isBannedNow(sp);
  const marks = [];
  if (crossWater) marks.push(`<span class="sp-water-badge ${sp.water_type}">${WATER_LABEL[sp.water_type] || ''}</span>`);
  if (bannedNow) marks.push('<span class="sp-tag is-banned">금어기</span>');
  if (isMigratory(sp)) marks.push(`<span class="sp-tag is-migratory">${MIGRATORY_TAG}</span>`);
  return `
      <button type="button" class="${cls}" data-slug="${esc(sp.slug)}" aria-label="${esc(sp.name_ko)} 상세 보기" data-banned="${bannedNow ? '1' : '0'}"${crossWater ? ` data-cross-water="${sp.water_type}"` : ''}>
        <div class="species-art">${speciesArtHtml(sp)}</div>
        <div class="species-info">
          <div class="species-title-row">
            <span class="species-name">${esc(sp.name_ko)}</span>
            <span class="species-marks">${marks.join('')}</span>
          </div>
          <span class="species-cat">${esc(cat)}</span>
          ${meta ? `<span class="species-meta num">${esc(meta)}</span>` : ''}
        </div>
      </button>`;
}

/* 로그인 화면 커버 콜라주 — 멀티컬러 어종 일러스트 */
const LOGIN_COLLAGE = [
  { key: 'bream', slug: 'cham-dom', water: 'sea' },
  { key: 'mackerel', slug: 'godeung-eo', water: 'sea' },
  { key: 'rockfish', slug: 'u-reok', water: 'sea' },
  { key: 'flounder-left', slug: 'gwang-eo', water: 'sea' },
  { key: 'mackerel', slug: 'bang-eo', water: 'sea' },
  { key: 'octopus', slug: 'jukkumi', water: 'sea' },
  { key: 'cuttlefish', slug: 'gab-ojingeo', water: 'sea' },
  { key: 'crab', slug: 'daege', water: 'sea' },
  { key: 'trout', slug: 'mujigae-song-eo', water: 'fresh' },
];
function fillLoginCollage() {
  const el = $('#login-collage');
  if (!el || el.dataset.ready) return;
  el.dataset.ready = '1';
  el.innerHTML = LOGIN_COLLAGE.map((c) => `<div class="cover-tile ${c.water}">${renderSilhouette(c.key, c.slug)}</div>`).join('');
}

function heroPatternSvg(kind) {
  if (kind === 'fresh') {
    return `<svg class="hero-pattern" viewBox="0 0 1440 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g fill="none" stroke="#FFFFFF" stroke-opacity=".085" stroke-width="1.3">
        <path d="M-40 90 C 180 40, 340 140, 560 92 C 760 48, 920 150, 1180 86 C 1320 52, 1400 80, 1480 60"/>
        <path d="M-40 140 C 180 90, 340 190, 560 142 C 760 98, 920 200, 1180 136 C 1320 102, 1400 130, 1480 110"/>
        <path d="M-40 196 C 180 146, 340 246, 560 198 C 760 154, 920 256, 1180 192 C 1320 158, 1400 186, 1480 166"/>
        <path d="M-40 258 C 180 208, 340 308, 560 260 C 760 216, 920 318, 1180 254 C 1320 220, 1400 248, 1480 228"/>
        <path d="M-40 320 C 180 270, 340 360, 560 322 C 760 278, 920 370, 1180 316 C 1320 286, 1400 310, 1480 292"/>
      </g>
      <g fill="none" stroke="#E3B45C" stroke-opacity=".2" stroke-width="1.2">
        <path d="M1120 30 C 1260 110, 1370 190, 1330 330"/>
        <path d="M1160 0 C 1310 90, 1420 180, 1380 340"/>
        <path d="M1200 -30 C 1360 70, 1470 170, 1430 350"/>
      </g>
    </svg>`;
  }
  return `<svg class="hero-pattern" viewBox="0 0 1440 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <g fill="none" stroke="#FFFFFF" stroke-opacity=".085" stroke-width="1.3">
      <path d="M-40 70 C 160 110, 300 30, 520 74 C 740 118, 900 44, 1140 84 C 1300 110, 1400 70, 1480 96"/>
      <path d="M-40 122 C 160 162, 300 82, 520 126 C 740 170, 900 96, 1140 136 C 1300 162, 1400 122, 1480 148"/>
      <path d="M-40 176 C 160 216, 300 136, 520 180 C 740 224, 900 150, 1140 190 C 1300 216, 1400 176, 1480 202"/>
      <path d="M-40 232 C 160 272, 300 192, 520 236 C 740 280, 900 206, 1140 246 C 1300 272, 1400 232, 1480 258"/>
      <path d="M-40 290 C 160 330, 300 250, 520 294 C 740 338, 900 264, 1140 304 C 1300 330, 1400 290, 1480 316"/>
    </g>
    <g fill="none" stroke="#E3B45C" stroke-opacity=".2" stroke-width="1.2">
      <circle cx="1200" cy="150" r="90"/><circle cx="1200" cy="150" r="138"/><circle cx="1200" cy="150" r="186"/>
    </g>
  </svg>`;
}

const HERO_COPY = {
  sea: {
    title: '바다 어종 도감',
    sub: '남해·제주·동해에서 만나는 90종의 바다 물고기를 한 권의 필드 가이드에 담았습니다.',
  },
  fresh: {
    title: '민물 어종 도감',
    sub: '강과 계곡, 저수지에서 만나는 45종의 민물 물고기를 한 권의 필드 가이드에 담았습니다.',
  },
};

function mountDex() {
  const view = $('#view-dex');
  view.innerHTML = `
    <div class="dex-head">
      <div class="dex-head-inner">
        <div class="water-switch" role="tablist" aria-label="바다/민물 전환">
          <button type="button" class="water-btn" data-water="sea" role="tab">바다 <span class="w-count num" id="wc-sea"></span></button>
          <button type="button" class="water-btn" data-water="fresh" role="tab">민물 <span class="w-count num" id="wc-fresh"></span></button>
        </div>
        <div class="dex-head-right">
          <div class="dex-stat" aria-label="수집 현황">
            <div class="dex-stat-row">
              <span class="dex-count num" id="dex-summary-num"></span>
              <span class="dex-pct num" id="dex-summary-pct"></span>
            </div>
            <div class="progress dex-progress" id="dex-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="progress-fill" id="dex-progress-fill"></span></div>
          </div>
          <a class="dex-rank-link" id="dex-rank-link" href="#/rankings">랭킹 →</a>
        </div>
      </div>
    </div>

    <div class="wrap dex-wrap">
      <div class="dex-controls">
        <div class="controls-row">
          <div class="search-box">
            <span class="search-icon" aria-hidden="true">${ICONS.search}</span>
            <input id="dex-search" class="input search-input" type="search" placeholder="어종명 검색 (예: 광어, ㄱㅇ)" autocomplete="off" enterkeyhint="search" aria-label="어종명 검색">
            <button id="dex-search-clear" class="search-clear" type="button" aria-label="검색어 지우기" hidden>${ICONS.x}</button>
          </div>
          <div class="status-filter" id="dex-status" role="group" aria-label="등록 상태 필터">
            <button type="button" class="chip" data-status="all">전체</button>
            <button type="button" class="chip" data-status="caught">잡은 어종</button>
            <button type="button" class="chip" data-status="uncaught">미등록</button>
          </div>
          <button type="button" class="dex-add-btn" id="dex-add-custom" data-new-species aria-label="도감에 없는 새 어종 추가">+ 어종 추가</button>
        </div>
        <div class="category-row" id="dex-categories" role="group" aria-label="카테고리 필터"></div>
        <div class="dex-meta-row">
          <p class="dex-season" id="dex-season-line"></p>
          <p class="result-count" id="dex-count"></p>
        </div>
      </div>

      <div id="dex-cross-hint" class="cross-water-hint" hidden></div>
      <div id="dex-grid" class="species-grid"></div>
      <div id="dex-empty" class="empty-state" hidden></div>
    </div>
  `;

  $$('.water-btn', view).forEach((btn) => btn.addEventListener('click', () => {
    const w = btn.dataset.water;
    if (state.dex.water === w) return;
    state.dex.water = w;
    state.dex.category = '';
    updateDexView();
  }));

  const search = $('#dex-search', view);
  search.value = state.dex.q || '';
  search.addEventListener('input', () => {
    state.dex.q = search.value;
    updateDexView();
  });
  $('#dex-search-clear', view).addEventListener('click', () => {
    state.dex.q = '';
    search.value = '';
    updateDexView();
    search.focus();
  });

  $('#dex-status', view).addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.dex.status = btn.dataset.status;
    updateDexView();
  });

  $('#dex-categories', view).addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    if (btn.dataset.status) {
      if (btn.dataset.reset) {
        state.dex.status = 'all';
        state.dex.category = '';
      } else {
        state.dex.status = btn.dataset.status;
      }
      updateDexView();
      return;
    }
    const cat = btn.dataset.category || '';
    state.dex.category = state.dex.category === cat ? '' : cat;
    updateDexView();
  });

  $('#dex-cross-hint', view).addEventListener('click', (e) => {
    const btn = e.target.closest('#dex-cross-btn');
    if (!btn) return;
    const w = btn.dataset.crossWater;
    if (w !== 'sea' && w !== 'fresh') return;
    state.dex.water = w;
    state.dex.status = 'all';
    state.dex.category = '';
    updateDexView();
  });

  $('#dex-grid', view).addEventListener('click', (e) => {
    const card = e.target.closest('.species-card');
    if (card) openDrawer(card.dataset.slug);
  });

  // 도감 어디서든(상단 액션 링크·빈 검색 결과) 새 어종 직접 추가
  view.addEventListener('click', (e) => {
    if (!e.target.closest('[data-new-species]')) return;
    openNewSpeciesModal({
      defaultWater: state.dex.water,
      onCreated: (item) => {
        state.dex.water = item.water_type;
        state.dex.status = 'all';
        state.dex.category = '';
        state.dex.q = '';
        const searchEl = $('#dex-search');
        if (searchEl) searchEl.value = '';
        updateDexView();
        window.scrollTo(0, 0);
      },
    });
  });

  updateDexView();
}

function updateDexView() {
  const view = $('#view-dex');
  if (!view || view.hidden) return;
  const water = state.dex.water;
  view.classList.toggle('accent-sea', water === 'sea');
  view.classList.toggle('accent-fresh', water === 'fresh');

  const sum = state.summary || { sea: { total: 90, caught: 0 }, fresh: { total: 45, caught: 0 } };
  const cur = sum[water] || { total: 0, caught: 0 };

  $$('.water-btn', view).forEach((b) => {
    const active = b.dataset.water === water;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  $('#wc-sea', view).textContent = `${sum.sea.total}`;
  $('#wc-fresh', view).textContent = `${sum.fresh.total}`;

  const pct = cur.total ? Math.round((cur.caught / cur.total) * 100) : 0;
  $('#dex-summary-num', view).textContent = `${cur.caught} / ${cur.total}`;
  $('#dex-summary-pct', view).textContent = `${pct}%`;
  const prog = $('#dex-progress', view);
  prog.setAttribute('aria-valuenow', String(pct));
  $('#dex-progress-fill', view).style.width = `${pct}%`;

  // 법령 요약(현재 탭 수역 기준) — '제철' 표시는 2026-12-29 전면 제거, 금어기 카운트만 유지
  const waterAll = state.species.filter((s) => s.water_type === water);
  const bannedCount = waterAll.filter((s) => isBannedNow(s)).length;
  const seasonEl = $('#dex-season-line', view);
  if (seasonEl) {
    seasonEl.innerHTML = `금어기 <b class="is-ban">${bannedCount}종</b>`;
  }

  // 칩 줄: 모바일은 상태 칩(전체/잡은 어종/미등록)과 카테고리 칩을 한 줄로 통합, 데스크톱은 상태 세그먼트를 상단에 둔다
  const cats = (state.categories && state.categories[water]) || [];
  const catWrap = $('#dex-categories', view);
  const statusIdle = state.dex.status === 'all' && !state.dex.category;
  catWrap.innerHTML = [
    `<button type="button" class="chip chip-sm only-narrow ${statusIdle ? 'is-active' : ''}" data-status="all" data-reset="1">전체</button>`,
    `<button type="button" class="chip chip-sm only-narrow ${state.dex.status === 'caught' ? 'is-active' : ''}" data-status="caught">잡은 어종</button>`,
    `<button type="button" class="chip chip-sm only-narrow ${state.dex.status === 'uncaught' ? 'is-active' : ''}" data-status="uncaught">미등록</button>`,
  ]
    .concat(cats.map((c) => `<button type="button" class="chip chip-sm ${state.dex.category === c ? 'is-active' : ''}" data-category="${esc(c)}">${esc(c)}</button>`))
    .join('');

  // status chips (desktop segment)
  $$('#dex-status .chip', view).forEach((c) => c.classList.toggle('is-active', c.dataset.status === state.dex.status));

  // clear button visibility
  const clear = $('#dex-search-clear', view);
  if (clear) clear.hidden = !state.dex.q;
  updateDexRankLink();

  // filter
  let items = waterAll;
  if (state.dex.category) items = items.filter((s) => s.category === state.dex.category);
  if (state.dex.status === 'caught') items = items.filter((s) => s.caught);
  else if (state.dex.status === 'uncaught') items = items.filter((s) => !s.caught);
  if (state.dex.q.trim()) items = items.filter((s) => matchesSpeciesQuery(s, state.dex.q));

  const caughtInView = items.filter((s) => s.caught).length;

  // 반대 수역(바다↔민물) 교차 검색 — 현재 탭 0건이면 '없습니다' 대신 반대 탭 카드를 그대로 보여 주고,
  // 양쪽 모두 결과가 있으면 자연스러운 안내 링크만 띄운다.
  const query = state.dex.q.trim();
  const otherWater = water === 'sea' ? 'fresh' : 'sea';
  const otherLabel = WATER_LABEL[otherWater];
  const crossList = query ? state.species.filter((s) => s.water_type === otherWater && matchesSpeciesQuery(s, query)) : [];
  const crossEl = $('#dex-cross-hint', view);
  const showCrossCards = !!query && items.length === 0 && crossList.length > 0;
  const showCrossLink = !!query && items.length > 0 && crossList.length > 0;
  if (crossEl) {
    crossEl.hidden = !(showCrossCards || showCrossLink);
    crossEl.classList.toggle('is-section', showCrossCards);
    if (showCrossCards) {
      crossEl.dataset.crossWater = otherWater;
      crossEl.innerHTML = `<div class="cw-head">
        <span class="cw-title"><b>${otherLabel} 도감</b>에 ${crossList.length}종이 있습니다</span>
        <button type="button" class="cw-go-btn" id="dex-cross-btn" data-cross-water="${otherWater}">${otherLabel} 탭으로 전환 →</button>
      </div>`;
    } else if (showCrossLink) {
      crossEl.dataset.crossWater = otherWater;
      const cwText = crossList.length === 1
        ? `<b>${otherLabel} 도감</b>에 "${esc(crossList[0].name_ko)}" 1종`
        : `<b>${otherLabel} 도감</b>에서도 ${crossList.length}종 발견`;
      crossEl.innerHTML = `<button type="button" class="cross-water-btn" id="dex-cross-btn" data-cross-water="${otherWater}">
        <span class="cw-text">${cwText}</span>
        <span class="cw-go">보기 →</span>
      </button>`;
    } else {
      delete crossEl.dataset.crossWater;
      crossEl.innerHTML = '';
    }
  }

  const grid = $('#dex-grid', view);
  const empty = $('#dex-empty', view);
  const renderList = showCrossCards ? crossList : items;
  if (showCrossCards) {
    const crossCaught = crossList.filter((s) => s.caught).length;
    $('#dex-count', view).textContent = `${otherLabel} 도감 ${crossList.length}종 표시 중 · 잡은 어종 ${crossCaught}종`;
  } else {
    $('#dex-count', view).textContent = `${items.length}종 표시 중 · 잡은 어종 ${caughtInView}종`;
  }
  if (!renderList.length) {
    grid.innerHTML = '';
    empty.hidden = false;
    const q = state.dex.q.trim();
    empty.innerHTML = (q
      ? `<strong>‘${esc(q)}’에 맞는 어종이 없습니다</strong>다른 이름이나 초성으로 검색해 보세요. (예: 광어 → ㄱㅇ)`
      : `<strong>조건에 맞는 어종이 없습니다</strong>필터를 바꿔 보세요.`)
      + `<div class="empty-action"><button type="button" class="btn-custom-add" data-new-species>+ ‘${esc(q || '이 어종')}’을 도감에 직접 추가</button></div>`;
    return;
  }
  empty.hidden = true;
  grid.innerHTML = renderList.map((sp) => speciesCardHtml(sp, { crossWater: showCrossCards })).join('');
}

/* 어종 상세 드로어 */

function closeDrawer() {
  const drawer = $('#species-drawer');
  const backdrop = $('#drawer-backdrop');
  if (drawer) { drawer.hidden = true; drawer.innerHTML = ''; drawer.className = 'drawer'; }
  if (backdrop) backdrop.hidden = true;
  if (!state.closeModalFn || $('#modal-root').hidden) document.body.classList.remove('no-scroll');
}

async function openDrawer(slug) {
  const drawer = $('#species-drawer');
  const backdrop = $('#drawer-backdrop');
  drawer.innerHTML = '<div class="drawer-body"><p class="eyebrow">어종 정보를 불러오는 중…</p></div>';
  drawer.hidden = false;
  backdrop.hidden = false;
  document.body.classList.add('no-scroll');
  try {
    const res = await api(`/api/species/${encodeURIComponent(slug)}`);
    renderDrawer(res.item);
  } catch (err) {
    drawer.innerHTML = `<div class="drawer-body"><div class="empty-state"><strong>어종 정보를 불러오지 못했습니다</strong>${esc(err.message)}</div>
      <div class="drawer-actions"><button type="button" class="btn btn-quiet btn-block" id="drawer-close-x">닫기</button></div></div>`;
    $('#drawer-close-x').addEventListener('click', closeDrawer);
  }
}

function renderDrawer(sp) {
  const drawer = $('#species-drawer');
  drawer.className = `drawer accent-${sp.water_type}`;
  const isCaught = sp.catch_count > 0;
  const art = (isCaught && sp.photo_url)
    ? `<img src="${esc(sp.photo_url)}" alt="${esc(sp.name_ko)} 대표 사진">`
    : renderSilhouette(sp.silhouette_key, sp.slug);
  const artCls = isCaught ? '' : 'is-uncaught';

  const banText = sp.banned_period
    ? esc(sp.banned_period)
    : (sp.water_type === 'sea' ? '전국 공통 금어기 없음' : '전국 공통 금어기 없음 · 지자체 고시 확인');
  const isBanActiveNow = sp.ban_start_mmdd && sp.ban_end_mmdd
    ? mmddInRange(nowLocalDatetime().slice(5, 10), sp.ban_start_mmdd, sp.ban_end_mmdd) : false;
  const tier = sp.tier || 1;
  const tierLabel = tier === 3 ? '대물·희귀·고난도' : tier === 2 ? '중급' : '입문·흔함';
  const sizeText = sp.min_size_cm != null
    ? `${sp.min_size_cm}cm 이하 금지${sp.min_size_note ? ` · ${esc(sp.min_size_note)}` : ''}`
    : '별도 금지체장 없음';

  const pbText = sp.pb_cm != null ? `${fmtCm(sp.pb_cm)}<small>cm</small>` : '—';
  const countText = `${sp.catch_count}<small>마리</small>`;
  const allList = state.species;
  const noIdx = allList.findIndex((s) => s.slug === sp.slug);
  const noText = noIdx >= 0 ? ` · No. ${String(noIdx + 1).padStart(2, '0')}` : '';

  let historyHtml = '';
  if (sp.history && sp.history.length) {
    historyHtml = `<ul class="history-list">${sp.history.map((h) => {
      const d = dateParts(h.caught_at);
      const thumb = h.photo_url
        ? `<img src="${esc(h.photo_url)}" alt="" loading="lazy">`
        : renderSilhouette(sp.silhouette_key, sp.slug);
      return `<li class="history-item" data-catch-id="${h.id}">
        <div class="h-thumb">${thumb}</div>
        <div class="h-main">
          <div class="h-line">
            ${h.length_cm != null ? `<span class="h-len num">${fmtCm(h.length_cm)}cm</span>` : '<span class="h-len is-empty">체장 미기록</span>'}
            ${h.is_pb ? '<span class="pb-tag">PB</span>' : ''}
          </div>
          <span class="h-date num">${esc(d.date)}${d.time ? ` ${esc(d.time)}` : ''}${h.spot_name ? ` · ${esc(h.spot_name)}` : ''}</span>
        </div>
        <div class="h-actions">
          <button type="button" class="h-btn" data-h-action="edit" data-id="${h.id}" aria-label="${esc(sp.name_ko)} 기록 수정">수정</button>
          <button type="button" class="h-btn is-danger" data-h-action="delete" data-id="${h.id}" aria-label="${esc(sp.name_ko)} 기록 삭제">삭제</button>
        </div>
      </li>`;
    }).join('')}</ul>`;
  } else {
    historyHtml = `<div class="empty-state"><strong>아직 기록이 없습니다</strong>이 어종을 잡으면 여기에 기록이 쌓입니다.</div>`;
  }

  drawer.innerHTML = `
    <div class="drawer-head">
      <div class="drawer-art ${artCls}">${art}</div>
      <button type="button" class="icon-btn drawer-close" id="drawer-close-btn" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-titleblock">
        <p class="eyebrow">${WATER_LABEL[sp.water_type]} · ${esc(sp.category)}${sp.is_custom ? ' · 직접 추가' : ''}${isMigratory(sp) ? ` · ${MIGRATORY_TAG}` : ''}</p>
        <h2 class="drawer-title">${esc(sp.name_ko)}<span class="drawer-en">${esc(sp.name_en || '')}</span></h2>
      </div>
      <p class="drawer-desc">${esc(sp.description || '')}</p>
      <dl class="facts">
        <div class="fact"><dt>희귀도·난이도</dt><dd><span class="sp-tier" aria-label="희귀도·난이도 ${tier}/3">${tierDots(tier)}</span> <span class="fact-sub">${tierLabel}</span></dd></div>
        <div class="fact"><dt>금어기</dt><dd class="${isBanActiveNow ? 'is-warn' : ''}">${banText}${isBanActiveNow ? ' · 지금 금어기' : ''}</dd></div>
        <div class="fact"><dt>금지체장</dt><dd>${sizeText}</dd></div>
      </dl>
      <p class="legal-note">금어기·금지체장은 수산자원관리법 시행령 별표(2026.6 개정 기준)의 참고 정보입니다. 지자체·해양수산부 최신 고시를 확인하세요.</p>

      <div class="my-record">
        <h3>내 기록</h3>
        <div class="mr-stats">
          <div class="mr-item"><span class="mr-label">최고 기록 (PB)</span><span class="mr-big num">${pbText}</span></div>
          <div class="mr-item"><span class="mr-label">총 마릿수</span><span class="mr-big num">${countText}</span></div>
        </div>
        ${historyHtml}
      </div>

      <div class="drawer-actions">
        <button type="button" class="btn btn-primary btn-block btn-lg" id="drawer-add-btn">이 어종으로 등록</button>
      </div>
    </div>
  `;

  $('#drawer-close-btn', drawer).addEventListener('click', closeDrawer);
  const histEl = $('.history-list', drawer);
  if (histEl) {
    histEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-h-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const h = (sp.history || []).find((x) => x.id === id);
      if (!h) return;
      if (btn.dataset.hAction === 'edit') {
        closeDrawer();
        location.hash = `#/add?edit=${id}`;
        return;
      }
      if (btn.dataset.hAction === 'delete') {
        const ok = await openDeleteConfirm({ species_name: sp.name_ko, length_cm: h.length_cm, caught_at: h.caught_at, spot_name: h.spot_name });
        if (!ok) return;
        try {
          await api(`/api/catches/${id}`, { method: 'DELETE' });
          toast('기록을 삭제했습니다.');
          state.statsDirty = true;
          state.badges = null;
          state.catchSpots = [];
          await loadSpecies();
          refreshRankSummary();
          if (!$('#view-dex').hidden) updateDexView();
          await openDrawer(sp.slug);
        } catch (err) {
          toast(err.message || '삭제하지 못했습니다.');
        }
      }
    });
  }
  $('#drawer-add-btn', drawer).addEventListener('click', () => {
    closeDrawer();
    location.hash = `#/add?species=${encodeURIComponent(sp.slug)}`;
  });
}

/* ───────────────────────── 커스텀 드롭다운 (네이티브 select 대체) ───────────────────────── */

let activeDropdownCloser = null;
function closeActiveDropdown() {
  if (activeDropdownCloser) {
    const fn = activeDropdownCloser;
    activeDropdownCloser = null;
    try { fn(); } catch { /* ignore */ }
  }
}

function createDropdown(cfg) {
  const {
    root, trigger, pop, list, labelEl = null, searchInput = null, countEl = null,
    render, getValue, label, onSelect, minWidth = 220, maxHeight = 340,
  } = cfg;
  let isOpen = false;
  let docPointer = null;
  let docKey = null;

  function refreshLabel() {
    if (!labelEl) return;
    const text = label(getValue());
    labelEl.textContent = text;
    trigger.title = text;
  }

  function visibleOptions() {
    return Array.from(list.querySelectorAll('.cdrop-option'));
  }

  function scrollOptionIntoList(el) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const lr = list.getBoundingClientRect();
    if (r.top < lr.top + 4) list.scrollTop -= (lr.top + 4 - r.top);
    else if (r.bottom > lr.bottom - 4) list.scrollTop += (r.bottom - (lr.bottom - 4));
  }

  function paint(query = '') {
    const out = render(query, getValue());
    list.innerHTML = out.html;
    if (countEl) {
      countEl.textContent = out.countText || '';
      countEl.hidden = !out.countText;
    }
    const sel = list.querySelector('.cdrop-option[aria-selected="true"]') || list.querySelector('.cdrop-option');
    scrollOptionIntoList(sel);
  }

  function position() {
    const r = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 6;
    const width = Math.min(vw - margin * 2, Math.max(r.width, minWidth));
    const left = Math.min(Math.max(margin, r.left), Math.max(margin, vw - width - margin));
    const below = vh - r.bottom - gap - margin;
    const above = r.top - gap - margin;
    const openUp = below < Math.min(220, maxHeight) && above > below;
    pop.style.width = `${width}px`;
    pop.style.left = `${left}px`;
    if (openUp) {
      pop.style.top = 'auto';
      pop.style.bottom = `${vh - r.top + gap}px`;
      pop.style.maxHeight = `${Math.max(140, Math.min(maxHeight, above))}px`;
    } else {
      pop.style.bottom = 'auto';
      pop.style.top = `${r.bottom + gap}px`;
      pop.style.maxHeight = `${Math.max(140, Math.min(maxHeight, below))}px`;
    }
  }

  function onDocPointer(e) {
    if (root.contains(e.target)) return;
    close(false);
  }
  function onDocKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  }
  function onResize() { if (isOpen) position(); }
  function onScroll(e) {
    if (!isOpen) return;
    if (e.target && e.target !== document && pop.contains(e.target)) return;
    position();
  }

  function open() {
    if (isOpen) return;
    closeActiveDropdown();
    isOpen = true;
    activeDropdownCloser = closer;
    if (searchInput) searchInput.value = '';
    paint('');
    trigger.setAttribute('aria-expanded', 'true');
    pop.hidden = false;
    position();
    requestAnimationFrame(() => {
      if (!isOpen) return;
      if (searchInput) {
        searchInput.focus({ preventScroll: true });
      } else {
        const sel = list.querySelector('.cdrop-option[aria-selected="true"]') || list.querySelector('.cdrop-option');
        if (sel) sel.focus({ preventScroll: true });
      }
    });
    docPointer = onDocPointer;
    docKey = onDocKey;
    document.addEventListener('pointerdown', docPointer, true);
    document.addEventListener('keydown', docKey, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
  }

  function close(focusTrigger = false) {
    if (!isOpen) return;
    const hadFocus = pop.contains(document.activeElement);
    isOpen = false;
    if (activeDropdownCloser === closer) activeDropdownCloser = null;
    pop.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (docPointer) document.removeEventListener('pointerdown', docPointer, true);
    if (docKey) document.removeEventListener('keydown', docKey, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll, true);
    docPointer = null;
    docKey = null;
    if (focusTrigger || hadFocus) trigger.focus({ preventScroll: true });
  }
  const closer = () => { if (isOpen) close(false); };

  trigger.addEventListener('click', () => { if (isOpen) close(true); else open(); });
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) open();
      else if (!searchInput) {
        const opts = visibleOptions();
        if (opts.length) opts[e.key === 'ArrowDown' ? 0 : opts.length - 1].focus();
      }
    }
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('.cdrop-option');
    if (!btn) return;
    const value = btn.dataset.value;
    close(false);
    onSelect(value);
    refreshLabel();
  });
  list.addEventListener('keydown', (e) => {
    const opts = visibleOptions();
    const idx = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (opts.length) opts[Math.min(opts.length - 1, idx + 1)].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (idx <= 0) {
        if (searchInput) searchInput.focus();
        else if (opts.length) opts[opts.length - 1].focus();
      } else opts[idx - 1].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      if (opts.length) opts[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      if (opts.length) opts[opts.length - 1].focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  });
  if (searchInput) {
    searchInput.addEventListener('input', () => paint(searchInput.value));
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const first = list.querySelector('.cdrop-option');
        if (first) first.focus();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const first = list.querySelector('.cdrop-option');
        if (first) first.click();
      }
    });
  }

  function refresh() {
    refreshLabel();
    if (isOpen) paint(searchInput ? searchInput.value : '');
  }

  refreshLabel();
  return { open, close: () => close(false), refresh, trigger, pop, list, isOpen: () => isOpen };
}

/* ───────────────────────── 인라인 추천 칩 (datalist 대체) ───────────────────────── */

let activeInlineSuggestCloser = null;

function attachInlineSuggest({ input, panel, getItems }) {
  if (!input || !panel) return { refresh() {}, close() {} };
  const wrapper = input.closest('.suggest-field') || input.parentElement;
  let isOpen = false;
  let applying = false;
  let skipFocusOpen = false;
  let docPointer = null;
  let docKey = null;

  function onDocPointer(e) {
    if (wrapper.contains(e.target)) return;
    close(false);
  }
  function onDocKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  }

  function close(restoreFocus = false) {
    if (!isOpen) return;
    isOpen = false;
    if (activeInlineSuggestCloser === closer) activeInlineSuggestCloser = null;
    panel.hidden = true;
    panel.innerHTML = '';
    if (docPointer) document.removeEventListener('pointerdown', docPointer, true);
    if (docKey) document.removeEventListener('keydown', docKey, true);
    docPointer = null;
    docKey = null;
    if (restoreFocus) {
      skipFocusOpen = true;
      input.focus({ preventScroll: true });
      skipFocusOpen = false;
    }
  }
  const closer = () => { if (isOpen) close(false); };

  function paint() {
    if (!input.isConnected) { close(false); return; }
    const q = compact(input.value);
    let items = Array.from(new Set((getItems() || []).filter((v) => typeof v === 'string' && v.trim())));
    if (q) items = items.filter((v) => compact(v).includes(q));
    if (!items.length) {
      if (!q) { close(false); return; }
      panel.innerHTML = '<span class="inline-suggest-empty">추천할 항목이 없습니다. 입력한 값은 그대로 유지됩니다.</span>';
    } else {
      panel.innerHTML = items.map((v) => `<button type="button" class="isuggest-chip" role="option" data-value="${esc(v)}">${esc(v)}</button>`).join('');
    }
    if (!isOpen) {
      if (activeInlineSuggestCloser && activeInlineSuggestCloser !== closer) activeInlineSuggestCloser();
      isOpen = true;
      activeInlineSuggestCloser = closer;
      panel.hidden = false;
      docPointer = onDocPointer;
      docKey = onDocKey;
      document.addEventListener('pointerdown', docPointer, true);
      document.addEventListener('keydown', docKey, true);
    }
  }

  input.addEventListener('focus', () => { if (!skipFocusOpen) paint(); });
  input.addEventListener('click', () => paint());
  input.addEventListener('input', () => { if (!applying) paint(); });
  wrapper.addEventListener('focusout', (e) => {
    if (!wrapper.contains(e.relatedTarget)) close(false);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) paint();
      const first = panel.querySelector('.isuggest-chip');
      if (first) first.focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  });
  panel.addEventListener('click', (e) => {
    const chip = e.target.closest('.isuggest-chip');
    if (!chip) return;
    applying = true;
    input.value = chip.dataset.value || '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    applying = false;
    close(true);
  });
  panel.addEventListener('keydown', (e) => {
    const chips = Array.from(panel.querySelectorAll('.isuggest-chip'));
    const idx = chips.indexOf(document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (chips.length) chips[Math.min(chips.length - 1, idx + 1)].focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (idx <= 0) input.focus();
      else chips[idx - 1].focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  });

  return { refresh() { if (isOpen) paint(); }, close: () => close(false), open: () => paint() };
}

/* ───────────────────────── 커스텀 날짜·시간 피커 (datetime-local 대체) ───────────────────────── */

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const pad2 = (n) => String(n).padStart(2, '0');
const CAUGHT_AT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function parseCaughtAt(v) {
  const m = CAUGHT_AT_RE.exec(String(v || ''));
  if (m) return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]), hh: Number(m[4]), mm: Number(m[5]) };
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate(), hh: now.getHours(), mm: now.getMinutes() };
}
function formatCaughtAtValue({ y, m, d, hh, mm }) {
  return `${y}-${pad2(m)}-${pad2(d)}T${pad2(hh)}:${pad2(mm)}`;
}
function formatCaughtAtDisplay(v) {
  const m = CAUGHT_AT_RE.exec(String(v || ''));
  if (!m) return '날짜 · 시간 선택';
  const dow = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
  return `${m[1]}.${m[2]}.${m[3]} (${WEEKDAYS_KO[dow]}) ${m[4]}:${m[5]}`;
}
function updateCaughtAtDisplay() {
  const form = state.form;
  const btn = $('#f-caught-at');
  if (!form || !btn) return;
  const val = CAUGHT_AT_RE.test(String(form.caughtAt || '')) ? String(form.caughtAt).slice(0, 16) : '';
  btn.dataset.value = val;
  const lbl = $('#f-caught-at-label-text', btn) || btn.querySelector('.cdrop-label');
  const text = val ? formatCaughtAtDisplay(val) : '날짜 · 시간 선택';
  if (lbl) lbl.textContent = text;
  btn.title = text;
}

function openDateTimePicker({ initial = '', onApply = null, onCancel = null } = {}) {
  const root = $('#modal-root');
  if (!root) return;
  const base = parseCaughtAt(initial || nowLocalDatetime());
  const sel = { ...base };
  let viewY = sel.y;
  let viewM = sel.m;
  const now = new Date();
  const today = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };

  root.innerHTML = `
    <div class="modal-card dt-modal" id="dt-modal" role="dialog" aria-modal="true" aria-label="날짜 · 시간 선택">
      <div class="dt-head">
        <h2 class="dt-title">날짜 · 시간</h2>
        <button type="button" class="dt-close" id="dt-close" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      </div>
      <div class="dt-summary-row">
        <strong class="dt-summary num" id="dt-summary"></strong>
        <button type="button" class="dt-now" id="dt-now">지금</button>
      </div>
      <div class="dt-month-nav">
        <button type="button" class="dt-nav" id="dt-prev" aria-label="이전 달"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
        <strong class="dt-month-label num" id="dt-month-label"></strong>
        <button type="button" class="dt-nav" id="dt-next" aria-label="다음 달"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
      </div>
      <div class="dt-weekdays" aria-hidden="true">
        ${WEEKDAYS_KO.map((w, i) => `<span class="dt-weekday num ${i === 0 ? 'is-sun' : i === 6 ? 'is-sat' : ''}">${w}</span>`).join('')}
      </div>
      <div class="dt-grid" id="dt-grid" role="grid" aria-label="날짜 선택"></div>
      <div class="dt-time">
        <div class="dt-time-labels"><span>시</span><span>분</span></div>
        <div class="dt-time-cols">
          <div class="dt-time-list" id="dt-hours" role="listbox" aria-label="시간 선택">
            ${Array.from({ length: 24 }, (_, h) => `<button type="button" class="dt-time-opt dt-hour" role="option" data-hour="${pad2(h)}" aria-selected="false">${pad2(h)}시</button>`).join('')}
          </div>
          <div class="dt-time-list" id="dt-minutes" role="listbox" aria-label="분 선택">
            ${Array.from({ length: 60 }, (_, mi) => `<button type="button" class="dt-time-opt dt-minute" role="option" data-min="${pad2(mi)}" aria-selected="false">${pad2(mi)}분</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="dt-actions">
        <button type="button" class="btn btn-quiet" id="dt-cancel">취소</button>
        <button type="button" class="btn btn-primary" id="dt-apply">적용</button>
      </div>
    </div>`;
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = closeModal;

  const grid = $('#dt-grid', root);
  const summary = $('#dt-summary', root);
  const monthLabel = $('#dt-month-label', root);
  const hoursEl = $('#dt-hours', root);
  const minutesEl = $('#dt-minutes', root);

  function syncSummary() { summary.textContent = formatCaughtAtDisplay(formatCaughtAtValue(sel)); }

  function scrollIntoList(container, el) {
    if (!container || !el) return;
    const r = el.getBoundingClientRect();
    const cr = container.getBoundingClientRect();
    if (r.top < cr.top) container.scrollTop -= (cr.top - r.top) + 4;
    else if (r.bottom > cr.bottom) container.scrollTop += (r.bottom - cr.bottom) + 4;
  }

  function renderCalendar() {
    monthLabel.textContent = `${viewY}년 ${viewM}월`;
    const firstDay = new Date(viewY, viewM - 1, 1).getDay();
    const daysInMonth = new Date(viewY, viewM, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push('<span class="dt-cell" aria-hidden="true"></span>');
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(viewY, viewM - 1, d).getDay();
      const isSel = sel.y === viewY && sel.m === viewM && sel.d === d;
      const isToday = today.y === viewY && today.m === viewM && today.d === d;
      const cls = ['dt-day', dow === 0 ? 'is-sun' : dow === 6 ? 'is-sat' : '', isSel ? 'is-selected' : '', isToday ? 'is-today' : ''].filter(Boolean).join(' ');
      cells.push(`<span class="dt-cell"><button type="button" class="${cls}" data-day="${d}" data-date="${viewY}-${pad2(viewM)}-${pad2(d)}" aria-pressed="${isSel ? 'true' : 'false'}" aria-label="${viewY}년 ${viewM}월 ${d}일">${d}</button></span>`);
    }
    while (cells.length % 7 !== 0) cells.push('<span class="dt-cell" aria-hidden="true"></span>');
    grid.innerHTML = cells.join('');
  }

  function syncTime() {
    $$('.dt-hour', root).forEach((b) => b.setAttribute('aria-selected', Number(b.dataset.hour) === sel.hh ? 'true' : 'false'));
    $$('.dt-minute', root).forEach((b) => b.setAttribute('aria-selected', Number(b.dataset.min) === sel.mm ? 'true' : 'false'));
  }
  function scrollSelectedTime() {
    scrollIntoList(hoursEl, $(`.dt-hour[data-hour="${pad2(sel.hh)}"]`, root));
    scrollIntoList(minutesEl, $(`.dt-minute[data-min="${pad2(sel.mm)}"]`, root));
  }
  function paintAll() { renderCalendar(); syncTime(); syncSummary(); }

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('.dt-day');
    if (!btn) return;
    sel.y = viewY;
    sel.m = viewM;
    sel.d = Number(btn.dataset.day);
    renderCalendar();
    syncSummary();
  });
  hoursEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.dt-hour');
    if (!btn) return;
    sel.hh = Number(btn.dataset.hour);
    syncTime();
    syncSummary();
  });
  minutesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.dt-minute');
    if (!btn) return;
    sel.mm = Number(btn.dataset.min);
    syncTime();
    syncSummary();
  });
  $('#dt-prev', root).addEventListener('click', () => {
    viewM -= 1;
    if (viewM < 1) { viewM = 12; viewY -= 1; }
    renderCalendar();
  });
  $('#dt-next', root).addEventListener('click', () => {
    viewM += 1;
    if (viewM > 12) { viewM = 1; viewY += 1; }
    renderCalendar();
  });
  $('#dt-now', root).addEventListener('click', () => {
    const n = new Date();
    sel.y = n.getFullYear();
    sel.m = n.getMonth() + 1;
    sel.d = n.getDate();
    sel.hh = n.getHours();
    sel.mm = n.getMinutes();
    viewY = sel.y;
    viewM = sel.m;
    paintAll();
    scrollSelectedTime();
  });
  const cancel = () => { closeModal(); if (onCancel) onCancel(); };
  $('#dt-close', root).addEventListener('click', cancel);
  $('#dt-cancel', root).addEventListener('click', cancel);
  root.onclick = (e) => { if (e.target === root) cancel(); };
  $('#dt-apply', root).addEventListener('click', () => {
    const val = formatCaughtAtValue(sel);
    closeModal();
    if (onApply) onApply(val);
  });

  paintAll();
  requestAnimationFrame(() => scrollSelectedTime());
  setTimeout(() => {
    const cur = grid.querySelector('.dt-day.is-selected');
    if (cur) cur.focus({ preventScroll: true });
  }, 30);
}

/* ───────────────────────── 조과 등록 폼 ───────────────────────── */

/* ── 숫자 입력 정제(체장·무게·위도·경도) — 문자·한글·특수문자·중복 소수점·중간 '-' 즉시 차단 ── */

// raw 문자열에서 숫자와 (허용 시) 맨 앞 '-' 1개, 소수점 1개만 남긴다.
// - allowNegative: 맨 앞 '-' 만 허용(중간 '-' 는 제거). '-' 만 남은 입력 중 상태는 '-' 로 유지하고 blur 에서 비운다.
// - maxDecimals: 소수부 최대 자릿수 — 넘는 자리는 즉시 잘라낸다 (32.567 → 32.5 · 0.859 → 0.85 · -37.1234567 → -37.123456).
// - 두 번째 소수점부터는 제거 (12.3.4 → 12.3). 전각 숫자·전각 소수점은 NFKC 로 반각 변환.
function sanitizeDecimalInput(raw, { allowNegative = false, maxDecimals = 1 } = {}) {
  let s = String(raw == null ? '' : raw);
  try { s = s.normalize('NFKC'); } catch { /* 구형 브라우저 */ }
  const neg = allowNegative && /^\s*-/.test(s);
  s = s.replace(/[^0-9.]/g, '');
  const firstDot = s.indexOf('.');
  if (firstDot !== -1) {
    s = s.slice(0, firstDot + 1) + s.slice(firstDot + 1).replace(/\./g, '');
  }
  let [intPart, fracPart] = s.split('.');
  intPart = intPart.replace(/^0+(?=\d)/, ''); // 007 → 7 · 00 → 0
  if (intPart === '' && fracPart !== undefined && fracPart !== '') intPart = '0'; // .5 → 0.5
  if (fracPart !== undefined && maxDecimals != null) fracPart = fracPart.slice(0, Math.max(0, maxDecimals));
  let out = intPart;
  if (fracPart !== undefined) out += '.' + fracPart;
  if (neg) out = '-' + out;
  return out;
}

// 입력값을 숫자로 해석한다. 빈 값·'-'·'.' 같은 입력 중 상태는 null.
function parseDecimalInput(value) {
  const s = String(value == null ? '' : value).trim();
  if (!s || s === '-' || s === '.' || s === '-.') return null;
  const n = Number(s.endsWith('.') ? s.slice(0, -1) : s);
  return Number.isFinite(n) ? n : null;
}

// 숫자 입력 필드 1개에 실시간 정제(input·paste·compositionend·beforeinput) · blur 정리 · 범위 안내를 붙인다.
function attachDecimalInput(input, opts = {}) {
  if (!input) return null;
  const { allowNegative = false, maxDecimals = 1, min = null, max = null, rangeMessage = '', errorEl = null, onInput = null } = opts;

  const setError = (msg) => {
    if (errorEl) {
      errorEl.textContent = msg || '';
      errorEl.hidden = !msg;
    }
    if (msg) {
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
    }
  };

  const checkRange = (clean, { live = false } = {}) => {
    const num = parseDecimalInput(clean);
    let msg = '';
    if (num != null) {
      // 입력 중에는 0 을 오류로 보지 않는다(0.8·0.5 처럼 0 뒤에 소수가 이어지는 중간 상태).
      const tooLow = min != null && num < min && !(live && num === 0);
      const tooHigh = max != null && num > max;
      if (tooLow || tooHigh) msg = rangeMessage;
    }
    setError(msg);
  };

  const apply = (raw, { live = true } = {}) => {
    const clean = sanitizeDecimalInput(raw, { allowNegative, maxDecimals });
    if (input.value !== clean) input.value = clean;
    if (onInput) onInput(clean);
    checkRange(clean, { live });
    return clean;
  };

  // beforeinput(지원 브라우저): 숫자·소수점(·맨 앞 '-') 외 문자는 아예 들어오지 못하게 차단
  input.addEventListener('beforeinput', (e) => {
    if (!e.inputType || !e.inputType.startsWith('insert')) return;
    if (e.inputType === 'insertCompositionText' || e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') return;
    if (typeof e.data === 'string' && e.data) {
      const ok = allowNegative ? /^[0-9.\-]+$/ : /^[0-9.]+$/;
      if (!ok.test(e.data)) e.preventDefault();
    }
  });
  input.addEventListener('input', () => apply(input.value));
  input.addEventListener('compositionend', () => apply(input.value));
  input.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const text = cd.getData('text/plain');
    e.preventDefault();
    const start = input.selectionStart == null ? input.value.length : input.selectionStart;
    const end = input.selectionEnd == null ? input.value.length : input.selectionEnd;
    apply(input.value.slice(0, start) + text + input.value.slice(end));
    try { const pos = input.value.length; input.setSelectionRange(pos, pos); } catch { /* ignore */ }
  });
  input.addEventListener('blur', () => {
    let v = input.value;
    if (v.endsWith('.')) v = v.slice(0, -1); // 12. → 12 · -. → - · . → ''
    if (allowNegative && v === '-') v = '';
    if (input.value !== v) input.value = v;
    apply(v, { live: false });
  });

  input.__decimalApply = (val) => apply(val == null ? '' : String(val), { live: false });
  return { apply };
}

// 지오로케이션·EXIF 등 코드에서 채운 값도 같은 정제 규칙을 거쳐 넣는다.
function setDecimalFieldValue(sel, value) {
  const el = typeof sel === 'string' ? $(sel) : sel;
  if (!el) return;
  if (typeof el.__decimalApply === 'function') el.__decimalApply(value);
  else el.value = value == null ? '' : String(value);
}

function newFormState({ species = null, water = null, editId = null } = {}) {
  const w = species ? species.water_type : (water || state.lastWater || 'sea');
  return {
    raid: null,
    raidError: '',
    mode: editId ? 'edit' : 'create',
    editId: editId || null,
    water: w,
    species: species || null,
    speciesQuery: '',
    caughtAt: nowLocalDatetime(),
    lengthCm: '',
    weightKg: '',
    bait: '',
    spotName: '',
    lat: null,
    lng: null,
    disposition: 'kept',
    memo: '',
    photoKey: null,
    photoBlob: null,
    photoPreviewUrl: null,
    photoExisting: false,
    photoMeta: null,
    pbContext: null,
    ai: initialAiState(),
    aiExcludedIds: [],
    aiExcludedNames: [],
  };
}

function photoStatus(text, isError = false) {
  const el = $('#photo-status');
  if (!el) return;
  el.classList.add('photo-status');
  el.classList.remove('form-error');
  if (!text) { el.hidden = true; el.textContent = ''; el.classList.remove('is-error'); return; }
  el.hidden = false;
  el.textContent = text;
  el.classList.toggle('is-error', !!isError);
}

function renderPhotoPreview() {
  const form = state.form;
  const drop = $('#photo-drop');
  const box = $('#photo-preview-box');
  const img = $('#photo-preview-img');
  if (!form || !drop || !box || !img) return;
  if (form.photoPreviewUrl) {
    drop.hidden = true;
    box.hidden = false;
    img.src = form.photoPreviewUrl;
  } else {
    drop.hidden = false;
    box.hidden = true;
    img.removeAttribute('src');
  }
}

/* ───────────────────────── AI 어종 판별 ───────────────────────── */

function initialAiState() {
  return { status: 'idle', result: null, error: '', code: '' };
}
let aiRequestSeq = 0;
let aiAvailableCache = null; // null: 미확인 · true/false

// AI 자동 판별 ON/OFF — localStorage['fdx_ai_auto'] (기본 '0' = OFF · 체크 해제). 사용자가 ON 으로 켠 경우에만 사진을 올렸을 때 자동으로 판별한다.
const AI_AUTO_KEY = 'fdx_ai_auto';
function isAiAutoEnabled() {
  try { return localStorage.getItem(AI_AUTO_KEY) === '1'; } catch { return false; }
}
function setAiAutoEnabled(on) {
  try { localStorage.setItem(AI_AUTO_KEY, on ? '1' : '0'); } catch { /* ignore */ }
}

// '다시 판별' 직전에 지금까지 보여 준 후보를 제외 목록에 누적한다 (species_id + name_ko).
function collectAiExcludedFromResult(form) {
  const res = form && form.ai && form.ai.result;
  const cands = res && Array.isArray(res.candidates) ? res.candidates : [];
  if (!cands.length) return;
  const ids = new Set((form.aiExcludedIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0));
  const names = new Set((form.aiExcludedNames || []).map((n) => String(n || '').trim()).filter(Boolean));
  cands.forEach((c) => {
    const id = Number(c.species_id);
    if (Number.isInteger(id) && id > 0) ids.add(id);
    const nm = String(c.name_ko || '').trim();
    if (nm) names.add(nm);
  });
  form.aiExcludedIds = [...ids];
  form.aiExcludedNames = [...names];
}

function aiExcludedRowHtml(form) {
  const names = Array.isArray(form && form.aiExcludedNames) ? form.aiExcludedNames.filter(Boolean) : [];
  if (!names.length) return '';
  return `<div class="ai-excluded" id="ai-excluded">
    <span class="ai-excluded-text">제외한 후보: <b>${esc(names.join(' · '))}</b></span>
    <button type="button" class="ai-excluded-reset" data-ai-action="reset-excluded">제외 초기화</button>
  </div>`;
}

async function ensureAiAvailable() {
  if (aiAvailableCache != null) return aiAvailableCache;
  try {
    const res = await fetch('/api/health', { credentials: 'same-origin' });
    const j = await res.json();
    aiAvailableCache = !!(j && j.ai_identify);
  } catch {
    aiAvailableCache = false;
  }
  return aiAvailableCache;
}

function resetAiIdentify() {
  aiRequestSeq += 1;
  if (state.form) {
    state.form.ai = initialAiState();
    state.form.aiExcludedIds = [];
    state.form.aiExcludedNames = [];
  }
  renderAiIdentifyCard();
}

function aiNotInDexRow(name, { primary = false } = {}) {
  if (!name) return '';
  if (primary) {
    return `<button type="button" class="ai-new-species" data-ai-action="new-species" data-ai-name="${esc(name)}">
      <span class="ai-new-plus" aria-hidden="true">+</span>
      <span>도감에 없는 어종 같네요 · <b>‘${esc(name)}’</b> 새 어종으로 추가</span>
    </button>`;
  }
  return `<button type="button" class="ai-new-link" data-ai-action="new-species" data-ai-name="${esc(name)}">도감에 없는 ‘${esc(name)}’ · 새 어종으로 추가</button>`;
}

function renderAiIdentifyCard() {
  const form = state.form;
  const box = $('#ai-identify');
  if (!box) return;
  const tip = $('#ai-identify-tip');
  const aiWrap = box.closest('.ai-card-wrap');
  if (aiWrap) aiWrap.classList.toggle('is-tip-only', !(form && form.photoBlob));
  if (!form || !form.photoBlob) {
    box.hidden = true;
    box.innerHTML = '';
    if (tip) tip.hidden = false;
    return;
  }
  const ai = form.ai || initialAiState();
  box.hidden = false;
  if (tip) tip.hidden = true;
  const excl = aiExcludedRowHtml(form);

  if (ai.status === 'idle') {
    box.innerHTML = `<div class="ai-card is-muted" id="ai-card"><p class="ai-note">사진에서 어종을 분석할 준비를 하는 중…</p>${excl}</div>`;
    return;
  }

  if (ai.status === 'loading') {
    box.innerHTML = `<div class="ai-card is-loading" id="ai-card" aria-live="polite">
      <div class="ai-card-head">
        <span class="ai-card-title"><span class="ai-spinner" aria-hidden="true"></span>AI 어종 판별</span>
        <span class="ai-card-meta">사진을 분석하는 중…</span>
      </div>
      <div class="ai-skeleton" aria-hidden="true"><i></i><i></i><i></i></div>
      ${excl}
    </div>`;
    return;
  }

  // 자동 판별 OFF — 사진을 올려도 자동 호출하지 않고 수동 판별 버튼만 둔다 (무료 한도 절약)
  if (ai.status === 'paused') {
    box.innerHTML = `<div class="ai-card is-paused" id="ai-card">
      <p class="ai-note">자동 판별이 꺼져 있습니다. 아래에서 직접 선택하거나 <b>AI로 판별하기</b>를 눌러 주세요.</p>
      <button type="button" class="btn btn-outline btn-sm ai-manual-btn" data-ai-action="retry">AI로 판별하기</button>
      ${excl}
    </div>`;
    return;
  }

  if (ai.status === 'off') {
    box.innerHTML = `<div class="ai-card is-muted" id="ai-card">
      <p class="ai-note">AI 어종 판별은 아직 준비 중입니다. 사진의 특징을 보고 직접 어종을 선택해 주세요.</p>
      ${excl}
    </div>`;
    return;
  }

  if (ai.status === 'error') {
    box.innerHTML = `<div class="ai-card is-error" id="ai-card" aria-live="polite">
      <div class="ai-card-head">
        <span class="ai-card-title">AI 어종 판별</span>
        <button type="button" class="ai-retry" data-ai-action="retry">다시 판별</button>
      </div>
      <p class="ai-note">${esc(ai.error || '지금은 AI 판별을 사용할 수 없습니다. 잠시 후 다시 시도하거나 직접 어종을 선택해 주세요.')}</p>
      ${excl}
    </div>`;
    return;
  }

  if (ai.status === 'done') {
    const res = ai.result || {};
    const cands = Array.isArray(res.candidates) ? res.candidates : [];
    const notInDex = res.not_in_dex_name || '';
    if (cands.length) {
      const cards = cands.map((c) => {
        const on = form.species && Number(form.species.id) === Number(c.species_id);
        const conf = Math.max(0, Math.min(100, Number(c.confidence) || 0));
        return `<button type="button" class="ai-cand${on ? ' is-active' : ''}" role="option" aria-selected="${on ? 'true' : 'false'}" data-ai-cand="${Number(c.species_id)}">
          <span class="ai-cand-top">
            <span class="ai-cand-name">${esc(c.name_ko)}</span>
            <span class="ai-cand-water">${esc(WATER_LABEL[c.water_type] || '')}</span>
            <span class="ai-cand-conf num">${conf}%</span>
          </span>
          <span class="ai-cand-bar" aria-hidden="true"><i style="width:${Math.max(4, conf)}%"></i></span>
          ${c.reason ? `<span class="ai-cand-reason">${esc(c.reason)}</span>` : ''}
        </button>`;
      }).join('');
      box.innerHTML = `<div class="ai-card is-done" id="ai-card" aria-live="polite">
        <div class="ai-card-head">
          <span class="ai-card-title">AI 어종 판별</span>
          <button type="button" class="ai-retry" data-ai-action="retry">다시 판별</button>
        </div>
        <p class="ai-card-lead">가장 비슷한 어종이에요. 탭 한 번으로 바다/민물과 어종이 자동 선택됩니다.</p>
        <div class="ai-cands" role="listbox" aria-label="AI 어종 후보">${cards}</div>
        ${notInDex ? aiNotInDexRow(notInDex) : ''}
        ${excl}
      </div>`;
      return;
    }
    if (notInDex) {
      box.innerHTML = `<div class="ai-card is-done" id="ai-card" aria-live="polite">
        <div class="ai-card-head">
          <span class="ai-card-title">AI 어종 판별</span>
          <button type="button" class="ai-retry" data-ai-action="retry">다시 판별</button>
        </div>
        <p class="ai-card-lead">도감 ${state.species.length}종 밖의 어종으로 보여요.</p>
        ${aiNotInDexRow(notInDex, { primary: true })}
        ${excl}
      </div>`;
      return;
    }
    box.innerHTML = `<div class="ai-card is-done" id="ai-card" aria-live="polite">
      <div class="ai-card-head">
        <span class="ai-card-title">AI 어종 판별</span>
        <button type="button" class="ai-retry" data-ai-action="retry">다시 판별</button>
      </div>
      <p class="ai-note">${excl ? '제외한 후보를 빼고는 다른 어종을 찾지 못했어요. 제외 초기화 후 다시 판별하거나 직접 어종을 선택해 주세요.' : '사진에서 물고기를 또렷하게 찾지 못했어요. 물고기가 크게 보이는 다른 사진으로 다시 시도하거나 직접 어종을 선택해 주세요.'}</p>
      ${excl}
    </div>`;
    return;
  }

  box.hidden = true;
  box.innerHTML = '';
  if (tip) tip.hidden = false;
}

async function startAiIdentify() {
  const form = state.form;
  if (!form || !form.photoBlob) return;
  const seq = ++aiRequestSeq;
  form.ai = { status: 'loading', result: null, error: '', code: '' };
  renderAiIdentifyCard();

  const available = await ensureAiAvailable();
  if (seq !== aiRequestSeq || state.form !== form) return;
  if (!available) {
    form.ai = { status: 'off', result: null, error: '', code: 'AI_NOT_CONFIGURED' };
    renderAiIdentifyCard();
    return;
  }

  const fd = new FormData();
  const ext = form.photoBlob.type === 'image/webp' ? 'webp' : form.photoBlob.type === 'image/png' ? 'png' : 'jpg';
  fd.append('file', form.photoBlob, `identify.${ext}`);
  if (form.water === 'sea' || form.water === 'fresh') fd.append('water', form.water);
  // '다시 판별' — 지금까지 보여 준 후보는 서버에서 100% 걸러 다시 추천하지 않는다.
  const exclIds = Array.isArray(form.aiExcludedIds) ? form.aiExcludedIds.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  const exclNames = Array.isArray(form.aiExcludedNames) ? form.aiExcludedNames.map((n) => String(n || '').trim()).filter(Boolean) : [];
  if (exclIds.length) fd.append('exclude_ids', JSON.stringify(exclIds));
  if (exclNames.length) fd.append('exclude_names', JSON.stringify(exclNames));
  try {
    const res = await api('/api/identify', { method: 'POST', body: fd });
    if (seq !== aiRequestSeq || state.form !== form) return;
    form.ai = { status: 'done', result: res, error: '', code: '' };
    renderAiIdentifyCard();
  } catch (err) {
    if (seq !== aiRequestSeq || state.form !== form) return;
    const status = err && err.status;
    const serverMsg = err && err.data && typeof err.data.error === 'string' ? err.data.error : '';
    let msg = serverMsg;
    if (status === 429 && !serverMsg) msg = '오늘 무료 AI 판별 한도를 잠시 초과했습니다. 잠시 후 다시 시도하거나 직접 선택해 주세요.';
    else if (!serverMsg) msg = '지금은 AI 판별을 사용할 수 없습니다. 잠시 후 다시 시도하거나 직접 어종을 선택해 주세요.';
    if (status === 503 && err.data && err.data.code === 'AI_NOT_CONFIGURED') {
      form.ai = { status: 'off', result: null, error: '', code: 'AI_NOT_CONFIGURED' };
    } else {
      form.ai = { status: 'error', result: null, error: msg, code: (err && err.data && err.data.code) || '' };
    }
    renderAiIdentifyCard();
  }
}

function renderSelectedSpecies() {
  const form = state.form;
  const view = $('#view-add');
  const sel = $('#selected-species', view);
  const searchBox = $('#species-search-box', view);
  const results = $('#species-results', view);
  if (!form || !sel) return;
  const sp = form.species;
  const addBtn = $('#species-add-custom', view);
  if (!sp) {
    sel.hidden = true;
    sel.innerHTML = '';
    if (searchBox) searchBox.hidden = false;
    if (results) results.hidden = false;
    if (addBtn) addBtn.hidden = false;
    return;
  }
  const base = state.species.find((s) => s.id === sp.id) || sp;
  const art = base.caught && base.photo_url ? `<img src="${esc(base.photo_url)}" alt="">` : renderSilhouette(base.silhouette_key, base.slug);
  const ctx = form.pbContext || { count: base.catch_count || 0, pb: base.pb_cm };
  const meta = ctx.count > 0
    ? `${esc(base.category)} · ${ctx.pb != null ? `PB ${fmtCm(ctx.pb)}cm · ` : ''}${ctx.count}마리`
    : `${esc(base.category)} · 미등록`;
  sel.hidden = false;
  sel.innerHTML = `
    <div class="ss-art">${art}</div>
    <div class="ss-info">
      <span class="ss-name">${esc(sp.name_ko)}${spMigratoryTag(sp)}</span>
      <span class="ss-meta">${meta}</span>
    </div>
    <button type="button" class="ss-change" id="species-change-btn">변경</button>`;
  if (searchBox) searchBox.hidden = true;
  if (results) { results.innerHTML = ''; results.hidden = true; }
  const hintEl = $('#species-results-hint', view);
  if (hintEl) hintEl.hidden = true;
  const crossEl = $('#species-cross-hint', view);
  if (crossEl) { crossEl.hidden = true; crossEl.innerHTML = ''; }
  if (addBtn) addBtn.hidden = true;
  $('#species-change-btn', sel).addEventListener('click', () => {
    form.species = null;
    form.speciesQuery = '';
    renderSelectedSpecies();
    renderAiIdentifyCard();
    updateLegalBanner();
    updateAddSummary();
    const input = $('#species-search');
    if (input) { input.value = ''; input.focus(); }
    renderFormSpeciesResults();
  });
}

function renderFormSpeciesResults() {
  const form = state.form;
  const ul = $('#species-results');
  const hint = $('#species-results-hint');
  const crossEl = $('#species-cross-hint');
  if (!form || !ul) return;
  if (form.species) {
    ul.innerHTML = '';
    ul.hidden = true;
    if (hint) hint.hidden = true;
    if (crossEl) { crossEl.hidden = true; crossEl.innerHTML = ''; }
    return;
  }
  ul.hidden = false;
  const q = (form.speciesQuery || '').trim();
  const waterList = state.species.filter((s) => s.water_type === form.water);
  const list = q ? waterList.filter((s) => matchesSpeciesQuery(s, q)) : waterList;
  const waterLabel = WATER_LABEL[form.water];
  const otherWater = form.water === 'sea' ? 'fresh' : 'sea';
  const otherLabel = WATER_LABEL[otherWater];
  const otherList = q ? state.species.filter((s) => s.water_type === otherWater && matchesSpeciesQuery(s, q)) : [];
  // 현재 수역 0건 + 반대 수역에 일치 → 반대 수역 어종을 바로 선택 버튼으로(클릭 시 수역 자동 전환 + 선택 완료)
  // 양쪽 모두 결과 있음 → 자연스러운 전환 링크만 띄운다
  const crossPick = !!q && list.length === 0 && otherList.length > 0;
  const crossLink = !!q && list.length > 0 && otherList.length > 0;
  if (crossEl) {
    crossEl.hidden = !(crossPick || crossLink);
    crossEl.classList.toggle('is-section', crossPick);
    if (crossPick || crossLink) {
      crossEl.dataset.crossWater = otherWater;
      if (crossPick) {
        crossEl.innerHTML = `<div class="cw-head">
          <span class="cw-title"><b>${otherLabel} 도감</b>에 ${otherList.length}종이 있습니다 · 바로 선택</span>
        </div>
        <div class="cw-list">${otherList.map((s) => {
          const art = s.caught && s.photo_url ? `<img src="${esc(s.photo_url)}" alt="" loading="lazy">` : renderSilhouette(s.silhouette_key, s.slug);
          return `<button type="button" class="cross-species-btn" data-cross-id="${s.id}" role="option" aria-label="${esc(s.name_ko)} 바로 선택">
            <span class="cs-art ${s.caught ? 'is-caught' : ''}">${art}</span>
            <span class="cs-info">
              <span class="cs-name">${esc(s.name_ko)}<span class="sp-water-badge ${s.water_type}">${otherLabel}</span>${spMigratoryTag(s)}</span>
              <span class="cs-meta">${esc(s.category)}${s.name_en ? ` · ${esc(s.name_en)}` : ''}</span>
            </span>
            <span class="cs-pick">선택</span>
          </button>`;
        }).join('')}</div>`;
      } else {
        const cwText = otherList.length === 1
          ? `<b>${otherLabel} 도감</b>에 "${esc(otherList[0].name_ko)}" 1종`
          : `<b>${otherLabel} 도감</b>에서도 ${otherList.length}종 발견`;
        crossEl.innerHTML = `<button type="button" class="cross-water-btn" id="species-cross-btn" data-cross-water="${otherWater}">
          <span class="cw-text">${cwText}</span>
          <span class="cw-go">보기 →</span>
        </button>`;
      }
    } else {
      crossEl.innerHTML = '';
      delete crossEl.dataset.crossWater;
    }
  }
  if (hint) {
    hint.hidden = false;
    hint.textContent = q
      ? `검색 결과 ${list.length}종 · ${waterLabel} 전체 ${waterList.length}종${crossPick ? ` · ${otherLabel}에 ${otherList.length}종` : ''}`
      : `${waterLabel} ${waterList.length}종 전체 · 스크롤하거나 검색하세요`;
  }

  if (crossPick) {
    ul.innerHTML = '';
    ul.hidden = true;
    return;
  }
  if (!list.length) {
    ul.innerHTML = `<li class="species-results-empty">‘${esc(q)}’와 맞는 ${WATER_LABEL[form.water]} 어종이 없습니다. 초성(예: ㄱㅇ)이나 다른 이름으로 검색해 보세요.</li>`;
    return;
  }
  ul.innerHTML = list.map((s) => {
    const art = s.caught && s.photo_url ? `<img src="${esc(s.photo_url)}" alt="" loading="lazy">` : renderSilhouette(s.silhouette_key, s.slug);
    return `<li><button type="button" class="species-result" role="option" data-id="${s.id}">
      <span class="sr-art ${s.caught ? 'is-caught' : ''}">${art}</span>
      <span class="sr-info">
        <span class="sr-name">${esc(s.name_ko)}${spMigratoryTag(s)}</span>
        <span class="sr-meta">${esc(s.category)}${s.name_en ? ` · ${esc(s.name_en)}` : ''}</span>
      </span>
      ${s.caught ? `<span class="sr-pb num">${s.pb_cm != null ? `PB ${fmtCm(s.pb_cm)}cm` : `${s.catch_count}마리`}</span>` : ''}
    </button></li>`;
  }).join('');
}

function selectFormSpeciesById(id) {
  const sp = state.species.find((s) => s.id === id);
  if (!sp) return;
  const form = state.form;
  form.species = sp;
  form.water = sp.water_type;
  form.speciesQuery = '';
  form.pbContext = null;
  const view = $('#view-add');
  view.classList.toggle('accent-sea', form.water === 'sea');
  view.classList.toggle('accent-fresh', form.water === 'fresh');
  $$('.water-btn', view).forEach((b) => b.classList.toggle('is-active', b.dataset.water === form.water));
  const input = $('#species-search');
  if (input) input.value = '';
  renderSelectedSpecies();
  renderAiIdentifyCard();
  updateLegalBanner();
  updateAddSummary();
}

function pbHintForForm(sp, len) {
  const ctx = state.form.pbContext || { count: sp.catch_count || 0, pb: sp.pb_cm };
  const count = ctx.count || 0;
  const pb = ctx.pb;
  if (count === 0) {
    return { cls: 'is-first', text: len ? `첫 포획! 첫 기록은 ${fmtCm(len)}cm로 남습니다.` : '첫 포획! 도감에 새로 등록됩니다.' };
  }
  if (len != null && Number.isFinite(len) && len > 0) {
    if (pb == null) return { cls: 'is-record', text: `기록된 체장이 없습니다. 이번 ${fmtCm(len)}cm가 첫 PB가 됩니다.` };
    if (len > pb) return { cls: 'is-record', text: `신기록! 현재 PB ${fmtCm(pb)}cm → 이번 ${fmtCm(len)}cm (+${fmtCm(len - pb)}cm)` };
    return { cls: '', text: `현재 PB ${fmtCm(pb)}cm · 이번 ${fmtCm(len)}cm` };
  }
  return { cls: '', text: `현재 PB ${pb != null ? `${fmtCm(pb)}cm` : '—'} · ${count}마리 기록 · 체장을 입력하면 신기록 여부를 바로 알려 드립니다.` };
}

function updateLegalBanner() {
  const el = $('#legal-banner');
  const form = state.form;
  if (!el || !form) return;
  const sp = form.species;
  if (!sp) { el.hidden = true; el.innerHTML = ''; return; }
  const dateVal = form.caughtAt || '';
  const lenRaw = $('#f-length') ? $('#f-length').value : form.lengthCm;
  const len = parseDecimalInput(lenRaw);
  const ev = evaluateLegal(sp, dateVal, len);

  const items = [];
  ev.warnings.forEach((w) => {
    items.push(`<div class="lb-item">${ICONS.warn}<span><b>${esc(w.title)}</b> · ${esc(w.text)}</span></div>`);
  });
  ev.infos.forEach((inf) => {
    items.push(`<div class="lb-item">${ICONS.info}<span><b>${esc(inf.title)}</b> · ${esc(inf.text)}</span></div>`);
  });
  if (sp.min_size_cm != null && !ev.warnings.some((w) => w.type === 'size')) {
    items.push(`<div class="lb-item">${ICONS.info}<span><b>금지체장</b> · ${esc(withJosa(sp.name_ko, '은/는'))} ${sp.min_size_cm}cm 이하${sp.min_size_note ? ` (${esc(sp.min_size_note)})` : ''} 포획 금지</span></div>`);
  }
  if (!sp.banned_period) {
    items.push(`<div class="lb-item">${ICONS.info}<span><b>금어기</b> · ${sp.water_type === 'sea' ? '전국 공통 금어기 없음' : '전국 공통 금어기 없음 · 지자체 고시 확인'}</span></div>`);
  }
  const hint = pbHintForForm(sp, len);
  if (hint) items.push(`<div class="lb-pb ${hint.cls}">${esc(hint.text)}</div>`);
  items.push('<p class="lb-note">참고용 정보입니다 · 수산자원관리법 시행령 별표와 지자체·해양수산부 최신 고시를 확인하세요.</p>');

  el.className = `legal-banner ${ev.warnings.length ? 'is-warn' : 'is-info'}`;
  el.innerHTML = items.join('');
  el.hidden = false;
}

function addViewSkeleton() {
  const form = state.form;
  const isEdit = form.mode === 'edit';
  return `
  <form id="catch-form" class="form-card add-form accent-${form.water}" novalidate>
    <div class="view-head add-head">
      <div class="add-head-text">
        <span class="add-kicker">${isEdit ? 'FIELD NOTE · EDIT' : 'FIELD NOTE · NEW CATCH'}</span>
        <h1 class="view-title">${isEdit ? '기록 수정' : '조과 등록'}</h1>
        <p class="view-sub">${isEdit ? '내용을 고친 뒤 저장해 주세요.' : '사진을 올리면 촬영일시를 자동으로 채워 드려요.'}</p>
        ${isEdit ? '' : '<p class="add-required-note">* 어종만 필수, 사진 등 나머지 항목은 모두 선택 사항입니다.</p>'}
      </div>
    </div>

    <div class="add-layout">
      <section class="add-card photo-card" aria-label="사진">
        <div class="add-card-head">
          <span class="section-label">사진</span>
          <span class="add-step">01</span>
        </div>
        <input id="photo-input" class="visually-hidden" type="file" accept="image/*,.heic,.heif">
        <label for="photo-input" id="photo-drop" class="photo-drop">
          <span class="photo-drop-icon">${ICONS.camera}</span>
          <span class="photo-drop-title">사진 선택</span>
          <span class="photo-drop-hint">EXIF 촬영일시 자동 입력 · HEIC 자동 변환</span>
        </label>
        <div id="photo-preview-box" class="photo-preview" hidden>
          <img id="photo-preview-img" alt="선택한 사진 미리보기">
          <div class="photo-preview-actions">
            <label for="photo-input" class="btn btn-outline btn-sm">사진 바꾸기</label>
            <button type="button" id="photo-remove" class="btn btn-quiet btn-sm">사진 빼기</button>
          </div>
        </div>
        <p id="photo-status" class="photo-status" hidden></p>
      </section>
      <section class="add-card ai-card-wrap${form.photoBlob ? '' : ' is-tip-only'}" aria-label="AI 어종 판별">
        <div class="add-card-head">
          <span class="section-label">AI 어종 판별</span>
          <span class="add-card-head-right">
            <label class="switch ai-auto-switch" title="사진을 고르면 AI가 자동으로 어종을 판별합니다">
              <span class="ai-auto-label">자동 판별</span>
              <input id="ai-auto-toggle" type="checkbox" role="switch" aria-label="AI 자동 판별" aria-checked="${isAiAutoEnabled() ? 'true' : 'false'}" ${isAiAutoEnabled() ? 'checked' : ''}>
              <span class="switch-track" aria-hidden="true"></span>
            </label>
            <span class="add-step">AI</span>
          </span>
        </div>
        <div id="ai-identify" class="ai-identify" hidden></div>
        <p id="ai-identify-tip" class="ai-tip">사진을 올리고 켜면 AI 어종 후보를 추천해요.</p>
      </section>
      <section class="add-card" aria-label="수역과 어종">
        <div class="add-card-head">
          <span class="section-label">수역 · 어종</span>
          <span class="add-step">02</span>
        </div>
        <div class="add-field-block">
          <span class="section-label sub-label">바다 / 민물</span>
          <div class="water-switch compact" role="group" aria-label="바다/민물 선택">
            <button type="button" class="water-btn ${form.water === 'sea' ? 'is-active' : ''}" data-water="sea">바다</button>
            <button type="button" class="water-btn ${form.water === 'fresh' ? 'is-active' : ''}" data-water="fresh">민물</button>
          </div>
        </div>
        <div class="add-field-block">
          <label class="section-label sub-label" for="species-search">어종</label>
          <div id="selected-species" class="selected-species" hidden></div>
          <div id="species-search-box" class="search-box">
            <span class="search-icon" aria-hidden="true">${ICONS.search}</span>
            <input id="species-search" class="input search-input" type="search" placeholder="어종명 검색 (초성 가능 · 예: ㄱㅇ)" autocomplete="off" enterkeyhint="search">
          </div>
          <p id="species-results-hint" class="species-results-hint" hidden></p>
          <ul id="species-results" class="species-results" role="listbox" aria-label="어종 검색 결과"></ul>
          <div id="species-cross-hint" class="cross-water-hint" hidden></div>
          <button type="button" id="species-add-custom" class="species-add-custom" hidden>찾는 어종이 없나요? <b>새 어종 직접 추가</b></button>
        </div>
      </section>

      <div id="legal-banner" class="legal-banner" hidden></div>

      <section class="add-card" aria-label="촬영 일시와 크기">
        <div class="add-card-head">
          <span class="section-label">촬영 일시 · 크기</span>
          <span class="add-step">03</span>
        </div>
        <div class="add-field-block">
          <label class="section-label sub-label" for="f-caught-at">날짜 · 시간</label>
          <button type="button" id="f-caught-at" class="input cdrop-trigger datetime-trigger num" aria-haspopup="dialog" aria-label="날짜 · 시간 선택">
            <span class="cdrop-label" id="f-caught-at-label-text"></span>
            <svg class="cdrop-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
          </button>
        </div>
        <div class="field-grid two">
          <div class="field">
            <label class="section-label sub-label" for="f-length">체장 (cm)</label>
            <input id="f-length" class="input num" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="예: 32.5" aria-describedby="f-length-error" value="${esc(form.lengthCm)}">
            <p id="f-length-error" class="field-error" role="alert" hidden></p>
          </div>
          <div class="field">
            <label class="section-label sub-label" for="f-weight">무게 (kg) <span class="optional">선택</span></label>
            <input id="f-weight" class="input num" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="예: 0.8" aria-describedby="f-weight-error" value="${esc(form.weightKg)}">
            <p id="f-weight-error" class="field-error" role="alert" hidden></p>
          </div>
        </div>
      </section>

      <section class="add-card" aria-label="포인트와 메모">
        <div class="add-card-head">
          <span class="section-label">포인트 · 메모</span>
          <span class="add-step">04</span>
        </div>
        <div class="add-field-block">
          <label class="section-label sub-label" for="f-spot">포인트명</label>
          <div class="suggest-field">
            <input id="f-spot" class="input" type="text" maxlength="80" placeholder="예: 시화방조제, 영흥도 진두항" autocomplete="off" value="${esc(form.spotName)}">
            <div id="f-spot-suggest" class="inline-suggest" role="listbox" aria-label="포인트 추천" hidden></div>
          </div>
        </div>
        <div class="add-field-block">
          <label class="section-label sub-label" for="f-memo">메모 <span class="optional">선택</span></label>
          <textarea id="f-memo" class="input textarea" rows="3" maxlength="1000" placeholder="날씨, 조황, 메모 등">${esc(form.memo)}</textarea>
        </div>
      </section>

      <section class="add-card add-summary-card" aria-label="등록 요약">
        <div class="add-card-head">
          <span class="section-label">등록 요약</span>
          <span class="add-step">${isEdit ? 'EDIT' : 'SUMMARY'}</span>
        </div>
        <div id="raid-link-banner" class="raid-link-banner" hidden></div>
        <dl class="add-summary" id="add-summary"></dl>
        <p id="form-error" class="form-error" role="alert" hidden></p>
        <div class="form-actions add-actions">
          <button type="submit" id="catch-submit" class="btn btn-primary btn-block btn-lg">${isEdit ? '수정 저장하기' : '도감에 등록하기'}</button>
          ${isEdit ? '<button type="button" id="catch-cancel" class="btn btn-quiet btn-block">수정 취소</button>' : ''}
        </div>
      </section>
    </div>
  </form>`;
}

function addSummaryRowHtml(label, valueHtml) {
  return `<div class="sum-row"><dt>${label}</dt><dd>${valueHtml}</dd></div>`;
}

// 좌측(데스크톱)/하단(모바일) ‘등록 요약’ 카드 — 입력 즉시 실시간 반영
function updateAddSummary() {
  const form = state.form;
  const dl = $('#add-summary');
  if (!form || !dl) return;
  const waterTxt = form.water === 'fresh' ? '민물' : '바다';
  const sp = form.species;
  const spTxt = sp ? esc(sp.name_ko) : '<span class="sum-empty">선택 전</span>';
  const caughtRaw = String(form.caughtAt || '').slice(0, 16);
  const atTxt = CAUGHT_AT_RE.test(caughtRaw) ? formatCaughtAtDisplay(caughtRaw) : '';
  const lenRaw = ($('#f-length') && $('#f-length').value !== undefined) ? $('#f-length').value : form.lengthCm;
  const weightRaw = ($('#f-weight') && $('#f-weight').value !== undefined) ? $('#f-weight').value : form.weightKg;
  const spotRaw = ($('#f-spot') && $('#f-spot').value !== undefined) ? $('#f-spot').value : form.spotName;
  const lenNum = parseDecimalInput(lenRaw);
  const wtNum = parseDecimalInput(weightRaw);
  const lenTxt = lenNum != null && Number.isFinite(lenNum) && lenNum > 0 ? `${fmtCm(lenNum)}cm` : '<span class="sum-empty">—</span>';
  const wtTxt = wtNum != null && Number.isFinite(wtNum) && wtNum > 0 ? ` · ${fmtKg(wtNum)}kg` : '';
  const spotTxt = String(spotRaw || '').trim() ? esc(String(spotRaw).trim()) : '<span class="sum-empty">—</span>';
  let html = '';
  html += addSummaryRowHtml('수역', `<span class="sum-chip ${form.water}">${waterTxt}</span>`);
  html += addSummaryRowHtml('어종', spTxt);
  html += addSummaryRowHtml('촬영 일시', atTxt ? `<span class="num">${esc(atTxt)}</span>` : '<span class="sum-empty">선택 전</span>');
  html += addSummaryRowHtml('체장', `<span class="num">${lenTxt}${wtTxt}</span>`);
  html += addSummaryRowHtml('포인트', spotTxt);
  if (form.raid) {
    html += addSummaryRowHtml('연계 레이드', `<a class="sum-raid-link" href="#/raids/${form.raid.id}">${esc(form.raid.title)}</a>`);
  }
  dl.innerHTML = html;

  const banner = $('#raid-link-banner');
  if (banner) {
    if (form.raid) {
      banner.hidden = false;
      banner.classList.remove('is-error');
      banner.innerHTML = `<span class="rl-chip-label">레이드 연계</span><b class="rl-chip-title">${esc(form.raid.title)}</b><span class="rl-chip-code num">${esc(form.raid.code)}</span><span class="rl-chip-note">등록하면 개인 도감과 레이드에 동시에 반영됩니다</span>`;
    } else if (form.raidError) {
      banner.hidden = false;
      banner.classList.add('is-error');
      banner.innerHTML = `<span class="rl-chip-label">레이드 연계</span><span class="rl-chip-note">${esc(form.raidError)}</span>`;
    } else {
      banner.hidden = true;
      banner.innerHTML = '';
    }
  }
}

function renderAddView() {
  const view = $('#view-add');
  const form = state.form;
  view.classList.toggle('accent-sea', form.water === 'sea');
  view.classList.toggle('accent-fresh', form.water === 'fresh');
  view.innerHTML = `<div class="wrap">${addViewSkeleton()}</div>`;
  bindAddEvents();
  updateCaughtAtDisplay();
  renderPhotoPreview();
  renderAiIdentifyCard();
  renderSelectedSpecies();
  renderFormSpeciesResults();
  updateLegalBanner();
  updateAddSummary();
  setupFormSuggestions();
  if (form.photoMeta || form.photoExisting) {
    // restore photo status caption after re-render is not needed; keep clean
  }
}

async function ensureCatchSpots() {
  if (!state.catchSpots.length) {
    try {
      const res = await api('/api/catches?limit=1');
      state.catchSpots = res.spots || [];
    } catch { /* ignore */ }
  }
}

function setupFormSuggestions() {
  const view = $('#view-add');
  if (!view) return;
  const spotInput = $('#f-spot', view);
  if (spotInput) {
    const spotSuggest = attachInlineSuggest({
      input: spotInput,
      panel: $('#f-spot-suggest', view),
      getItems: () => state.catchSpots,
    });
    view.__spotSuggest = spotSuggest;
    ensureCatchSpots().then(() => spotSuggest.refresh());
  }
}

function bindAddEvents() {
  const view = $('#view-add');
  const form = state.form;
  const formEl = $('#catch-form', view);

  formEl.addEventListener('submit', onSubmitCatch);
  const cancelBtn = $('#catch-cancel', view);
  if (cancelBtn) cancelBtn.addEventListener('click', () => { location.hash = '#/records'; });

  // photo
  const photoInput = $('#photo-input', view);
  photoInput.addEventListener('change', () => {
    const file = photoInput.files && photoInput.files[0];
    if (file) handlePhotoFile(file);
    photoInput.value = '';
  });
  $('#photo-remove', view).addEventListener('click', () => {
    if (form.photoPreviewUrl && !form.photoExisting) URL.revokeObjectURL(form.photoPreviewUrl);
    form.photoBlob = null;
    form.photoKey = null;
    form.photoPreviewUrl = null;
    form.photoExisting = false;
    form.photoMeta = null;
    renderPhotoPreview();
    resetAiIdentify();
    photoStatus('');
  });

  // AI 어종 판별 카드 — 후보 탭 선택 · 다시 판별 · 새 어종 추가 · 제외 초기화
  const aiBox = $('#ai-identify', view);
  if (aiBox) aiBox.addEventListener('click', (e) => {
    const retryBtn = e.target.closest('[data-ai-action="retry"]');
    if (retryBtn) {
      if (!form.photoBlob) return;
      // '다시 판별' — 지금까지 보여 준 후보를 제외 목록에 누적해 다음 판별에서 다시 추천하지 않게 한다.
      if (form.ai && form.ai.status === 'done') collectAiExcludedFromResult(form);
      startAiIdentify();
      return;
    }
    const resetExcl = e.target.closest('[data-ai-action="reset-excluded"]');
    if (resetExcl) {
      form.aiExcludedIds = [];
      form.aiExcludedNames = [];
      renderAiIdentifyCard();
      toast('제외한 후보를 초기화했습니다.');
      return;
    }
    const addNew = e.target.closest('[data-ai-action="new-species"]');
    if (addNew) {
      openNewSpeciesModal({
        defaultWater: form.water,
        defaultName: addNew.dataset.aiName || '',
        onCreated: (item) => selectFormSpeciesById(item.id),
      });
      return;
    }
    const cand = e.target.closest('[data-ai-cand]');
    if (cand) {
      const id = Number(cand.dataset.aiCand);
      if (Number.isFinite(id)) selectFormSpeciesById(id);
    }
  });

  // AI 자동 판별 ON/OFF 토글 — localStorage['fdx_ai_auto'] 에 저장
  const aiAutoToggle = $('#ai-auto-toggle', view);
  if (aiAutoToggle) aiAutoToggle.addEventListener('change', () => {
    const on = !!aiAutoToggle.checked;
    aiAutoToggle.setAttribute('aria-checked', on ? 'true' : 'false');
    setAiAutoEnabled(on);
    if (on && form.photoBlob && form.ai && (form.ai.status === 'paused' || form.ai.status === 'idle')) startAiIdentify();
  });

  // water
  $$('.water-btn', view).forEach((btn) => {
    btn.addEventListener('click', () => {
      const w = btn.dataset.water;
      if (form.water === w) return;
      form.water = w;
      form.species = null;
      form.pbContext = null;
      view.classList.toggle('accent-sea', w === 'sea');
      view.classList.toggle('accent-fresh', w === 'fresh');
      $$('.water-btn', view).forEach((b) => b.classList.toggle('is-active', b.dataset.water === w));
      renderSelectedSpecies();
      renderAiIdentifyCard();
      renderFormSpeciesResults();
      updateLegalBanner();
      updateAddSummary();
    });
  });

  // species search
  const speciesSearch = $('#species-search', view);
  speciesSearch.addEventListener('input', () => {
    form.speciesQuery = speciesSearch.value;
    renderFormSpeciesResults();
  });
  speciesSearch.addEventListener('focus', () => renderFormSpeciesResults());
  $('#species-results', view).addEventListener('click', (e) => {
    const btn = e.target.closest('.species-result');
    if (btn) selectFormSpeciesById(Number(btn.dataset.id));
  });
  // 반대 수역 교차 검색 — 바로 선택 버튼(수역 자동 전환 + 선택 완료) · 전환 링크
  $('#species-cross-hint', view).addEventListener('click', (e) => {
    const pick = e.target.closest('[data-cross-id]');
    if (pick) { selectFormSpeciesById(Number(pick.dataset.crossId)); return; }
    const go = e.target.closest('#species-cross-btn');
    if (!go) return;
    const w = go.dataset.crossWater;
    if (w !== 'sea' && w !== 'fresh') return;
    form.water = w;
    form.pbContext = null;
    view.classList.toggle('accent-sea', w === 'sea');
    view.classList.toggle('accent-fresh', w === 'fresh');
    $$('.water-btn', view).forEach((b) => b.classList.toggle('is-active', b.dataset.water === w));
    renderSelectedSpecies();
    renderAiIdentifyCard();
    renderFormSpeciesResults();
    updateLegalBanner();
    updateAddSummary();
  });
  const addCustomBtn = $('#species-add-custom', view);
  if (addCustomBtn) addCustomBtn.addEventListener('click', () => {
    openNewSpeciesModal({
      defaultWater: form.water,
      onCreated: (item) => {
        selectFormSpeciesById(item.id);
      },
    });
  });

  // 날짜 · 시간: 네이티브 datetime-local 대신 커스텀 피커 모달
  const caughtAtBtn = $('#f-caught-at', view);
  if (caughtAtBtn) caughtAtBtn.addEventListener('click', () => {
    openDateTimePicker({
      initial: form.caughtAt,
      onApply: (val) => {
        form.caughtAt = val;
        updateCaughtAtDisplay();
        updateLegalBanner();
        updateAddSummary();
      },
    });
  });
  // 숫자 입력(체장·무게·위도·경도) — type=text + 실시간 정제(문자·한글·특수문자·중복 소수점·중간 '-' 차단) + 범위 안내
  attachDecimalInput($('#f-length', view), {
    allowNegative: false, maxDecimals: 1, min: 0.1, max: 300,
    rangeMessage: '체장은 0보다 크고 300cm 이하로 입력해 주세요.',
    errorEl: $('#f-length-error', view),
    onInput: (v) => { form.lengthCm = v; updateLegalBanner(); updateAddSummary(); },
  });
  attachDecimalInput($('#f-weight', view), {
    allowNegative: false, maxDecimals: 2, min: 0.01, max: 500,
    rangeMessage: '무게는 0보다 크고 500kg 이하로 입력해 주세요.',
    errorEl: $('#f-weight-error', view),
    onInput: (v) => { form.weightKg = v; updateAddSummary(); },
  });
  $('#f-spot', view).addEventListener('input', (e) => { form.spotName = e.target.value; updateAddSummary(); });
  $('#f-memo', view).addEventListener('input', (e) => { form.memo = e.target.value; });

  // 처분(포획/방생) 선택 UI 는 제거됨 — 저장 시 서버 기본값('kept')으로 저장된다.

}

/* 사진: HEIC 감지·자동 변환 → EXIF 파싱 → 리사이즈(1200px, 0.82 WebP/JPEG, 700KB 가드) */

// 삼성 갤럭시 '고효율 사진' 등 HEIC/HEIF — 안드로이드 크롬은 네이티브 디코딩을 못 한다.
const HEIC_MIME_RE = /^image\/hei[cf]/i;
const HEIC_EXT_RE = /\.(?:heic|heif)$/i;
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);
const HEIC_FAIL_MESSAGE = 'HEIC(고효율) 사진 변환에 실패했습니다. 다른 사진(JPG/PNG)을 선택하거나 카메라 설정 → 고효율 사진 끄기를 이용해 주세요.';

function asciiAt(bytes, start, len) {
  let out = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

// 매직 바이트로 실제 이미지 형식 추정 — 안드로이드 파일 선택기는 file.type 이 빈 문자열("")이거나
// 실제 바이트와 다른 값(예: HEIC 인데 image/jpeg)을 주는 경우가 잦다. 항상 실제 바이트가 우선이다.
function sniffImageBytes(bytes) {
  if (!bytes || bytes.length < 4) return null;
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return { kind: 'jpeg', mime: 'image/jpeg' };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return { kind: 'png', mime: 'image/png' };
  if (bytes.length >= 12 && asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') return { kind: 'webp', mime: 'image/webp' };
  if (bytes.length >= 6 && asciiAt(bytes, 0, 4) === 'GIF8') return { kind: 'gif', mime: 'image/gif' };
  if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4).toLowerCase();
    if (HEIC_BRANDS.has(brand)) return { kind: 'heic', mime: 'image/heic', brand };
  }
  return null;
}

function hexBytesHex(bytes, n = 8) {
  if (!bytes || !bytes.length) return 'none';
  const len = Math.min(n, bytes.length);
  let out = '';
  for (let i = 0; i < len; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function errorTag(err) {
  if (!err) return 'error';
  if (typeof err.code === 'string' && err.code) return err.code;
  if (err.name && err.name !== 'Error') return err.name;
  return 'error';
}

function makeMemoryBlob(buf, type, name) {
  const mime = type || 'application/octet-stream';
  if (name) {
    try { return new File([buf], name, { type: mime }); } catch { /* Blob 폴백 */ }
  }
  return new Blob([buf], { type: mime });
}

// MIME(heic/heif) · 확장자(.heic/.heif) · 매직 바이트(ftyp+브랜드) 3중 HEIC 감지.
// 매직 바이트가 HEIC/mif1/heix 이면 file.type 이 image/jpeg 여도 무조건 HEIC 로 본다.
async function inspectPhotoFile(file, rawBytes) {
  const name = String((file && file.name) || '').toLowerCase();
  const type = String((file && file.type) || '').toLowerCase();
  let head = rawBytes ? rawBytes.subarray(0, 64) : null;
  if (!head) {
    try { head = new Uint8Array(await file.slice(0, 64).arrayBuffer()); } catch { /* ignore */ }
  }
  const sniff = sniffImageBytes(head);
  const magicHeic = !!(sniff && sniff.kind === 'heic');
  const isHeic = magicHeic || HEIC_MIME_RE.test(type) || HEIC_EXT_RE.test(name);
  let mime = null;
  if (!isHeic) {
    if (sniff && sniff.kind !== 'heic') mime = sniff.mime; // 실제 매직 바이트 우선
    else if (type.startsWith('image/')) mime = type;
  }
  return { isHeic, magicHeic, mime, sniff, type, headHex: hexBytesHex(head, 8) };
}

function fileSizeLabel(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(n / 1024))}KB`;
}

function describePhotoFile(file, info) {
  const raw = (info && (info.type || info.mime)) || file.type || (info && info.sniff && info.sniff.mime) || '';
  return `형식: ${raw || '알 수 없음'} · 크기: ${fileSizeLabel(file.size)}`;
}

function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message || 'timeout')), ms);
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

// heic-to CSP 빌드(libheif asm.js, 약 3.2MB)는 HEIC 사진을 고를 때만 동적 import — 일반 사용자 로딩 영향 0
// (eval/new Function 없이 동작하는 CSP 빌드라 script-src 'self' 를 그대로 유지한다. worker-src blob: 필요)
const HEIC_CONVERTER_URL = '/vendor/heic-to.csp.js?v=20261229c';
let heicToModule = null;
function loadHeicTo() {
  if (!heicToModule) {
    heicToModule = import(HEIC_CONVERTER_URL).catch((err) => { heicToModule = null; throw err; });
  }
  return heicToModule;
}

async function convertHeicToJpeg(file, origName) {
  const mod = await withTimeout(loadHeicTo(), 20000, 'heic converter load timeout');
  const out = await withTimeout(mod.heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }), 60000, 'heic conversion timeout');
  const blob = Array.isArray(out) ? out[0] : out;
  if (!blob || !blob.size) throw new Error('empty heic output');
  const base = String((file && file.name) || origName || 'photo').replace(HEIC_EXT_RE, '') || 'photo';
  const type = blob.type || 'image/jpeg';
  try {
    return new File([blob], `${base}.jpg`, { type });
  } catch {
    return new Blob([blob], { type });
  }
}

function loadImageElement(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    let settled = false;
    const cleanup = () => { try { URL.revokeObjectURL(url); } catch { /* ignore */ } };
    img.onload = async () => {
      if (settled) return;
      settled = true;
      // 가능하면 decode() 로 디코드 완료를 보장 — 실패해도 onload 결과는 그대로 사용한다.
      if (typeof img.decode === 'function') { try { await img.decode(); } catch { /* ignore */ } }
      cleanup();
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const e = new Error('image element decode failed');
      e.code = 'error';
      reject(e);
    };
    img.src = url;
  });
}

function loadImageElementFromDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        const e = new Error('image dataurl decode failed');
        e.code = 'error';
        reject(e);
      };
      img.src = String(reader.result || '');
    };
    reader.onerror = () => {
      const e = new Error('FileReader failed');
      e.code = (reader.error && reader.error.name) || 'reader';
      reject(e);
    };
    reader.readAsDataURL(file);
  });
}

// JPEG 앞/뒤에 모션포토(MP4)·Ultra-HDR/MPF 잡데이터가 붙은 경우 FF D8 ~ 마지막 FF D9 구간만 잘라낸다.
async function slicePureJpegBlob(blob) {
  let buf;
  try { buf = new Uint8Array(await blob.arrayBuffer()); } catch { return null; }
  if (buf.length < 4) return null;
  let start = -1;
  for (let i = 0; i + 2 < buf.length; i++) {
    if (buf[i] === 0xFF && buf[i + 1] === 0xD8 && buf[i + 2] === 0xFF) { start = i; break; }
  }
  if (start < 0) return null;
  let end = -1;
  for (let i = buf.length - 2; i >= start; i--) {
    if (buf[i] === 0xFF && buf[i + 1] === 0xD9) { end = i + 2; break; }
  }
  if (end <= start + 3) return null;
  return new Blob([buf.subarray(start, end)], { type: 'image/jpeg' });
}

// 다단계 폴백: createImageBitmap(축소+방향 → 축소 → 옵션 없음) → Image(objectURL) → FileReader(dataURL)
// → 실패 시 순수 JPEG(FF D8~FF D9) 구간으로 한 번 더 createImageBitmap/Image 시도.
// 모든 시도의 원인을 errors[] 에 짧게 모아 최종 진단 문구('원인:')에 쓴다.
async function loadImageSource(blob) {
  const errors = [];
  const seen = new Set();
  const record = (kind, err) => {
    const label = `${kind}:${errorTag(err)}`;
    if (!seen.has(label)) { seen.add(label); errors.push(label); }
  };
  const validSource = (src) => {
    const w = (src && (src.width || src.naturalWidth)) || 0;
    const h = (src && (src.height || src.naturalHeight)) || 0;
    if (!w || !h) {
      if (src && src.close) { try { src.close(); } catch { /* ignore */ } }
      const e = new Error('decoded image has zero size');
      e.code = 'zero-size';
      throw e;
    }
    return src;
  };
  const run = async (kind, fn) => {
    try { return validSource(await fn()); }
    catch (err) { record(kind, err); return null; }
  };

  const hasCib = typeof createImageBitmap === 'function';
  const isLarge = (blob.size || 0) >= 2 * 1024 * 1024;
  let src = null;
  if (hasCib) {
    // 큰 사진(≥2MB): 50MP·200MP 원본의 OOM/디코더 한도를 피하도록 축소 디코딩을 먼저 시도한다.
    if (isLarge) {
      src = await run('cib', () => createImageBitmap(blob, { imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'high' }));
      if (!src) src = await run('cib', () => createImageBitmap(blob, { resizeWidth: 1600 }));
    }
    // 작은 사진은 resizeWidth 가 원본을 확대(upscale)할 수 있으므로 방향 보정만 하는 디코드를 먼저 시도한다.
    if (!src) src = await run('cib', () => createImageBitmap(blob, { imageOrientation: 'from-image' }));
    if (!src) src = await run('cib', () => createImageBitmap(blob));
    if (!src && !isLarge) src = await run('cib', () => createImageBitmap(blob, { imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'high' }));
  }
  if (!src) src = await run('img', () => loadImageElement(blob));
  if (!src) src = await run('dataurl', () => loadImageElementFromDataUrl(blob));

  // JPG 인데 앞/뒤 모션포토 등 잡데이터·Ultra-HDR/MPF 로 실패했다면 순수 JPEG 구간으로 재시도
  if (!src && blob.type === 'image/jpeg') {
    const pure = await slicePureJpegBlob(blob);
    if (pure && pure.size && pure.size < blob.size) {
      if (hasCib) src = await run('jpeg-cib', () => createImageBitmap(pure, { imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'high' }));
      if (!src && hasCib) src = await run('jpeg-cib', () => createImageBitmap(pure));
      if (!src) src = await run('jpeg-img', () => loadImageElement(pure));
      if (!src) src = await run('jpeg-dataurl', () => loadImageElementFromDataUrl(pure));
    } else if (!pure) {
      record('jpeg-slice', Object.assign(new Error('no jpeg markers'), { code: 'no-markers' }));
    }
  }

  if (src) return src;
  const e = new Error('decode failed');
  e.name = 'DecodeError';
  e.diagnostics = errors;
  throw e;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    try { canvas.toBlob((b) => resolve(b), type, quality); } catch { resolve(null); }
  });
}

function dataUrlToBlob(dataUrl) {
  const s = String(dataUrl || '');
  const comma = s.indexOf(',');
  if (comma < 0) return null;
  const mime = (/^data:([^;,]+)/.exec(s) || [])[1] || 'image/jpeg';
  try {
    const bin = atob(s.slice(comma + 1));
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  } catch { return null; }
}

// toBlob 이 null/실패하거나 WebView 가 막으면 canvas.toDataURL → Blob 으로 인코딩 폴백
async function encodeCanvasBlob(canvas, type, quality) {
  const blob = await canvasToBlob(canvas, type, quality);
  if (blob && blob.size) return blob;
  try {
    const out = dataUrlToBlob(canvas.toDataURL(type, quality));
    return out && out.size ? out : null;
  } catch { return null; }
}

async function resizeImageFile(file, maxSide = 1200, quality = 0.82) {
  const src = await loadImageSource(file);
  const sw = (src && (src.width || src.naturalWidth)) || 0;
  const sh = (src && (src.height || src.naturalHeight)) || 0;
  if (!sw || !sh) {
    if (src && src.close) { try { src.close(); } catch { /* ignore */ } }
    const e = new Error('decoded image has zero size');
    e.diagnostics = ['size:zero'];
    throw e;
  }
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, w, h);
  }
  if (src.close) { try { src.close(); } catch { /* ignore */ } }

  if (!ctx) {
    // 2d 컨텍스트가 없는 WebView — toDataURL(JPEG) → Blob 폴백까지 시도하고, 그래도 없으면 진단 오류
    try {
      const fallback = dataUrlToBlob(canvas.toDataURL('image/jpeg', quality));
      if (fallback && fallback.size) return { blob: fallback, width: w, height: h, quality };
    } catch { /* ignore */ }
    const e = new Error('canvas 2d context unavailable');
    e.diagnostics = ['canvas:no-ctx'];
    throw e;
  }

  let type = 'image/webp';
  let q = quality;
  let blob = await encodeCanvasBlob(canvas, type, q);
  if (!blob || blob.type !== 'image/webp') {
    type = 'image/jpeg';
    blob = await encodeCanvasBlob(canvas, type, q);
  }
  while (blob && blob.size > 700 * 1024 && q > 0.4) {
    q = Math.round((q - 0.12) * 100) / 100;
    const next = await encodeCanvasBlob(canvas, type, q);
    if (next) blob = next;
  }
  if (!blob || !blob.size) {
    const e = new Error('photo encode failed');
    e.diagnostics = ['encode:failed'];
    throw e;
  }
  return { blob, width: w, height: h, quality: q };
}

async function handlePhotoFile(file) {
  const form = state.form;
  photoStatus('사진을 준비하는 중…');

  // 안드로이드 크롬(삼성 갤러리 포토피커)의 content:// 핸들은 같은 File 을 여러 번 읽으면
  // 끊기거나 NotReadableError 가 날 수 있다. 맨 앞에서 딱 한 번만 메모리로 복사해 두고
  // 스니핑·EXIF·HEIC 변환·디코드가 모두 이 복사본만 사용한다.
  let rawBuf = null;
  try { rawBuf = await file.arrayBuffer(); } catch (err) {
    console.warn('[photo] 원본 File 읽기 실패 — file 폴백', err);
  }
  const rawBytes = rawBuf ? new Uint8Array(rawBuf) : null;

  let info = { isHeic: false, magicHeic: false, mime: file.type || '', sniff: null, type: String(file.type || '').toLowerCase(), headHex: rawBytes ? hexBytesHex(rawBytes, 8) : 'none' };
  try { info = await inspectPhotoFile(file, rawBytes); } catch { /* ignore */ }

  const memType = info.isHeic ? 'image/heic' : (info.mime || file.type || 'application/octet-stream');
  const rawBlob = rawBuf ? makeMemoryBlob(rawBuf, memType, file.name) : file;
  let source = rawBlob;
  let convertedFromHeic = false;
  if (info.isHeic) {
    if (info.magicHeic && !HEIC_MIME_RE.test(info.type) && !HEIC_EXT_RE.test(String(file.name || ''))) {
      console.info('[photo] MIME 은 JPEG 이지만 매직 바이트가 HEIC — HEIC 로 변환');
    }
    photoStatus('HEIC(고효율) 사진을 JPG로 변환하는 중…');
    try {
      source = await convertHeicToJpeg(rawBlob, file.name);
      convertedFromHeic = true;
    } catch (err) {
      console.warn('[photo] HEIC 변환 실패', err);
      photoStatus(HEIC_FAIL_MESSAGE, true);
      return;
    }
  } else if (!info.mime || !info.mime.startsWith('image/')) {
    photoStatus(`이미지 파일만 선택할 수 있습니다. (${describePhotoFile(file, info)})`, true);
    return;
  } else if (rawBlob.type !== info.mime) {
    // file.type 이 빈 문자열("")이거나 실제 바이트와 다르면 추정 MIME 로 감싸 디코더에 넘긴다.
    source = makeMemoryBlob(rawBuf, info.mime, file.name);
  }

  form.ai = initialAiState();
  // 새 사진으로 바꾸면 제외 후보 목록은 자동 초기화된다.
  form.aiExcludedIds = [];
  form.aiExcludedNames = [];
  aiRequestSeq += 1;
  // EXIF 는 HEIC 원본도 포함해 메모리 복사본(exifBlob)에서 읽는다 — content:// 핸들 재사용 방지.
  // JPEG 는 APP1, HEIC 는 ISO BMFF 의 Exif 아이템에서 촬영일시만 찾는다 (exif.js · 위치(GPS) 판독은 제거됨).
  let exif = { found: false, dateTime: null };
  {
    const exifBlob = rawBuf ? new Blob([rawBuf], { type: info.isHeic ? 'image/heic' : (info.mime || 'image/jpeg') }) : file;
    try { exif = await readExifFromFile(exifBlob); } catch { exif = { found: false, dateTime: null }; }
  }

  const exifParts = [];
  if (exif.dateTime) {
    form.caughtAt = exif.dateTime;
    updateCaughtAtDisplay();
    exifParts.push(`촬영일시 ${exif.dateTime.replace('T', ' ')}`);
  }

  let resized;
  try {
    resized = await resizeImageFile(source);
  } catch (err) {
    console.warn('[photo] 이미지 디코드 실패', err);
    const diag = Array.isArray(err && err.diagnostics) ? err.diagnostics.filter(Boolean) : [];
    const reasonBits = [diag.length ? diag.join(' / ') : errorTag(err), `매직 ${(info && info.headHex) || 'none'}`];
    const shortReason = reasonBits.join(' · ').slice(0, 200);
    photoStatus(`이미지를 읽지 못했습니다. (${describePhotoFile(file, info)} · 원인: ${shortReason}) 다른 사진(JPG/PNG)을 선택하거나 사진 없이 그대로 등록할 수 있습니다.`, true);
    return;
  }
  if (form.photoPreviewUrl && !form.photoExisting) URL.revokeObjectURL(form.photoPreviewUrl);
  form.photoBlob = resized.blob;
  form.photoKey = null;
  form.photoExisting = false;
  form.photoMeta = { width: resized.width, height: resized.height, bytes: resized.blob.size };
  form.photoPreviewUrl = URL.createObjectURL(resized.blob);
  renderPhotoPreview();

  const kb = resized.blob.size >= 1024 ? `${Math.round(resized.blob.size / 1024)}KB` : `${resized.blob.size}B`;
  const parts = [];
  if (convertedFromHeic) parts.push('HEIC 사진을 JPG로 자동 변환');
  if (exifParts.length) parts.push(`EXIF에서 ${exifParts.join(' · ')} 불러옴`);
  parts.push(`${resized.width}×${resized.height}`, kb);
  photoStatus(parts.join(' · '));
  updateLegalBanner();
  updateAddSummary();
  if (isAiAutoEnabled()) {
    startAiIdentify();
  } else {
    // 자동 판별 OFF — 자동 호출 없이 수동 판별 버튼만 보여 준다.
    form.ai = { status: 'paused', result: null, error: '', code: '' };
    renderAiIdentifyCard();
  }
}

async function uploadPhotoBlob(blob) {
  const fd = new FormData();
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  fd.append('file', blob, `catch.${ext}`);
  const res = await api('/api/photos', { method: 'POST', body: fd });
  return res.key;
}

async function mountAdd(params) {
  const view = $('#view-add');
  const editId = params.get('edit');
  const slug = params.get('species');

  if (editId) {
    view.className = 'view';
    view.innerHTML = '<div class="wrap"><div class="empty-state">기록을 불러오는 중…</div></div>';
    try {
      const res = await api(`/api/catches/${encodeURIComponent(editId)}`);
      const c = res.item;
      let sp = state.species.find((s) => s.id === c.species_id);
      if (!sp) {
        sp = {
          id: c.species_id, slug: c.species_slug, name_ko: c.species_name, name_en: c.species_name_en || '',
          water_type: c.water_type, category: c.category, silhouette_key: c.silhouette_key,
          min_size_cm: c.min_size_cm, min_size_note: c.min_size_note || '', typical_bait: '',
          banned_period: '', ban_start_mmdd: null, ban_end_mmdd: null, catch_count: 0, pb_cm: null,
        };
      }
      const form = newFormState({ species: sp, editId: Number(editId) });
      Object.assign(form, {
        water: sp.water_type,
        caughtAt: normalizeDatetimeLocal(c.caught_at),
        lengthCm: c.length_cm != null ? String(c.length_cm) : '',
        weightKg: c.weight_kg != null ? String(c.weight_kg) : '',
        bait: c.bait || '',
        spotName: c.spot_name || '',
        lat: c.lat,
        lng: c.lng,
        disposition: c.disposition || 'kept',
        memo: c.memo || '',
        photoKey: c.photo_key || null,
        photoPreviewUrl: c.photo_url || null,
        photoExisting: !!c.photo_key,
      });
      state.form = form;
      try {
        const det = await api(`/api/species/${encodeURIComponent(sp.slug)}`);
        const others = (det.item.history || []).filter((h) => h.id !== Number(editId));
        const lens = others.map((h) => h.length_cm).filter((v) => v != null);
        form.pbContext = { count: others.length, pb: lens.length ? Math.max(...lens) : null };
      } catch { /* ignore */ }
      renderAddView();
    } catch (err) {
      view.innerHTML = `<div class="wrap"><div class="empty-state"><strong>기록을 불러오지 못했습니다</strong>${esc(err.message)}
        <div style="margin-top:14px"><a class="btn btn-outline" href="#/records">기록 목록으로</a></div></div></div>`;
    }
    return;
  }

  let preset = null;
  if (slug) preset = state.species.find((s) => s.slug === slug) || null;
  state.form = newFormState({ species: preset });

  // #/add?raid=ID — 레이드 방에서 진입하면 개인 도감 + 레이드에 동시에 자동 반영
  const raidParam = params.get('raid');
  if (raidParam) {
    const raidId = Number(raidParam);
    try {
      if (!Number.isInteger(raidId) || raidId <= 0) throw new Error('레이드 정보가 올바르지 않습니다.');
      const res = await api(`/api/raids/${raidId}`);
      const rr = res.raid;
      if (rr.ended) {
        state.form.raidError = '종료된 레이드에는 조과를 등록할 수 없습니다.';
      } else if (!rr.accepting) {
        state.form.raidError = '아직 시작되지 않은 레이드입니다. 시작 일시 이후에 등록할 수 있습니다.';
      } else {
        state.form.raid = { id: rr.id, code: rr.code, title: rr.title, metric: rr.metric, water_type: rr.water_type, host_user_id: rr.host_user_id };
        if (rr.water_type === 'sea' || rr.water_type === 'fresh') state.form.water = rr.water_type;
      }
    } catch (err) {
      if (err && err.status === 403) state.form.raidError = '이 레이드의 멤버만 조과를 등록할 수 있습니다.';
      else if (err && err.status === 404) state.form.raidError = '레이드를 찾을 수 없습니다.';
      else state.form.raidError = (err && err.message) || '레이드 연계 정보를 불러오지 못했습니다.';
    }
  }
  renderAddView();
}

function showFormError(msg, focusSel) {
  const el = $('#form-error');
  if (el) { el.textContent = msg; el.hidden = false; }
  if (focusSel) {
    const target = $(focusSel);
    if (target) { try { target.focus(); if (target.scrollIntoView) target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* ignore */ } }
  }
}

async function onSubmitCatch(e) {
  e.preventDefault();
  const form = state.form;
  const errEl = $('#form-error');
  if (errEl) errEl.hidden = true;

  const caughtAt = form.caughtAt || '';
  const lengthRaw = $('#f-length') ? $('#f-length').value : form.lengthCm;
  const weightRaw = $('#f-weight') ? $('#f-weight').value : form.weightKg;

  if (!form.species) { showFormError('어종을 선택해 주세요.', '#species-search'); return; }
  if (!caughtAt) { showFormError('날짜를 입력해 주세요.', '#f-caught-at'); return; }

  const lenNum = parseDecimalInput(lengthRaw);
  if (lenNum != null && (!Number.isFinite(lenNum) || lenNum <= 0 || lenNum > 300)) {
    showFormError('체장은 0보다 크고 300cm 이하인 숫자로 입력해 주세요.', '#f-length'); return;
  }
  const wtNum = parseDecimalInput(weightRaw);
  if (wtNum != null && (!Number.isFinite(wtNum) || wtNum <= 0 || wtNum > 500)) {
    showFormError('무게는 0보다 크고 500kg 이하인 숫자로 입력해 주세요.', '#f-weight'); return;
  }

  const btn = $('#catch-submit');
  const originalLabel = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = form.mode === 'edit' ? '수정 저장 중…' : '등록 중…'; }

  try {
    let photoKey = form.photoKey;
    if (form.photoBlob) photoKey = await uploadPhotoBlob(form.photoBlob);

    const payload = {
      species_id: form.species.id,
      caught_at: caughtAt,
      length_cm: lenNum,
      weight_kg: wtNum,
      // 미끼 입력 UI 제거(2026-12-29) — 새 기록은 빈 값, 수정 시 기존 값 보존
      bait: form.mode === 'edit' ? (form.bait || '') : '',
      spot_name: ($('#f-spot') ? $('#f-spot').value : form.spotName || '').trim(),
      // 위치 판독 기능 제거 — 새 기록은 좌표를 보내지 않(null)고, 수정 시엔 기존 기록의 좌표를 그대로 보존한다.
      lat: form.mode === 'edit' ? form.lat : null,
      lng: form.mode === 'edit' ? form.lng : null,
      memo: ($('#f-memo') ? $('#f-memo').value : form.memo || '').trim(),
      photo_key: photoKey || null,
    };
    if (form.raid && form.mode !== 'edit') payload.raid_id = form.raid.id;

    const res = form.mode === 'edit'
      ? await api(`/api/catches/${form.editId}`, { method: 'PUT', body: payload })
      : await api('/api/catches', { method: 'POST', body: payload });

    state.statsDirty = true;
    state.badges = null;
    state.catchSpots = [];
    await loadSpecies();
    refreshRankSummary();

    if (form.mode === 'edit') {
      toast('기록을 수정했습니다.');
      location.hash = '#/records';
    } else {
      const species = form.species;
      const keepRaid = form.raid;
      state.lastWater = form.water;
      state.form = newFormState({ water: form.water });
      state.form.raid = keepRaid;
      renderAddView();
      openResultModal(res, species, res.item && res.item.photo_url);
    }
  } catch (err) {
    showFormError(err.message || '저장하지 못했습니다.');
    if (btn) { btn.disabled = false; btn.textContent = originalLabel; }
  }
}

/* ───────────────────────── 기록 탭 ───────────────────────── */

async function loadRecords() {
  const f = state.records;
  const qs = new URLSearchParams();
  if (f.water) qs.set('water', f.water);
  if (f.disposition) qs.set('disposition', f.disposition);
  if (f.spot) qs.set('spot', f.spot);
  qs.set('limit', '300');
  const res = await api(`/api/catches?${qs.toString()}`);
  state.catches = res.items || [];
  state.catchSpots = res.spots || [];
  state.records.total = res.total || 0;
}

function mapLinksHtml(c) {
  if (c.lat == null || c.lng == null) return '';
  const label = c.spot_name || c.species_name || '포인트';
  const kakao = `https://map.kakao.com/link/map/${encodeURIComponent(label)},${c.lat},${c.lng}`;
  const naver = `https://map.naver.com/p/?c=${c.lng},${c.lat},16`;
  const harborQ = c.spot_name ? `https://harbor-fishing-map.pages.dev/?q=${encodeURIComponent(c.spot_name)}` : 'https://harbor-fishing-map.pages.dev/';
  return `<a class="btn btn-sm btn-outline" href="${esc(kakao)}" target="_blank" rel="noopener noreferrer">카카오맵</a>
    <a class="btn btn-sm btn-outline" href="${esc(naver)}" target="_blank" rel="noopener noreferrer">네이버지도</a>
    <a class="btn btn-sm btn-outline" href="${esc(harborQ)}" target="_blank" rel="noopener noreferrer">어항 지도</a>`;
}

function renderRecordsList() {
  const list = $('#records-list');
  const empty = $('#records-empty');
  const sum = $('#records-summary');
  if (!list) return;
  const items = state.catches;
  if (sum) {
    const seaN = items.filter((c) => c.water_type === 'sea').length;
    const freshN = items.filter((c) => c.water_type === 'fresh').length;
    sum.textContent = items.length
      ? `총 ${items.length}건 · 바다 ${seaN} · 민물 ${freshN}`
      : '아직 기록이 없습니다';
  }
  if (!items.length) {
    list.innerHTML = '';
    empty.hidden = false;
    const filtered = state.records.water || state.records.spot;
    empty.innerHTML = filtered
      ? '<strong>조건에 맞는 기록이 없습니다</strong>필터를 바꿔 보세요.'
      : '<strong>아직 기록이 없습니다</strong>첫 조과를 등록하면 이곳에 시간순으로 쌓입니다.<div style="margin-top:14px"><a class="btn btn-primary" href="#/add">조과 등록하기</a></div>';
    return;
  }
  empty.hidden = true;
  list.innerHTML = items.map((c) => {
    const d = dateParts(c.caught_at);
    const thumb = c.photo_url ? `<img src="${esc(c.photo_url)}" alt="" loading="lazy">` : renderSilhouette(c.silhouette_key, c.species_slug);
    const subs = [];
    if (c.weight_kg != null) subs.push(`무게 ${fmtKg(c.weight_kg)}kg`);
    const lenHtml = c.length_cm != null
      ? `<span class="record-len num">${fmtCm(c.length_cm)}<small>cm</small></span>`
      : '<span class="record-len is-empty">체장 미기록</span>';
    return `
      <article class="record-card accent-${c.water_type}" data-id="${c.id}">
        <div class="record-thumb ${c.water_type} ${c.photo_url ? '' : 'is-illus'}">${thumb}</div>
        <div class="record-body">
          <div class="record-top">
            <div class="record-title">
              <h3 class="record-name">${esc(c.species_name)}<span class="record-water">${WATER_LABEL[c.water_type]}</span>${c.is_pb ? '<span class="pb-tag">PB</span>' : ''}</h3>
              <span class="record-date num">${esc(d.date)}${d.time ? ` ${esc(d.time)}` : ''}</span>
            </div>
            <div class="record-figure">${lenHtml}</div>
          </div>
          <div class="record-meta">
            ${c.spot_name ? `<span class="record-spot">${esc(c.spot_name)}</span>` : ''}
            ${subs.map((s) => `<span class="record-sub-item">${s}</span>`).join('')}
          </div>
          ${c.memo ? `<p class="record-memo">${esc(c.memo)}</p>` : ''}
          <div class="record-actions">
            <button type="button" class="btn btn-sm record-edit-btn" data-action="edit">수정</button>
            <button type="button" class="btn btn-sm btn-danger-soft record-delete-btn" data-action="delete">삭제</button>
            <button type="button" class="btn btn-sm btn-outline record-share-btn" data-action="share">인증 카드 저장</button>
            <span class="record-maps">${mapLinksHtml(c)}</span>
          </div>
          ${c.lat != null && c.lng != null ? `<p class="record-coords num">좌표 ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}</p>` : ''}
        </div>
      </article>`;
  }).join('');
}

async function mountRecords() {
  const view = $('#view-records');
  view.innerHTML = `
    <div class="wrap">
    <div class="view-head">
      <h1 class="view-title">기록</h1>
      <p class="view-sub" id="records-summary">불러오는 중…</p>
    </div>
    <div class="records-filters">
      <div class="filters-row">
        <div class="status-filter" id="rec-water" role="group" aria-label="바다/민물 필터">
          <button type="button" class="chip" data-water="">전체</button>
          <button type="button" class="chip" data-water="sea">바다</button>
          <button type="button" class="chip" data-water="fresh">민물</button>
        </div>
        <div class="cdrop spot-filter" id="rec-spot-drop">
          <button type="button" id="rec-spot" class="input cdrop-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="rec-spot-list" aria-label="포인트 필터">
            <span class="cdrop-label" id="rec-spot-label">포인트: 전체</span>
            <svg class="cdrop-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
          </button>
          <div class="cdrop-pop" id="rec-spot-pop" hidden>
            <ul class="cdrop-list" id="rec-spot-list" role="listbox" aria-label="포인트 필터"></ul>
          </div>
        </div>
      </div>
    </div>
    <div id="records-list" class="records-list"></div>
    <div id="records-empty" class="empty-state" hidden></div>
    </div>
  `;

  $('#rec-water', view).addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.records.water = btn.dataset.water;
    syncRecordFilterChips();
    reloadRecords();
  });
  view.__spotDrop = createDropdown({
    root: $('#rec-spot-drop', view),
    trigger: $('#rec-spot', view),
    pop: $('#rec-spot-pop', view),
    list: $('#rec-spot-list', view),
    labelEl: $('#rec-spot-label', view),
    minWidth: 220,
    maxHeight: 300,
    getValue: () => state.records.spot || '',
    label: (v) => (v ? v : '포인트: 전체'),
    onSelect: (value) => {
      state.records.spot = value;
      reloadRecords();
    },
    render: (query, selected) => {
      const q = compact(query);
      const spots = (state.catchSpots || []).filter((s) => !q || compact(s).includes(q));
      const all = q ? spots : ['', ...spots];
      if (!all.length) {
        return { html: `<li class="cdrop-empty" role="presentation">‘${esc(query)}’와 맞는 포인트가 없습니다.</li>`, countText: '' };
      }
      const html = all.map((s) => {
        const text = s || '포인트: 전체';
        return `<li role="presentation"><button type="button" class="cdrop-option" role="option" data-value="${esc(s)}" aria-selected="${s === selected ? 'true' : 'false'}">${esc(text)}</button></li>`;
      }).join('');
      return { html, countText: '' };
    },
  });
  $('#records-list', view).addEventListener('click', onRecordAction);

  syncRecordFilterChips();
  await reloadRecords();
}

function syncRecordFilterChips() {
  const view = $('#view-records');
  $$('#rec-water .chip', view).forEach((c) => c.classList.toggle('is-active', c.dataset.water === state.records.water));
}

async function reloadRecords() {
  try {
    await loadRecords();
  } catch (err) {
    const empty = $('#records-empty');
    if (empty) { empty.hidden = false; empty.innerHTML = `<strong>기록을 불러오지 못했습니다</strong>${esc(err.message)}`; }
    return;
  }
  // 포인트 필터(커스텀 드롭다운) 갱신
  const view = $('#view-records');
  const cur = state.records.spot;
  if (cur && !state.catchSpots.includes(cur)) state.records.spot = '';
  if (view && view.__spotDrop) view.__spotDrop.refresh();
  renderRecordsList();
}

async function onRecordAction(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const card = btn.closest('.record-card');
  if (!card) return;
  const id = Number(card.dataset.id);
  const c = state.catches.find((x) => x.id === id);
  if (btn.dataset.action === 'share') {
    if (!c) return;
    const sp = state.species.find((s) => s.id === c.species_id) || {
      slug: c.species_slug, name_ko: c.species_name, name_en: c.species_name_en || '',
      water_type: c.water_type, category: c.category, silhouette_key: c.silhouette_key,
    };
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = '만드는 중…';
    try {
      await downloadShareCard(buildShareModel({
        item: c,
        species: sp,
        isPb: !!c.is_pb,
        firstCatch: !!c.first_caught_at && c.caught_at === c.first_caught_at,
      }));
      toast('인증 카드를 PNG로 저장했습니다.');
    } catch (err) {
      toast(err.message || '인증 카드를 저장하지 못했습니다.');
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
    return;
  }
  if (btn.dataset.action === 'edit') {
    location.hash = `#/add?edit=${id}`;
    return;
  }
  if (btn.dataset.action === 'delete') {
    if (!c) return;
    const ok = await openDeleteConfirm(c);
    if (!ok) return;
    try {
      await api(`/api/catches/${id}`, { method: 'DELETE' });
      toast('기록을 삭제했습니다.');
      state.statsDirty = true;
      state.badges = null;
      state.catchSpots = [];
      await loadSpecies();
      refreshRankSummary();
      await reloadRecords();
    } catch (err) {
      toast(err.message || '삭제하지 못했습니다.');
    }
  }
}

/* ───────────────────────── 통계 탭 ───────────────────────── */

async function mountStats() {
  const view = $('#view-stats');
  view.innerHTML = '<div class="wrap"><div class="view-head"><h1 class="view-title">통계</h1><p class="view-sub">불러오는 중…</p></div></div>';
  let data;
  try {
    data = await api('/api/stats');
    state.statsDirty = false;
  } catch (err) {
    view.innerHTML = `<div class="wrap"><div class="view-head"><h1 class="view-title">통계</h1></div>
      <div class="empty-state"><strong>통계를 불러오지 못했습니다</strong>${esc(err.message)}</div></div>`;
    return;
  }
  try { await fetchBadges(); } catch { /* 뱃지 로드 실패해도 통계는 표시 */ }
  renderStats(data);
  if (state.statsFocusBadges) {
    state.statsFocusBadges = false;
    const el = $('#stats-badges');
    if (el && el.scrollIntoView) {
      setTimeout(() => { try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch { /* ignore */ } }, 60);
    }
  }
}

function badgeTileHtml(b) {
  const pct = badgeProgressPct(b);
  const d = fmtEarnedDate(b.earned_at);
  return `<button type="button" class="badge-tile ${b.earned ? 'is-earned' : 'is-locked'} tier-${esc(b.tier)}" data-badge-key="${esc(b.key)}" data-earned="${b.earned ? '1' : '0'}" aria-label="${esc(b.title)} · ${b.earned ? '획득' : `미획득 ${b.progress}/${b.target}`}">
    <span class="bt-emblem">${renderBadgeEmblem(b.key, { earned: !!b.earned, tier: b.tier, group: b.group, size: 60 })}</span>
    <span class="bt-title">${esc(b.title)}</span>
    <span class="bt-tier">${esc(TIER_LABEL[b.tier] || b.tier)}</span>
    ${b.earned
      ? `<span class="bt-date num">${esc(d)} 획득</span>`
      : `<span class="bt-progress"><span class="bt-bar"><i style="width:${pct}%"></i></span><span class="bt-count num">${b.progress} / ${b.target}</span></span>`}
  </button>`;
}

function renderBadgeGrid() {
  const grid = $('#badge-grid');
  if (!grid) return;
  const view = $('#view-stats');
  $$('.badge-filters .chip', view).forEach((c) => c.classList.toggle('is-active', c.dataset.badgeFilter === state.badgeFilter));
  const badges = (state.badges && state.badges.badges) || [];
  if (!badges.length) {
    grid.innerHTML = '<div class="empty-state badge-empty"><strong>뱃지를 불러오지 못했습니다</strong>잠시 후 다시 열어 주세요.</div>';
    return;
  }
  const list = badges.filter((b) => (state.badgeFilter === 'earned' ? b.earned : state.badgeFilter === 'locked' ? !b.earned : true));
  if (!list.length) {
    grid.innerHTML = `<div class="empty-state badge-empty">${state.badgeFilter === 'earned'
      ? '<strong>아직 획득한 뱃지가 없습니다</strong>조과를 등록하면 첫 뱃지가 열립니다.'
      : '<strong>미획득 뱃지가 없습니다</strong>18종 뱃지를 모두 획득했습니다!'}</div>`;
    return;
  }
  grid.innerHTML = list.map(badgeTileHtml).join('');
}

function renderStats(data) {
  const view = $('#view-stats');
  const s = data.summary;
  const col = data.collection;
  const bw = data.by_water;
  const seaPct = col.sea.total ? Math.round((col.sea.caught / col.sea.total) * 100) : 0;
  const freshPct = col.fresh.total ? Math.round((col.fresh.caught / col.fresh.total) * 100) : 0;

  const badgeRes = state.badges || { badges: [], earned_count: 0, total_count: 18 };
  const badges = badgeRes.badges || [];
  const earnedCount = badgeRes.earned_count || 0;
  const totalCount = badgeRes.total_count || 18;

  const seaShare = s.total_catches ? Math.round((bw.sea.total / s.total_catches) * 100) : 0;
  const freshShare = s.total_catches ? 100 - seaShare : 0;

  const maxMonth = Math.max(1, ...data.monthly.map((m) => m.count));
  const curYm = data.monthly.length ? data.monthly[data.monthly.length - 1].ym : '';
  const monthHtml = data.monthly.map((m) => {
    const h = m.count > 0 ? Math.max(6, Math.round((m.count / maxMonth) * 100)) : 0;
    return `<div class="m-col ${m.ym === curYm ? 'is-current' : ''}">
      <span class="m-count num ${m.count === 0 ? 'is-zero' : ''}">${m.count}</span>
      <div class="m-bar-wrap"><span class="m-bar ${m.count === 0 ? 'is-zero' : ''}" style="height:${h}%"></span></div>
      <span class="m-label">${m.month}월</span>
    </div>`;
  }).join('');

  const pbTopHtml = data.pb_top.length
    ? `<ul class="top-list">${data.pb_top.map((p, i) => {
      const d = dateParts(p.caught_at);
      return `<li class="top-item accent-${p.water_type}">
        <span class="top-rank num">${i + 1}</span>
        <span class="top-name"><b>${esc(p.species_name)}</b><span>${esc(d.date)}${p.spot_name ? ` · ${esc(p.spot_name)}` : ''}</span></span>
        <span class="top-value num">${fmtCm(p.length_cm)}<small>cm</small></span>
      </li>`;
    }).join('')}</ul>`
    : '<div class="empty-state"><strong>아직 최고 기록이 없습니다</strong>체장을 넣어 조과를 등록하면 여기에 TOP 5가 나타납니다.</div>';

  const rankListHtml = (arr, unit) => {
    if (!arr.length) return '<p class="field-hint">아직 기록이 없습니다.</p>';
    const max = Math.max(...arr.map((x) => x.count), 1);
    return `<div class="rank-list">${arr.map((x) => `
      <div class="rank-item">
        <div class="rank-line"><span class="rank-name">${esc(x.name)}</span><span class="rank-count num">${x.count}${unit}</span></div>
        <div class="rank-bar"><span style="width:${Math.max(8, Math.round((x.count / max) * 100))}%"></span></div>
      </div>`).join('')}</div>`;
  };

  const maxLenText = s.max_length_cm != null ? fmtCm(s.max_length_cm) : null;

  view.innerHTML = `
    <div class="wrap">
    <div class="view-head">
      <h1 class="view-title">통계</h1>
      <p class="view-sub">지금까지의 기록 요약</p>
    </div>

    <section class="stat-cards" aria-label="핵심 지표">
      <div class="stat-card">
        <span class="stat-label">수집 종</span>
        <span class="stat-big num">${col.overall.caught}<small> / ${col.overall.total}</small></span>
        <span class="stat-sub">바다 ${col.sea.caught} · 민물 ${col.fresh.caught}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">총 마릿수</span>
        <span class="stat-big num">${s.total_catches}<small>마리</small></span>
        <span class="stat-sub">바다 ${bw.sea.total} · 민물 ${bw.fresh.total}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">최고 체장</span>
        <span class="stat-big num">${maxLenText != null ? maxLenText : '—'}${maxLenText != null ? '<small>cm</small>' : ''}</span>
        <span class="stat-sub">${maxLenText != null ? '개인 최고 기록' : '체장을 넣어 등록해 보세요'}</span>
      </div>
      <div class="stat-card is-badge">
        <span class="stat-label">획득 뱃지</span>
        <span class="stat-big num">${earnedCount}<small> / ${totalCount}</small></span>
        <span class="stat-sub">업적 ${totalCount}종 중</span>
      </div>
    </section>

    <section class="panel badge-panel" id="stats-badges" aria-label="내 뱃지 진열장">
      <div class="badge-panel-head">
        <div class="badge-panel-title">
          <h2 class="panel-title">내 뱃지 진열장</h2>
          <p class="badge-panel-count">획득 <b class="num" id="badge-earned-count">${earnedCount}</b> <span class="num">/ ${totalCount}</span></p>
        </div>
        <div class="badge-filters" role="group" aria-label="뱃지 필터">
          <button type="button" class="chip chip-sm ${state.badgeFilter === 'all' ? 'is-active' : ''}" data-badge-filter="all">전체</button>
          <button type="button" class="chip chip-sm ${state.badgeFilter === 'earned' ? 'is-active' : ''}" data-badge-filter="earned">획득</button>
          <button type="button" class="chip chip-sm ${state.badgeFilter === 'locked' ? 'is-active' : ''}" data-badge-filter="locked">미획득</button>
        </div>
      </div>
      <div class="progress badge-panel-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${totalCount}" aria-valuenow="${earnedCount}" aria-label="뱃지 획득 진행"><span class="progress-fill" style="width:${totalCount ? Math.round((earnedCount / totalCount) * 100) : 0}%"></span></div>
      <div id="badge-grid" class="badge-grid" aria-live="polite"></div>
    </section>

    <section class="panel">
      <h2 class="panel-title">총 조과</h2>
      <div class="stat-row">
        <div class="stat-block"><span class="sb-num num">${s.total_catches}</span><span class="sb-label">총 마릿수</span></div>
        <div class="stat-block"><span class="sb-num num">${bw.sea.total}</span><span class="sb-label">바다</span></div>
        <div class="stat-block"><span class="sb-num num">${bw.fresh.total}</span><span class="sb-label">민물</span></div>
        <div class="stat-block"><span class="sb-num num">${s.species_caught}</span><span class="sb-label">수집 어종</span></div>
      </div>
      <div class="split-bar" aria-hidden="true">
        <span class="split-sea" style="width:${seaShare}%"></span>
        <span class="split-fresh" style="width:${freshShare}%"></span>
      </div>
      <div class="split-legend">
        <span class="lg-sea"><i></i>바다 ${bw.sea.total}마리 (${seaShare}%)</span>
        <span class="lg-fresh"><i></i>민물 ${bw.fresh.total}마리 (${freshShare}%)</span>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">월별 조과 (최근 12개월)</h2>
      <div class="month-chart" role="img" aria-label="최근 12개월 월별 조과 막대 그래프">${monthHtml}</div>
    </section>

    <section class="panel">
      <h2 class="panel-title">최고 기록 TOP 5</h2>
      ${pbTopHtml}
    </section>

    <section class="panel">
      <h2 class="panel-title">자주 잡은 포인트</h2>
      ${rankListHtml(data.top_spots, '회')}
    </section>
    </div>
  `;

  const filterEl = $('.badge-filters', view);
  if (filterEl) {
    filterEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      state.badgeFilter = btn.dataset.badgeFilter || 'all';
      renderBadgeGrid();
    });
  }
  const gridEl = $('#badge-grid', view);
  if (gridEl) {
    gridEl.addEventListener('click', (e) => {
      const tile = e.target.closest('.badge-tile');
      if (!tile) return;
      const b = (state.badges && state.badges.badges || []).find((x) => x.key === tile.dataset.badgeKey);
      if (b) openBadgeModal(b);
    });
  }
  renderBadgeGrid();
  // badges 변수는 렌더 이후 사용하지 않지만 디버그/테스트 편의를 위해 남겨 둔다
  void badges;
}

/* ───────────────────────── 새 어종 직접 추가 모달 ───────────────────────── */

const SHAPE_OPTIONS = [
  ['bream', '돔형', '돔·벵에돔·달고기처럼 체고가 높고 둥근 몸'],
  ['flounder-left', '넙치형', '광어·강도다리 — 두 눈이 왼쪽에 모인 길쭉한 평체'],
  ['flounder-right', '가자미형', '문치가자미·용가자미 — 두 눈이 오른쪽에 모인 마름모꼴 평체'],
  ['sole', '서대형', '서대·용서대 — 혀처럼 길쭉한 평체'],
  ['mackerel', '고등어형', '고등어·삼치·방어·참치 — 유선형 + 꼬리자루 작은 지느러미'],
  ['rockfish', '우럭·볼락형', '우럭·볼락·쏨뱅이 — 큰 머리·가시 등지느러미·큰 입'],
  ['bass', '쏘가리·배스형', '쏘가리·배스·농어 — 큰 입과 두꺼운 체고'],
  ['goby', '망둑어형', '문절망둑(망둥어)·풀망둑·밀어 — 등지느러미 2개·큰 가슴지느러미'],
  ['loach', '종개·미꾸리형', '참종개·쌀미꾸리·미꾸리 — 가늘고 긴 몸 + 입가 수염'],
  ['eel', '장어형', '장어·붕장어·갯장어 — 뱀처럼 긴 몸 + 연속 지느러미'],
  ['hairtail', '갈치형', '갈치 — 은빛 리본형 + 실처럼 가는 꼬리'],
  ['puffer', '복어형', '자주복·졸복·까치복·황복 — 둥글고 통통한 몸'],
  ['squid', '오징어형', '오징어·한치·꼴뚜기 — 외투막 + 삼각 지느러미 + 다리'],
  ['octopus', '문어형', '문어·낙지·주꾸미 — 둥근 머리 + 다리 8개'],
  ['crab', '게형', '대게·꽃게·돌게·참게 — 넓은 등딱지 + 집게발 2개'],
  ['shrimp', '새우형', '대하·젓새우·닭새우 — 굽은 마디 몸 + 긴 더듬이'],
  ['mud-shrimp', '쏙·갯가재형', '쏙·갯가재 — 황갈색 마디 몸 + 집게발 + 부채 꼬리'],
  ['shell', '조개형', '바지락·키조개·가리비 — 부채꼴 조개 껍데기'],
  ['carp', '잉어·붕어형', '잉어·붕어·향어 — 높은 등 + 둥근 비늘 + 수염(잉어)'],
  ['catfish', '메기·동자개형', '메기·동자개·자가사리 — 큰 머리 + 긴 입수염'],
  ['trout', '송어형', '송어·산천어·열목어 — 유선형 + 기름지느러미'],
  ['minnow', '피라미·갈겨니형', '피라미·갈겨니·버들치·쉬리 — 날렵한 작은 계류어'],
];

function openNewSpeciesModal({ defaultWater = 'sea', defaultCategory = '', defaultName = '', onCreated = null } = {}) {
  const root = $('#modal-root');
  if (!root) return;
  const local = { water: defaultWater === 'fresh' ? 'fresh' : 'sea', shape: 'fusiform', saving: false };
  root.innerHTML = `
    <form class="modal-card species-modal" id="ns-form" role="dialog" aria-modal="true" aria-label="새 어종 직접 추가" novalidate>
      <div class="ns-head">
        <div>
          <h2 class="ns-title">새 어종 직접 추가</h2>
          <p class="ns-sub">도감에 없는 희귀종·손님고기를 내 도감에 더합니다.</p>
        </div>
        <button type="button" class="icon-btn ns-close" id="ns-close" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      </div>
      <div class="ns-preview" id="ns-preview" aria-hidden="true"></div>
      <div class="field">
        <label class="section-label" for="ns-name">어종명 <span class="req">필수</span></label>
        <input id="ns-name" class="input" type="text" maxlength="40" placeholder="예: 만새기, 보라돌돔" autocomplete="off" value="${esc(defaultName)}" required>
      </div>
      <div class="field-grid two">
        <div class="field">
          <span class="section-label">수역</span>
          <div class="seg-switch" role="group" aria-label="바다/민물 선택">
            <button type="button" class="seg-btn ${local.water === 'sea' ? 'is-active' : ''}" data-ns-water="sea">바다</button>
            <button type="button" class="seg-btn ${local.water === 'fresh' ? 'is-active' : ''}" data-ns-water="fresh">민물</button>
          </div>
        </div>
        <div class="field">
          <label class="section-label" for="ns-category">분류 <span class="optional">선택</span></label>
          <div class="suggest-field">
            <input id="ns-category" class="input" type="text" maxlength="30" placeholder="기타·희귀종" autocomplete="off" value="${esc(defaultCategory)}">
            <div id="ns-category-suggest" class="inline-suggest" role="listbox" aria-label="분류 추천" hidden></div>
          </div>
        </div>
      </div>
      <div class="field">
        <label class="section-label" for="ns-name-en">영문명 <span class="optional">선택</span></label>
        <input id="ns-name-en" class="input" type="text" maxlength="80" placeholder="예: Mahi-mahi" autocomplete="off">
      </div>
      <div class="field">
        <span class="section-label">체형 <span class="optional">컬러 일러스트 미리보기</span></span>
        <div class="ns-shapes" id="ns-shapes" role="radiogroup" aria-label="체형 선택"></div>
      </div>
      <div class="field">
        <label class="section-label" for="ns-desc">설명 <span class="optional">선택</span></label>
        <textarea id="ns-desc" class="input textarea" rows="2" maxlength="500" placeholder="특징, 잡히는 포인트 등"></textarea>
      </div>
      <p id="ns-error" class="form-error" role="alert" hidden></p>
      <div class="confirm-actions ns-actions">
        <button type="button" class="btn btn-quiet" id="ns-cancel">취소</button>
        <button type="submit" class="btn btn-primary" id="ns-submit">도감에 추가</button>
      </div>
    </form>`;
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = closeModal;

  const allCats = [...new Set([...(state.categories.sea || []), ...(state.categories.fresh || [])])];
  attachInlineSuggest({
    input: $('#ns-category', root),
    panel: $('#ns-category-suggest', root),
    getItems: () => allCats,
  });

  const shapesEl = $('#ns-shapes', root);
  shapesEl.innerHTML = SHAPE_OPTIONS.map(([key, label, hint]) => `
    <button type="button" class="ns-shape" data-shape="${key}" role="radio" aria-checked="false" title="${esc(hint)}">
      <span class="ns-shape-art">${renderSilhouette(key)}</span>
      <span class="ns-shape-label">${esc(label)}</span>
    </button>`).join('');

  const preview = $('#ns-preview', root);
  const renderPreview = () => {
    preview.className = `ns-preview ${local.water}`;
    preview.innerHTML = renderSilhouette(local.shape);
    $$('#ns-shapes .ns-shape', root).forEach((b) => {
      const on = b.dataset.shape === local.shape;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  };
  shapesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.ns-shape');
    if (!btn) return;
    local.shape = btn.dataset.shape;
    renderPreview();
  });
  $$('.seg-btn[data-ns-water]', root).forEach((btn) => btn.addEventListener('click', () => {
    local.water = btn.dataset.nsWater === 'fresh' ? 'fresh' : 'sea';
    $$('.seg-btn[data-ns-water]', root).forEach((b) => b.classList.toggle('is-active', b === btn));
    renderPreview();
  }));
  renderPreview();

  $('#ns-close', root).addEventListener('click', closeModal);
  $('#ns-cancel', root).addEventListener('click', closeModal);
  root.onclick = (e) => { if (e.target === root) closeModal(); };

  const formEl = $('#ns-form', root);
  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (local.saving) return;
    const errEl = $('#ns-error', root);
    errEl.hidden = true;
    const nameInput = $('#ns-name', root);
    const name = nameInput.value.trim();
    if (!name) {
      errEl.textContent = '어종명을 입력해 주세요.';
      errEl.hidden = false;
      nameInput.focus();
      return;
    }
    const payload = {
      name_ko: name,
      water_type: local.water,
      category: $('#ns-category', root).value.trim(),
      name_en: $('#ns-name-en', root).value.trim(),
      description: $('#ns-desc', root).value.trim(),
      silhouette_key: local.shape,
    };
    const btn = $('#ns-submit', root);
    local.saving = true;
    btn.disabled = true;
    btn.textContent = '추가 중…';
    try {
      const res = await api('/api/species', { method: 'POST', body: payload });
      const item = res.item;
      closeModal();
      await loadSpecies();
      const created = state.species.find((s) => s.id === item.id) || item;
      toast(`‘${created.name_ko}’${josa(created.name_ko, '을/를')} 도감에 추가했습니다.`);
      if (onCreated) onCreated(created);
    } catch (err) {
      errEl.textContent = err.message || '어종을 추가하지 못했습니다.';
      errEl.hidden = false;
      local.saving = false;
      btn.disabled = false;
      btn.textContent = '도감에 추가';
      if (err.status === 409) nameInput.select();
    }
  });
  setTimeout(() => { const inp = $('#ns-name', root); if (inp) inp.focus(); }, 40);
}

/* ───────────────────────── 인증 카드 (Canvas 1080×1350 PNG) ───────────────────────── */

function buildShareModel({ item, species, isPb = false, firstCatch = false }) {
  const sp = species || {};
  return {
    species_name: item.species_name || sp.name_ko || '',
    species_name_en: item.species_name_en || sp.name_en || '',
    species_slug: item.species_slug || sp.slug || '',
    silhouette_key: item.silhouette_key || sp.silhouette_key || 'fusiform',
    water_type: item.water_type || sp.water_type || 'sea',
    category: item.category || sp.category || '',
    length_cm: item.length_cm == null ? null : Number(item.length_cm),
    weight_kg: item.weight_kg == null ? null : Number(item.weight_kg),
    caught_at: item.caught_at || '',
    spot_name: item.spot_name || '',
    bait: item.bait || '',
    photo_url: item.photo_url || null,
    pb_cm: item.pb_cm == null ? null : Number(item.pb_cm),
    is_pb: !!isPb,
    first_catch: !!firstCatch,
    angler: (state.me && state.me.display_name) || '',
  };
}

function loadCanvasImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function fitFontSize(ctx, text, weight, maxSize, minSize, family, maxWidth) {
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

function truncateToWidth(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let s = str;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s}…`;
}

async function buildShareCardCanvas(m) {
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* ignore */ }
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const isSea = m.water_type !== 'fresh';
  const ACCENT = isSea ? '#0B5A7A' : '#1B6148';
  const FONT = '"Pretendard Variable", Pretendard, sans-serif';
  const INK = '#111318';
  const MUTED = '#6B7280';
  const LINE = '#E8EAEE';
  const SURFACE = '#F4F5F7';
  const setSpacing = (v) => { if ('letterSpacing' in ctx) ctx.letterSpacing = v; };

  // 흰 바탕
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // 헤더
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText('낚시도감', 64, 98);

  const d = dateParts(m.caught_at);
  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(d.date || '', W - 64, 96);
  ctx.textAlign = 'left';

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 128);
  ctx.lineTo(W - 64, 128);
  ctx.stroke();

  // 아트 영역 (사진 없으면 연회색 바탕 위 컬러 일러스트)
  const hx = 64;
  const hy = 160;
  const hw = 952;
  const hh = 610;
  const hr = 20;
  ctx.save();
  roundRectPath(ctx, hx, hy, hw, hh, hr);
  ctx.clip();
  let drewPhoto = false;
  if (m.photo_url) {
    try {
      const img = await loadCanvasImage(m.photo_url);
      drawCoverImage(ctx, img, hx, hy, hw, hh);
      drewPhoto = true;
    } catch { /* fallback illustration */ }
  }
  if (!drewPhoto) {
    ctx.fillStyle = SURFACE;
    ctx.fillRect(hx, hy, hw, hh);
    try {
      const svg = renderSilhouette(m.silhouette_key, m.species_slug).replace('<svg ', '<svg width="900" height="450" ');
      const img = await loadCanvasImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      ctx.drawImage(img, hx + (hw - 840) / 2, hy + 95, 840, 420);
    } catch { /* ignore */ }
  }
  ctx.restore();

  // PB / 첫 포획 배지 (한국어)
  if (m.is_pb || m.first_catch) {
    const firstOnly = m.first_catch && !m.is_pb;
    const label = firstOnly ? '첫 포획' : (m.first_catch ? '첫 포획 · PB' : '개인 최고 기록');
    ctx.font = `700 28px ${FONT}`;
    const tw = ctx.measureText(label).width;
    const bw = tw + 48;
    const bh = 58;
    const bx = hx + hw - 24 - bw;
    const by = hy + 24;
    ctx.fillStyle = 'rgba(17, 19, 24, .88)';
    roundRectPath(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + bw / 2, by + 39);
    ctx.textAlign = 'left';
  }

  // 어종명 · 분류
  ctx.fillStyle = MUTED;
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText(`${WATER_LABEL[m.water_type] || '바다'} · ${m.category || ''}`, 64, 836);

  fitFontSize(ctx, m.species_name, 800, 96, 54, FONT, 500);
  ctx.fillStyle = INK;
  ctx.fillText(m.species_name, 62, 936);

  ctx.fillStyle = MUTED;
  ctx.font = `500 26px ${FONT}`;
  ctx.fillText(truncateToWidth(ctx, m.species_name_en || '', 460), 64, 982);

  // 체장 (오른쪽 큰 숫자)
  ctx.textAlign = 'right';
  if (m.length_cm != null) {
    const lenStr = fmtCm(m.length_cm);
    fitFontSize(ctx, lenStr, 850, 128, 84, FONT, 330);
    ctx.fillStyle = ACCENT;
    ctx.fillText(lenStr, 950, 930);
    ctx.font = `700 38px ${FONT}`;
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    ctx.fillText('cm', 960, 930);
    ctx.textAlign = 'right';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('체장', 1016, 982);
  } else {
    ctx.fillStyle = MUTED;
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText('체장 미기록', 1016, 924);
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('체장', 1016, 982);
  }
  ctx.textAlign = 'left';

  // 구분선 + 사실 4칸 (2×2)
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 1040);
  ctx.lineTo(1016, 1040);
  ctx.stroke();

  const facts = [
    ['날짜', `${d.date}${d.time ? ` ${d.time}` : ''}`.trim() || '—'],
    ['무게', m.weight_kg != null ? `${fmtKg(m.weight_kg)} kg` : '—'],
    ['포인트', m.spot_name || '—'],
  ];
  const cols = [64, 556];
  const rows = [1090, 1182];
  facts.forEach(([label, value], i) => {
    const x = cols[i % 2];
    const y = rows[Math.floor(i / 2)];
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(label, x, y);
    ctx.fillStyle = INK;
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText(truncateToWidth(ctx, String(value), 430), x, y + 42);
  });

  // 푸터
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 1262);
  ctx.lineTo(1016, 1262);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText('낚시도감', 64, 1306);
  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText(m.angler ? `by ${m.angler} · fishing-dex.pages.dev` : 'fishing-dex.pages.dev', 1016, 1305);
  ctx.textAlign = 'left';

  return canvas;
}

async function downloadShareCard(m) {
  const canvas = await buildShareCardCanvas(m);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('인증 카드를 만들지 못했습니다.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = (dateParts(m.caught_at).date || 'card').replace(/\./g, '');
  a.href = url;
  a.download = `fishing-dex-${m.species_slug || 'catch'}-${dateStr}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return blob;
}

/* ───────────────────────── 랭킹 탭 ───────────────────────── */

function formatRankValue(value, unit) {
  if (unit === 'cm') return `${fmtCm(value)}cm`;
  if (unit === '종') return `${value}종`;
  return `${value}마리`;
}

function rankValueHtml(e, unit) {
  const v = unit === 'cm' ? fmtCm(e.value) : String(e.value);
  return `<span class="rv-num num">${esc(v)}</span><small class="rv-unit">${esc(unit)}</small>`;
}

function rankDetailText(e, type, water) {
  const d = e.detail || {};
  if (type === 'collection') {
    if (water === 'all') return `바다 ${d.sea || 0}종 · 민물 ${d.fresh || 0}종`;
    return `${WATER_LABEL[water]} ${e.value}종`;
  }
  if (type === 'bigfish') {
    const sp = d.species_name ? `${d.species_name}${d.caught_at ? ` · ${d.caught_at.replace(/-/g, '.')}` : ''}` : (d.caught_at || '').replace(/-/g, '.');
    return sp || '체장 기록';
  }
  return d.last_caught_at ? `최근 조과 ${d.last_caught_at.replace(/-/g, '.')}` : '누적 조과';
}

function syncRankControls() {
  const view = $('#view-rankings');
  if (!view) return;
  const r = state.rank;
  $$('.rank-tab', view).forEach((b) => {
    const on = b.dataset.rankType === r.type;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('#rank-water .chip', view).forEach((c) => c.classList.toggle('is-active', c.dataset.water === r.water));
  $$('#rank-period .chip', view).forEach((c) => c.classList.toggle('is-active', c.dataset.period === r.period));
  const periodEl = $('#rank-period', view);
  if (periodEl) periodEl.hidden = r.type !== 'count';
  const spWrap = $('#rank-species-wrap', view);
  if (spWrap) spWrap.hidden = r.type !== 'bigfish';
  const drop = view.__rankDrop;
  if (drop) {
    if (spWrap && spWrap.hidden && drop.isOpen()) {
      drop.close();
      $('#rank-species', view)?.blur();
    }
    drop.refresh();
  }
}

async function mountRankings() {
  const view = $('#view-rankings');
  view.innerHTML = `
    <div class="wrap rankings-wrap">
      <div class="view-head rank-head">
        <h1 class="view-title">랭킹</h1>
        <p class="view-sub">공개를 켠 낚시꾼들의 기록으로 겨루는 수집왕 · 대물왕 · 조과왕</p>
      </div>
      <div class="rank-tabs" role="tablist" aria-label="랭킹 종류">
        <button type="button" role="tab" class="rank-tab" data-rank-type="collection">수집왕</button>
        <button type="button" role="tab" class="rank-tab" data-rank-type="bigfish">대물왕</button>
        <button type="button" role="tab" class="rank-tab" data-rank-type="count">조과왕</button>
      </div>
      <div class="rank-filters">
        <div class="status-filter rank-water" id="rank-water" role="group" aria-label="수역 필터">
          <button type="button" class="chip" data-water="all">전체</button>
          <button type="button" class="chip" data-water="sea">바다</button>
          <button type="button" class="chip" data-water="fresh">민물</button>
        </div>
        <div class="status-filter rank-period" id="rank-period" role="group" aria-label="기간 필터">
          <button type="button" class="chip" data-period="all">전체 기간</button>
          <button type="button" class="chip" data-period="year">올해</button>
          <button type="button" class="chip" data-period="month">이번 달</button>
        </div>
        <div class="cdrop rank-species-wrap" id="rank-species-wrap">
          <button type="button" id="rank-species" class="input cdrop-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="rank-species-list" aria-label="대물 어종 선택">
            <span class="cdrop-label" id="rank-species-label">전체 최고 체장</span>
            <svg class="cdrop-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
          </button>
          <div class="cdrop-pop cdrop-pop-search" id="rank-species-pop" hidden>
            <div class="cdrop-search">
              <input id="rank-species-search" class="cdrop-search-input" type="search" placeholder="어종명 검색 (초성 가능 · 예: ㄱㅇ)" autocomplete="off" aria-label="대물 어종 검색">
            </div>
            <div class="cdrop-count" id="rank-species-count" hidden></div>
            <ul class="cdrop-list" id="rank-species-list" role="listbox" aria-label="대물 어종 선택"></ul>
          </div>
        </div>
      </div>
      <p class="rank-caption" id="rank-caption"></p>
      <div id="rank-me" class="rank-me-wrap"></div>
      <div id="rank-board" class="rank-board"><div class="rank-loading">랭킹을 불러오는 중…</div></div>
    </div>
  `;

  view.__rankDrop = createDropdown({
    root: $('#rank-species-wrap', view),
    trigger: $('#rank-species', view),
    pop: $('#rank-species-pop', view),
    list: $('#rank-species-list', view),
    labelEl: $('#rank-species-label', view),
    searchInput: $('#rank-species-search', view),
    countEl: $('#rank-species-count', view),
    minWidth: 260,
    maxHeight: 360,
    getValue: () => (state.rank.speciesId ? String(state.rank.speciesId) : ''),
    label: (v) => {
      if (!v) return '전체 최고 체장';
      const sp = state.species.find((s) => String(s.id) === String(v));
      return sp ? sp.name_ko : '전체 최고 체장';
    },
    onSelect: (value) => {
      state.rank.speciesId = value;
      if (value) {
        const sp = state.species.find((s) => String(s.id) === String(value));
        if (sp && state.rank.water !== 'all' && sp.water_type !== state.rank.water) state.rank.water = 'all';
      }
      syncRankControls();
      loadRankings();
    },
    render: (query, selected) => {
      const q = String(query || '').trim();
      const match = (s) => !q || matchesSpeciesQuery(s, q);
      const seaList = state.species.filter((s) => s.water_type === 'sea' && match(s));
      const freshList = state.species.filter((s) => s.water_type === 'fresh' && match(s));
      const total = seaList.length + freshList.length;
      const opt = (s) => `<li role="presentation"><button type="button" class="cdrop-option" role="option" data-value="${s.id}" aria-selected="${String(s.id) === String(selected) ? 'true' : 'false'}">
        <span class="cdrop-opt-main"><span class="cdrop-opt-name">${esc(s.name_ko)}</span><span class="cdrop-opt-meta">${esc(s.category || '')}${s.category && s.name_en ? ' · ' : ''}${esc(s.name_en || '')}</span></span>
      </button></li>`;
      let html = '';
      if (!q) {
        html += `<li role="presentation"><button type="button" class="cdrop-option" role="option" data-value="" aria-selected="${!selected ? 'true' : 'false'}">전체 최고 체장</button></li>`;
      }
      if (seaList.length) html += `<li class="cdrop-group-label" role="presentation">바다 ${seaList.length}종</li>` + seaList.map(opt).join('');
      if (freshList.length) html += `<li class="cdrop-group-label" role="presentation">민물 ${freshList.length}종</li>` + freshList.map(opt).join('');
      if (q && total === 0) html = `<li class="cdrop-empty" role="presentation">‘${esc(q)}’와 맞는 어종이 없습니다.</li>`;
      return { html, countText: q ? `검색 결과 ${total}종` : `바다 ${seaList.length}종 · 민물 ${freshList.length}종` };
    },
  });

  view.querySelector('.rank-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.rank-tab');
    if (!btn) return;
    const t = btn.dataset.rankType;
    if (state.rank.type === t) return;
    state.rank.type = t;
    if (t !== 'count') state.rank.period = 'all';
    if (t !== 'bigfish') state.rank.speciesId = '';
    syncRankControls();
    loadRankings();
  });
  $('#rank-water', view).addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.rank.water = btn.dataset.water;
    if (state.rank.type === 'bigfish' && state.rank.speciesId) {
      const sp = state.species.find((s) => String(s.id) === String(state.rank.speciesId));
      if (sp && state.rank.water !== 'all' && sp.water_type !== state.rank.water) state.rank.speciesId = '';
    }
    syncRankControls();
    loadRankings();
  });
  $('#rank-period', view).addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.rank.period = btn.dataset.period;
    syncRankControls();
    loadRankings();
  });
  syncRankControls();
  await loadRankings();
}

async function loadRankings() {
  const r = state.rank;
  const qs = new URLSearchParams();
  qs.set('type', r.type);
  qs.set('water', r.water);
  if (r.type === 'count') qs.set('period', r.period);
  if (r.type === 'bigfish' && r.speciesId) qs.set('species_id', r.speciesId);
  const board = $('#rank-board');
  if (board && !board.querySelector('.podium, .rank-rows, .rank-empty')) {
    board.innerHTML = '<div class="rank-loading">랭킹을 불러오는 중…</div>';
  }
  const token = (state.rankReq = (state.rankReq || 0) + 1);
  try {
    const data = await api(`/api/rankings?${qs.toString()}`);
    if (token !== state.rankReq) return;
    if (r.type === 'collection' && r.water === 'all') {
      state.rankSummary = data.me || null;
      updateDexRankLink();
    }
    renderRankings(data);
  } catch (err) {
    if (token !== state.rankReq) return;
    const b = $('#rank-board');
    if (b) b.innerHTML = `<div class="empty-state"><strong>랭킹을 불러오지 못했습니다</strong>${esc(err.message)}</div>`;
  }
}

function renderRankings(data) {
  const view = $('#view-rankings');
  if (!view) return;
  const type = data.type;
  const water = data.water;
  const unit = data.unit;
  const me = data.me || {};
  const top = data.top || [];

  const cap = $('#rank-caption', view);
  if (cap) {
    let text = '';
    if (type === 'collection') text = water === 'all' ? '잡은 어종 수가 많은 순 — 바다와 민물을 모두 셉니다' : `${WATER_LABEL[water]}에서 잡은 어종 수가 많은 순`;
    else if (type === 'bigfish') text = data.species ? `${data.species.name_ko} 개인 최고 체장(PB) 순` : (water === 'all' ? '한 마리 최고 체장 순' : `${WATER_LABEL[water]} 한 마리 최고 체장 순`);
    else text = `${data.period === 'month' ? '이번 달' : data.period === 'year' ? '올해' : '누적'} 마릿수 순${water === 'all' ? '' : ` — ${WATER_LABEL[water]}`}`;
    cap.textContent = text;
  }

  const meEl = $('#rank-me', view);
  if (meEl) {
    if (!me.show_in_ranking) {
      meEl.innerHTML = `<div class="rank-me is-private">
        <div class="rm-main"><span class="rm-label">내 순위</span><strong class="rm-title">랭킹 비공개 중</strong><span class="rm-sub">프로필에서 ‘랭킹 공개’를 켜면 순위가 표시됩니다.</span></div>
        <button type="button" class="btn btn-outline btn-sm" data-open-profile="1">프로필 열기</button>
      </div>`;
      meEl.querySelector('[data-open-profile]')?.addEventListener('click', () => openProfileModal());
    } else if (me.rank == null) {
      meEl.innerHTML = `<div class="rank-me is-empty">
        <div class="rm-main"><span class="rm-label">내 순위</span><strong class="rm-title">아직 기록이 없어요</strong><span class="rm-sub">첫 조과를 등록하면 바로 이 랭킹에 올라갑니다.</span></div>
        <a class="btn btn-primary btn-sm" href="#/add">조과 등록</a>
      </div>`;
    } else {
      const topPct = me.top_percent != null ? `상위 ${me.top_percent}%` : '';
      meEl.innerHTML = `<div class="rank-me is-ranked ${me.in_top ? '' : 'is-outside'}">
        <div class="rm-rank"><span class="rm-rank-num num">${me.rank}</span><span class="rm-rank-unit">위</span></div>
        <div class="rm-main">
          <span class="rm-label">내 순위 · ${esc(me.display_name || '')}</span>
          <strong class="rm-title"><span class="num">${esc(formatRankValue(me.value, unit))}</span> <span class="rm-detail">${esc(me.detail ? rankDetailText({ value: me.value, detail: me.detail }, type, water) : '')}</span></strong>
          <span class="rm-sub">${esc(topPct)}${topPct ? ' · ' : ''}참가 ${data.total_participants}명 중${me.in_top ? ' · 상위 30명 공개' : ''} · 뱃지 <span class="num">${Number(me.badge_count) || 0}</span></span>
        </div>
        ${me.rank <= 3 ? '<span class="rm-badge">TOP 3</span>' : ''}
      </div>`;
    }
  }

  const board = $('#rank-board', view);
  if (!board) return;
  if (!top.length) {
    board.innerHTML = `<div class="empty-state rank-empty">
      <strong>아직 공개된 랭킹 기록이 없습니다</strong>
      첫 조과를 등록하고 1위 자리를 차지해 보세요.
      <div class="empty-action"><a class="btn btn-primary" href="#/add">첫 조과 등록하고 랭킹 도전하기</a></div>
    </div>`;
    return;
  }

  const podium = top.slice(0, 3);
  const rest = top.slice(3);
  const medalName = ['gold', 'silver', 'bronze'];
  const podiumHtml = `<section class="podium" aria-label="상위 3위">
    ${podium.map((e, i) => `
      <article class="podium-card ${medalName[i]} ${e.is_me ? 'is-me' : ''}" data-rank="${e.rank}">
        <div class="podium-top">
          <span class="podium-place num">${e.rank}위</span>
          ${e.is_me ? '<span class="podium-me">내 기록</span>' : ''}
        </div>
        ${type === 'bigfish' ? `<div class="podium-art">${e.detail && e.detail.photo_url ? `<img src="${esc(e.detail.photo_url)}" alt="" loading="lazy">` : renderSilhouette((e.detail && e.detail.silhouette_key) || 'fusiform', (e.detail && e.detail.species_slug) || '')}</div>` : ''}
        <div class="podium-nameline">
          <span class="podium-name">${esc(e.display_name)}</span>
          <span class="rank-badges num" title="보유 뱃지 ${Number(e.badge_count) || 0}개">뱃지 ${Number(e.badge_count) || 0}</span>
        </div>
        <span class="podium-value">${rankValueHtml(e, unit)}</span>
        <span class="podium-detail">${esc(rankDetailText(e, type, water))}</span>
      </article>`).join('')}
  </section>`;

  const restHtml = rest.length ? `<ol class="rank-rows" aria-label="4위 이하 순위">
    ${rest.map((e) => `
      <li class="rank-row ${e.is_me ? 'is-me' : ''}" data-rank="${e.rank}">
        <span class="rank-row-no num">${e.rank}</span>
        <span class="rank-row-main">
          <span class="rank-row-top"><b class="rank-row-name">${esc(e.display_name)}${e.is_me ? '<span class="rank-row-me">나</span>' : ''}</b><span class="rank-badges num" title="보유 뱃지 ${Number(e.badge_count) || 0}개">뱃지 ${Number(e.badge_count) || 0}</span></span>
          <span class="rank-row-detail">${esc(rankDetailText(e, type, water))}</span>
        </span>
        <span class="rank-row-val num">${esc(formatRankValue(e.value, unit))}</span>
      </li>`).join('')}
  </ol>` : '';

  board.innerHTML = `${podiumHtml}${restHtml}`;
}

/* ───────────────────────── 레이드 (프라이빗 낚시 내기방) ───────────────────────── */

function raidDateObj(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(s || ''));
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), m[4] ? Number(m[4]) : 0, m[5] ? Number(m[5]) : 0);
}
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function fmtRaidDateTime(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(s || ''));
  if (!m) return '';
  const dow = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
  return `${m[1]}.${m[2]}.${m[3]}${m[4] ? ` (${WEEKDAYS_KO[dow]}) ${m[4]}:${m[5]}` : ''}`;
}
function fmtRaidPeriod(start, end) {
  return `${fmtRaidDateTime(start)} ~ ${fmtRaidDateTime(end)}`;
}
function raidDday(raid) {
  if (raid.ended) return '종료';
  const now = new Date();
  const start = raidDateObj(raid.starts_at);
  const end = raidDateObj(raid.ends_at);
  if (!start || !end) return '';
  if (now < start) {
    const days = Math.max(1, Math.round((startOfDay(start) - startOfDay(now)) / 86400000));
    return days <= 1 ? '곧 시작' : `D-${days} 시작`;
  }
  const diff = Math.round((startOfDay(end) - startOfDay(now)) / 86400000);
  if (diff <= 0) return 'D-DAY';
  return `D-${diff}`;
}
function raidInviteUrl(code) {
  return `${location.origin}${location.pathname}#/raids/join/${code}`;
}
async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}
function raidValueText(value, unit) {
  if (unit === 'cm') return `${fmtCm(value)}cm`;
  if (unit === '종') return `${value}종`;
  return `${value}마리`;
}
function raidValueHtml(e) {
  const v = e.unit === 'cm' ? fmtCm(e.value) : String(e.value);
  return `<span class="rv-num num">${esc(v)}</span><small class="rv-unit">${esc(e.unit)}</small>`;
}

async function mountRaids() {
  const view = $('#view-raids');
  if (!view) return;
  view.innerHTML = `
    <div class="wrap raids-wrap">
      <div class="view-head raid-head">
        <h1 class="view-title">레이드</h1>
        <p class="view-sub">친구끼리 초대 코드로 모여 겨루는 프라이빗 낚시 내기방</p>
      </div>
      <div class="raids-top">
        <div class="raids-intro">
          <h2 class="raids-title">내 레이드</h2>
          <p class="raids-sub">진행 중인 방과 초대 링크를 여기서 바로 관리하세요</p>
        </div>
        <div class="raids-actions">
          <button type="button" class="btn btn-primary" id="raid-create-btn">+ 레이드 만들기</button>
          <button type="button" class="btn btn-outline" id="raid-join-btn">초대 코드로 참가</button>
        </div>
      </div>
      <div id="raids-body"><div class="rank-loading">레이드를 불러오는 중…</div></div>
    </div>`;
  $('#raid-create-btn', view).addEventListener('click', () => openRaidCreateModal());
  $('#raid-join-btn', view).addEventListener('click', () => openRaidJoinModal());
  await loadRaids();
}

async function loadRaids() {
  const body = $('#raids-body');
  if (!body) return;
  try {
    const res = await api('/api/raids');
    state.raids.list = res.items || [];
    renderRaidsList(res);
  } catch (err) {
    body.innerHTML = `<div class="empty-state"><strong>레이드를 불러오지 못했습니다</strong>${esc(err.message)}</div>`;
  }
}

function raidCardHtml(r) {
  const meta = raidMetricMeta(r.metric);
  return `<article class="raid-card ${r.ended ? 'is-ended' : ''}" data-raid-card="${r.id}">
    <a class="raid-card-hit" href="#/raids/${r.id}" aria-label="${esc(r.title)} 레이드 방 열기"></a>
    <div class="raid-card-top">
      <span class="raid-metric-badge metric-${r.metric}">${esc(meta.label)}</span>
      <span class="raid-dday ${r.ended ? 'is-ended' : ''}">${esc(raidDday(r))}</span>
    </div>
    <strong class="raid-card-title">${esc(r.title)}</strong>
    <div class="raid-card-meta">
      <span class="num">${esc(fmtRaidPeriod(r.starts_at, r.ends_at))}</span>
      <span class="raid-meta-where">${esc(RAID_WATER_LABEL[r.water_type] || '')}${r.spot_name ? ` · ${esc(r.spot_name)}` : ''}</span>
    </div>
    <div class="raid-card-stats">
      <span class="raid-stat">멤버 <b class="num">${Number(r.member_count) || 0}</b>명</span>
      ${r.ended
        ? `<span class="raid-stat">내 기록 <b class="num">${esc(raidValueText(r.my_value, r.my_unit))}</b></span>`
        : `<span class="raid-stat">내 순위 <b class="num">${r.my_rank != null ? `${r.my_rank}위` : '—'}</b></span>
           <span class="raid-stat">내 조과 <b class="num">${Number(r.my_catches) || 0}</b>마리 · <b class="num">${Number(r.my_species) || 0}</b>종</span>`}
      <span class="raid-card-code num">#${esc(r.code)}</span>
      ${r.is_host ? '<span class="raid-host-chip">방장</span>' : ''}
    </div>
    ${r.ended ? '' : `<div class="raid-card-actions">
      <button type="button" class="btn btn-outline btn-sm raid-card-invite" data-raid-invite="${esc(r.code)}" aria-label="${esc(r.title)} 초대 링크 복사">초대 링크</button>
    </div>`}
  </article>`;
}

function renderRaidsList(res) {
  const body = $('#raids-body');
  if (!body) return;
  const items = res.items || [];
  if (!items.length) {
    body.innerHTML = `<div class="empty-state raid-empty">
      <strong>아직 참여 중인 레이드가 없습니다</strong>
      위의 <b>+ 레이드 만들기</b>로 첫 내기방을 열거나, 친구에게 받은 6자리 초대 코드로 참가해 보세요.
    </div>`;
    return;
  }
  const active = items.filter((x) => !x.ended);
  const ended = items.filter((x) => x.ended);
  let html = '';
  if (active.length) {
    html += `<section class="raid-section" aria-label="진행 중인 레이드">
      <div class="raid-section-head"><h3 class="raid-section-title">진행 중 <span class="num">${active.length}</span></h3></div>
      <div class="raid-cards">${active.map(raidCardHtml).join('')}</div>
    </section>`;
  }
  if (ended.length) {
    html += `<section class="raid-section" aria-label="종료된 레이드">
      <div class="raid-section-head"><h3 class="raid-section-title">종료됨 <span class="num">${ended.length}</span></h3></div>
      <div class="raid-cards">${ended.map(raidCardHtml).join('')}</div>
    </section>`;
  }
  body.innerHTML = html;
  $$('[data-raid-invite]', body).forEach((btn) => btn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const code = btn.dataset.raidInvite || '';
    const ok = await copyToClipboard(raidInviteUrl(code));
    toast(ok ? '초대 링크를 복사했습니다.' : '복사하지 못했습니다. 주소를 길게 눌러 복사해 주세요.');
  }));
}

function shareInviteSupported() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

// 레이드 생성 직후 / 초대 링크 안내 모달 — 6자리 코드 · 전체 링크 · 복사 · 공유(지원 시)
function openRaidInviteModal(raid, { justCreated = false } = {}) {
  const root = $('#modal-root');
  if (!root) return;
  const url = raidInviteUrl(raid.code);
  const shareBtn = shareInviteSupported()
    ? `<button type="button" class="btn btn-outline" id="raid-invite-share">공유하기</button>`
    : '';
  root.innerHTML = `
    <div class="modal-card raid-share-modal" id="raid-share-modal" role="dialog" aria-modal="true" aria-label="${justCreated ? '레이드 생성 완료 · 초대' : '레이드 초대'}">
      <button type="button" class="icon-btn modal-x" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      <span class="add-kicker">${justCreated ? 'RAID CREATED' : 'RAID INVITE'}</span>
      <h2 class="raid-modal-title">${justCreated ? '레이드를 만들었습니다' : '레이드 초대'}</h2>
      <p class="raid-modal-sub">${justCreated
        ? `‘${esc(raid.title)}’ 방이 열렸습니다. 아래 초대 링크를 친구에게 보내면 이 레이드에 함께 참가합니다.`
        : `‘${esc(raid.title)}’ 레이드 초대 링크입니다.`}</p>
      <div class="raid-invite-code raid-share-code"><span>초대 코드</span><b class="num" id="raid-share-code">${esc(raid.code)}</b></div>
      <div class="field raid-share-link-field">
        <label class="field-label" for="raid-share-link">초대 링크</label>
        <input id="raid-share-link" class="input num raid-share-link" type="text" readonly value="${esc(url)}" aria-label="초대 링크">
      </div>
      <p class="field-hint">링크를 받은 친구는 로그인·회원가입 후 바로 참가 확인 화면으로 이동합니다.</p>
      <p id="raid-share-toast-note" class="raid-share-note" role="status" hidden></p>
      <div class="raid-share-actions">
        <button type="button" class="btn btn-primary btn-block btn-lg" id="raid-invite-copy-link">초대 링크 복사</button>
        <div class="raid-share-row">
          <button type="button" class="btn btn-outline" id="raid-invite-copy-code">코드만 복사</button>
          ${shareBtn}
        </div>
        <button type="button" class="btn btn-quiet btn-block" id="raid-invite-open">${justCreated ? '레이드 방으로 들어가기' : '레이드 방으로 이동'}</button>
      </div>
    </div>`;
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = closeModal;
  root.onclick = (e) => { if (e.target === root) closeModal(); };
  const shareClose = root.querySelector('.modal-x');
  if (shareClose) shareClose.addEventListener('click', closeModal);
  const linkInput = $('#raid-share-link', root);
  linkInput.addEventListener('focus', () => linkInput.select());
  $('#raid-invite-copy-link', root).addEventListener('click', async () => {
    const ok = await copyToClipboard(url);
    if (ok) linkInput.select();
    toast(ok ? '초대 링크를 복사했습니다.' : '복사하지 못했습니다. 링크를 길게 눌러 복사해 주세요.');
  });
  $('#raid-invite-copy-code', root).addEventListener('click', async () => {
    const ok = await copyToClipboard(raid.code);
    toast(ok ? `초대 코드 ${raid.code}를 복사했습니다.` : '복사하지 못했습니다.');
  });
  $('#raid-invite-share', root)?.addEventListener('click', async () => {
    try {
      await navigator.share({
        title: `낚시도감 레이드 · ${raid.title}`,
        text: `낚시도감 레이드 초대 · ${raid.title} (초대 코드 ${raid.code})`,
        url,
      });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      toast('공유 시트를 열지 못했습니다. 초대 링크를 복사해 주세요.');
    }
  });
  $('#raid-invite-open', root).addEventListener('click', () => {
    closeModal();
    const target = `#/raids/${raid.id}`;
    if (location.hash === target) route(); else location.hash = target;
  });
  setTimeout(() => $('#raid-invite-copy-link', root)?.focus(), 30);
}

// 초대 코드는 영문 대문자와 숫자 6자만 허용한다 (소문자는 대문자로 올리고 나머지는 제거).
function sanitizeRaidCode(raw) {
  return String(raw == null ? '' : raw).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function openRaidJoinModal(prefill = '') {
  const root = $('#modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-card raid-modal" id="raid-join-modal" role="dialog" aria-modal="true" aria-label="초대 코드로 참가">
      <button type="button" class="icon-btn modal-x" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      <h2 class="raid-modal-title">초대 코드로 참가</h2>
      <p class="raid-modal-sub">친구에게 받은 6자리 코드를 입력하면 레이드 방에 들어갑니다.</p>
      <input id="raid-join-code" class="input input-lg raid-code-input num" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" placeholder="예: K7M3P9" value="${esc(prefill)}" aria-label="6자리 초대 코드">
      <p id="raid-join-error" class="form-error" role="alert" hidden></p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-quiet" id="raid-join-cancel">취소</button>
        <button type="button" class="btn btn-primary" id="raid-join-submit">참가하기</button>
      </div>
    </div>`;
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = closeModal;
  root.onclick = (e) => { if (e.target === root) closeModal(); };
  const input = $('#raid-join-code', root);
  const errEl = $('#raid-join-error', root);
  const btn = $('#raid-join-submit', root);
  const showErr = (m) => { errEl.textContent = m || ''; errEl.hidden = !m; };
  const applyCode = () => {
    const clean = sanitizeRaidCode(input.value);
    if (input.value !== clean) input.value = clean;
    showErr('');
  };
  input.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'insertCompositionText') return;
    if (e.inputType === 'insertText' && typeof e.data === 'string' && e.data && !/^[A-Za-z0-9]+$/.test(e.data)) e.preventDefault();
  });
  input.addEventListener('input', applyCode);
  input.addEventListener('compositionend', applyCode);
  input.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const text = cd.getData('text/plain');
    e.preventDefault();
    const start = input.selectionStart == null ? input.value.length : input.selectionStart;
    const end = input.selectionEnd == null ? input.value.length : input.selectionEnd;
    input.value = sanitizeRaidCode(input.value.slice(0, start) + text + input.value.slice(end));
    showErr('');
  });
  input.addEventListener('blur', applyCode);
  $('#raid-join-cancel', root).addEventListener('click', closeModal);
  { const x = root.querySelector('.modal-x'); if (x) x.addEventListener('click', closeModal); }
  const submit = async () => {
    const code = input.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) { showErr('초대 코드는 영문 대문자와 숫자 6자리입니다.'); input.focus(); return; }
    btn.disabled = true; btn.textContent = '확인 중…';
    try {
      const res = await api('/api/raids/join', { method: 'POST', body: { code } });
      closeModal();
      toast(res.already_member ? '이미 참가 중인 레이드입니다.' : `레이드 ‘${res.title}’에 참가했습니다!`);
      const target = `#/raids/${res.raid_id}`;
      if (location.hash === target) route(); else location.hash = target;
    } catch (err) {
      showErr(err.message || '참가하지 못했습니다.');
      btn.disabled = false; btn.textContent = '참가하기';
    }
  };
  btn.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  setTimeout(() => input.focus(), 30);
}

function newRaidDraft() {
  const p2 = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const start = new Date(now.getTime() + 10 * 60000);
  start.setMinutes(Math.ceil(start.getMinutes() / 10) * 10, 0, 0);
  const end = new Date(start.getTime() + 7 * 24 * 3600 * 1000);
  end.setHours(21, 0, 0, 0);
  const fmt = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
  return { title: '', spot_name: '', water_type: 'all', metric: 'species', starts_at: fmt(start), ends_at: fmt(end) };
}

function openRaidCreateModal(draft = null) {
  const root = $('#modal-root');
  if (!root) return;
  if (!draft) state.raidDraft = newRaidDraft();
  else state.raidDraft = draft;
  draft = state.raidDraft;
  const waterBtn = (id, label) => `<button type="button" class="water-btn ${draft.water_type === id ? 'is-active' : ''}" data-rc-water="${id}" aria-pressed="${draft.water_type === id}">${label}</button>`;
  const metricBtn = (m) => `<button type="button" class="rc-metric-opt ${draft.metric === m.id ? 'is-active' : ''}" data-rc-metric="${m.id}" aria-pressed="${draft.metric === m.id}">
      <span class="rc-metric-name">${esc(m.label)}</span>
      <span class="rc-metric-desc">${esc(m.short)}</span>
    </button>`;
  root.innerHTML = `
    <div class="modal-card raid-create-modal" id="raid-create-modal" role="dialog" aria-modal="true" aria-label="레이드 만들기">
      <button type="button" class="icon-btn modal-x" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      <h2 class="raid-modal-title">레이드 만들기</h2>
      <p class="raid-modal-sub">6자리 초대 코드가 자동으로 만들어집니다. 방을 만든 사람이 방장이 됩니다.</p>
      <div class="field">
        <label class="field-label" for="rc-title">방 제목</label>
        <input id="rc-title" class="input" type="text" maxlength="40" placeholder="예: 주말 시화방조제 우럭 대전" value="${esc(draft.title)}" autocomplete="off">
      </div>
      <div class="field">
        <label class="field-label" for="rc-spot">포인트·지역 <span class="optional">선택</span></label>
        <input id="rc-spot" class="input" type="text" maxlength="40" placeholder="예: 시화방조제, 제주 서귀포" value="${esc(draft.spot_name)}" autocomplete="off">
      </div>
      <div class="field">
        <span class="field-label">수역</span>
        <div class="water-switch compact rc-water" role="group" aria-label="레이드 수역">
          ${waterBtn('all', '전체')}${waterBtn('sea', '바다')}${waterBtn('fresh', '민물')}
        </div>
      </div>
      <div class="field">
        <span class="field-label">주력 승부 기준</span>
        <div class="rc-metric-grid" role="group" aria-label="주력 승부 기준">
          ${RAID_METRICS.map(metricBtn).join('')}
        </div>
        <p class="field-hint">리더보드는 세 기준 모두 실시간으로 열리며, 방 카드에는 주력 기준이 표시됩니다.</p>
      </div>
      <div class="field">
        <span class="field-label">레이드 기간</span>
        <div class="rc-period">
          <div class="rc-period-col">
            <span class="sub-label">시작</span>
            <button type="button" id="rc-starts" class="input cdrop-trigger datetime-trigger num" aria-haspopup="dialog" aria-label="레이드 시작 일시 선택">
              <span class="cdrop-label">${esc(fmtRaidDateTime(draft.starts_at))}</span>
              <svg class="cdrop-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
            </button>
          </div>
          <div class="rc-period-col">
            <span class="sub-label">종료</span>
            <button type="button" id="rc-ends" class="input cdrop-trigger datetime-trigger num" aria-haspopup="dialog" aria-label="레이드 종료 일시 선택">
              <span class="cdrop-label">${esc(fmtRaidDateTime(draft.ends_at))}</span>
              <svg class="cdrop-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
            </button>
          </div>
        </div>
      </div>
      <p id="rc-error" class="form-error" role="alert" hidden></p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-quiet" id="rc-cancel">취소</button>
        <button type="button" class="btn btn-primary" id="rc-submit">레이드 만들기</button>
      </div>
    </div>`;
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = closeModal;
  root.onclick = (e) => { if (e.target === root) closeModal(); };
  const errEl = $('#rc-error', root);
  const showErr = (m) => { errEl.textContent = m || ''; errEl.hidden = !m; };
  $('#rc-title', root).addEventListener('input', (e) => { draft.title = e.target.value; showErr(''); });
  $('#rc-spot', root).addEventListener('input', (e) => { draft.spot_name = e.target.value; });
  $$('[data-rc-water]', root).forEach((b) => b.addEventListener('click', () => {
    draft.water_type = b.dataset.rcWater;
    $$('[data-rc-water]', root).forEach((x) => { const on = x.dataset.rcWater === draft.water_type; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }));
  $$('[data-rc-metric]', root).forEach((b) => b.addEventListener('click', () => {
    draft.metric = b.dataset.rcMetric;
    $$('[data-rc-metric]', root).forEach((x) => { const on = x.dataset.rcMetric === draft.metric; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }));
  const reopen = () => openRaidCreateModal(draft);
  $('#rc-starts', root).addEventListener('click', () => openDateTimePicker({ initial: draft.starts_at, onApply: (val) => { draft.starts_at = val; reopen(); }, onCancel: reopen }));
  $('#rc-ends', root).addEventListener('click', () => openDateTimePicker({ initial: draft.ends_at, onApply: (val) => { draft.ends_at = val; reopen(); }, onCancel: reopen }));
  $('#rc-cancel', root).addEventListener('click', closeModal);
  { const x = root.querySelector('.modal-x'); if (x) x.addEventListener('click', closeModal); }
  const submitBtn = $('#rc-submit', root);
  submitBtn.addEventListener('click', async () => {
    const title = (draft.title || '').trim();
    if (!title) { showErr('레이드 제목을 입력해 주세요.'); $('#rc-title', root).focus(); return; }
    if (draft.ends_at <= draft.starts_at) { showErr('종료 일시는 시작 일시보다 뒤여야 합니다.'); return; }
    submitBtn.disabled = true; submitBtn.textContent = '만드는 중…';
    try {
      const res = await api('/api/raids', { method: 'POST', body: { ...draft, title } });
      closeModal();
      state.raidDraft = null;
      state.raids.list = null;
      openRaidInviteModal(res.raid, { justCreated: true });
    } catch (err) {
      showErr(err.message || '레이드를 만들지 못했습니다.');
      submitBtn.disabled = false; submitBtn.textContent = '레이드 만들기';
    }
  });
  setTimeout(() => $('#rc-title', root).focus(), 30);
}

async function mountRaidJoin(code) {
  const view = $('#view-raids');
  if (!view) return;
  view.innerHTML = `
    <div class="wrap raids-wrap">
      <div class="view-head raid-head">
        <h1 class="view-title">레이드 초대</h1>
        <p class="view-sub">초대 정보를 확인하고 레이드에 참가하세요</p>
      </div>
      <div id="raid-join-body"><div class="rank-loading">초대 정보를 확인하는 중…</div></div>
    </div>`;
  const body = $('#raid-join-body', view);
  const norm = String(code || '').toUpperCase();
  const manualHtml = `<div class="empty-action"><button type="button" class="btn btn-outline" id="raid-invite-manual">초대 코드 직접 입력</button> <a class="btn btn-outline" href="#/raids">내 레이드 목록</a></div>`;
  if (!/^[A-Z0-9]{6}$/.test(norm)) {
    body.innerHTML = `<div class="empty-state"><strong>초대 코드가 올바르지 않습니다</strong>초대 링크를 다시 확인하거나 6자리 코드를 직접 입력해 주세요.${manualHtml}</div>`;
    $('#raid-invite-manual', body)?.addEventListener('click', () => openRaidJoinModal(norm));
    return;
  }
  try {
    const res = await api(`/api/raids/join?code=${encodeURIComponent(norm)}`);
    const r = res.raid;
    const meta = raidMetricMeta(r.metric);
    const actionBtn = r.already_member
      ? '<button type="button" class="btn btn-primary btn-lg btn-block" id="raid-invite-join">레이드로 이동</button>'
      : (r.ended ? '' : '<button type="button" class="btn btn-primary btn-lg btn-block" id="raid-invite-join">이 레이드에 참가하기</button>');
    body.innerHTML = `<section class="raid-invite-card">
      <span class="add-kicker">RAID INVITE</span>
      <h2 class="raid-invite-title">${esc(r.title)}</h2>
      <div class="raid-invite-code"><span>초대 코드</span><b class="num">${esc(r.code)}</b></div>
      <dl class="raid-invite-meta">
        <div><dt>방장</dt><dd>${esc(r.host_name)}</dd></div>
        <div><dt>기간</dt><dd class="num">${esc(fmtRaidPeriod(r.starts_at, r.ends_at))}</dd></div>
        <div><dt>수역</dt><dd>${esc(RAID_WATER_LABEL[r.water_type] || '')}${r.spot_name ? ` · ${esc(r.spot_name)}` : ''}</dd></div>
        <div><dt>주력 기준</dt><dd>${esc(meta.label)} <span class="raid-muted">(${esc(meta.short)})</span></dd></div>
        <div><dt>멤버</dt><dd class="num">${Number(r.member_count) || 0}명</dd></div>
      </dl>
      ${r.ended && !r.already_member ? '<p class="raid-invite-note">이미 종료된 레이드라 새로 참가할 수 없습니다.</p>' : ''}
      ${r.already_member ? '<p class="raid-invite-note">이미 참가 중인 레이드입니다.</p>' : ''}
      <p id="raid-invite-error" class="form-error" role="alert" hidden></p>
      <div class="raid-invite-actions">
        ${actionBtn}
        <a class="btn btn-outline btn-block" href="#/raids">내 레이드 목록으로</a>
      </div>
    </section>`;
    const btn = $('#raid-invite-join', body);
    if (btn) btn.addEventListener('click', async () => {
      const errEl = $('#raid-invite-error', body);
      if (r.already_member) { location.hash = `#/raids/${r.id}`; return; }
      btn.disabled = true; btn.textContent = '참가 중…';
      try {
        await api('/api/raids/join', { method: 'POST', body: { code: r.code } });
        toast(`레이드 ‘${r.title}’에 참가했습니다!`);
        const target = `#/raids/${r.id}`;
        if (location.hash === target) route(); else location.hash = target;
      } catch (err) {
        errEl.textContent = err.message || '참가하지 못했습니다.'; errEl.hidden = false;
        btn.disabled = false; btn.textContent = '이 레이드에 참가하기';
      }
    });
  } catch (err) {
    body.innerHTML = `<div class="empty-state"><strong>${esc((err && err.message) || '초대 정보를 불러오지 못했습니다')}</strong>초대 링크가 만료되었거나 코드가 바뀌었을 수 있습니다.${manualHtml}</div>`;
    $('#raid-invite-manual', body)?.addEventListener('click', () => openRaidJoinModal(norm));
  }
}

async function mountRaidDetail(id) {
  const view = $('#view-raids');
  if (!view) return;
  const rid = Number(id);
  view.innerHTML = `
    <div class="wrap raids-wrap">
      <div class="view-head raid-head">
        <h1 class="view-title">레이드</h1>
        <p class="view-sub">친구끼리 초대 코드로 모여 겨루는 프라이빗 낚시 내기방</p>
      </div>
      <div id="raid-detail-body"><div class="rank-loading">레이드를 불러오는 중…</div></div>
    </div>`;
  if (!Number.isInteger(rid) || rid <= 0) { renderRaidDetailError('잘못된 레이드 주소입니다.'); return; }
  await loadRaidDetail(rid, { resetBoard: true });
}

function renderRaidDetailError(message, { locked = false } = {}) {
  const body = $('#raid-detail-body');
  if (!body) return;
  body.innerHTML = `<div class="empty-state raid-error-state">
    <strong>${esc(message)}</strong>
    ${locked ? '초대 코드를 받았다면 코드로 참가한 뒤 볼 수 있습니다.' : '레이드가 삭제되었거나 주소가 바뀌었을 수 있습니다.'}
    <div class="empty-action">
      ${locked ? '<button type="button" class="btn btn-primary" id="raid-locked-join">초대 코드로 참가</button>' : ''}
      <a class="btn btn-outline" href="#/raids">내 레이드 목록으로</a>
    </div>
  </div>`;
  $('#raid-locked-join', body)?.addEventListener('click', () => openRaidJoinModal());
}

async function loadRaidDetail(rid, { resetBoard = false } = {}) {
  try {
    const res = await api(`/api/raids/${rid}`);
    state.raids.detail = res;
    if (resetBoard || !state.raids.board || !res.boards[state.raids.board]) state.raids.board = res.raid.metric;
    renderRaidDetail();
  } catch (err) {
    state.raids.detail = null;
    if (err && err.status === 403) renderRaidDetailError('이 레이드는 멤버만 볼 수 있습니다.', { locked: true });
    else if (err && err.status === 404) renderRaidDetailError('레이드를 찾을 수 없습니다.');
    else renderRaidDetailError((err && err.message) || '레이드를 불러오지 못했습니다.');
  }
}

function raidEntryDetailText(e, key) {
  const rep = e.detail && e.detail.rep;
  if (!rep) return '';
  const len = rep.length_cm != null ? ` ${fmtCm(rep.length_cm)}cm` : '';
  const d = dateParts(rep.caught_at);
  if (key === 'bigfish') return `${rep.species_name}${len}${d.date ? ` · ${d.date}` : ''}`;
  if (key === 'species') return `대표 ${rep.species_name}${len} · ${e.value}종`;
  return `대표 ${rep.species_name}${len} · 총 ${e.value}마리`;
}

function raidBoardCaption(key, r) {
  if (key === 'species') return `다른 어종을 많이 잡은 멤버가 이깁니다${r.water_type === 'all' ? '' : ` — ${RAID_WATER_LABEL[r.water_type]} 어종만 집계`}`;
  if (key === 'bigfish') return '가장 큰 체장 한 마리로 겨룹니다 — 동률이면 먼저 잡은 기록이 앞섭니다';
  return `레이드에 연결된 총 마릿수 순${r.water_type === 'all' ? '' : ` — ${RAID_WATER_LABEL[r.water_type]} 어종만 집계`}`;
}

function raidBoardHtml(d, key) {
  const raid = d.raid;
  const board = d.boards[key];
  const entries = board.entries || [];
  if (!entries.length) {
    return `<div class="empty-state rank-empty raid-board-empty">
      <strong>아직 ${esc(board.label)} 기록이 없습니다</strong>
      ${raid.accepting ? `<div class="empty-action"><a class="btn btn-primary" href="#/add?raid=${raid.id}">첫 조과 등록하기</a></div>` : '레이드 기간에 조과를 등록하면 여기에 순위가 쌓입니다.'}
    </div>`;
  }
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const medalName = ['gold', 'silver', 'bronze'];
  const podiumHtml = `<section class="podium raid-podium" aria-label="상위 3위">
    ${podium.map((e, i) => `
      <article class="podium-card ${medalName[i]} ${e.is_me ? 'is-me' : ''}" data-rank="${e.rank}">
        <div class="podium-top">
          <span class="podium-place num">${e.rank}위</span>
          ${e.is_me ? '<span class="podium-me">내 기록</span>' : ''}
        </div>
        ${key === 'bigfish' ? `<div class="podium-art">${e.detail && e.detail.rep && e.detail.rep.photo_url ? `<img src="${esc(e.detail.rep.photo_url)}" alt="" loading="lazy">` : renderSilhouette((e.detail && e.detail.rep && e.detail.rep.silhouette_key) || 'fusiform', (e.detail && e.detail.rep && e.detail.rep.species_slug) || '')}</div>` : ''}
        <div class="podium-nameline"><span class="podium-name">${esc(e.display_name)}</span></div>
        <span class="podium-value">${raidValueHtml(e)}</span>
        <span class="podium-detail">${esc(raidEntryDetailText(e, key))}</span>
      </article>`).join('')}
  </section>`;
  const restHtml = rest.length ? `<ol class="rank-rows" aria-label="4위 이하 순위">
    ${rest.map((e) => `
      <li class="rank-row ${e.is_me ? 'is-me' : ''}" data-rank="${e.rank}">
        <span class="rank-row-no num">${e.rank}</span>
        <span class="rank-row-main">
          <span class="rank-row-top"><b class="rank-row-name">${esc(e.display_name)}${e.is_me ? '<span class="rank-row-me">나</span>' : ''}</b></span>
          <span class="rank-row-detail">${esc(raidEntryDetailText(e, key))}</span>
        </span>
        <span class="rank-row-val num">${esc(raidValueText(e.value, e.unit))}</span>
      </li>`).join('')}
  </ol>` : '';
  return podiumHtml + restHtml;
}

function raidMemberHtml(m, r) {
  const av = esc(String(m.display_name || '?').trim().charAt(0) || '?');
  return `<li class="raid-member ${m.is_me ? 'is-me' : ''}" data-member-id="${m.user_id}">
    <span class="raid-member-av" aria-hidden="true">${av}</span>
    <span class="raid-member-main">
      <span class="raid-member-name"><b>${esc(m.display_name)}</b>${m.is_me ? '<span class="rank-row-me">나</span>' : ''}${m.role === 'host' ? '<span class="raid-host-chip">방장</span>' : ''}</span>
      <span class="raid-member-meta">조과 <span class="num">${m.catches_count}</span>마리 · <span class="num">${m.species_count}</span>종${m.biggest_cm != null ? ` · 최대 <span class="num">${fmtCm(m.biggest_cm)}cm</span>` : ''}</span>
    </span>
    ${r.is_host && m.role !== 'host' ? `<button type="button" class="btn btn-danger-quiet btn-sm" data-raid-kick="${m.user_id}" data-raid-name="${esc(m.display_name)}">강퇴</button>` : ''}
  </li>`;
}

function raidFeedCardHtml(f) {
  const d = dateParts(f.caught_at);
  const lenTxt = f.length_cm != null ? `${fmtCm(f.length_cm)}cm` : '';
  const wTxt = f.weight_kg != null ? `${fmtKg(f.weight_kg)}kg` : '';
  const big = lenTxt || wTxt || '—';
  const sub = [lenTxt && wTxt ? wTxt : '', d.date ? `${d.date}${d.time ? ` ${d.time}` : ''}` : ''].filter(Boolean).join(' · ');
  const art = f.photo_url
    ? `<img src="${esc(f.photo_url)}" alt="${esc(f.species_name)} 조과 사진" loading="lazy">`
    : renderSilhouette(f.silhouette_key || 'fusiform', f.species_slug || '');
  return `<article class="raid-feed-card" data-catch-id="${f.catch_id}">
    <div class="raid-feed-art ${f.photo_url ? 'has-photo' : ''}">${art}</div>
    <div class="raid-feed-main">
      <div class="raid-feed-top">
        <b class="raid-feed-species">${esc(f.species_name)}</b>
        <span class="raid-feed-len num">${esc(big)}</span>
      </div>
      <span class="raid-feed-meta"><b>${esc(f.display_name)}</b>${sub ? ` · ${esc(sub)}` : ''}</span>
    </div>
  </article>`;
}

function renderRaidDetail() {
  const d = state.raids.detail;
  const body = $('#raid-detail-body');
  if (!d || !body) return;
  const r = d.raid;
  const meta = raidMetricMeta(r.metric);
  const key = state.raids.board;
  const board = d.boards[key];
  const meB = board.me || { rank: null, value: 0 };
  const canAdd = !!r.accepting && !r.ended;
  const statusChip = r.ended
    ? '<span class="raid-status-chip is-ended">종료됨</span>'
    : (r.started ? '<span class="raid-status-chip is-live">진행 중</span>' : '<span class="raid-status-chip">시작 전</span>');
  let meHtml = '';
  if (!meB.value) {
    meHtml = `<div class="rank-me is-empty">
      <div class="rm-main"><span class="rm-label">내 ${esc(board.label)} 순위</span><strong class="rm-title">아직 기록이 없어요</strong><span class="rm-sub">${canAdd ? '이 레이드에 조과를 등록하면 순위에 바로 올라갑니다.' : '이 기준에 등록된 조과가 없습니다.'}</span></div>
      ${canAdd ? `<a class="btn btn-primary btn-sm" href="#/add?raid=${r.id}">조과 등록</a>` : ''}
    </div>`;
  } else {
    meHtml = `<div class="rank-me is-ranked">
      <div class="rm-rank"><span class="rm-rank-num num">${meB.rank != null ? meB.rank : '—'}</span><span class="rm-rank-unit">위</span></div>
      <div class="rm-main"><span class="rm-label">내 ${esc(board.label)} 순위</span><strong class="rm-title"><span class="num">${esc(raidValueText(meB.value, board.unit))}</span></strong><span class="rm-sub">${d.members.length}명 중${meB.rank && meB.rank <= 3 ? ' · TOP 3' : ''}</span></div>
      ${meB.rank && meB.rank <= 3 ? '<span class="rm-badge">TOP 3</span>' : ''}
    </div>`;
  }
  const boardTabs = RAID_METRICS.map((m) => `<button type="button" role="tab" class="rank-tab ${key === m.id ? 'is-active' : ''}" data-raid-board="${m.id}" aria-selected="${key === m.id ? 'true' : 'false'}">${esc(m.label)}${r.metric === m.id ? '<span class="raid-main-star" aria-label="주력 기준">★</span>' : ''}</button>`).join('');
  const feedHtml = d.feed.length
    ? `<div class="raid-feed">${d.feed.map(raidFeedCardHtml).join('')}</div>`
    : `<div class="empty-state raid-feed-empty"><strong>아직 등록된 조과가 없습니다</strong>${canAdd ? '첫 조과를 등록하면 이 피드에 사진과 함께 바로 올라옵니다.' : ''}</div>`;
  body.innerHTML = `
    <a class="raid-back" href="#/raids">← 내 레이드</a>
    <section class="raid-hero" aria-label="레이드 요약">
      <div class="raid-hero-top">
        <div class="raid-hero-titles">
          <div class="raid-hero-badges">
            <span class="raid-metric-badge metric-${r.metric}">주력 · ${esc(meta.label)}</span>
            <span class="raid-dday ${r.ended ? 'is-ended' : ''}">${esc(raidDday(r))}</span>
            ${statusChip}
          </div>
          <h2 class="raid-hero-title">${esc(r.title)}</h2>
          <p class="raid-hero-meta"><span class="num">${esc(fmtRaidPeriod(r.starts_at, r.ends_at))}</span> · ${esc(RAID_WATER_LABEL[r.water_type] || '')}${r.spot_name ? ` · ${esc(r.spot_name)}` : ''} · 멤버 <span class="num">${d.members.length}</span>명</p>
        </div>
        <div class="raid-hero-actions">
          ${canAdd ? `<a class="btn btn-primary" id="raid-add-catch" href="#/add?raid=${r.id}">+ 이 레이드에 조과 등록</a>` : `<span class="raid-closed-note">${r.ended ? '종료된 레이드입니다' : '시작 일시 이후 조과를 등록할 수 있습니다'}</span>`}
          <button type="button" class="btn btn-outline" id="raid-share-card-btn">결과 인증 카드 저장</button>
        </div>
      </div>
      <div class="raid-invite-row">
        <div class="raid-code-box"><span class="rc-label">초대 코드</span><b class="num" id="raid-code">${esc(r.code)}</b></div>
        <button type="button" class="btn btn-outline btn-sm" id="raid-copy-link">초대 링크 복사</button>
        <button type="button" class="btn btn-quiet btn-sm" id="raid-copy-code">코드만 복사</button>
        <button type="button" class="btn btn-quiet btn-sm" id="raid-refresh">↻ 새로고침</button>
      </div>
    </section>

    <section class="raid-board-section" aria-label="리더보드">
      <div class="raid-section-head">
        <h3 class="raid-section-title">리더보드</h3>
        <span class="raid-section-sub">${r.ended ? '최종 결과' : '실시간 — 조과 등록 즉시 반영'}</span>
      </div>
      <div class="rank-tabs" role="tablist" aria-label="레이드 리더보드 기준">${boardTabs}</div>
      <p class="rank-caption">${esc(raidBoardCaption(key, r))}</p>
      <div class="raid-me-wrap">${meHtml}</div>
      <div id="raid-board">${raidBoardHtml(d, key)}</div>
    </section>

    <section class="raid-members-section" aria-label="멤버">
      <div class="raid-section-head">
        <h3 class="raid-section-title">멤버 <span class="num">${d.members.length}</span></h3>
        <div class="raid-manage-actions">
          ${r.is_host && !r.ended ? '<button type="button" class="btn btn-danger-soft btn-sm" id="raid-end-btn">레이드 종료</button>' : ''}
          ${r.is_host ? '<button type="button" class="btn btn-danger-quiet btn-sm" id="raid-delete-btn">레이드 삭제</button>' : ''}
        </div>
      </div>
      <ul class="raid-members">${d.members.map((m) => raidMemberHtml(m, r)).join('')}</ul>
      ${!r.is_host ? '<button type="button" class="btn btn-outline btn-sm raid-leave-btn" id="raid-leave-btn">레이드 나가기</button>' : ''}
    </section>

    <section class="raid-feed-section" aria-label="조과 피드">
      <div class="raid-section-head">
        <h3 class="raid-section-title">조과 피드</h3>
        <span class="raid-section-sub">${d.feed.length}건</span>
      </div>
      ${feedHtml}
    </section>`;
  bindRaidDetailEvents(r);
}

function bindRaidDetailEvents(r) {
  const body = $('#raid-detail-body');
  if (!body) return;
  $$('[data-raid-board]', body).forEach((btn) => btn.addEventListener('click', () => {
    state.raids.board = btn.dataset.raidBoard;
    renderRaidDetail();
  }));
  $('#raid-copy-link', body)?.addEventListener('click', async () => {
    const ok = await copyToClipboard(raidInviteUrl(r.code));
    toast(ok ? '초대 링크를 복사했습니다.' : '복사하지 못했습니다. 주소를 길게 눌러 복사해 주세요.');
  });
  $('#raid-copy-code', body)?.addEventListener('click', async () => {
    const ok = await copyToClipboard(r.code);
    toast(ok ? `초대 코드 ${r.code}를 복사했습니다.` : '복사하지 못했습니다.');
  });
  $('#raid-refresh', body)?.addEventListener('click', async () => {
    await loadRaidDetail(r.id);
    toast('레이드를 새로고침했습니다.');
  });
  $('#raid-share-card-btn', body)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const orig = btn.textContent;
    btn.disabled = true; btn.textContent = '카드 만드는 중…';
    try {
      await downloadRaidShareCard(state.raids.detail);
      toast('레이드 결과 인증 카드를 PNG로 저장했습니다.');
    } catch (err) {
      toast(err.message || '결과 카드를 저장하지 못했습니다.');
    } finally { btn.disabled = false; btn.textContent = orig; }
  });
  $('#raid-end-btn', body)?.addEventListener('click', async () => {
    const ok = await openConfirm({ title: '레이드를 종료할까요?', targetName: r.title, targetMeta: fmtRaidPeriod(r.starts_at, r.ends_at), message: '종료하면 더 이상 조과를 등록할 수 없습니다. 리더보드와 결과 인증 카드는 그대로 남습니다.', confirmLabel: '레이드 종료' });
    if (!ok) return;
    try {
      const res = await api(`/api/raids/${r.id}`, { method: 'PATCH', body: { action: 'end' } });
      state.raids.detail = res;
      toast('레이드를 종료했습니다.');
      renderRaidDetail();
    } catch (err) { toast(err.message || '종료하지 못했습니다.'); }
  });
  $('#raid-delete-btn', body)?.addEventListener('click', async () => {
    const ok = await openConfirm({ title: '레이드를 삭제할까요?', targetName: r.title, targetMeta: `초대 코드 ${r.code}`, message: '방과 연결된 조과 목록이 모두 사라지며 되돌릴 수 없습니다. 개인 도감의 조과 기록은 그대로 남습니다.', confirmLabel: '삭제', danger: true });
    if (!ok) return;
    try {
      await api(`/api/raids/${r.id}`, { method: 'DELETE' });
      state.raids.detail = null;
      toast('레이드를 삭제했습니다.');
      location.hash = '#/raids';
    } catch (err) { toast(err.message || '삭제하지 못했습니다.'); }
  });
  $('#raid-leave-btn', body)?.addEventListener('click', async () => {
    const me = state.me;
    const ok = await openConfirm({ title: '레이드에서 나갈까요?', targetName: r.title, message: '이 레이드에 연결했던 조과는 방에서 빠지고 리더보드에서 제외됩니다. 개인 도감 기록은 그대로 남습니다.', confirmLabel: '나가기', danger: true });
    if (!ok) return;
    try {
      await api(`/api/raids/${r.id}/members/${me.id}`, { method: 'DELETE' });
      state.raids.detail = null;
      toast('레이드에서 나왔습니다.');
      location.hash = '#/raids';
    } catch (err) { toast(err.message || '나가지 못했습니다.'); }
  });
  $$('[data-raid-kick]', body).forEach((btn) => btn.addEventListener('click', async () => {
    const uid = Number(btn.dataset.raidKick);
    const name = btn.dataset.raidName || '멤버';
    const ok = await openConfirm({ title: `${name} 님을 내보낼까요?`, targetName: name, message: '내보내면 이 멤버의 레이드 연결 조과가 방에서 빠지고 리더보드에서 제외됩니다.', confirmLabel: '강퇴', danger: true });
    if (!ok) return;
    try {
      await api(`/api/raids/${r.id}/members/${uid}`, { method: 'DELETE' });
      toast(`${name} 님을 내보냈습니다.`);
      await loadRaidDetail(r.id);
    } catch (err) { toast(err.message || '내보내지 못했습니다.'); }
  }));
}

/* 레이드 결과 인증 카드 (Canvas 1080×1350 PNG) */

async function buildRaidShareCardCanvas(detail) {
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* ignore */ }
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const FONT = '"Pretendard Variable", Pretendard, sans-serif';
  const INK = '#111318';
  const MUTED = '#6B7280';
  const LINE = '#E8EAEE';
  const SURFACE = '#F4F5F7';
  const r = detail.raid;
  const meta = raidMetricMeta(r.metric);
  const ACCENT = r.water_type === 'fresh' ? '#1B6148' : '#0B5A7A';
  const setSpacing = (v) => { if ('letterSpacing' in ctx) ctx.letterSpacing = v; };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('낚시도감', 64, 92);
  setSpacing('3px');
  ctx.textAlign = 'right';
  ctx.fillStyle = ACCENT;
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText('RAID RESULT', 1016, 90);
  setSpacing('0px');
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(64, 122); ctx.lineTo(1016, 122); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(`레이드 결과 · 주력 ${meta.label}`, 64, 178);
  fitFontSize(ctx, r.title, 800, 62, 38, FONT, 952);
  ctx.fillStyle = INK;
  ctx.fillText(truncateToWidth(ctx, r.title, 952), 62, 252);
  const periodStr = `${fmtRaidDateTime(r.starts_at).replace(/ \([^)]*\)/, '')} ~ ${fmtRaidDateTime(r.ends_at).replace(/ \([^)]*\)/, '')}`;
  ctx.fillStyle = MUTED;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(truncateToWidth(ctx, `${periodStr} · ${RAID_WATER_LABEL[r.water_type]}${r.spot_name ? ` · ${r.spot_name}` : ''} · 참가 ${detail.members.length}명`, 760), 64, 300);
  const codeTxt = `#${r.code}`;
  ctx.font = `800 26px ${FONT}`;
  const cw = ctx.measureText(codeTxt).width + 36;
  ctx.fillStyle = SURFACE;
  roundRectPath(ctx, 1016 - cw, 268, cw, 44, 10);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(codeTxt, 1016 - cw / 2, 298);
  ctx.textAlign = 'left';

  const main = detail.boards[r.metric];
  const win = main.entries[0] || null;
  const hx = 64; const hy = 344; const hw = 952; const hh = 292;
  ctx.fillStyle = SURFACE;
  roundRectPath(ctx, hx, hy, hw, hh, 22);
  ctx.fill();
  ctx.fillStyle = ACCENT;
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText(`1위 · ${meta.label}`, hx + 36, hy + 58);
  if (win) {
    fitFontSize(ctx, win.display_name, 800, 64, 40, FONT, 560);
    ctx.fillStyle = INK;
    ctx.fillText(truncateToWidth(ctx, win.display_name, 560), hx + 34, hy + 136);
    const valNum = win.unit === 'cm' ? fmtCm(win.value) : String(win.value);
    ctx.textAlign = 'right';
    ctx.fillStyle = ACCENT;
    fitFontSize(ctx, valNum, 850, 104, 64, FONT, 260);
    ctx.fillText(valNum, 1016 - 96, hy + 150);
    ctx.font = `800 34px ${FONT}`;
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    ctx.fillText(win.unit, 1016 - 88, hy + 148);
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(truncateToWidth(ctx, raidEntryDetailText(win, r.metric), 860), hx + 36, hy + 194);
    const runners = main.entries.slice(1, 3).map((e, i) => `${i + 2}위 ${e.display_name} ${raidValueText(e.value, e.unit)}`).join('  ·  ');
    ctx.fillStyle = MUTED;
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText(truncateToWidth(ctx, runners || '참가 멤버 모두 기록을 남겼습니다', 860), hx + 36, hy + 250);
  } else {
    ctx.fillStyle = MUTED;
    ctx.font = `600 34px ${FONT}`;
    ctx.fillText('아직 등록된 조과가 없습니다', hx + 36, hy + 140);
  }

  const otherKeys = RAID_METRICS.map((m) => m.id).filter((k) => k !== r.metric);
  otherKeys.forEach((k, i) => {
    const b = detail.boards[k];
    const top = b.entries[0];
    const bx = 64 + i * (464 + 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    roundRectPath(ctx, bx, 664, 464, 176, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText(b.label, bx + 26, 706);
    ctx.fillStyle = MUTED;
    ctx.font = `600 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(b.unit === 'cm' ? '최대 체장' : b.unit === '종' ? '어종 수' : '총 마릿수', bx + 438, 706);
    ctx.textAlign = 'left';
    if (top) {
      fitFontSize(ctx, top.display_name, 800, 40, 28, FONT, 260);
      ctx.fillStyle = INK;
      ctx.fillText(truncateToWidth(ctx, top.display_name, 260), bx + 24, 764);
      ctx.textAlign = 'right';
      ctx.fillStyle = ACCENT;
      ctx.font = `850 44px ${FONT}`;
      ctx.fillText(raidValueText(top.value, top.unit), bx + 440, 766);
      ctx.textAlign = 'left';
      ctx.fillStyle = MUTED;
      ctx.font = `500 20px ${FONT}`;
      ctx.fillText(truncateToWidth(ctx, raidEntryDetailText(top, k), 410), bx + 26, 806);
    } else {
      ctx.fillStyle = MUTED;
      ctx.font = `600 26px ${FONT}`;
      ctx.fillText('기록 없음', bx + 26, 770);
    }
  });

  ctx.fillStyle = INK;
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText('최종 순위', 64, 900);
  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText(`참가 ${detail.members.length}명 · 등록 조과 ${detail.members.reduce((n, m) => n + m.catches_count, 0)}건`, 1016, 900);
  ctx.textAlign = 'left';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(64, 922); ctx.lineTo(1016, 922); ctx.stroke();
  const rows = main.entries.slice(0, 5);
  if (!rows.length) {
    ctx.fillStyle = MUTED;
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText('아직 순위가 없습니다.', 64, 970);
  }
  rows.forEach((e, i) => {
    const y = 968 + i * 56;
    ctx.fillStyle = e.rank <= 3 ? ACCENT : MUTED;
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText(String(e.rank), 68, y);
    ctx.fillStyle = INK;
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(truncateToWidth(ctx, e.display_name, 360), 120, y);
    ctx.fillStyle = MUTED;
    ctx.font = `500 21px ${FONT}`;
    ctx.fillText(truncateToWidth(ctx, raidEntryDetailText(e, r.metric), 430), 500, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText(raidValueText(e.value, e.unit), 1016, y);
    ctx.textAlign = 'left';
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(64, y + 18); ctx.lineTo(1016, y + 18); ctx.stroke();
  });

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(64, 1262); ctx.lineTo(1016, 1262); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText('낚시도감', 64, 1306);
  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  ctx.font = `500 20px ${FONT}`;
  const angler = (state.me && state.me.display_name) || '';
  ctx.fillText(angler ? `by ${angler} · fishing-dex.pages.dev` : 'fishing-dex.pages.dev', 1016, 1305);
  return canvas;
}

async function downloadRaidShareCard(detail) {
  if (!detail || !detail.raid) throw new Error('레이드 정보가 없습니다.');
  const canvas = await buildRaidShareCardCanvas(detail);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('결과 카드를 만들지 못했습니다.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fishing-dex-raid-${detail.raid.code}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return blob;
}

/* ───────────────────────── 프로필 모달 ───────────────────────── */

function fmtJoinDate(s) {
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
  return m ? `${m[1]}.${m[2]}.${m[3]}` : String(s);
}

function bindPwToggles(root = document) {
  $$('[data-pw-toggle]', root).forEach((btn) => {
    if (btn.dataset.pwBound) return;
    btn.dataset.pwBound = '1';
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.pwToggle);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.classList.toggle('is-on', show);
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기');
      btn.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
    });
  });
}

async function openProfileModal() {
  try { await refreshMe(); } catch { /* ignore */ }
  if (!state.me) return;
  let badgeRes = null;
  try { badgeRes = await fetchBadges(); } catch { badgeRes = state.badges; }
  const allBadges = (badgeRes && badgeRes.badges) || [];
  const earnedBadges = allBadges
    .filter((b) => b.earned)
    .sort((a, b) => (TIER_ORDER[a.tier] ?? 9) - (TIER_ORDER[b.tier] ?? 9) || String(a.earned_at || '').localeCompare(String(b.earned_at || '')));
  const repBadges = earnedBadges.slice(0, 6);
  const earnedCount = (badgeRes && badgeRes.earned_count) || earnedBadges.length;
  const totalCount = (badgeRes && badgeRes.total_count) || 18;
  const me = state.me;
  const sum = state.meSummary || { total_catches: 0, species_caught: 0 };
  const rankNow = state.rankSummary;
  const rankLabel = !me.show_in_ranking ? '비공개' : (rankNow && rankNow.rank != null ? `${rankNow.rank}위` : '—');
  const curTheme = currentTheme();
  const root = $('#modal-root');
  root.innerHTML = `
    <div class="modal-card profile-modal" role="dialog" aria-modal="true" aria-label="내 프로필">
      <div class="pf-head">
        <span class="pf-avatar" aria-hidden="true">${esc(String(me.display_name || '?').charAt(0))}</span>
        <div class="pf-id">
          <h2 class="pf-name" id="pf-name-title">${esc(me.display_name)}</h2>
          <p class="pf-user">@${esc(me.username)} · ${esc(fmtJoinDate(me.created_at))} 가입${me.role === 'admin' ? ' · 운영자' : ''}</p>
        </div>
        <button type="button" class="icon-btn pf-close" id="pf-close" aria-label="닫기">${ICONS.x.replace('<svg', '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}</button>
      </div>
      <div class="pf-summary" aria-label="기록 요약">
        <div class="pf-stat"><span class="pf-stat-num num" id="pf-stat-catches">${sum.total_catches}</span><span class="pf-stat-label">총 기록</span></div>
        <div class="pf-stat"><span class="pf-stat-num num" id="pf-stat-species">${sum.species_caught}</span><span class="pf-stat-label">등록 어종</span></div>
        <div class="pf-stat"><span class="pf-stat-num num" id="pf-stat-rank">${esc(rankLabel)}</span><span class="pf-stat-label">수집왕</span></div>
      </div>

      <div class="pf-section pf-theme" aria-label="화면 스킨">
        <span class="section-label">화면 스킨</span>
        <div class="theme-grid" role="radiogroup" aria-label="화면 스킨 선택">
          ${THEMES.map((t) => `<button type="button" class="theme-opt theme-opt-${t.id}${curTheme === t.id ? ' is-active' : ''}" data-theme-opt="${t.id}" role="radio" aria-checked="${curTheme === t.id ? 'true' : 'false'}">
            <span class="theme-swatch" aria-hidden="true"><i></i><i></i><b></b></span>
            <span class="theme-opt-label">${esc(t.label)}</span>
          </button>`).join('')}
        </div>
      </div>

      <div class="pf-section pf-badges" aria-label="대표 뱃지">
        <div class="pf-badges-head">
          <span class="section-label">대표 뱃지</span>
          <span class="pf-badge-count num">획득 <b id="pf-badge-earned">${earnedCount}</b> / ${totalCount}</span>
        </div>
        ${repBadges.length
          ? `<div class="pf-badge-grid">${repBadges.map((b) => `<button type="button" class="pf-badge" data-pf-badge="${esc(b.key)}" title="${esc(b.title)} · ${esc(TIER_LABEL[b.tier] || b.tier)}">
              <span class="pf-badge-emblem">${renderBadgeEmblem(b.key, { earned: true, tier: b.tier, group: b.group, size: 40 })}</span>
              <span class="pf-badge-info"><b>${esc(b.title)}</b><span class="num">${esc(fmtEarnedDate(b.earned_at))}</span></span>
            </button>`).join('')}</div>`
          : '<p class="pf-badge-empty">아직 획득한 뱃지가 없습니다. 조과를 등록하면 첫 뱃지가 열립니다.</p>'}
        <button type="button" class="btn btn-outline btn-block pf-all-badges" id="pf-all-badges">전체 뱃지 보기 →</button>
      </div>

      <form id="pf-name-form" class="pf-section" novalidate>
        <label class="section-label" for="pf-display-name">닉네임 변경</label>
        <div class="pf-inline">
          <input id="pf-display-name" class="input" type="text" maxlength="20" value="${esc(me.display_name)}" autocomplete="nickname">
          <button type="submit" class="btn btn-outline" id="pf-name-submit">변경</button>
        </div>
        <p id="pf-name-error" class="field-error" role="alert" hidden></p>
      </form>

      <div class="pf-section">
        <div class="pf-toggle-row">
          <div class="pf-toggle-text">
            <span class="section-label" id="pf-ranking-label">랭킹 공개</span>
            <p class="pf-hint">끄면 수집왕·대물왕·조과왕 랭킹에서 내 기록이 보이지 않습니다.</p>
          </div>
          <label class="switch" aria-label="랭킹 공개">
            <input id="pf-ranking-toggle" type="checkbox" role="switch" ${me.show_in_ranking ? 'checked' : ''}>
            <span class="switch-track" aria-hidden="true"></span>
          </label>
        </div>
      </div>

      <form id="pf-pw-form" class="pf-section" novalidate>
        <label class="section-label" for="pf-current-pw">비밀번호 변경</label>
        <input id="pf-current-pw" class="input" type="password" autocomplete="current-password" placeholder="현재 비밀번호">
        <div class="pw-field">
          <input id="pf-new-pw" class="input" type="password" autocomplete="new-password" placeholder="새 비밀번호 (6자 이상)">
          <button type="button" class="pw-eye" data-pw-toggle="pf-new-pw" aria-label="새 비밀번호 보기" aria-pressed="false">${ICONS.eye}</button>
        </div>
        <p id="pf-pw-error" class="field-error" role="alert" hidden></p>
        <button type="submit" class="btn btn-outline btn-block" id="pf-pw-submit">비밀번호 변경</button>
      </form>

      <div class="pf-foot">
        <button type="button" class="btn btn-danger-quiet btn-block" id="pf-logout">로그아웃</button>
      </div>
    </div>`;
  root.hidden = false;
  document.body.classList.add('no-scroll');
  state.closeModalFn = closeModal;
  root.onclick = (e) => { if (e.target === root) closeModal(); };

  $('#pf-close', root).addEventListener('click', closeModal);
  bindPwToggles(root);
  $$('[data-theme-opt]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = applyTheme(btn.dataset.themeOpt);
      toast(`화면 스킨을 ${withJosa(themeMeta(next).label, '으로/로')} 바꿨습니다.`, 1800);
    });
  });

  root.querySelectorAll('[data-pf-badge]').forEach((el) => {
    el.addEventListener('click', () => {
      const b = allBadges.find((x) => x.key === el.dataset.pfBadge);
      if (b) openBadgeModal(b);
    });
  });
  $('#pf-all-badges', root).addEventListener('click', () => {
    closeModal();
    state.badgeFilter = 'all';
    state.statsFocusBadges = true;
    if (parseRoute().tab === 'stats') mountStats();
    else location.hash = '#/stats';
  });

  $('#pf-name-form', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('#pf-name-error', root);
    errEl.hidden = true;
    const val = $('#pf-display-name', root).value.trim().replace(/\s+/g, ' ');
    if (!val) { errEl.textContent = '닉네임을 입력해 주세요.'; errEl.hidden = false; return; }
    if (val.length > 20) { errEl.textContent = '닉네임은 20자 이내로 입력해 주세요.'; errEl.hidden = false; return; }
    const btn = $('#pf-name-submit', root);
    btn.disabled = true;
    try {
      const res = await api('/api/auth/me', { method: 'PATCH', body: { display_name: val } });
      state.me = res.user;
      state.meSummary = res.summary || state.meSummary;
      updateProfileHeader();
      $('#pf-name-title', root).textContent = res.user.display_name;
      root.querySelector('.pf-avatar').textContent = res.user.display_name.charAt(0);
      toast('닉네임을 변경했습니다.');
      refreshRankSummary();
      if (parseRoute().tab === 'rankings') loadRankings();
    } catch (err) {
      errEl.textContent = err.message || '닉네임을 변경하지 못했습니다.';
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  const toggle = $('#pf-ranking-toggle', root);
  toggle.addEventListener('change', async () => {
    const next = toggle.checked;
    toggle.disabled = true;
    try {
      const res = await api('/api/auth/me', { method: 'PATCH', body: { show_in_ranking: next } });
      state.me = res.user;
      updateProfileHeader();
      toast(next ? '랭킹 공개를 켰습니다.' : '랭킹을 비공개로 전환했습니다.');
      await refreshRankSummary();
      if (parseRoute().tab === 'rankings') loadRankings();
      const stat = $('#pf-stat-rank', root);
      if (stat) stat.textContent = !next ? '비공개' : (state.rankSummary && state.rankSummary.rank != null ? `${state.rankSummary.rank}위` : '—');
    } catch (err) {
      toggle.checked = !next;
      toast(err.message || '설정을 저장하지 못했습니다.');
    } finally {
      toggle.disabled = false;
    }
  });

  $('#pf-pw-form', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('#pf-pw-error', root);
    errEl.hidden = true;
    const cur = $('#pf-current-pw', root).value;
    const next = $('#pf-new-pw', root).value;
    if (!cur) { errEl.textContent = '현재 비밀번호를 입력해 주세요.'; errEl.hidden = false; return; }
    if (next.length < 6) { errEl.textContent = '새 비밀번호는 6자 이상 입력해 주세요.'; errEl.hidden = false; return; }
    const btn = $('#pf-pw-submit', root);
    btn.disabled = true;
    btn.textContent = '변경 중…';
    try {
      await api('/api/auth/password', { method: 'POST', body: { current_password: cur, new_password: next } });
      $('#pf-current-pw', root).value = '';
      $('#pf-new-pw', root).value = '';
      toast('비밀번호를 변경했습니다.');
    } catch (err) {
      errEl.textContent = err.message || '비밀번호를 변경하지 못했습니다.';
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = '비밀번호 변경';
    }
  });

  $('#pf-logout', root).addEventListener('click', async () => {
    closeModal();
    await onLogout();
  });
}

/* ───────────────────────── 부팅 ───────────────────────── */

function bindStaticEvents() {
  $('#login-form').addEventListener('submit', onLoginSubmit);
  $('#register-form').addEventListener('submit', onRegisterSubmit);
  $$('.auth-tab').forEach((tab) => tab.addEventListener('click', () => setAuthTab(tab.dataset.authTab)));
  bindPwToggles(document);
  ['login-username', 'login-password'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => setFieldError(id, `${id}-error`, ''));
  });
  [['reg-username', 'reg-username-error'], ['reg-display-name', 'reg-display-name-error'], ['reg-password', 'reg-password-error']].forEach(([id, errId]) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => setFieldError(id, errId, ''));
  });
  $('#profile-btn').addEventListener('click', openProfileModal);
  const loginThemeBtn = $('#login-theme-btn');
  if (loginThemeBtn) loginThemeBtn.addEventListener('click', () => cycleTheme());
  $('#drawer-backdrop').addEventListener('click', closeDrawer);
  window.addEventListener('hashchange', () => { closeActiveDropdown(); route(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (state.closeModalFn) { state.closeModalFn(); closeModal(); return; }
    if (!$('#species-drawer').hidden) closeDrawer();
  });
}

async function boot() {
  applyTheme(currentTheme(), { persist: false });
  bindStaticEvents();
  fillLoginCollage();
  try {
    const me = await api('/api/auth/me', { noAuthRedirect: true });
    if (me && me.authenticated) await enterApp();
    else showLogin();
  } catch {
    showLogin();
  }
}

boot();
