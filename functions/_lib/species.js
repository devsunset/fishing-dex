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

/* ───────────── 희귀도·난이도 1~3단계 (기본 데이터 자연 매핑) ───────────── */

const TIER_BY_CATEGORY = {
  // 바다
  '멸치·꽁치류': 1, '우럭·볼락류': 1, '가자미·넙치류': 1, '독가시치·쥐치류': 1,
  '숭어·보리멸류': 1, '전어·청어류': 1, '복어류': 1, '꼼치·물메기류': 1,
  '베도라치류': 1, '갯벌·갑각류': 1, '망둑어류': 1, '패류·갯것': 1, '새우류': 1, '망상어류': 1,
  '게류': 2, '두족류': 2, '고등어·삼치류': 2, '대구·도루묵류': 2, '전갱이·방어류': 2,
  '돔류': 2, '쥐노래미·농어류': 2, '장어류': 2, '놀래기·혹돔류': 2, '벵에돔·황돔류': 2,
  '민어·조기류': 2, '홍어·가오리류': 2, '양태·삼세기류': 2, '갈치류': 2, '옥돔류': 2,
  '임연수어류': 2, '성대류': 2,
  '바리류': 3, '다랑어·참치류': 3, '아열대·손님고기': 3, '달고기류': 3,
  '메기·쏠종개류': 2, '독어종·기타': 3, '아귀·독돔류': 2,
  // 민물
  '붕어·잉어류': 1, '피라미·버들치류': 1, '황어·끄리류': 1, '모래무지·참마자류': 1,
  '동사리류': 1, '살치·치리류': 1, '망둑·밀어류': 1, '납자루류': 1, '종개·미꾸리류': 1,
  '송어·은어류': 2, '미꾸리·장어류': 2, '쏘가리·꺽지류': 2, '메기·동자개류': 2,
  '외래어종': 2, '가물치류': 2,
  '철갑상어류': 3, '자라류': 3,
};

const TIER3_SLUGS = new Set([
  'hok-dom', 'dol-dom', 'daegu', 'myeongtae', 'gaetjang-eo', 'daege', 'bul-eun-dae-ge',
  'jaet-bang-eo', 'cham-dom', 'gamseong-dom', 'yeolmok-eo', 'ssogari', 'baeseu', 'yeon-eo',
  'cheol-gap-sang-eo', 'ja-ra', 'baek-nyeon-eo', 'cho-eo', 'dol-mun-eo', 'bulk-bari',
  'neung-seong-eo', 'jaba-ri', 'cham-da-rang-eo', 'hwang-da-rang-eo', 'ga-da-rang-eo',
  'man-sae-gi', 'min-eo', 'muneo', 'mu-nui-o-jing-eo',
  // 2026-12-29 추가분 중 대물·희귀
  'hwang-da-rang-eo', 'beom-gajami', 'jaba-ri', 'dak-sae-u', 'hong-eo', 'ki-jo-gae',
  'eoreum-chi', 'miho-jonggae', 'buan-jonggae', 'kkochi-dongjagae', 'ganeun-dol-gogi',
  'ssugi-mi',
  // 2026-12-29 0009 추가분 중 대물·희귀
  'dot-dom', 'moktak-suguri',
]);

const TIER2_SLUGS = new Set([
  'jwi-noraemi', 'nong-eo', 'bang-eo', 'busiri', 'godeung-eo', 'samchi',
  'cham-dom', 'gamseong-dom', 'ojingeo', 'gab-ojingeo', 'kkotge', 'sancheon-eo', 'mujigae-song-eo',
  // 2026-12-29 0009 추가분 중 중급(유료터 대물·손님고기)
  'chan-nel-dongjagae', 'yeok-dom', 'hwangjul-kkamjeong-i', 'eoreng-nollae-gi',
]);

const TIER1_SLUGS = new Set(['gwang-eo']);

/** 희귀도·난이도 1~3 (분류 기반 + 대물/희귀 어종 보정 + 법정 금지체장 기준 보정) */
export function speciesTier(row) {
  if (!row) return 1;
  const slug = String(row.slug || '');
  let tier = TIER_BY_CATEGORY[String(row.category || '')] || 1;
  if (TIER3_SLUGS.has(slug)) tier = 3;
  else if (TIER2_SLUGS.has(slug)) tier = Math.max(tier, 2);
  const minSize = row.min_size_cm == null ? null : Number(row.min_size_cm);
  if (minSize != null) {
    if (minSize >= 40) tier = Math.max(tier, 3);
    else if (minSize >= 30) tier = Math.max(tier, 2);
  }
  if (TIER1_SLUGS.has(slug)) tier = 1;
  return Math.min(3, Math.max(1, tier));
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
    tier: speciesTier(row),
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
    is_custom: Number(row.is_custom || 0) === 1,
    catch_count: catchCount,
    pb_cm: pb,
    best_photo_key: row.best_photo_key || null,
    photo_url: row.best_photo_key ? `/api/photos/${row.best_photo_key}` : null,
    caught: catchCount > 0,
  };
}

/* ───────────── 사용자 직접 추가 어종 (희귀종·손님고기) ───────────── */

export const SPECIES_SHAPES = [
  // 2026-12-29 해부학적 체형 35종
  'flounder-left', 'flounder-right', 'sole', 'goby', 'loach', 'eel', 'flathead', 'rockfish', 'bream',
  'mackerel', 'hairtail', 'puffer', 'filefish', 'needle', 'herring', 'squid', 'cuttlefish', 'octopus',
  'crab', 'shrimp', 'mud-shrimp', 'shell', 'abalone', 'conch', 'sea-squirt', 'sea-cucumber', 'carp', 'bass', 'catfish',
  'trout', 'minnow', 'cod', 'snailfish', 'skate', 'turtle', 'sturgeon',
  // 구 10종 키(이전 클라이언트 호환 · silhouettes.js 에서 새 체형으로 연결)
  'flat', 'fusiform', 'elongate', 'small', 'cephalopod',
];

export const DEFAULT_CUSTOM_CATEGORY = '기타·희귀종';

export function inferSilhouetteKey({ category = '', name_ko = '' } = {}) {
  const c = `${category} ${name_ko}`;
  if (/갑오징어/.test(c)) return 'cuttlefish';
  if (/두족|오징어|한치|꼴뚜기/.test(c)) return 'squid';
  if (/문어|낙지|주꾸미/.test(c)) return 'octopus';
  if (/게류|대게|꽃게|돌게|참게|게$/.test(c)) return 'crab';
  if (/쏙|갯가재/.test(c)) return 'mud-shrimp';
  if (/새우|닭새우/.test(c)) return 'shrimp';
  if (/전복/.test(c)) return 'abalone';
  if (/소라|고둥/.test(c)) return 'conch';
  if (/해삼/.test(c)) return 'sea-cucumber';
  if (/멍게|미더덕/.test(c)) return 'sea-squirt';
  if (/조개|가리비|바지락|키조개|홍합/.test(c)) return 'shell';
  if (/자라/.test(c)) return 'turtle';
  if (/가물치|쏘가리|꺽지|배스|농어/.test(c)) return 'bass';
  if (/메기|동자개|자가사리|퉁가리|쏠종개/.test(c)) return 'catfish';
  if (/가자미/.test(c)) return 'flounder-right';
  if (/넙치|광어|강도다리/.test(c)) return 'flounder-left';
  if (/서대/.test(c)) return 'sole';
  if (/쥐치/.test(c)) return 'filefish';
  if (/홍어|가오리|노랑가오리/.test(c)) return 'skate';
  if (/복어|복$/.test(c)) return 'puffer';
  if (/망둑|밀어|꾹저구|동사리/.test(c)) return 'goby';
  if (/종개|미꾸|수수/.test(c)) return 'loach';
  if (/장어|드렁허리/.test(c)) return 'eel';
  if (/꼼치|물메기|베도라치|미거지/.test(c)) return 'snailfish';
  if (/양태/.test(c)) return 'flathead';
  if (/갈치/.test(c)) return 'hairtail';
  if (/학공치|꽁치|까나리/.test(c)) return 'needle';
  if (/고등어|삼치|방어|전갱이|다랑어|참치|부시리/.test(c)) return 'mackerel';
  if (/청어|전어|정어리|밴댕이|준치|숭어|양미리|웅어/.test(c)) return 'herring';
  if (/대구|명태|도루묵/.test(c)) return 'cod';
  if (/철갑상어/.test(c)) return 'sturgeon';
  if (/송어|산천어|열목어|연어|은어/.test(c)) return 'trout';
  if (/잉어|붕어|향어|백련어|초어|대두어/.test(c)) return 'carp';
  if (/아귀/.test(c)) return 'flathead';
  if (/돔|벵에|달고기|망상어/.test(c)) return 'bream';
  if (/우럭|볼락|바리|양태|삼세기|성대|감펭|쏨뱅이|미역치|쑤기미/.test(c)) return 'rockfish';
  if (/피라미|버들치|살치|치리|송사리|빙어|누치|모래무지|마자|몰개|돌고기/.test(c)) return 'minnow';
  return 'bass';
}

function cleanField(v, max) {
  if (v == null) return '';
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\s+/g, ' ');
  if (s.length > max) return null;
  return s;
}

/**
 * 직접 추가 어종 입력 검증.
 * @returns {{ok:true, value:object} | {ok:false, error:string, field?:string}}
 */
export function parseCustomSpeciesPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: '요청 형식이 올바르지 않습니다.' };
  }
  const nameKo = cleanField(body.name_ko, 40);
  if (nameKo === null) return { ok: false, error: '어종명은 40자 이내로 입력해 주세요.', field: 'name_ko' };
  if (!nameKo) return { ok: false, error: '어종명을 입력해 주세요.', field: 'name_ko' };

  const water = body.water_type;
  if (water !== 'sea' && water !== 'fresh') {
    return { ok: false, error: '바다 또는 민물을 선택해 주세요.', field: 'water_type' };
  }

  const categoryRaw = cleanField(body.category, 30);
  if (categoryRaw === null) return { ok: false, error: '분류는 30자 이내로 입력해 주세요.', field: 'category' };
  const category = categoryRaw || DEFAULT_CUSTOM_CATEGORY;

  const nameEn = cleanField(body.name_en, 80);
  if (nameEn === null) return { ok: false, error: '영문명은 80자 이내로 입력해 주세요.', field: 'name_en' };

  const description = cleanField(body.description, 500);
  if (description === null) return { ok: false, error: '설명은 500자 이내로 입력해 주세요.', field: 'description' };

  let shape = '';
  if (body.silhouette_key != null && body.silhouette_key !== '') {
    if (typeof body.silhouette_key !== 'string' || !SPECIES_SHAPES.includes(body.silhouette_key)) {
      return { ok: false, error: '체형 값이 올바르지 않습니다.', field: 'silhouette_key' };
    }
    shape = body.silhouette_key;
  } else {
    shape = inferSilhouetteKey({ category, name_ko: nameKo });
  }

  return {
    ok: true,
    value: {
      name_ko: nameKo,
      name_en: nameEn,
      water_type: water,
      category,
      description,
      silhouette_key: shape,
    },
  };
}

/** 같은 이름(또는 별칭)이 이미 도감에 있는지 — 있으면 그 행을 돌려준다. */
export function findDuplicateSpecies(rows, nameKo) {
  const target = compact(nameKo);
  if (!target) return null;
  for (const row of rows || []) {
    if (compact(row.name_ko) === target) return row;
    const aliases = String(row.aliases || '').split(',').map(compact).filter(Boolean);
    if (aliases.includes(target)) return row;
  }
  return null;
}
