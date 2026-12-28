// fishing-dex — 업적 뱃지 18종 전용 벡터 SVG 엠블럼 (이모지 0%)
//
// GitHub Achievements 스타일의 메달리온 엠블럼.
// · 티어별 프레임: bronze = 원형 메달리온 · silver = 육각형 · gold = 방패 · legend = 8각 광선 메달리온
// · 팔레트: 브론즈/실버 메탈 + 골드·레전드 딥오션(바다·기본) / 포레스트(민물) 톤
// · 미획득: 차분한 그레이스케일 + 얇은 라인 / 획득: 선명한 컬러 + 하이라이트
// 사용: renderBadgeEmblem(key, { earned, tier, tone, size })

let EMBLEM_UID = 0;

export const TIER_LABEL = { bronze: '브론즈', silver: '실버', gold: '골드', legend: '레전드' };
export const TIER_ORDER = { legend: 0, gold: 1, silver: 2, bronze: 3 };

const TONES = {
  ocean: { faceA: '#12688B', faceB: '#083A50' },
  forest: { faceA: '#23775A', faceB: '#0E3D2D' },
};

const METAL = {
  bronze: { rim: '#D9A273', faceA: '#B8733F', faceB: '#7A4620', line: '#F5DFCB', glyph: '#FFF5EC', ring: '#8C5228' },
  silver: { rim: '#D6DEE8', faceA: '#93A1B3', faceB: '#5B6879', line: '#EAF0F5', glyph: '#F8FBFD', ring: '#7B8798' },
  gold: { rim: '#F4D98C', faceA: '#0F6485', faceB: '#0A3D54', line: '#F7E1A4', glyph: '#FFEAA9', ring: '#B8891F' },
  legend: { rim: '#F6D77D', faceA: '#0C5474', faceB: '#062838', line: '#FFE7A3', glyph: '#FFEBAE', ring: '#C7951F' },
};

const LOCKED = { rim: '#CDD3DB', faceA: '#F4F6F8', faceB: '#E7EBEF', line: '#D9DEE5', glyph: '#99A2B0', ring: '#B7BFC9' };

/** 바다·기본 = 딥오션, 민물 = 포레스트 */
function toneFor(group) {
  return group === 'fresh' ? 'forest' : 'ocean';
}

function paletteFor(tier, group, earned) {
  if (!earned) return { ...LOCKED };
  const base = METAL[tier] || METAL.bronze;
  if (tier === 'gold' || tier === 'legend') {
    const tone = TONES[toneFor(group)] || TONES.ocean;
    return { ...base, faceA: tone.faceA, faceB: tone.faceB };
  }
  return { ...base };
}

function polyPoints(cx, cy, r, n, rotDeg = -90) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = ((rotDeg + (i * 360) / n) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function starPoints(cx, cy, rOuter, rInner, points = 8) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = ((-90 + (i * 180) / points) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/* ───────────────────────── 프레임 (티어별) ───────────────────────── */

function frameSvg(tier, p, earned, gid) {
  const sw = earned ? 2.8 : 2.2;
  if (tier === 'silver') {
    return `
      <polygon points="${polyPoints(48, 48, 43.5, 6, -90)}" fill="none" stroke="${p.rim}" stroke-width="${sw}" stroke-linejoin="round"/>
      <polygon points="${polyPoints(48, 48, 36.5, 6, -90)}" fill="url(#${gid})" stroke="${p.rim}" stroke-width="1.6" stroke-linejoin="round"/>
      <polygon points="${polyPoints(48, 48, 30.5, 6, -90)}" fill="none" stroke="${p.line}" stroke-width="1.1" stroke-opacity="${earned ? '.6' : '.8'}"/>`;
  }
  if (tier === 'gold') {
    return `
      <path d="M48 4.5 L84 15.5 V45 C84 65.5 67.5 81 48 90.5 C28.5 81 12 65.5 12 45 V15.5 Z" fill="none" stroke="${p.rim}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M48 12.5 L76 21.5 V45 C76 61.5 62 74.5 48 82.5 C34 74.5 20 61.5 20 45 V21.5 Z" fill="url(#${gid})" stroke="${p.rim}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M48 20 L68.5 26.5 V45 C68.5 57.5 57.5 68 48 74.5 C38.5 68 27.5 57.5 27.5 45 V26.5 Z" fill="none" stroke="${p.line}" stroke-width="1.1" stroke-opacity="${earned ? '.6' : '.8'}"/>`;
  }
  if (tier === 'legend') {
    return `
      <polygon points="${starPoints(48, 48, 46, 38.5, 8)}" fill="${earned ? p.rim : '#E3E7EC'}" fill-opacity="${earned ? '.92' : '1'}" stroke="${p.ring}" stroke-width="1.4" stroke-linejoin="round"/>
      <circle cx="48" cy="48" r="37" fill="url(#${gid})" stroke="${p.rim}" stroke-width="${sw}"/>
      <circle cx="48" cy="48" r="31" fill="none" stroke="${p.line}" stroke-width="1.1" stroke-opacity="${earned ? '.65' : '.85'}"/>
      <circle cx="48" cy="7.5" r="2.1" fill="${p.rim}"/><circle cx="48" cy="88.5" r="2.1" fill="${p.rim}"/>
      <circle cx="7.5" cy="48" r="2.1" fill="${p.rim}"/><circle cx="88.5" cy="48" r="2.1" fill="${p.rim}"/>`;
  }
  // bronze — 원형 메달리온
  return `
    <circle cx="48" cy="48" r="42" fill="none" stroke="${p.rim}" stroke-width="${sw}"/>
    <circle cx="48" cy="48" r="35.5" fill="url(#${gid})" stroke="${p.rim}" stroke-width="1.6"/>
    <circle cx="48" cy="48" r="30" fill="none" stroke="${p.line}" stroke-width="1.1" stroke-opacity="${earned ? '.6' : '.8'}"/>`;
}

/* ───────────────────────── 엠블럼 글리프 18종 ───────────────────────── */

const GLYPHS = {
  // 시작 · 첫 포획 — 낚싯바늘
  first_catch: '<circle cx="48" cy="29" r="4"/><path d="M48 33 v15 a10 10 0 1 1 -20 0 v-5"/>',
  // 도감 5 — 펼친 도감
  dex_5: '<path d="M48 35 c-6 -3.2 -13 -3.2 -19 0 v25 c6 -3.2 13 -3.2 19 0 c6 -3.2 13 -3.2 19 0 v-25 c-6 -3.2 -13 -3.2 -19 0 z"/><path d="M48 35 v25"/>',
  // 도감 10 — 탐색 돋보기 + 물결
  dex_10: '<circle cx="44" cy="43" r="12"/><path d="M53 52 l10 10"/><path d="M38 45.5 c2.2 -3 4.3 -3 6.5 0 s4.3 3 6.5 0"/>',
  // 도감 25 — 4분할 도감 그리드
  dex_25: '<rect x="30.5" y="30.5" width="14.5" height="14.5" rx="3.5"/><rect x="51" y="30.5" width="14.5" height="14.5" rx="3.5"/><rect x="30.5" y="51" width="14.5" height="14.5" rx="3.5"/><rect x="51" y="51" width="14.5" height="14.5" rx="3.5"/>',
  // 도감 50 — 겹쳐진 수집 레이어
  dex_50: '<path d="M48 30 l19 9.5 -19 9.5 -19 -9.5 z"/><path d="M29 48 l19 9.5 19 -9.5"/><path d="M29 57 l19 9.5 19 -9.5"/>',
  // 도감 75 — 베테랑의 이중 갈매기(chevron)
  dex_75: '<path d="M32.5 46.5 l15.5 -14.5 15.5 14.5"/><path d="M32.5 62 l15.5 -14.5 15.5 14.5"/>',
  // 도감 100 — 그랜드 마스터 트로피
  dex_100: '<path d="M37 30 h22 v10.5 a11 11 0 0 1 -22 0 z"/><path d="M37 34.5 h-6.5 a6.5 6.5 0 0 0 6.5 9.5"/><path d="M59 34.5 h6.5 a6.5 6.5 0 0 1 -6.5 9.5"/><path d="M48 51.5 v8"/><path d="M40.5 64 h15"/><path d="M42.5 59.5 h11 v4.5 h-11 z"/>',
  // 도감 135 — 올클리어 스타 (채움)
  dex_135: '<path d="M48 27.5 L52.8 40.3 L66.4 40.9 L55.7 49.4 L59.4 62.5 L48 55 L36.6 62.5 L40.3 49.4 L29.6 40.9 L43.2 40.3 Z" fill="currentColor" stroke="currentColor" stroke-width="2"/>',
  // 바다 10 — 물결
  sea_10: '<path d="M27 42 c3.4 -5 6.8 -5 10.2 0 s6.8 5 10.2 0 s6.8 -5 10.2 0 s6.8 5 10.2 0"/><path d="M27 54 c3.4 -5 6.8 -5 10.2 0 s6.8 5 10.2 0 s6.8 -5 10.2 0 s6.8 5 10.2 0"/>',
  // 바다 30 — 닻
  sea_30: '<circle cx="48" cy="31" r="4"/><path d="M48 35 v28"/><path d="M39 42.5 h18"/><path d="M31.5 51.5 a16.5 16.5 0 0 0 33 0"/>',
  // 바다 50 — 삼지창
  sea_50: '<path d="M48 29 v37"/><path d="M34 33 v8.5 a7 7 0 0 0 14 0 v-8.5"/><path d="M48 33 v8.5 a7 7 0 0 0 14 0 v-8.5"/><path d="M41 66.5 h14"/>',
  // 민물 5 — 물방울
  fresh_5: '<path d="M48 27.5 c9.5 12.5 14 19.5 14 25.5 a14 14 0 0 1 -28 0 c0 -6 4.5 -13 14 -25.5 z"/>',
  // 민물 15 — 수초 잎
  fresh_15: '<path d="M33.5 63 c0 -17 12.5 -29.5 30.5 -30.5 c0 18.5 -11.5 30.5 -30.5 30.5 z"/><path d="M33.5 63 c8.5 -8.5 15.5 -15.5 22.5 -22.5"/>',
  // 민물 30 — 호수와 산
  fresh_30: '<path d="M27 58 L41 35.5 L50 48.5 L57.5 37.5 L69 58 Z"/><circle cx="63.5" cy="31.5" r="3.4"/>',
  // 대물 50 — 자
  big_50: '<rect x="27" y="38.5" width="42" height="19" rx="4.5"/><path d="M36.5 38.5 v7.5"/><path d="M45 38.5 v10.5"/><path d="M53.5 38.5 v7.5"/><path d="M62 38.5 v10.5"/>',
  // 대물 100 — 미터급 물고기 + 반짝임
  big_100: '<path d="M28 50 c7.5 -9.5 18 -11.5 27.5 -6 l9.5 -7.5 v27 l-9.5 -7.5 c-9.5 5.5 -20 3.5 -27.5 -6 z"/><path d="M67 22.5 l2.2 5.8 5.8 2.2 -5.8 2.2 -2.2 5.8 -2.2 -5.8 -5.8 -2.2 5.8 -2.2 z" fill="currentColor" stroke="none"/>',
  // 기록 20 — 달력 체크
  catch_20: '<rect x="28.5" y="32.5" width="39" height="32" rx="5.5"/><path d="M28.5 43 h39"/><path d="M39 28.5 v8"/><path d="M57 28.5 v8"/><path d="M41 54 l5 5 10 -11"/>',
  // 사진 5 — 카메라
  photo_5: '<rect x="27.5" y="33.5" width="41" height="28.5" rx="6.5"/><path d="M39 33.5 l3.2 -5.5 h11.6 l3.2 5.5"/><circle cx="48" cy="48" r="7"/><circle cx="48" cy="48" r="2.2" fill="currentColor" stroke="none"/>',
};

/**
 * 뱃지 엠블럼 SVG 문자열.
 * @param {string} key badge key (first_catch, dex_5 …)
 * @param {{earned?: boolean, tier?: string, group?: string, size?: number}} opts
 */
export function renderBadgeEmblem(key, opts = {}) {
  const { earned = false, tier = 'bronze', group = '', size = 64 } = opts;
  const t = ['bronze', 'silver', 'gold', 'legend'].includes(tier) ? tier : 'bronze';
  const p = paletteFor(t, group, earned);
  EMBLEM_UID += 1;
  const gid = `bg-fdx-${EMBLEM_UID}`;
  const glyph = GLYPHS[key] || GLYPHS.first_catch;
  const strokeW = earned ? 3.4 : 2.6;
  const grad = earned
    ? `<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.faceA}"/><stop offset="1" stop-color="${p.faceB}"/></linearGradient>`
    : `<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.faceA}"/><stop offset="1" stop-color="${p.faceB}"/></linearGradient>`;
  const sheen = earned
    ? `<path d="M23 39 a29 29 0 0 1 18 -18" fill="none" stroke="#FFFFFF" stroke-opacity=".38" stroke-width="2" stroke-linecap="round"/>`
    : '';
  return `<svg class="badge-emblem badge-${t} ${earned ? 'is-earned' : 'is-locked'}" viewBox="0 0 96 96" width="${size}" height="${size}" role="img" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" data-badge="${key}">${`<defs>${grad}</defs>`}${frameSvg(t, p, earned, gid)}${sheen}<g class="be-glyph" fill="none" stroke="${p.glyph}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" color="${p.glyph}">${glyph}</g></svg>`;
}

export const BADGE_KEYS = Object.keys(GLYPHS);
