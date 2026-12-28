// 어종 체형별 인라인 SVG 라인 일러스트 (viewBox 0 0 240 120, currentColor 사용)
// 과학 도감 스케치풍 — 1~1.5px 잉크 선, 아가미선·지느러미 살·눈 디테일
// 키: bream | flat | fusiform | rockfish | elongate | small | cephalopod | octopus | crab | catfish

const SHAPES = {
  // 돔/평체 — 높은 체고, 가시 지느러미, 갈라진 꼬리
  bream: `
    <path d="M22 62 C24 42 46 28 80 24 C112 20 146 32 172 50 L180 54 L180 70 L172 74 C146 92 112 100 80 96 C46 92 24 82 22 62 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M180 54 C190 45 202 35 216 27 C210 46 210 78 216 97 C202 89 190 79 180 70"/>
    <path d="M52 29 L58 12 L68 24 L75 8 L85 22 L93 6 L103 20 L111 10 L119 22 L127 16 L134 32"/>
    <path d="M108 98 L112 110 L122 102 L130 112 L138 100"/>
    <path d="M90 95 C92 104 100 107 106 99"/>
    <path d="M82 62 C90 70 102 72 110 65 C102 62 92 58 82 62 Z"/>
    <path d="M54 39 C62 52 62 72 54 85"/>
    <path d="M23 63 C28 66 32 67 36 66"/>
    <circle cx="40" cy="55" r="3.2"/><circle cx="40" cy="55" r="1" fill="currentColor" stroke="none"/>
    <path d="M68 54 C98 48 130 52 166 60" stroke-dasharray="2 4" stroke-width="1"/>
    <path d="M120 30 L118 24 M126 31 L126 25" stroke-width="1"/>
  `,
  // 넙치/가자미 — 납작하고 긴 평체 + 등·배 지느러미 살
  flat: `
    <path d="M12 62 C24 50 48 40 84 37 C122 34 160 42 188 52 C193 54 196 57 198 60 L198 64 C196 67 193 70 188 72 C160 82 122 90 84 87 C48 84 24 74 12 62 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M198 60 C208 55 218 50 228 46 C224 56 224 68 228 78 C218 74 208 69 198 64"/>
    <path d="M22 52 C40 36 66 27 96 26 C128 25 158 32 184 44"/>
    <path d="M22 72 C40 88 66 97 96 98 C128 99 158 92 184 80"/>
    <path d="M50 39 L49 32 M68 38 L68 30 M86 37 L86 28 M104 35 L104 27 M122 34 L122 27 M140 36 L141 28 M158 40 L159 32 M174 45 L176 37" stroke-width="1"/>
    <path d="M50 84 L49 91 M68 85 L68 93 M86 87 L86 95 M104 89 L104 96 M122 90 L122 97 M140 88 L141 95 M158 84 L159 92 M174 79 L176 86" stroke-width="1"/>
    <path d="M58 44 C64 54 64 70 58 80"/>
    <path d="M88 56 C118 52 148 55 178 62" stroke-dasharray="2 4" stroke-width="1"/>
    <path d="M14 63 C18 65 22 66 26 65"/>
    <circle cx="34" cy="56" r="3.2"/><circle cx="34" cy="56" r="1" fill="currentColor" stroke="none"/>
    <circle cx="45" cy="49" r="2.3"/><circle cx="45" cy="49" r=".8" fill="currentColor" stroke="none"/>
  `,
  // 일반 방추형 — 고등어·농어·방어·참돔류 외 회유성 어류
  fusiform: `
    <path d="M16 62 C26 46 50 32 86 28 C120 24 152 34 178 50 L186 54 L186 70 L178 74 C152 90 120 98 86 94 C50 90 26 78 16 62 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M186 54 C196 43 210 31 224 24 C216 44 216 80 224 100 C210 93 196 81 186 70"/>
    <path d="M72 30 C82 17 104 15 122 28 C106 26 88 27 72 30 Z"/>
    <path d="M122 28 C128 29 133 32 136 36"/>
    <path d="M112 94 C118 97 125 96 129 92"/>
    <path d="M80 60 C88 68 100 70 108 63 C100 60 90 57 80 60 Z"/>
    <path d="M58 42 C64 52 64 72 58 82"/>
    <path d="M16 63 C21 66 26 67 31 65"/>
    <circle cx="42" cy="54" r="3.2"/><circle cx="42" cy="54" r="1" fill="currentColor" stroke="none"/>
    <path d="M66 56 C96 50 132 54 172 62" stroke-dasharray="2 4" stroke-width="1"/>
    <path d="M138 33 l6 -5 M150 37 l7 -5 M159 40 l7 -5" stroke-width="1.1"/>
    <path d="M136 93 l6 4 M148 90 l7 4 M157 87 l7 4" stroke-width="1.1"/>
  `,
  // 우럭·볼락·쏘가리·배스 — 큰 머리 + 등가시
  rockfish: `
    <path d="M14 62 C16 48 30 34 54 27 C78 20 104 18 128 24 C152 30 172 44 188 54 L196 55 L196 69 L188 70 C174 82 156 92 132 95 C106 98 80 96 58 88 C38 82 22 74 14 62 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M196 55 C206 46 216 38 228 30 C222 48 222 76 228 94 C216 86 206 78 196 69"/>
    <path d="M56 27 L62 12 L72 25 L78 8 L88 23 L96 6 L106 21 L116 10 L126 22 L134 18 L140 29"/>
    <path d="M140 29 C148 27 154 30 158 36"/>
    <path d="M108 97 L112 109 L122 101 L130 111 L138 99"/>
    <path d="M78 92 C80 102 90 104 95 96"/>
    <path d="M78 64 C88 74 100 76 108 68 C100 62 90 58 78 64 Z"/>
    <path d="M52 40 C62 52 62 72 54 84"/>
    <path d="M46 64 C52 70 52 78 48 84" stroke-width="1"/>
    <path d="M15 64 C22 67 30 68 37 66"/>
    <circle cx="36" cy="54" r="3.6"/><circle cx="36" cy="54" r="1.1" fill="currentColor" stroke="none"/>
    <path d="M66 56 C98 50 130 54 168 60" stroke-dasharray="2 4" stroke-width="1"/>
    <path d="M100 20 L98 26 M112 19 L111 25" stroke-width="1"/>
  `,
  // 장어·꽁치·학꽁치 — 길고 굽이치는 몸
  elongate: `
    <path d="M10 82 C26 58 50 46 76 48 C102 50 124 64 150 62 C176 60 200 44 230 24 L232 32 C206 50 180 70 154 76 C128 84 102 80 78 72 C56 64 34 70 20 94 C14 92 10 88 10 82 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M62 47 C88 44 112 54 146 56 C170 56 196 44 224 26" stroke-width="1.1"/>
    <path d="M96 50 L94 43 M112 54 L110 47 M128 59 L127 52 M144 59 L144 52 M160 57 L162 50 M176 52 L179 45 M192 44 L196 37" stroke-width="1"/>
    <path d="M44 66 C52 66 58 70 58 78 C52 74 46 72 40 74 Z"/>
    <path d="M30 66 C36 74 36 84 30 92"/>
    <path d="M11 82 C16 85 21 86 26 85"/>
    <circle cx="26" cy="72" r="3"/><circle cx="26" cy="72" r=".9" fill="currentColor" stroke="none"/>
    <path d="M62 64 C92 60 120 70 150 68 C176 66 198 52 220 38" stroke-dasharray="2 4" stroke-width="1"/>
    <path d="M100 83 C122 84 144 79 164 69" stroke-width="1.1"/>
  `,
  // 작은 어종 — 멸치·까나리·피라미·빙어·송사리
  small: `
    <path d="M24 62 C40 50 66 46 98 47 C128 48 156 53 180 57 L188 58 L188 66 L180 67 C156 71 128 76 98 77 C66 78 40 74 24 62 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M188 58 C198 50 210 42 224 36 C217 50 217 74 224 88 C210 82 198 74 188 66"/>
    <path d="M102 47 C110 38 126 38 132 48"/>
    <path d="M118 77 C124 82 134 82 138 76"/>
    <path d="M70 64 C76 68 82 68 86 64"/>
    <path d="M50 52 C54 58 54 68 50 74"/>
    <path d="M25 63 C30 65 35 66 39 65"/>
    <circle cx="42" cy="58" r="3"/><circle cx="42" cy="58" r=".9" fill="currentColor" stroke="none"/>
    <path d="M62 60 C92 57 130 61 170 62" stroke-dasharray="2 4" stroke-width="1"/>
  `,
  // 오징어·갑오징어·한치 — 원뿔 몸통 + 다리 + 흡반
  cephalopod: `
    <path d="M222 60 L200 38 C188 46 166 48 142 48 L130 48 C124 52 124 68 130 72 L142 72 C166 72 188 74 200 82 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M214 46 L236 30 L236 90 L214 74"/>
    <path d="M132 48 C128 56 128 64 132 72" stroke-width="1.1"/>
    <path d="M150 52 C170 52 190 52 204 48" stroke-width="1.1"/>
    <path d="M150 68 C170 68 190 68 204 72" stroke-width="1.1"/>
    <path d="M146 60 L214 60" stroke-dasharray="2 4" stroke-width="1"/>
    <circle cx="148" cy="60" r="3.6"/><circle cx="148" cy="60" r="1.1" fill="currentColor" stroke="none"/>
    <path d="M130 50 C104 40 78 34 44 26"/>
    <path d="M130 54 C100 48 70 48 24 50"/>
    <path d="M130 58 C98 58 68 62 20 70"/>
    <path d="M130 62 C100 68 74 80 42 96"/>
    <path d="M131 46 C110 34 88 20 66 10"/>
    <path d="M131 70 C110 84 88 100 66 110"/>
    <path d="M129 44 C96 30 56 18 18 14"/>
    <path d="M129 74 C98 90 62 104 26 106"/>
    <circle cx="118" cy="46" r="1.6"/><circle cx="106" cy="43" r="1.6"/><circle cx="94" cy="39" r="1.5"/>
    <circle cx="120" cy="55" r="1.6"/><circle cx="106" cy="54" r="1.6"/><circle cx="92" cy="53" r="1.5"/>
    <circle cx="118" cy="66" r="1.6"/><circle cx="104" cy="67" r="1.6"/><circle cx="90" cy="69" r="1.5"/>
    <circle cx="122" cy="78" r="1.6"/><circle cx="108" cy="84" r="1.5"/><circle cx="94" cy="90" r="1.5"/>
  `,
  // 문어·낙지·주꾸미 — 둥근 머리 + 굽은 다리 + 흡반
  octopus: `
    <path d="M140 60 C136 40 144 20 162 16 C180 12 196 26 196 44 C196 60 184 72 168 74 C158 75 148 70 140 60 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M146 32 C154 26 168 24 180 28" stroke-width="1"/>
    <path d="M140 66 C122 76 104 78 88 68 C76 60 62 64 54 78 C50 86 52 96 60 102" stroke-width="2.1"/>
    <path d="M144 72 C128 90 108 98 88 96 C74 95 64 100 60 110" stroke-width="2.1"/>
    <path d="M154 76 C144 94 130 108 110 112 C100 114 94 116 90 114" stroke-width="2.1"/>
    <path d="M164 76 C162 94 152 106 138 112" stroke-width="2.1"/>
    <path d="M170 72 C184 84 188 100 182 112" stroke-width="2.1"/>
    <path d="M176 64 C192 68 206 80 208 98" stroke-width="2.1"/>
    <path d="M170 56 C182 46 198 44 210 52" stroke-width="2.1"/>
    <path d="M142 62 C124 54 106 48 90 54" stroke-width="2.1"/>
    <circle cx="156" cy="46" r="3.4"/><circle cx="156" cy="46" r="1" fill="currentColor" stroke="none"/>
    <circle cx="176" cy="48" r="3.4"/><circle cx="176" cy="48" r="1" fill="currentColor" stroke="none"/>
    <circle cx="118" cy="75" r="1.5"/><circle cx="104" cy="74" r="1.5"/><circle cx="92" cy="69" r="1.5"/>
    <circle cx="78" cy="68" r="1.5"/><circle cx="68" cy="76" r="1.5"/>
    <circle cx="120" cy="88" r="1.5"/><circle cx="104" cy="94" r="1.5"/><circle cx="88" cy="96" r="1.5"/>
    <circle cx="140" cy="96" r="1.5"/><circle cx="126" cy="104" r="1.5"/><circle cx="110" cy="110" r="1.5"/>
    <circle cx="160" cy="96" r="1.5"/><circle cx="152" cy="106" r="1.5"/>
    <circle cx="184" cy="92" r="1.5"/><circle cx="186" cy="104" r="1.5"/>
    <circle cx="194" cy="78" r="1.5"/><circle cx="202" cy="88" r="1.5"/>
    <circle cx="190" cy="54" r="1.5"/><circle cx="200" cy="48" r="1.5"/>
    <circle cx="122" cy="58" r="1.5"/><circle cx="106" cy="52" r="1.5"/>
  `,
  // 게 — 넓은 갑각 + 집게 + 다리
  crab: `
    <path d="M66 66 C66 46 92 34 120 34 C148 34 174 46 174 66 C174 82 152 92 120 92 C88 92 66 82 66 66 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M84 66 C92 56 104 52 120 52 C136 52 148 56 156 66" stroke-width="1"/>
    <path d="M102 78 C110 84 130 84 138 78" stroke-width="1"/>
    <path d="M114 88 L114 95 M126 88 L126 95"/>
    <path d="M104 36 C102 30 100 26 98 22" stroke-width="1.2"/>
    <circle cx="98" cy="21" r="3"/><circle cx="98" cy="21" r=".9" fill="currentColor" stroke="none"/>
    <path d="M136 36 C138 30 140 26 142 22" stroke-width="1.2"/>
    <circle cx="142" cy="21" r="3"/><circle cx="142" cy="21" r=".9" fill="currentColor" stroke="none"/>
    <path d="M68 56 C58 48 48 40 40 30" stroke-width="2.1"/>
    <path d="M40 28 C32 16 18 14 8 22 C17 23 24 27 29 34 C22 34 15 32 10 28 C13 40 26 46 38 42" stroke-width="1.6"/>
    <path d="M172 56 C182 48 192 40 200 30" stroke-width="2.1"/>
    <path d="M200 28 C208 16 222 14 232 22 C223 23 216 27 211 34 C218 34 225 32 230 28 C227 40 214 46 202 42" stroke-width="1.6"/>
    <path d="M72 74 L48 78 L34 92 M74 82 L54 90 L44 104 M86 88 L70 98 L64 110 M100 92 L92 102 L90 112" stroke-width="1.8"/>
    <path d="M168 74 L192 78 L206 92 M166 82 L186 90 L196 104 M154 88 L170 98 L176 110 M140 92 L148 102 L150 112" stroke-width="1.8"/>
  `,
  // 메기·동자개·가물치 — 큰 머리 + 긴 수염
  catfish: `
    <path d="M12 64 C18 46 38 34 64 33 C90 32 114 42 140 48 C164 54 188 52 206 42 C220 34 232 46 228 60 C232 74 220 88 206 80 C188 70 164 68 140 74 C114 80 90 95 64 94 C38 93 18 82 12 64 Z" fill="currentColor" fill-opacity=".04"/>
    <path d="M206 42 C210 54 210 66 206 80" stroke-width="1.1"/>
    <path d="M96 38 C102 30 114 30 120 40"/>
    <path d="M110 82 C134 84 158 76 180 66" stroke-width="1.1"/>
    <path d="M40 44 C48 56 48 72 42 84"/>
    <path d="M16 70 C26 82 32 96 30 106"/>
    <path d="M18 60 C10 48 8 36 12 26"/>
    <path d="M28 78 C36 90 38 100 36 108"/>
    <path d="M22 66 C32 68 40 68 46 64" stroke-width="1.1"/>
    <path d="M12 66 C20 68 28 68 34 66"/>
    <circle cx="34" cy="54" r="3"/><circle cx="34" cy="54" r=".9" fill="currentColor" stroke="none"/>
    <path d="M58 64 C92 60 128 66 168 62 C190 60 208 58 222 54" stroke-dasharray="2 4" stroke-width="1"/>
  `,
};

const FALLBACK = 'fusiform';

export function renderSilhouette(key) {
  const inner = SHAPES[key] || SHAPES[FALLBACK];
  return `<svg class="sil" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

export function silhouetteKeys() {
  return Object.keys(SHAPES);
}
