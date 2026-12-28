# 낚시도감 (fishing-dex)

실제 낚시로 잡은 고기를 **바다 / 민물**로 나눠 모으는 1인 전용 필드 도감 웹앱.
Cloudflare **Pages + Pages Functions + D1** 무료 환경에서 동작하며, 사진은 R2가 있으면 R2에, 없으면 D1(BLOB)에 저장합니다.

- 아웃도어 매거진 / 필드 가이드 톤 — 바다 `#0D2F45~#164863` · 민물 `#183B2E~#245442` 풀블리드 히어로(등고선·파도 SVG 패턴), 따뜨한 크림 페이퍼(`#F4F0E6`), 오프화이트 카드(`#FFFFFF`) + 얍은 보더(`#E2DDD2`), 테라코타/코랄(`#C85630`)·웜 골드(`#C58B2A`) 포인트, 모서리 6~10px·가벼운 그림자 (Pretendard 자체 호스팅, 이모지 없음)
- 한국 대표 어종 **135종** (바다 90 + 민물 45) 시드 내장 — 제주·남해·동해 인기종, 대물·갯바위·선상, 아열대 손님고기, 두족류·갑각류까지
- 어종별 **멀티톤 컬러 벡터 일러스트** — 체형 10종(돔·평체·방추형·우럭·장어·소형·오징어·문어·게·메기) × 어종별 팔레트 135종(등→몸통→배 그라데이션 + 지느러미 + 줄무늬·점박이·측선·비늘 + 눈). 미등록은 빈티지 도감 플레이트 정(채도·세피아 조정 + `미등록` 라벨), 등록 완료는 풀 컬러 + PB 하이라이트
- **새 어종 직접 추가** — 도감·조과 등록 화면에서 희귀종·손님고기를 이름·수역·분류·체형(컬러 미리보기)으로 바로 등록(No. 136부터 자동 번호, `직접 추가` 표시)
- 비밀번호(간단 PIN) 로그인 · HMAC 서명 HttpOnly 쿠키 세션 (본인 전용, 모든 조회·등록은 로그인 후)

---

## 1. 화면 & 기능

| 탭 | 내용 |
| --- | --- |
| **도감** | 풀블리드 히어로 배너(바다/민물 전환 시 색·제목·패턴 부드럽게 전환, `1 / 90종` · `1%` 수집률 + 골드/코랄 프로그레스 바, 하단 `바다 90종 / 민물 45종` 탭), 흰 검색창, `전체 / 잡은 어종 / 미등록` 세그먼트 컨트롤, 가로 스크롤 카테고리 칩, 어종명·영문명·별칭·**초성 검색**(`ㄱㅇ` → 광어·갑오징어·전갱이), 4:3 워시 배경 컬러 일러스트 카드(미등록=빈티지 플레이트 + `미등록` 라벨 / 등록=대표 사진 full-bleed 또는 풀 컬러 일러스트 + **PB cm**·마릿수), `+ 새 어종 직접 추가`, 어종 상세 드로어(제철·대표 미끼·금어기·금지체장·내 PB·포획 히스토리·`이 어종으로 등록`) |
| **등록** | 모바일 1분 플로우 — 사진 선택/촬영(`accept="image/*"`) → 클라이언트에서 **EXIF 촬영일시·GPS 자동 입력** → Canvas로 **긴 변 1200px·품질 0.82 WebP(미지원 시 JPEG)** 리사이즈(700KB 넘으면 품질을 낮춰 재시도, 서버 상한 1.5MB) → **바다 / 민물** → 어종 초성 검색·선택, 검색 결과가 없거나 하단 버튼으로 **`새 어종 직접 추가`**(입력 후 즉시 자동 선택) → **금어기/금지체장 자동 경고 배너 + PB 힌트** (한국어 받침 조사 자동 처리: `쥐노래미는`, `우럭은`, `광어는`) → 체장(cm)·무게(kg)·미끼·포인트명·좌표(현재 위치 버튼/직접 입력)·포획/방생·메모 → 저장 시 서버가 **첫 포획 / 신기록(+X.Xcm)** 판정, 결과 모달 |
| **기록** | 최신순 타임라인, 바다/민물·포획/방생·포인트 필터, 카드에 사진·체장·PB·방생 배지·미끼·무게·메모, 좌표가 있으면 **카카오맵 / 네이버지도 / 어항 지도(harbor-fishing-map)** 외부 링크, 수정(같은 폼 재사용)·삭제(확인 모달) |
| **통계** | 바다/민물 수집률 카드, 총 조과(바다/민물/방생) + 비율 바, 최근 12개월 월별 막대 차트, 체장 TOP 5, 자주 잡은 포인트 TOP 5, 자주 쓴 미끼·채비 TOP 5 |

모바일(390×844, 360×740)은 하단 고정 탭 바, 데스크톱(≥900px)은 상단 탭 바를 씁니다.

---

## 2. 프로젝트 구조

```
fishing-dex/
├── migrations/
│   ├── 0001_init.sql            # species / catches / catch_photos / login_attempts
│   ├── 0002_seed_species.sql    # 기존 65종 시드 (바다 40 + 민물 25)
│   └── 0003_expand_species.sql  # is_custom 컬럼 + 135종 전체 시드(INSERT OR IGNORE, 바다 90 + 민물 45)
├── functions/
│   ├── _lib/                    # http·auth(HMAC 세션)·species(초성 검색)·validate·catches
│   └── api/
│       ├── _middleware.js       # 동일 출처(CSRF) 검사 + 세션 인증 (login·me·health 외)
│       ├── health.js            # GET
│       ├── stats.js             # GET
│       ├── auth/login.js        # POST (brute-force 8회/10분 제한)
│       ├── auth/logout.js       # POST
│       ├── auth/me.js           # GET → { authenticated }
│       ├── species/index.js     # GET 목록/검색/필터/수집률 · POST 새 어종 직접 추가
│       ├── species/[slug].js    # GET 상세 + 히스토리 · DELETE(직접 추가 어종만, 조과 0건일 때)
│       ├── catches/index.js     # GET 목록(필터) / POST 등록(PB 판정)
│       ├── catches/[id].js      # GET / PUT·PATCH / DELETE (사진 고아 정리)
│       ├── photos/index.js      # POST 업로드 (multipart · JSON data URL · raw image/*)
│       └── photos/[key].js      # GET 사진 (R2 또는 D1 BLOB, ETag/304)
├── public/                      # 정적 프런트 (빌드 없음)
│   ├── index.html
│   ├── styles.css
│   ├── app.js                   # 해시 라우팅 SPA (#/dex, #/add, #/records, #/stats)
│   ├── exif.js                  # 순수 JS JPEG EXIF 파서 (DateTimeOriginal + GPS)
│   ├── silhouettes.js           # 멀티톤 컬러 어종 일러스트 — 체형 10종 × 어종별 팔레트 135종
│   ├── favicon.svg · _headers   # 파비콘 · CSP/보안 헤더
│   └── fonts/PretendardVariable.woff2
├── scripts/
│   ├── build_seed.py            # 어종 시드 SQL 생성기
│   └── dev.sh                   # 로컬 개발 서버 + 로컬 D1 마이그레이션
├── tests/
│   ├── _server.py               # 로컬 wrangler pages dev 실행 헬퍼
│   ├── api_e2e.py               # API 실제 호출 E2E (172 checks)
│   ├── browser_qa.py            # Playwright 실브라우저 QA (245 checks) + 스크린샷
│   ├── make_fixtures.py         # EXIF 테스트 사진 생성
│   └── fixtures/                # catch_exif.jpg(EXIF date+GPS) · catch_plain.jpg · sample.png
├── wrangler.toml
├── .dev.vars.example            # (`.dev.vars` 는 커밋 금지)
└── .gitignore
```

---

## 3. 로컬 실행

```bash
cd fishing-dex
cp .dev.vars.example .dev.vars        # 없으면 scripts/dev.sh 가 복사해 줌
bash scripts/dev.sh                   # 로컬 D1 마이그레이션 후 http://127.0.0.1:8788
```

- `.dev.vars` 기본 로컬 개발값
  - `ADMIN_PASSWORD=1234`
  - `SESSION_SECRET=local-dev-only-...` (아무 긴 문자열)
- ⚠️ **원격 배포 전에는 반드시 `ADMIN_PASSWORD`를 4자리 숫자 PIN이 아닌 다른 값으로 바꾸고**, `SESSION_SECRET`도 새 임의 문자열로 교체하세요. (`wrangler pages secret put` 참고 — 아래 6장)
- `node` / `wrangler` 가 PATH에 없으면 `NODE_BIN`, `WRANGLER_BIN` 환경변수로 경로를 지정할 수 있습니다.

### 로컬 D1 초기화(시드부터 다시)

```bash
rm -rf .wrangler/state
wrangler d1 migrations apply fishing-dex-db --local
```

---

## 4. 어종 데이터 & 법령 기준

- 시드: `migrations/0002_seed_species.sql`(기존 65종) + `migrations/0003_expand_species.sql`(135종 전체, `INSERT OR IGNORE`) — 생성기 `scripts/build_seed.py`. `wrangler d1 migrations apply` 는 적용한 마이그레이션을 기록하므로 두 파일을 순서대로 한 번씩 실행합니다. 0003 은 `is_custom` 컬럼을 추가하고 기존 민물 25종의 `sort_order` 를 91~115로 옮깁니다(0002 없이 단독 적용해도 135종).
- 도감 번호(No.)는 전역 `sort_order` 순서입니다 — 바다 1~90, 민물 91~135, `새 어종 직접 추가`는 136부터. 어종 `id`/`slug`는 기존 65종 그대로 유지했습니다.
- 신규 70종은 전국 공통 금어기·금지체장이 확인된 값만 넣었고, 확실하지 않은 값은 `NULL`/빈 문자열로 두어 화면의 참고 고지를 따릅니다.
- 수정은 `scripts/build_seed.py` 를 고친 뒤 `python3 scripts/build_seed.py` 로 SQL을 다시 만들고 마이그레이션을 재적용합니다.
- 각 어종 필드: `id, slug, name_ko, name_en, water_type(sea|fresh), category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order`
- **금어기·금지체장 출처** (2026-12-28 확인)
  - 수산자원관리법 시행령 **[별표 1]** 수산자원의 포획·채취 금지 기간·구역 및 수심 (개정 2026-06-23)
  - 수산자원관리법 시행령 **[별표 2]** 수산자원의 포획·채취금지 체장 또는 체중 (개정 2024-06-04)
- 원칙
  - 공식 별표에 **확실한 값만** `min_size_cm` / `ban_start_mmdd`·`ban_end_mmdd` 에 넣었습니다.
  - 해양수산부 장관 **고시**로 기간이 정해지는 어종(고등어·꽃게)은 고정 구간을 두지 않고(`ban_start_mmdd = NULL`) `banned_period` 문장으로만 안내합니다.
  - **민물 45종**은 전국 공통 금어기·금지체장이 없어(광역시·도 고시) 모두 `NULL`/빈 값이며 화면에 "지자체 고시 확인"을 표시합니다.
  - 앱의 자동 경고 배너와 상세 화면에는 항상 **"참고용 · 수산자원관리법 시행령 별표와 지자체·해양수산부 최신 고시 확인"** 고지가 붙습니다.

| 종 | 금어기 (별표 1) | 금지체장 (별표 2) |
| --- | --- | --- |
| 광어(넙치) | — | 35cm 이하 |
| 우럭(조피볼락) | — | 23cm 이하 |
| 볼락 | — | 15cm 이하 |
| 쥐노래미 | 11/1~12/31 (백령·대청 11/15~12/14) | 20cm 이하 |
| 농어 | — | 30cm 이하 |
| 도다리(문치가자미) | 12/1~다음 해 1/31 | 20cm 이하 |
| 참돔 | — | 24cm 이하 |
| 감성돔 | 5/1~5/31 | 25cm 이하 |
| 돌돔 | — | 24cm 이하 |
| 고등어 | 4/1~6/30 중 1개월(장관 고시) | 21cm 이하(어획량 20% 미만 예외) |
| 삼치 | 5/1~5/31 | — |
| 방어 | — | 30cm 이하 |
| 청어 | — | 20cm 이하 |
| 대구 | 1/16~2/15 | 35cm 이하 |
| 도루묵 | — | 11cm 이하 |
| 명태 | 연중(1/1~12/31) | — |
| 아나고(붕장어) | — | 35cm 이하(항문장) |
| 갯장어(하모) | — | 40cm 이하 |
| 오징어(살오징어) | 4/1~5/31 (업종별 4/30까지) | 15cm 이하(외투장, 20% 미만 예외) |
| 주꾸미 | 5/11~8/31 | — |
| 문어(참문어) | 5/16~6/30 (시·도 별도 고시 가능) | 대문어 600g 이하(일부 해역, 체장 아님) |
| 낙지 | 6/1~6/30 (시·도 고시 가능) | — |
| 대게 | 6/1~11/30 (일부 해역 별도) | 두흉갑장 9cm 이하 |
| 꽃게 | 6/1~9/30 중 2개월 이내(장관 고시, 보통 6/21~8/20) | 두흉갑장 6.4cm 이하 |
| 전어 | 5/1~7/15 (강원·경북 제외) | — |

> 법령은 수시로 바뀝니다. 해마다 `scripts/build_seed.py` 의 값을 최신 별표와 대조해 갱신하세요.

---

## 5. API

모든 `/api/*` 는 `Origin` 이 다른 쓰기 요청을 403 으로 막고, `login`·`me`·`health` 외에는 유효한 세션 쿠키가 필요합니다(없으면 401).

| Method | Path | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 상태·어종 수·사진 저장소(`d1`/`r2`) |
| POST | `/api/auth/login` | `{ password }` → 세션 쿠키(30일, HttpOnly·SameSite=Lax·Secure on https). 10분 내 8회 실패 시 429 |
| POST | `/api/auth/logout` | 쿠키 삭제 |
| GET | `/api/auth/me` | `{ authenticated: true/false }` |
| GET | `/api/species` | 쿼리 `water`, `q`(초성·별칭·영문), `category`, `status`(all/caught/uncaught). `items`, `summary`, `categories` |
| GET | `/api/species/:slug` | 상세 + `history` + PB (+ `is_custom`) |
| POST | `/api/species` | 새 어종 직접 추가(인증·same-origin). `{ name_ko(1~40, 필수), water_type, category(기본 기타·희귀종), name_en, description, silhouette_key }` → 201 `{ item }` / 중복 이름·별칭 409 / 검증 400 |
| DELETE | `/api/species/:slug` | `is_custom=1` 이고 연결 조과 0건일 때만 삭제. 기본 어종 403 · 조과 있음 409 |
| GET | `/api/catches` | 쿼리 `water`, `disposition`, `spot`, `species(슬러그)`, `species_id`, `limit`, `offset` → `items`, `total`, `spots` |
| POST | `/api/catches` | 조과 등록 → `item`, `result{ first_catch, new_pb, pb_delta, previous_pb_cm, pb_cm, catch_count }` |
| GET/PUT/PATCH/DELETE | `/api/catches/:id` | 조회·수정(같은 판정 반환)·삭제(연결된 고아 사진도 삭제) |
| POST | `/api/photos` | multipart `file` · JSON `{ dataUrl }` · raw `image/*` (WebP/JPEG/PNG, ≤1.5MB) → `{ key, url }` |
| GET | `/api/photos/:key` | 사진 바이트 (ETag/304, `nosniff`, `Cache-Control: private, immutable`) |
| GET | `/api/stats` | `summary`, `collection`, `by_water`, `pb_top`, `monthly`(최근 12개월, KST), `top_spots`, `top_baits` |

### 사진 저장
1. 브라우저: EXIF(촬영일시·GPS) 파싱 → Canvas 리사이즈(1200px, 0.82 WebP/JPEG, 700KB 가드) → 저장 시 `POST /api/photos`
2. 서버: **R2 바인딩(`PHOTOS`)이 있으면 R2에 저장**하고 `catch_photos.storage='r2'` 메타데이터만 남김. 없으면 `catch_photos.data`(D1 BLOB) 폴백 → 어느 환경에서도 동작.
3. 조과 삭제·사진 교체 시 참조가 사라진 사진은 자동 삭제됩니다.

---

## 6. Cloudflare 원격 배포 (무료 플랜)

`wrangler` 로그인이 필요합니다(`wrangler login` 또는 `CLOUDFLARE_API_TOKEN`).

```bash
# 1) D1 데이터베이스 생성 → 출력된 database_id 를 wrangler.toml 에 반영
wrangler d1 create fishing-dex-db

# 2) 마이그레이션(스키마 + 0002 기존 65종 + 0003 135종) 원격 적용
wrangler d1 migrations apply fishing-dex-db --remote

# 3) Pages 프로젝트 생성 (git 연동 안 하고 직접 배포할 때)
wrangler pages project create fishing-dex --production-branch main

# 4) 비밀값 등록 — 로컬 .dev.vars 값과 다르게!
wrangler pages secret put ADMIN_PASSWORD --project-name fishing-dex
wrangler pages secret put SESSION_SECRET --project-name fishing-dex

# 5) 배포 (public + functions + _headers)
wrangler pages deploy public --project-name fishing-dex --branch main
```

- 배포 후 주소: `https://fishing-dex.pages.dev` (프로젝트 이름에 따라 `*.pages.dev` 서브도메인 생성)
- **GitHub 연동 자동 배포**를 원하면 Cloudflare 대시보드 → Workers & Pages → `fishing-dex` → Settings → Builds & deployments 에서 저장소 `devsunset/fishing-dex` 를 연결하고
  - Framework preset: `None`, Build command: `exit 0`(또는 빈 값), Build output directory: `public`, Root directory: `/`
- **R2 사진 저장(선택)**: 대시보드에서 R2 버킷 `fishing-dex-photos` 생성 → `wrangler.toml` 의 `[[r2_buckets]]` 주석 해제 → 재배포. R2를 켜지 않아도 D1 폴백으로 모든 기능이 동작합니다.
- `wrangler.toml` 의 `database_id` 는 생성 전 자리표시자(`00000000-0000-4000-8000-000000000000`)입니다. **원격 배포 전 1)에서 받은 값으로 반드시 교체**하세요.

---

## 7. 테스트

```bash
# 1) 백엔드 API 실제 호출 E2E (로컬 D1 초기화 → wrangler pages dev → 전 엔드포인트 호출 → 종료)
python3 tests/api_e2e.py            # 172 PASS / 0 FAIL

# 2) 실브라우저 QA (Playwright Chromium, 데스크톱 1440×900 · 모바일 390×844 · 360×740)
python3 tests/browser_qa.py         # 245 PASS / 0 FAIL, 스크린샷 → /workspace/downloads/fishing-dex
```

- 최신 실행 결과: **API E2E 172 PASS / 0 FAIL**, **브라우저 QA 245 PASS / 0 FAIL**
- 브라우저 QA가 검증하는 것: 로그인 실패·성공, 아웃도어 매거진 히어로(바다/민물 제목·색 전환), 바다 90종/민물 45종 전환, 컬러 일러스트 그라데이션 렌더, 초성·이름 검색, 상태/카테고리 필터, 어종 상세 드로어, 사진 EXIF 자동 채움 + 1200×900 리사이즈, 금어기·금지체장 경고 배너 토글, **한국어 받침 조사(`쥐노래미는`·`광어는`·`우럭은`)와 수역 라벨(`바다 / 민물`)**, 현재 위치/좌표 지우기, 첫 포획/신기록(+X.Xcm)/PB 유지 모달, **새 어종 직접 추가(도감 빈 검색·조과 등록 화면 → 모달 체형 미리보기 → 즉시 자동 선택 → 도감 컬러 일러스트 카드 · No. 136/137 · 중복 409)**, 기록 필터·수정·삭제(확인 모달), 통계 화면 갱신, 로그아웃·재로그인, 콘솔 오류·`pageerror` 0건, 가로 넘침 0건
- 콘솔 오류 집계에서 **의도적으로 틀린 비밀번호를 넣어 발생하는 401 네트워크 로그 1건**(`/api/auth/login`)과 **의도한 중복 어종 409 로그 1건**(`/api/species`)만 분리합니다. 그 외 콘솔 오류·`pageerror`는 0건이어야 통과합니다.
- 헤드리스 환경에서 Chromium 라이브러리가 필요하면 `LD_LIBRARY_PATH` 를 지정해 실행하세요. (예: 이 작업 환경은 `/workspace/.cache/chromium-libs/usr/lib/x86_64-linux-gnu`)

---

## 8. 보안 메모 & 한계

- 단일 사용자(owner) 전용입니다. 세션은 HMAC-SHA256 서명 쿠키(30일, HttpOnly·SameSite=Lax, HTTPS에서 Secure)로, **로그아웃은 쿠키를 지우는 방식**이므로 브라우저 밖으로 유출된 기존 토큰은 만료 전까지 유효합니다. 의심되면 `SESSION_SECRET` 을 교체하세요.
- `새 어종 직접 추가`는 로그인한 본인만 가능하고, 이름·별칭 중복은 409로 막으며, 기본 어종은 삭제할 수 없습니다(직접 추가 어종도 조과가 있으면 삭제 409).
- **법정 정보 미확인 종**: 신규 70종은 전국 공통 기준이 확실한 항목만 `NULL`로 두었으므로, 제주·지자체 고시(바리류·대게류 등)는 화면 참고 고지대로 확인이 필요합니다.
- 비밀번호 비교·서명 검증은 상수 시간 비교를 사용하고, 로그인 실패는 IP당 10분 8회 초과 시 429로 잠급니다.
- `_headers` 로 CSP(`default-src 'self'`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin` 을 설정합니다. 외부 지도 링크는 새 탭(`rel="noopener noreferrer"`)으로 엽니다.
- 금어기·금지체장은 **참고용**입니다. 법적 판단은 지자체·해양수산부 최신 고시를 확인하세요.
- 좌표는 EXIF·현재 위치(브라우저 권한 필요)·직접 입력으로만 저장하며, 메인 지도는 두지 않았습니다(카카오맵·네이버지도·어항 지도 링크로 연결).
