// 어종 체형별 인라인 SVG 실루엣 (viewBox 0 0 240 120, currentColor 사용)
// 키: bream | flat | fusiform | rockfish | elongate | small | cephalopod | octopus | crab | catfish

const SHAPES = {
  // 돔/평체 — 높은 체고, 가시 지느러미, 갈라진 꼬리
  bream: `
    <path d="M16 62 C22 38 48 22 88 22 C124 22 158 34 182 52 L220 30 C212 48 212 76 220 94 L182 70 C158 88 124 100 88 100 C48 100 22 86 16 62 Z"/>
    <path d="M58 26 L66 10 L75 22 L84 6 L93 20 L103 6 L112 20 L122 10 L128 26 C108 20 80 20 58 26 Z"/>
    <path d="M100 92 C108 104 120 106 126 96 C118 98 108 96 100 92 Z"/>
  `,
  // 넙치/가자미 — 납작하고 긴 평체 + 등·배 지느러미
  flat: `
    <path d="M8 62 C24 46 52 34 92 32 C130 30 168 40 194 54 L228 44 C222 56 222 68 228 80 L194 70 C168 84 130 94 92 92 C52 90 24 78 8 62 Z"/>
    <path d="M56 37 C84 22 124 21 156 32 C122 28 86 30 60 43 Z"/>
    <path d="M60 90 C88 100 124 100 156 91 C124 94 90 92 64 84 Z"/>
    <circle cx="44" cy="54" r="3" fill="rgba(255,255,255,.85)"/>
  `,
  // 일반 방추형 — 고등어·농어·방어·참돔류 외 회유성 어류
  fusiform: `
    <path d="M14 62 C28 40 58 26 98 26 C130 26 160 36 184 52 L218 30 C212 46 212 78 218 90 L184 68 C160 84 130 94 98 94 C58 94 28 82 14 62 Z"/>
    <path d="M76 27 C86 13 110 11 124 26 C108 23 90 23 76 27 Z"/>
    <path d="M104 92 C112 102 122 102 128 94 C120 95 112 94 104 92 Z"/>
  `,
  // 우럭·볼락·쏘가리·배스 — 큰 머리 + 등가시
  rockfish: `
    <path d="M12 60 C18 38 42 24 72 23 C98 10 126 12 140 26 C162 34 178 46 192 54 L224 32 C218 48 218 76 224 92 L192 68 C178 78 160 89 140 93 C112 99 82 95 58 85 C34 77 15 72 12 60 Z"/>
    <path d="M78 23 L84 10 L92 20 L100 6 L108 18 L118 6 L124 20 L134 12 L140 26 C120 20 98 20 78 23 Z"/>
    <circle cx="44" cy="52" r="3.4" fill="rgba(255,255,255,.85)"/>
  `,
  // 장어·꽁치·학꽁치 — 길고 굽이치는 몸
  elongate: `
    <path d="M8 70 C28 44 54 36 82 46 C108 56 132 66 158 56 C182 46 204 34 232 24 L232 40 C208 48 186 60 164 72 C138 86 108 88 82 78 C58 68 34 70 16 86 C12 82 8 76 8 70 Z"/>
    <circle cx="30" cy="59" r="3" fill="rgba(255,255,255,.85)"/>
  `,
  // 작은 어종 — 멸치·까나리·피라미·빙어·송사리
  small: `
    <path d="M22 62 C42 48 70 44 104 46 C136 48 164 52 186 56 L218 38 C212 52 212 72 218 86 L186 68 C164 72 136 76 104 78 C70 80 42 76 22 62 Z"/>
    <path d="M96 46 C102 38 114 38 120 46 C112 44 104 44 96 46 Z"/>
    <circle cx="50" cy="58" r="3.2" fill="rgba(255,255,255,.9)"/>
  `,
  // 오징어·갑오징어·한치 — 원뿔 몸통 + 다리
  cephalopod: `
    <path d="M230 60 L204 34 C188 42 162 44 140 44 L126 44 C120 48 120 72 126 76 L140 76 C162 76 188 78 204 86 Z"/>
    <path d="M126 50 C100 42 70 34 26 26 C58 40 86 48 122 58 Z"/>
    <path d="M126 57 C96 56 58 56 14 60 C58 66 96 64 126 63 Z"/>
    <path d="M126 65 C100 72 70 80 30 94 C62 86 92 78 122 69 Z"/>
    <path d="M130 46 C104 32 82 20 54 10 C82 26 104 40 124 53 Z"/>
    <path d="M130 73 C104 86 82 98 56 110 C84 96 104 84 124 67 Z"/>
    <circle cx="140" cy="54" r="3" fill="rgba(255,255,255,.85)"/>
    <circle cx="140" cy="66" r="3" fill="rgba(255,255,255,.85)"/>
  `,
  // 문어·낙지·주꾸미 — 둥근 머리 + 굽은 다리
  octopus: `
    <ellipse cx="152" cy="44" rx="30" ry="32"/>
    <path d="M132 62 C112 76 94 76 76 66 C62 58 50 62 44 76" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round"/>
    <path d="M142 72 C128 90 106 96 84 94" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round"/>
    <path d="M156 75 C150 93 136 104 116 108" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round"/>
    <path d="M170 72 C176 90 166 104 148 110" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round"/>
    <path d="M182 58 C200 66 212 80 210 96" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/>
    <circle cx="162" cy="38" r="3.4" fill="rgba(255,255,255,.85)"/>
    <circle cx="176" cy="38" r="3.4" fill="rgba(255,255,255,.85)"/>
  `,
  // 게 — 넓은 갑각 + 집게 + 다리
  crab: `
    <ellipse cx="120" cy="58" rx="50" ry="28"/>
    <path d="M76 46 C62 36 52 26 46 14" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
    <path d="M46 14 C34 8 22 12 16 22 C28 19 38 21 46 28 Z"/>
    <path d="M46 14 C42 4 30 0 18 3 C28 9 34 15 37 23 Z"/>
    <path d="M164 46 C178 36 188 26 194 14" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
    <path d="M194 14 C206 8 218 12 224 22 C212 19 202 21 194 28 Z"/>
    <path d="M194 14 C198 4 210 0 222 3 C212 9 206 15 203 23 Z"/>
    <path d="M76 68 L52 74 M72 78 L50 90 M88 82 L74 98 M104 86 L98 104" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
    <path d="M164 68 L188 74 M168 78 L190 90 M152 82 L166 98 M136 86 L142 104" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
    <circle cx="110" cy="32" r="4" fill="rgba(255,255,255,.85)"/>
    <circle cx="130" cy="32" r="4" fill="rgba(255,255,255,.85)"/>
  `,
  // 메기·동자개·가물치 — 큰 머리 + 긴 수염
  catfish: `
    <path d="M14 64 C22 44 42 32 68 32 C96 32 124 42 152 48 C174 52 196 50 212 40 C226 30 234 44 228 60 C234 76 226 90 212 80 C196 70 174 68 152 72 C124 80 96 94 66 94 C42 94 22 84 14 64 Z"/>
    <path d="M20 68 C30 80 36 94 34 104" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M24 60 C14 48 12 36 14 26" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M34 76 C42 88 44 98 42 106" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="44" cy="54" r="3.2" fill="rgba(255,255,255,.85)"/>
  `,
};

const FALLBACK = 'fusiform';

export function renderSilhouette(key) {
  const inner = SHAPES[key] || SHAPES[FALLBACK];
  return `<svg class="sil" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" fill="currentColor">${inner}</svg>`;
}

export function silhouetteKeys() {
  return Object.keys(SHAPES);
}
