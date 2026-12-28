# 낚시도감 (fishing-dex)

실제 낚시로 잡은 고기를 **바다 / 민물**로 나눠 모으는 **멀티유저 낚시도감** 웹앱.
아이디 + 비밀번호로 가입해 각자 도감을 관리하고, **수집왕 · 대물왕 · 조과왕** 랭킹으로 겨루며, **업적 뱃지 18종**(GitHub Achievements 스타일 전용 SVG 엠블럼)을 모으고, 조과를 **인증 카드 PNG(1080×1350)** 로 저장할 수 있습니다.
Cloudflare **Pages + Pages Functions + D1** 무료 환경에서 동작하며, 사진은 **D1(BLOB)** 에 저장합니다(`photo_storage: "d1"`, R2 미사용).

- 화이트 + 쿨그레이 + 단일 포인트 컬러의 절제된 프로덕트 UI — 순백 바탕(`#FFFFFF`)·연회색 면(`#F5F6F8`)·헤어라인(`#E8EAEE`), 텍스트 `#111318`/`#6B7280`, 포인트는 바다 활성 `#0B5A7A` · 민물 활성 `#1B6148` · 경고 `#C0392B`만 사용. **화면 스킨 4종**(`라이트` `#FFFFFF` · `아이보리` `#FAF6EE` · `다크` `#0F1318` · `딥 오션` `#0B1822`)을 `html[data-theme]` + CSS 변수로 즉시 전환(`localStorage['fdx_theme']`, `<head>` 인라인 스크립트로 FOUC 방지 — CSP `sha256` 해시 허용). Pretendard 자체 호스팅, 이모지 없음
- **AI 어종 판별** — 조과 등록 사진을 압축한 뒤 `POST /api/identify`(Cloudflare Pages Function → Google Gemini Flash Vision, 기본 `gemini-3.5-flash-lite`)가 도감 233종 목록을 프롬프트에 넣고 **JSON 스키마**(`detected_fish` · `candidates` 최대 3 · `not_in_dex_name`)로 응답. 후보 탭 → 바다/민물 + 어종 자동 선택, 도감 밖 어종은 **새 어종 추가** 원터치
- **HEIC 원본 EXIF** — `public/exif.js` 가 ISO BMFF(`meta` → `iinf`/`infe Exif`/`iloc`/`idat`/`mdat`)의 Exif 아이템을 찾아 **촬영일시**를 읽는다 (JPEG APP1 과 동일한 `readTiff`). *위치(GPS) 판독·좌표 입력은 2026-12-29 제거 — DB `lat`/`lng` 컬럼과 API 는 하위호환 유지*
- 한국 대표 어종 **233종** (바다 151 + 민물 82) 시드 내장 — 기존 135종 + **`migrations/0007_more_species_and_aliases.sql` 75종 추가** + **`migrations/0008_ssoljonggae_and_cross_water.sql` 2종 추가(쏠종개·쑤기미 — 바다 독어종)** + **`migrations/0009_fishing_cafe_and_missing_species.sql` 21종 추가(낚시카페·유료터·생활·선상·갯바위 대표 어종 — 민물 5: 향붕어·역돔·찬넬동자개·대두어·비단잉어 / 바다 16: 황줄깜정이·독돔·아귀·놀래기·어렝놀래기·정어리·복섬·검복·돗돔·곰치·목탁수구리·갯가재·꽃새우·보리새우·장치·괴도라치)**(가자미·넙치류 10, 망둑어류 4, 종개·미꾸리류 16, 볼락·쏨뱅이·돔·패류·새우류 등 바다 43 / 민물 32) · **방언·이명 검색**(`망둥어`→문절망둑, `어구가자미`→용가자미, `봄도다리`→문치가자미, `쌀종개`→쌀미꾸리, `빠가사리`→동자개, `씉종개`·`쓸종개`→쏠종개, `밀황어`→황어 …) · **수역 엄격 필터**(교차 검색 없음 — 선택한 `바다`/`민물` 수역 안에서만 검색·상태·카테고리·검색어를 AND로 적용: 바다 탭 `황어` → 0건 빈 상태, 민물 탭 `황어` → 황어 1종 · `기수·회유어` 태그 유지) · **2026.7.1 시행령 별표 1·2** 금어기/금지체장 반영 문치가자미 12/1~1/31·20cm, 참가자미·용가자미·기름가자미 20cm, 참홍어 체반폭 42cm·6/1~7/15, 미거지 40cm, 옥돔 7/21~8/20, 연어 10/1~11/30, 명태 연중 등 + 보호종(미호종개·부안종개·어름치·꼬치동자개·열목어·가는돌고기·꺽저기) 포획 절대 금지 표기
- 어종별 **멀티톤 컬러 벡터 일러스트** — **해부학적 체형 36종 × 어종별 팔레트 233종**(좌안 넙치형·우안 가자미형·서대형·망둑어형·종개·미꾸리형·장어형·양태형·볼락형·돔형·고등어형·갈치형·복어형·쥐치형·학공치형·청어형·오징어형·갑오징어형·문어형·게형·새우형·**쏙·갯가재형**·조개형·전복형·소라형·멍게형·해삼형·잉어형·배스형·메기형·송어형·피라미형·대구형·꼼치형·홍어형·자라형·철갑상어형). 미등록은 빈티지 플레이트, 등록 완료는 풀 컬러 + 대표 사진/PB
- **내 어종 직접 추가** — 희귀종·손님고기를 바로 등록(No. 213부터) · 해부학적 체형 22종 선택. 커스텀 어종은 **작성자 본인에게만** 노출됩니다
- **아이디 + 비밀번호 회원가입 · 로그인** (이메일·소셜 없음) · PBKDF2-SHA256(10만 회) · HMAC 서명 HttpOnly 쿠키 세션(**400일**, 남은 기간 350일 미만이면 `/api/auth/me` 접속 시 자동 연장) · 기록은 계정별 완전 격리

---

## 1. 화면 & 기능

| 탭 | 내용 |
| --- | --- |
| **도감** | 화이트 슬림 헤드 — **`바다 151` / `민물 82` 언더라인 탭**(바다 활성 `#0B5A7A` · 민물 활성 `#1B6148`) + 우측 `0 / 151` · `%` · 2px 진행 바 · **수집왕 랭킹 요약 링크**(`수집왕 4위 · 2종 →`). 검색창(연회색 면 입력) + **`+ 어종 추가`**(도감에 없는 새 어종 추가 — 하단 `등록` 탭과 구분, 360px 1줄 유지), **수역 엄격 필터**(교차 검색 카드·바로 선택·교차 배너 전면 제거 — 선택한 수역 `water` AND 상태 `status` AND 카테고리 `category` AND 검색어 `q`만 적용, `황어`·`은어`·`연어`·`뱀장어`는 `기수·회유어` 태그 유지), **등록 완료 닫기 → `#/dex` 복귀 시 검색어·상태·카테고리 100% 초기화**(`resetDexFilters` 단일 지점 + `updateDexView`가 `#dex-search.value`를 `state.dex.q`와 1:1 동기화, `mountDex` 클릭 리스너는 `view.dataset.bound`로 1회만 등록), **법령 요약 한 줄(`금어기 N종`)**, 상태·카테고리 칩(모바일은 `전체 · 잡은 어종 · 미등록` + 카테고리를 한 줄로 통합, 카테고리 칩 재탭으로 해제), 29CM/무신사식 **테두리 없는 4:3 연회색 썸네일 + 어종명·분류(+기록 시 `PB 28.5cm · 1마리`)** 카드 — 미등록은 저채도 일러스트, `금어기`는 레드 텍스트만, 어종 상세 드로어(희귀도 3점·금어기 `지금 금어기`·금지체장·내 PB·히스토리·`이 어종으로 등록`). *`지금 제철` 필터 칩·`제철` 배지·시즌 카운트는 2026-12-29 전면 제거(금어기·금지체장 법령 표시만 유지)* |
| **등록** | **부제 `사진을 올리면 촬영일시를 자동으로 채워 드려요.` + 빨간 안내 `* 어종만 필수, 사진 등 나머지 항목은 모두 선택 사항입니다.`**(어종만 골라 사진·체장·무게·포인트·메모 없이 바로 등록 가능). **깔끔한 단일 중앙 컬럼(`max-width: 680px; margin: 0 auto`)** — 데스크톱 1440×900·1920×1080 과 모바일 390×660 모두 한 줄 흐름이라 어느 스크롤 위치에서도 한쪽만 빈 여백이 생기지 않습니다(sticky·2열 없음). 순서: `01 사진`(컴팩트 16:10 미리보기) → `AI 어종 판별`(사진 전에는 컴팩트한 1줄 안내) → `02 수역·어종`(목록 `max-height: 280px`) → 법령 배너 → `03 촬영 일시·크기` → `04 포인트 · 메모` → **하단 `등록 요약` 카드 + 풀폭 메인 CTA `도감에 등록하기`**(수역·어종·촬영일시·체장·포인트·연계 레이드 실시간 반영). `#/add?raid=ID` 로 들어오면 상단에 **`레이드 연계: 방 제목 + 코드` 배너**가 뜨고 저장 시 **개인 도감 + 레이드에 동시 자동 반영**. **숫자 입력 2필드(체장·무게)는 `type="text" inputmode="decimal" autocomplete="off"`** 로 전환해 문자·한글·특수문자·`e`·중복 소수점·`-` 를 실시간 정제(`sanitizeDecimalInput` — input·paste·compositionend·beforeinput + blur 정리, 소수 자리 체장 1·무게 2, 범위 체장 ≤300·무게 ≤500 인라인 안내)하고 `type="number"` 스피너는 사라졌습니다. **`AI 어종 판별` 카드 헤더 우측의 `자동 판별` 커스텀 토글 스위치**(`localStorage['fdx_ai_auto']`, **기본 OFF**)는 꺼져 있으면 사진을 올려도 자동 호출하지 않고 `AI로 판별하기` 버튼만 표시(무료 한도 절약) — 켜면 사진 압축 직후 자동 판별. **부제**: `01 사진` = `EXIF 촬영일시 자동 입력 · HEIC 자동 변환`, `AI 어종 판별` = `사진을 올리고 켜면 AI 어종 후보를 추천해요.` **`다시 판별`** 은 지금까지 보여 준 후보를 제외 목록(`aiExcludedIds`·`aiExcludedNames`)에 누적해 `exclude_ids`·`exclude_names` 로 보내고, 카드에 `제외한 후보: 우럭 · 광어` + `제외 초기화` 버튼을 표시(새 사진이면 자동 초기화). **위치(좌표) 입력·`현재 위치` 버튼·EXIF GPS 자동 입력·`채비(미끼)` 입력칸은 2026-12-29 전면 제거**(DB `lat`/`lng`/`bait` 컬럼·API 는 하위호환 유지 — 새 기록은 `null`/빈 값). 사진 선택/촬영 → **원본 File 을 맨 앞에서 `arrayBuffer()` 로 딱 1회만 메모리 복사**(안드로이드 `content://` 핸들 재사용·`NotReadableError` 방지, 스니핑·EXIF·HEIC 변환·디코드가 모두 복사본 사용) → **HEIC(삼성 고효율 사진) 자동 감지·JPG 변환**(MIME·확장자·매직바이트 3중 감지 — 헤더가 `ftyp heic/mif1/heix` 면 이름·MIME 이 `image/jpeg` 여도 무조건 HEIC 변환, HEIC일 때만 `heic-to` CSP 빌드 지연 로드, 실패 시 구체 안내) → 클라이언트 EXIF **촬영일시** 자동 입력(**HEIC 원본 포함**) → **`AI 어종 판별` 카드**(로딩 스피너·스켈레톤 → 후보 카드 `우럭 · 88%` + 관찰 이유 한 줄 → 탭 한 번으로 바다/민물·어종 자동 선택, `다시 판별`, 도감 밖 어종이면 `‘X’ 새 어종으로 추가` 원터치, 429·오류·물고기 없음은 빨간 경고 대신 담백한 안내 한 줄 + 수동 선택 유지) → **다단계 디코드 폴백**(큰 사진≥2MB: 방향+`resizeWidth:1600`+`resizeQuality:'high'` → `resizeWidth:1600` → 방향 보정 → 일반 `createImageBitmap` → `Image` objectURL(`decode()` 시도) → `FileReader` dataURL → 앞뒤 모션포토 등 잡데이터·Ultra-HDR/MPF 실패 시 `FF D8~FF D9` 순수 JPEG 구간 슬라이스 후 재시도, 전부 실패 시 `원인:` 에 오류 코드·매직바이트 hex 8바이트 진단) → Canvas 리사이즈(긴 변 1200px·품질 0.82 WebP/JPEG·700KB 가드, `toBlob` 실패 시 `toDataURL`→Blob 폴백) → 바다/민물 → 어종 초성 검색/선택(+`새 어종 직접 추가`) → **금어기·금지체장 자동 경고 배너 + PB 힌트**(한국어 받침 조사: `쥐노래미는`·`우럭은`) → 체장·무게·포인트·메모 → 저장 시 서버가 첫 포획/신기록(+X.Xcm) 판정 → 결과 모달(**우상단 `×` 닫기 버튼(44×44) — `×` 클릭·배경 탭·`Escape` 닫기 시 도감 탭 `#/dex` 로 즉시 이동, `계속 등록` 만 초기화된 `#/add` 유지 · 새 뱃지 획득 쇼케이스 동시 표시에서도 물고기 미리보기 박스 `flex-shrink:0; min-height:112px` 유지 · 안내 문구 `word-break: keep-all` · `인증 카드 저장` · `기록 수정` · `방금 기록 삭제`** 포함). *(처리(포획·방생) 선택 UI 는 2026-12-28c 제거 — 서버는 `disposition` 미전송 시 `kept` 로 하위호환 저장)* |
| **기록** | 29CM 주문내역식 **헤어라인 인덱스 리스트**(4:3 썸네일, 체장 우측 `tabular-nums`, 바다/민물 필터 한 줄 + 포인트 필터), 사진·체장·PB·무게·포인트·메모(기존 기록의 좌표·미끼는 DB 에 남아 있지만 새 기록 UI 에는 입력·표시하지 않음), **모바일에서도 또렷한 `수정` / `삭제`(레드 #C0392B) 텍스트 버튼 · `인증 카드 저장`**, 삭제 확인 모달(어종명·체장·날짜) |
| **랭킹** | 3보드 — **수집왕**(등록 어종 수, `전체/바다/민물`), **대물왕**(최고 체장 — 전체 또는 **어종별 PB 랭킹 드롭다운** `광어·감성돔·우럭·참돔·배스…`), **조과왕**(누적 마릿수, `전체/올해/이번 달` + 수역). **1~3위 오션(`#0B5A7A`)/실버/차콜 미니멀 포디엄 카드**(1~3위 타이포, 이름 옆 **보유 뱃지 수 `뱃지 N`**, 내 카드는 `내 기록` 표시), 4위~ 헤어라인 리스트 로우(`뱃지 N`, 내 계정 `is-me` 하이라이트), **내 순위 카드**(순위·수치·상위 %·참가 인원·뱃지 수), 공개 OFF 시 `랭킹 비공개 중` 안내, 빈 상태 CTA |
| **레이드** | 프라이빗 낚시 내기방 v1 — **상단·하단 내비게이션에 `레이드` 단독 메뉴**(`도감 · 등록 · 기록 · 레이드 · 랭킹 · 통계`, `#/raids` 직접 이동, 랭킹 내부 서브탭 제거). `#/raids` 목록(`+ 레이드 만들기` · `초대 코드로 참가`, `진행 중`/`종료됨` 카드: 제목·D-day·기간·수역·포인트·멤버 수·내 순위·조과/종수·초대 코드·방장 배지, 진행 중 카드의 **`초대 링크` 1탭 복사 버튼**), **`+ 레이드 만들기` 완료 직후 초대 안내 모달**(6자리 코드 · 전체 초대 링크 · `초대 링크 복사` · `코드만 복사` · 지원 시 `공유하기(navigator.share)` · `레이드 방으로 들어가기`), `#/raids/join/CODE` 초대 확인 화면(로그인 전이면 로그인/가입 후 자동 이동), `#/raids/:id` 방 상세(요약 헤더 · **6자리 초대 코드 · 링크 복사/코드 복사/새로고침** · **`+ 이 레이드에 조과 등록`** · `다종왕 | 대물왕 | 조과왕` 실시간 리더보드(주력 기준 ★, 포디엄+로우, 내 순위) · 멤버 관리(방장 종료/삭제/강퇴, 멤버 나가기) · **조과 피드**(사진·닉네임·어종·체장·시간, 좌표·포인트명·메모 비노출) · **결과 인증 카드 PNG 1080×1350**). 레이드 만들기 기간 선택도 기존 커스텀 달력·시간 피커 재사용 |
| **통계** | 상단 **핵심 KPI 4칸(수집 종 · 총 마릿수 · 최고 체장 · 획득 뱃지)** → **내 뱃지 진열장(`획득 N / 18`, 전체/획득/미획득 필터, 엠블럼 탭 상세 모달)** → 총 조과(바다/민물 비율) → 최근 12개월 월별 막대 → 최고 기록 TOP 5 → 자주 잡은 포인트 TOP 5 (본인 기준 · 미끼·채비 패널 제거) |

- **업적 뱃지 18종** (`migrations/0005_badges.sql` + `functions/_lib/badges.js` + `functions/api/badges.js` + `public/badges.js`) — `first_catch·dex_5·dex_10·dex_25·dex_50·dex_75·dex_100·dex_135·sea_10·sea_30·sea_50·fresh_5·fresh_15·fresh_30·big_50·big_100·catch_20·photo_5` (티어 `bronze/silver/gold/legend`). 별도 관리자 부여 없이 **기존 `catches`·`species` 기록에서 자동 계산**하고 조건을 처음 달성한 순간 `user_badges` 에 최초 획득 시각을 **1회만 기록**(`INSERT OR IGNORE` — 이미 달성한 기존 사용자도 조회·등록·랭킹 조회 시 자동 소급). **한 번 획득한 뱃지는 영구 보존**되고(기록을 지워도 이력 유지) `progress` 는 항상 현재 DB 기준으로 정확히 계산됩니다. 엠블럼은 이모지 없이 **티어별 프레임(원형 메달리온·육각형·방패·8각 광선) + 딥오션(바다)/포레스트(민물) 컬러의 전용 벡터 SVG** — 미획득은 그레이스케일 + 얇은 라인 + 진행률 바(`3 / 10`), 획득은 컬러 + 획득일 + 티어 라벨.
- **레이드(프라이빗 낚시 내기방) v1** (`migrations/0006_raids.sql` + `functions/_lib/raids.js` + `functions/api/raids/*` + `public/app.js`·`styles.css`) — 6자리 초대 코드(`[A-Z0-9]{6}`, 영문·숫자 최소 1자씩, UNIQUE·충돌 시 재시도)로 친구끼리 모여 겨루는 방. 로그인 사용자만(미인증 401), **방 멤버만 상세 열람(비멤버 403)**, 방장 전용 종료/삭제/강퇴, 본인 나가기. 조과는 `raid_catches` 로 연결되며 `POST /api/catches` 에 `raid_id` 를 보내면 **한 번에 개인 도감 + 레이드에 자동 반영**, 조과 삭제 시 `ON DELETE CASCADE` 로 피드·리더보드 즉시 재계산. 리더보드는 `species`(다종왕=어종 수) / `bigfish`(대물왕=최대 체장) / `count`(조과왕=마릿수) 3기준을 요청 시점에 실시간 계산(동점 공동 순위, 수역 제한 레이드 지원).
- **헤더 우측 프로필 버튼**(아바타 + 닉네임) → **프로필 모달**: **`화면 스킨` 4칸 컬러 스와치 선택기(라이트·아이보리·다크·딥 오션 — 누르면 즉시 전환·저장)**, **대표 획득 뱃지 최대 6개 미리보기 + `전체 뱃지 보기 →`(통계 뱃지 진열장으로 이동)**, 닉네임 변경, **랭킹 공개 ON/OFF 토글**, 비밀번호 변경, 내 아이디·가입일·총 기록·등록 어종·수집왕 순위 요약, 로그아웃
- **로그인 / 회원가입 화면**: 좌측 연회색 브랜드 패널(`낚시도감` + 9종 일러스트 콜라주), **우상단 스킨 순환 버튼**("라이트"·"아이보리"·"다크"·"딥 오션"), 우측 **`로그인` / `회원가입` 언더라인 탭 전환**, 아이디·비밀번호·닉네임(선택) 폼, **비밀번호 보기 눈 아이콘**, 인라인 유효성 오류
- **조과 인증 카드 PNG (Canvas 1080×1350)** — 결과 모달과 기록 카드의 `인증 카드 저장` 버튼으로 다운로드: 사용자 사진(없으면 컬러 일러스트) + 어종명 + 체장(cm) 크게 + 날짜·무게·포인트 + 흰 바탕 카드 + `첫 포획`/`개인 최고 기록` 배지 + `낚시도감` 워터마크 + `by 닉네임`
- **6탭 내비게이션** — `도감 · 등록 · 기록 · 레이드 · 랭킹 · 통계` (데스크톱 상단 6탭 / 모바일 하단 6탭 **고대비 4스킨 표면** — 불투명 단색 배경 + `1.5px` 상단 경계선 + 상향 그림자, 비활성 잉크 `#475569`(라이트·아이보리)/`#94A3B8`(다크)/`#CBD5E1`(오션) · 아이콘 22px · `stroke-width 1.9` · `11.5px/600`, 활성 탭은 **둥근 소프트 필 배경** + 포인트 컬러 `800` + `stroke-width 2.3` + 상단 3px 인디케이터 바, 390×660·360×620 넘침·줄바꿈·글자 잘림 0건)

---

## 2. 프로젝트 구조

```
fishing-dex/
├── migrations/
│   ├── 0001_init.sql              # species / catches / catch_photos / login_attempts
│   ├── 0002_seed_species.sql      # 기존 65종 시드
│   ├── 0003_expand_species.sql    # is_custom 컬럼 + 135종 전체 시드
│   ├── 0004_users_and_ranking.sql # users · catches.user_id · species.created_by · catch_photos.uploaded_by
│   │                              # (+ 기존 데이터가 있을 때만 legacy owner 로 안전 귀속)
│   ├── 0005_badges.sql            # user_badges(user_id, badge_key, earned_at, PK) — 업적 뱃지 18종 자동 기록
│   ├── 0006_raids.sql            # raids · raid_members · raid_catches(조과 ON DELETE CASCADE) — 레이드 v1
│   ├── 0007_more_species_and_aliases.sql  # 2026-12-29 — 어종 75종 추가(id 1001~1075) · 방언/이명 · 2026.7.1 법령 보정 · 체형 재매핑(추가형·멱등)
│   ├── 0008_ssoljonggae_and_cross_water.sql # 2026-12-29 — 쏠종개·쑤기미 2종 추가(id 1076~1077, 바다 135) · 황어 회유성 설명·이명 보강 · 민물 sort_order 136~212
│   └── 0009_fishing_cafe_and_missing_species.sql # 2026-12-29 — 낚시카페·유료터·바다/민물 대표 21종 추가(id 1078~1098, 바다 151·민물 82) · 이명·회유성 설명 보강 · 민물 sort_order 152~233
├── functions/
│   ├── _lib/                      # http · auth(PBKDF2+HMAC 세션) · users · species(초성·tier) · validate · catches · badges(18종) · raids(코드·검증·3기준 리더보드)
│   └── api/
│       ├── _middleware.js         # 동일 출처(CSRF) 검사 + 세션 인증 → context.data.user
│       ├── health.js              # GET (ai_identify · ai_model 포함)
│       ├── identify.js            # POST AI 어종 판별 (Gemini Flash Vision · JSON 스키마 · DB species 검증)
│       ├── badges.js              # GET (뱃지 18종 상태 · 자동 소급 기록)
│       ├── stats.js               # GET (본인 기준)
│       ├── rankings.js            # GET (수집왕·대물왕·조과왕 · top 30 + me)
│       ├── auth/register.js       # POST 가입(즉시 세션 발급)
│       ├── auth/login.js          # POST (IP당 10분 8회 실패 → 429)
│       ├── auth/logout.js         # POST 쿠키 삭제
│       ├── auth/me.js             # GET(공개) · PATCH(닉네임·랭킹 공개)
│       ├── auth/password.js       # POST 현재 비밀번호 검증 후 변경
│       ├── species/index.js       # GET(기본+내 커스텀) · POST 새 어종(작성자 전용)
│       ├── species/[slug].js      # GET 상세 · DELETE(내 커스텀만)
│       ├── catches/index.js       # GET·POST (user_id = me 격리, raid_id 선택 시 레이드 자동 연계)
│       ├── catches/[id].js         # GET / PUT·PATCH / DELETE (타인 ID 404, 수역 변경 시 레이드 연결 자동 해제)
│       ├── raids/index.js          # GET 내 레이드 목록 · POST 생성(6자리 코드·방장 자동 참가)
│       ├── raids/join.js           # GET?code= 미리보기 · POST 참가(이미 멤버 200 idempotent·없는 코드 404·종료 409)
│       ├── raids/[id]/index.js     # GET 멤버 전용 상세(3기준 보드·멤버·피드) · PATCH 방장(end·수정) · DELETE 방장
│       ├── raids/[id]/catches.js   # POST 내 조과를 레이드에 연결(중복 200 idempotent)
│       ├── raids/[id]/members/[userId].js  # DELETE 방장 강퇴 또는 본인 나가기
│       ├── photos/index.js        # POST 업로드 (multipart · JSON data URL · raw image/*, uploaded_by)
│       └── photos/[key].js        # GET(본인 · 공개 대표 PB 사진) · DELETE(본인·미연결만)
├── public/                        # 정적 프런트 (빌드 없음)
│   ├── index.html · styles.css · app.js  # 해시 라우팅 (#/dex, #/add, #/records, #/rankings, #/stats)
│   ├── exif.js · silhouettes.js · badges.js · manifest.webmanifest · _headers
│   ├── favicon.ico · favicon-16.png · favicon-32.png · apple-touch-icon.png · icons/icon-192.png · icons/icon-512.png
│   ├── vendor/heic-to.csp.js      # heic-to 1.6.7 CSP 빌드(LGPL-3.0, libheif asm.js) — HEIC 선택 시에만 지연 import
│   └── fonts/PretendardVariable.woff2
├── scripts/build_seed.py · dev.sh
├── tests/
│   ├── _server.py · _gemini_mock.py (목업 Gemini) · api_e2e.py (566 checks) · browser_qa.py (725 checks) · make_fixtures.py · fixtures/ (HEIC Exif 합성 픽스처 포함)
├── wrangler.toml · .dev.vars.example · .gitignore
```

---

## 3. 로컬 실행

```bash
cd fishing-dex
cp .dev.vars.example .dev.vars        # 없으면 scripts/dev.sh 가 복사
bash scripts/dev.sh                   # 로컬 D1 마이그레이션(0001~0006) 후 http://127.0.0.1:8788
```

- `.dev.vars` — `SESSION_SECRET`(32자 이상 임의 문자열)만 필수. (`ADMIN_PASSWORD` 는 더 이상 로그인에 쓰지 않습니다)
- AI 어종 판별(로컬): `GEMINI_API_KEY` 가 없으면 `POST /api/identify` 는 503 `AI_NOT_CONFIGURED` 를 돌려주고 UI 는 "AI 판별은 아직 준비 중" 안내 + 수동 선택을 유지합니다. 키는 `.dev.vars` 나 `wrangler pages dev --binding GEMINI_API_KEY=...` 로만 넣습니다. 옵션: `GEMINI_MODEL`(기본 `gemini-3.5-flash-lite`, 503 과부하 시 `gemini-3.1-flash-lite` 자동 폴백) · `GEMINI_API_BASE`(테스트 목업용)
- 로컬 D1 초기화: `rm -rf .wrangler/state && wrangler d1 migrations apply fishing-dex-db --local`

---

## 4. 어종 데이터 & 법령 기준

- 시드: `0002`(기존 65종) + `0003`(135종 전체, `INSERT OR IGNORE`) + **`0007`(75종 추가, id 1001~1075, 기존 135종 이름·법령·방언·체형 보정 UPDATE)** + **`0008`(2종 추가, id 1076~1077 — 쏠종개·쑤기미, 황어 회유성 설명·이명 보강, 민물 sort_order 2칸 이동)** + **`0009`(21종 추가, id 1078~1098 — 바다 16: 황줄깜정이·독돔·아귀·놀래기·어렝놀래기·정어리·복섬·검복·돗돔·곰치·목탁수구리·갯가재·꽃새우·보리새우·장치·괴도라치 / 민물 5: 향붕어·역돔·찬넬동자개·대두어·비단잉어, 이명 보강 `밀치`→가숭어·`은갈치`→갈치·`박하지`→돌게·`줄돔`·`갯돔`→돌돔·`마자`→참마자, 은어·뱀장어 회유성 설명)** — 총 **233종**(바다 151 · 민물 82). 도감 번호(No.)는 전역 `sort_order` 순서(바다 1~151, 민물 152~233, 직접 추가 **234**부터). `0007` 은 `INSERT OR IGNORE`·조건부 `UPDATE` 로 멱등하며 기존 `users`/`catches`/`raids` 데이터는 건드리지 않습니다.
- 각 어종 필드: `id, slug, name_ko, name_en, water_type(sea|fresh), category, season_text, banned_period, ban_start_mmdd, ban_end_mmdd, min_size_cm, min_size_note, typical_bait, description, silhouette_key, aliases, sort_order, is_custom, created_by`
- **`tier` (희귀도·난이도 1~3)** — 서버가 기본 데이터에서 자연스럽게 매핑: 분류 기반(바리류·다랑어·아열대·달고기·철갑상어·자라 = 3, 돔류·방어·두족류·고등어 = 2, 멸치·우럭·복어·붕어 = 1 등) + 대물/희귀 어종 보정(혹돔·돌돔·대구·명태·갯장어·대게·참돔·감성돔·쏘가리·배스·연어·민어·문어·무늬오징어 = 3) + 금지체장 보정(40cm↑ = 3, 30cm↑ = 2) + 광어 = 1
- **금어기·금지체장 출처** (2026-12-28 확인)
  - 수산자원관리법 시행령 **[별표 1]** 수산자원의 포획·채취 금지 기간·구역 및 수심 (개정 2026-06-23)
  - 수산자원관리법 시행령 **[별표 2]** 수산자원의 포획·채취금지 체장 또는 체중 (개정 2024-06-04)
- 원칙: 공식 별표에 확실한 값만 `min_size_cm`/금어기 구간에 넣고, 고시 어종(고등어 5/1~31·21cm, 꽃게 · 참홍어 6/1~7/15·체반폭 42cm, 연어 10/1~11/30, 명태 연중 등)은 2026.7.1 시행령 별표 1·2 기준으로 반영. 민물종은 법정 금지체장이 없고(연어 제외) 보호종·관찰종 안내 문구만 둡니다. 앱 경고 배너·드로어에는 항상 **"참고용 · 최신 고시 확인"** 고지가 붙습니다.
- ~~제철 판정~~ (2026-12-29 폐기) — `season_text` 컬럼은 DB·API 하위호환으로 유지하지만 화면에는 `제철` 배지·필터·요약·드로어 행을 모두 제거했습니다.

---

## 5. API

모든 `/api/*` 는 `Origin` 이 다른 쓰기 요청을 403 으로 막습니다. 공개 경로는 `POST /api/auth/login` · `POST /api/auth/register` · `GET /api/auth/me` · `GET /api/health` 뿐이며, 나머지는 유효한 세션 쿠키가 필요합니다(없으면 401).

### 인증 · 프로필

| Method | Path | 설명 |
| --- | --- | --- |
| POST | `/api/auth/register` | `{ username, password(6자↑), display_name?(선택→username) }` → **201** + 즉시 세션 쿠키. username 소문자 정규화·`^[a-z0-9_]{3,20}$`. 중복 **409**, 검증 **400**(`field`). 첫 가입자 `admin`, 이후 `user` |
| POST | `/api/auth/login` | `{ username, password }` → 200 + 쿠키(**400일**, HttpOnly·SameSite=Lax·https Secure). 아이디/비밀번호 불일치 **401**, 누락 **400**, IP당 10분 내 8회 실패 → **429** (성공 시 실패 카운터 초기화) |
| POST | `/api/auth/logout` | 쿠키 삭제(`Max-Age=0`) |
| GET | `/api/auth/me` | 미로그인 200 `{ authenticated:false }` / 로그인 시 `{ authenticated:true, user:{id,username,display_name,role,show_in_ranking,created_at,updated_at}, summary:{total_catches,species_caught} }`. **남은 유효기간이 350일 미만이면(기존 30일 쿠키 포함) DB 사용자 확인 후 새 400일 토큰을 `Set-Cookie` 로 재발급** |
| PATCH | `/api/auth/me` | `{ display_name?, show_in_ranking? }` → 닉네임(1~20자)·랭킹 공개 토글 |
| POST | `/api/auth/password` | `{ current_password, new_password(6자↑) }` → 현재 비밀번호 불일치 **401**, 새 비밀번호 검증 **400** |

- 세션 토큰: `base64url(payload).base64url(HMAC-SHA256)` — payload `{ uid, username, iat, exp }`, TTL 400일(브라우저 쿠키 `Max-Age` 상한). `shouldRefreshSession()` 은 남은 기간이 350일 미만일 때만 참이라 접속마다 불필요한 재발급을 하지 않습니다. `_middleware.js` 가 `uid` 로 DB 사용자를 다시 확인합니다.
- 비밀번호: Web Crypto **PBKDF2-SHA256**, 랜덤 salt 16B, **100,000회**(Cloudflare Workers 상한), 256-bit 출력, `pbkdf2-sha256$iter$salt$hash` 형식, 상수 시간 비교. 응답·로깅에 비밀번호 해시를 절대 포함하지 않습니다.
- 데이터 격리: 조과·통계·어종 수집 집계는 항상 `user_id = me`. 커스텀 어종은 `is_custom=1 AND created_by=me` 만 조회·수정·삭제 가능(타인 커스텀은 404, 같은 이름도 사용자별 독립). 사진은 업로드한 본인만 읽기/삭제, 타인은 **랭킹 공개 사용자의 해당 어종 PB(대표 기록) 사진**만 읽기 가능(비공개 기록 사진 403).

### 어종 · 조과 · 사진 · 통계

| Method | Path | 설명 |
| --- | --- | --- |
| GET | `/api/species` | 기본 233종 + 내 커스텀. 쿼리 `water`, `q`(초성·별칭·영문), `category`, `status`(all/caught/uncaught). `items`(tier 포함), `summary`, `categories` |
| GET | `/api/species/:slug` | 상세 + (본인) `history` + PB (+ `is_custom`). 타인 커스텀 404 |
| POST | `/api/species` | 새 어종 직접 추가. `{ name_ko, water_type, category?, name_en?, description?, silhouette_key? }` → 201 / 내 도감 내 중복 409 / 검증 400 |
| DELETE | `/api/species/:slug` | 내 커스텀이고 내 조과 0건일 때만 200. 기본 어종 403, 조과 있음 409, 타인 커스텀 404 |
| GET | `/api/catches` | 내 조과만. `water`, `disposition`(하위호환), `spot`, `species`, `species_id`, `limit`, `offset` → `items`, `total`, `spots` |
| POST | `/api/catches` | 조과 등록 → `item`, **`newly_earned_badges`**(이번 등록으로 새로 획득한 뱃지 배열), `result{ first_catch, new_pb, pb_delta, previous_pb_cm, pb_cm, catch_count }` (모두 본인 기준). `disposition` 을 보내지 않으면 `kept` 로 저장 |
| GET/PUT/PATCH/DELETE | `/api/catches/:id` | 내 기록만(타인 ID 404). 삭제·사진 교체 시 고아 사진도 삭제. 수정(PUT/PATCH)도 `disposition` 미전송 시 `kept` 기본값 |
| POST | `/api/photos` | multipart `file` · JSON `{ dataUrl }` · raw `image/*` (WebP/JPEG/PNG, ≤1.5MB) → `{ key, url }`, `uploaded_by=me` |
| GET | `/api/photos/:key` | 본인 업로드·내 조과 사진 또는 공개 PB 대표 사진(ETag/304, `nosniff`, `Cache-Control: private, immutable`). 그 외 403 |
| DELETE | `/api/photos/:key` | 본인 업로드 + 조과 미연결 사진만 200 (연결 409, 타인 403) |
| POST | `/api/identify` | **인증 필수**(미인증 401). `multipart/form-data` `file`(WebP·JPEG·PNG, ≤1.5MB · 실제 매직 바이트 검증) 또는 JSON `{ imageBase64, mimeType?, water? }` + **`exclude_ids` / `exclude_names`**(JSON 배열·콤마 구분·반복 필드·JSON 본문 배열 모두 허용, `다시 판별` 제외 목록) → `{ ok, model, detected_fish, candidates:[{ species_id, name_ko, water_type, confidence(0~100), reason }] 최대 3, not_in_dex_name }`. `exclude_ids`/`exclude_names` 가 있으면 프롬프트에 `사용자가 이미 다음 후보들은 아니라고 확인했습니다: [이름] … 절대 다시 추천하지 말고 …` 규칙을 넣고, **Gemini 가 제외 대상 어종을 섞어 보내도 서버 후처리(`normalizeIdentifyResult`)에서 100% 걸러냅니다**(id·이름 모두 매칭, 잘못된 값은 무시). Gemini `responseMimeType: application/json` + `responseSchema` 로 강제, DB 212종 밖 `species_id` 환각 제거 · 이름 일치 시 교정 · `name_ko`/`water_type` 은 DB 값으로 정규화. `GEMINI_API_KEY` 미설정 **503 `AI_NOT_CONFIGURED`**, 무료 한도 **429 `AI_QUOTA`**, 과부하 **503 `AI_BUSY`**, 그 외 업스트림 오류 **502 `AI_UPSTREAM`** — 키·업스트림 원문은 절대 노출하지 않음. `GET /api/health` 에 `ai_identify`(bool)·`ai_model` 포함 |
| GET | `/api/stats` | 본인 기준 `summary`, `collection`, `by_water`, `pb_top`, `monthly`(최근 12개월 KST), `top_spots`, `top_baits` |
| GET | `/api/badges` | **인증 필수**(미인증 401). 본인 기록 기준 업적 뱃지 18종 → `{ ok, earned_count, total_count, badges: [{ key, title, description, group, group_label, tier, target, progress, earned, earned_at, reached }] }`. 조건 달성분은 `user_badges` 에 자동 소급 기록(최초 획득 시각 1회 보존) |

### 랭킹

`GET /api/rankings?type=collection|bigfish|count&water=all|sea|fresh&period=all|year|month&species_id=<id>`

- **`collection` (수집왕)** — 등록(포획) 어종 수(DISTINCT). `water` 필터. `detail: { sea, fresh }`
- **`bigfish` (대물왕)** — 전체 최고 체장(`species_id` 없음) 또는 **어종별 개인 PB**(`species_id` 지정). 사용자별 최고 체장 한 마리(동점이면 먼저 잡은 기록). `detail: { species_id, species_slug, species_name, water_type, silhouette_key, caught_at(날짜), photo_url? }` — `photo_url` 은 랭킹 공개 사용자의 대표 PB 사진만
- **`count` (조과왕)** — 누적 마릿수. `period=all|year|month`(KST 현재 연/월), `water` 필터
- `show_in_ranking = 1` 인 사용자의 공개 집계만 반환(동점은 공동 순위). **비밀번호·아이디(`username`)·좌표·포인트명 등 민감 정보 절대 미포함** — 표시 이름(`display_name`)만 노출
- 응답: `top`(상위 30명, `{ rank, user_id, display_name, value, unit, is_me, badge_count, detail }`), `me`(`{ in_ranking, show_in_ranking, rank, value, unit, badge_count, top_percent, total_participants, in_top, display_name, detail }`), `total_participants`, `top_limit: 30`
- **`badge_count`** — 사용자별 보유 뱃지 수(`user_badges`). 랭킹 조회 시 아직 `/api/badges` 를 호출하지 않은 사용자도 자동 소급 기록해 정확히 표시한다
- `me` 는 30위 밖·기록 0·비공개 상태도 항상 포함: 비공개면 `in_ranking:false, rank:null` / 기록 없으면 `rank:null, value:0` / 순위권이면 `top_percent = ceil(rank / total × 100)`

### 레이드 (프라이빗 낚시 내기방) — 전부 인증 필수(미인증 401)

| Method | Path | 설명 |
| --- | --- | --- |
| GET | `/api/raids` | 내가 참여 중인 레이드 목록(진행 중 → 종료됨 순) — 방 정보 + `is_host · my_role · member_count · my_rank(주력 기준) · my_value · my_unit · my_catches · my_species · my_biggest_cm` |
| POST | `/api/raids` | 새 레이드 생성 `{ title(1~40), spot_name?(≤40), water_type: all|sea|fresh, metric: species|bigfish|count, starts_at, ends_at }` → **201**. 6자리 코드(`[A-Z0-9]{6}`) 자동 생성(충돌 시 재시도·UNIQUE), 생성자 자동 `host` 참가. `YYYY-MM-DD` 만 보내면 시작 00:00 / 종료 23:59 로 정규화, `ends_at > starts_at` 필수(아니면 400 `field: ends_at`) |
| GET | `/api/raids/join?code=XXXXXX` | 초대 확인 화면용 미리보기(방 제목·방장 이름·기간·멤버 수·`already_member`) — 멤버 명단·피드 없음. 형식 오류 400, 없는 코드 404 |
| POST | `/api/raids/join` | `{ code }` 로 참가(대소문자 무관) → 신규 **201** · 이미 멤버 **200 idempotent**(`already_member:true`) · 없는 코드 **404** · 종료된 방 **409** |
| GET | `/api/raids/:id` | **멤버 전용**(비멤버 403, 없는 방 404). `raid`(상태·ended·started·accepting·is_host) + `members`(역할·조과/종수·최고 체장) + **`boards.species|bigfish|count`**(`unit`, `entries[{ rank, user_id, display_name, is_me, value, unit, detail.rep }]`, `me{ rank, value, unit }` — 기록 0인 멤버는 보드 제외, 동점 공동 순위) + **`feed`**(최근 조과 60건: 사진·닉네임·어종·체장·무게·시간 — **좌표·포인트명·메모·채비 비노출**) |
| POST | `/api/raids/:id/catches` | `{ catch_id }` 내 기존 조과를 레이드에 연결 — 신규 201 · 중복 200 `already_linked` · 남의 조과 404 · 수역 제한 위반 400 · 종료/기간 밖 409 · 비멤버 403 |
| PATCH | `/api/raids/:id` | **방장 전용**(비방장 403). `{ action: 'end' }` 종료(`status='ended'`·`ended_at`, idempotent) 또는 `title · spot_name · water_type · metric · starts_at · ends_at` 수정 |
| DELETE | `/api/raids/:id` | **방장 전용** 레이드 삭제(연결 목록만 제거, 개인 조과는 유지) |
| DELETE | `/api/raids/:id/members/:userId` | 방장이 멤버 강퇴, 또는 멤버 본인이 나가기(연결된 레이드 조과도 제거·보드 재계산). 방장 본인은 나갈 수 없음(400 — 종료/삭제 이용) |

- **`POST /api/catches` + `raid_id`** — 레이드를 보내면 저장 전에 멤버·기간·수역을 검증(비멤버 403 · 없는 방 404 · 시작 전/종료/기간 만료 409 · 수역 불일치 400)하고, 조과 저장과 동시에 `raid_catches` 에 자동 삽입 → 응답 `raid: { id, code, title, metric, linked: true }`. 조과 삭제 시 `ON DELETE CASCADE` 로 레이드에서 즉시 빠지고 보드가 재계산됩니다. 조과 수정으로 수역이 바뀌면 해당 수역 제한 레이드와의 연결만 자동 해제됩니다.
- **권한/격리**: 레이드 응답에는 비밀번호 해시·아이디·좌표·포인트명·메모·채비를 포함하지 않습니다.

---

## 6. 데이터 마이그레이션 (`0004_users_and_ranking.sql` · `0005_badges.sql` · `0006_raids.sql` · `0007_more_species_and_aliases.sql`)

- **`0009_fishing_cafe_and_missing_species.sql`** (2026-12-29): 기존 0001~0008 불변. ① **바다 16종**(id 1078~1093, sort_order 136~151 — `hwangjul-kkamjeong-i` 황줄깜정이 · `dok-dom` 독돔 · `a-gwi` 아귀 · `nol-lae-gi` 놀래기 · `eoreng-nollae-gi` 어렝놀래기 · `jeong-eo-ri` 정어리 · `bok-seom` 복섬 · `geom-bok` 검복 · `dot-dom` 돗돔 · `gom-chi` 곰치 · `moktak-suguri` 목탁수구리 · `gaet-gajae` 갯가재 · `kkot-sae-u` 꽃새우 · `bori-sae-u` 보리새우 · `jang-chi` 장치 · `goedo-rachi` 괴도라치) ② **민물 5종**(id 1094~1098, sort_order 229~233 — `hyang-bung-eo` 향붕어 · `yeok-dom` 역돔(틸라피아) · `chan-nel-dongjagae` 찬넬동자개 · `daedueo` 대두어 · `bidan-ing-eo` 비단잉어) ③ 기존 이명·설명 보강(`galchi` 은갈치 · `ga-sung-eo` 밀치 · `dol-ge` 박하지 · `dol-dom` 줄돔·갯돔 · `cham-ma-ja` 마자 · `eun-eo`·`baemjang-eo` 회유성 설명) ④ 신규 21종은 확인된 공식 금어기·금지체장이 없어 빈 값(NULL) 유지. `INSERT OR IGNORE` + 첫 적용에만 기존 민물 `sort_order` +16(`NOT EXISTS` 가드) 멱등.
- **`0008_ssoljonggae_and_cross_water.sql`** (2026-12-29): 기존 0001~0007 불변. ① **쏠종개**(`ssol-jong-gae`, id 1076 — `sea` · `메기·쏠종개류` · `catfish` 체형 · `Plotosus lineatus` · 등·가슴지느러미 독가시·점액 독 주의 · 이명 `쓸종개,씉종개,바다메기`, tier 2) ② **쑤기미**(`ssugi-mi`, id 1077 — `sea` · `독어종·기타` · `rockfish` 체형 · `Inimicus japonicus` · 등지느러미 독가시 주의 · 이명 `쐬미,손치어`, tier 3) ③ **황어**(`hwang-eo`) description `바다(동해 백사장·방파제)와 강을 오가는 회유성 잉어과 어종…` + 이명 `밀황어,황어사리,울진황어` ④ 민물 `sort_order` 134~210 → 136~212(2칸 이동), 새 바다 134~135. `users`/`catches`/`raids` 는 손대지 않음(멱등).
- **`0007_more_species_and_aliases.sql`** (2026-12-29): 기존 0001~0006 불변. ① 새 어종 75종 `INSERT OR IGNORE`(id 1001~1075 — 사용자 커스텀 id 와 충돌 없음, `sort_order` 전역 1~210 재정렬) ② 기존 어종 보정 `UPDATE`(`dodari`→`문치가자미`+이명 도다리/봄도다리, 금어기 12/1~1/31·20cm, 고등어 5/1~5/31·21cm, 갈치 7/1~7/31·18cm, 옥돔 7/21~8/20, 말쥐치 5/1~7/31·18cm, 민어 33cm, 홍어→참홍어·42cm 체반폭, 보구치→참조기·15cm, 연어 10/1~11/30, 기타 이명·체형·카테고리) ③ `species.js`·`silhouettes.js` 의 체형 36종·팔레트 212종(0008 포함)과 1:1. `users`/`catches`/`raids` 는 손대지 않음.

- **`0006_raids.sql`**: `raids`(code UNIQUE·water_type/metric CHECK·starts_at/ends_at·status·host_user_id·ended_at) · `raid_members(raid_id, user_id, role host|member, joined_at, PK(raid_id,user_id))` · `raid_catches(raid_id, catch_id, user_id, added_at, PK(raid_id,catch_id), FK catches(id) ON DELETE CASCADE)` + 인덱스. 기존 0001~0005 파일은 수정하지 않았습니다.
- **`0005_badges.sql`**: `user_badges(user_id, badge_key, earned_at, PRIMARY KEY(user_id, badge_key))` + 인덱스. 기존 0001~0004 파일은 수정하지 않았습니다.
- `users` 새 테이블 / `catches.user_id` 추가 / `species.created_by` 추가(기본 135종 NULL = 공용) / `catch_photos.uploaded_by` 추가 + 인덱스
- **기존 데이터 안전 귀속**: 기존 `catches` 가 1건이라도 있으면 로그인 불가 placeholder(`password_hash='legacy:disabled'`, `show_in_ranking=0`, `role='admin'`)인 `owner` 계정을 만들어 기존 조과·커스텀 어종·사진을 유실 없이 귀속합니다. 기존 조과가 0건이면 `owner` 계정도 만들지 않습니다.
- 적용 순서(원격): ① `SELECT COUNT(*) FROM catches` 로 기존 행 확인 → ② `wrangler d1 migrations apply fishing-dex-db --remote` → ③ `species` 가 기본 233종(바다 151·민물 82) + 기존 커스텀 그대로, `catches`·`raids` 행 수 불변 확인
- 0001~0003 파일은 수정하지 않았습니다.

---

## 7. Cloudflare 원격 배포 (무료 플랜)

`wrangler` 로그인이 필요합니다(`CLOUDFLARE_API_TOKEN`).

```bash
wrangler d1 migrations apply fishing-dex-db --remote     # 미적용 마이그레이션(0006_raids 포함) 적용
wrangler pages secret put SESSION_SECRET --project-name fishing-dex   # 없을 때만
wrangler pages secret put GEMINI_API_KEY --project-name fishing-dex   # AI 어종 판별 (값은 표준입력으로만)
wrangler pages deploy public --project-name fishing-dex --branch main
```

- 배포 후 주소: `https://fishing-dex.pages.dev`
- `wrangler.toml` 의 `database_id` 는 원격 `fishing-dex-db` 값으로 설정되어 있습니다.
- 사진은 R2 없이 D1 `catch_photos` BLOB 로 저장합니다 (`photo_storage: "d1"`).

---

## 8. 테스트

```bash
# 1) 백엔드 API 실제 호출 E2E (로컬 D1 초기화 → wrangler pages dev → 전 엔드포인트 호출 → 종료)
python3 tests/api_e2e.py        # 566 PASS / 0 FAIL

# 2) 실브라우저 QA (Playwright Chromium, 1440×900 · 390×660 · 360×620)
LD_LIBRARY_PATH=/workspace/.cache/chromium-libs/usr/lib/x86_64-linux-gnu python3 tests/browser_qa.py   # 725 PASS / 0 FAIL, 스크린샷 → /workspace/downloads/fishing-dex
# 부분 실행: FDX_QA_ONLY=ai,add,theme,raid,heicexif,numeric,aitoggle,v20261229 python3 tests/browser_qa.py
```

- API E2E가 검증하는 것: health·정적 파일, 비로그인 401, 회원가입 검증 12종(400+field)/중복 409/소문자 정규화/display_name 기본값/첫 사용자 admin/즉시 세션 쿠키(HttpOnly·SameSite=Lax·Path·Max-Age 400일), 세션 페이로드(uid·username·exp), 로그인 검증·401·쿠키, 위조/쓰레기 쿠키, **세션 슬라이딩 갱신(신규 400일 쿠키는 재발급 안 함 · 기존 30일 토큰은 `me` 호출 시 400일로 즉시 승격 · 남은 351일/349일 경계 · 없는 사용자/만료/위조 토큰은 갱신 안 함 · 승격 후 로그아웃 `Max-Age=0`)**, CSRF, `me` GET/PATCH(닉네임·랭킹 공개), 비밀번호 변경(현재 비밀번호 검증·옛 비밀번호 차단), 어종 212종(쏠종개·쑤기미 포함)·방언/이명 37건 검색(망둥어→문절망둑, 어구가자미→용가자미, 봄도다리→문치가자미, 쌀종개→쌀미꾸리 …)·해부학적 체형 매핑 90종+ 1:1(엉뚱한 매핑 0)·초성 검색·필터·2026.7.1 금어기/금지체장 시드·보호종·tier 매핑, 사진 업로드 3방식·D1 라운드트립·ETag 304·삭제 규칙, 조과 CRUD·PB 판정·검증 17종, 통계, 커스텀 어종 CRUD·삭제 보호, **랭킹 3보드·수역/기간/어종별 필터·공동 순위·`me` 순위·`show_in_ranking=0` 제외·민감정보 미노출**, **멀티유저 격리(조과·커스텀 어종·사진·통계·타인 사진 연결 차단)**, **업적 뱃지 18종(키·목표·티어·필드, 신규 사용자 0/18, 미인증 401, `newly_earned_badges` — 첫 조과 60cm+사진으로 2종 동시 획득, disposition 미전송 기본 kept, 212종 완주 → 18종 전부 획득·중복 없음, 반복 조회 earned_at 불변, 타인 격리, 랭킹 `badge_count`, 삭제 후 이력 보존·진행률 재계산)**, 로그아웃, 브루트포스 8회→429(IP 기준), **`POST /api/identify`(목업 Gemini 서버: 미인증 401 · 키 미설정 503 · 212종 프롬프트·JSON 스키마·inlineData 전송 확인 · 환각 id 제거/이름 교정/confidence clamp/reason 절단 · 물고기 없음/도감 밖 어종/차단 · 429/503/500/400 매핑과 키·원문 미노출 · 입력 검증 400/413/415 · 기본 모델 `gemini-3.5-flash-lite` + 503 시 `gemini-3.1-flash-lite` 폴백)**, **스킨 4종 CSS 토큰·하단 바 고대비 토큰·CSP sha256 해시·AI 카드/일러스트 36체형/제철·채비·위치 UI 0건 소스 검증**, **레이드(미인증 401 · 생성 검증 12종·코드 형식·11개 연속 UNIQUE · 미리보기 · 참가/중복 200/404/409 · 비멤버 403 격리 · `POST /api/catches`+`raid_id` 자동 연계 · 수역 제한 · 조과 삭제 CASCADE 재계산 · 3기준 리더보드·동점 공동 순위·me 순위 · 시작 전/기간 만료 409 · 방장 수정/종료/삭제·강퇴/나가기 · 좌표·포인트·메모 비노출 · 레이드 소스·네이티브 0건 검증)**
- 브라우저 QA가 검증하는 것: **AI 어종 판별 카드(로딩 스피너·스켈레톤 → 후보 2개·환각 제거 → 탭 시 민물→바다 자동 전환+어종 자동 선택 → 다시 판별 물고기 없음 안내 → 도감 밖 어종 `돗돔` 새 어종 모달 프리필 → 후보+도감 밖 동시 → 429/업스트림 오류 담백 안내 → 사진 빼기 시 숨김)**, **조과 등록 단일 중앙 컬럼(1440×900·1920×1080 680px 좌우 대칭, 390×660 362px · 카드 6개 순서 사진→AI→수역·어종→촬영 일시·크기→포인트·메모→하단 등록 요약(CTA) · 모든 카드/법령 배너 좌우 경계 일치 · 상/중/하 스크롤 빈 여백 0 · sticky 0 · 내부 스크롤 0 · 사진 선택 전 AI 1줄 컴팩트 안내 · 실시간 요약 반영 · 모바일 체장/무게 같은 줄·좌표/채비 입력칸 0·네이티브 컨트롤 0 · 360px 부제 1줄+빨간 필수 안내 · desktop-add-top/bottom.png)**, **레이드 v1(상/하단 `레이드` 단독 메뉴 6탭·랭킹 내부 서브탭 0건·목록 빈 상태/진행 중/종료됨 카드·카드 초대 링크 1탭 복사(stopPropagation·클립보드 확인)·만들기 모달+커스텀 날짜 피커→생성 직후 초대 안내 모달(코드·전체 링크·복사·공유 스텁·방 들어가기)·초대 확인→가입 후 자동 이동→참가·방 상세 요약/코드/복사·3기준 보드 탭·실시간 새로고침·`#/add?raid=` 연계 등록→결과 모달→레이드 반영·강퇴/잠금/코드 모달 재참가/나가기·종료·결과 인증 카드 PNG 1080×1350 다운로드·다크 스킨 토큰·삭제·native alert/confirm 0건·mobile-raid-nav/desktop-raid-nav.png)**, **스킨 4종(로그인 순환 버튼·프로필 스와치 4칸·즉시 전환·`localStorage` 새로고침 유지·다크/아이보리/오션 배경·카드색·meta 검증·모든 화면 글자 대비 2.0 미만 0건·핵심 텍스트 대비 ≥4.0)**, **2026-12-29 개편(`v20261229`): 하단 바 4스킨×390/360 고대비(불투명 단색·경계선·그림자·비활성 색/11.5px/600/아이콘 22·21px/1.9·활성 800/2.3/둥근 필/3px 인디케이터·6탭 1줄·잘림 0)·검색창 우측 `+ 어종 추가` 버튼(aria·nowrap·1줄)·가자미 10종 우안/강도다리 좌안·문치가자미 금어기 드로어·광어 좌안·망둥어→문절망둑(2등지느러미 goby)·쏙 mud-shrimp·민물 종개 14종 loach 카드·SVG 오류 0·`desktop-fish-gallery.png` 체형 46종 비교 시트·결과 모달 ×/Escape/배경 닫기→`#/dex` 즉시 이동·계속 등록→`#/add` 유지·뱃지 동시 표시 미리보기 박스 ≥110px(`flex-shrink:0; min-height:112px`)·안내 문구 keep-all(고아 줄바꿈 0)·어종만 선택 등록 성공(서버 length/weight/spot/bait/photo/lat/lng 비어 있음)·제철/채비 UI 0건·수역 엄격 필터(교차 카드·교차 배너 0 — 바다 `황어` 0건·민물 `황어` 1종·민물 `쏠종개` 0건·`#/add` 수역별 메기 2/3종·돔+돔류+잡은 어종 AND)·등록 완료 ×/Escape/드로어/+어종 추가 닫기 → 도감 검색창 ""·칩 초기화·전체 어종 복귀(`mobile-after-close-dex.png`)·재마운트 후 중첩 클릭 리스너 0·쏠종개 catfish 일러스트·드로어 독 주의·`mobile-result-modal-fixed.png`·`mobile-ssoljonggae-check.png`**, **HEIC EXIF 파서(mdat/idat Exif 아이템 · 손상 HEIC 예외 없음 · JPEG 회귀)**, 로그인/회원가입 탭·인라인 오류·눈 아이콘 토글·**모바일 390×660 로그인 폼 전체+버튼 스크롤 없이 노출**, 회원가입→즉시 로그인, 도감(금어기 요약·금어기 배지·제철/채비 0건·타인 커스텀 비노출·초성 검색·카테고리·수역), 어종 드로어, 사진 EXIF 자동 입력·1200×900 리사이즈, 금어기·금지체장 경고와 한국어 받침 조사(`쥐노래미는`·`우럭은`), 첫 포획/신기록/PB 유지 모달, **결과 모달 새 뱃지 획득 쇼케이스·`기록 수정`/`방금 기록 삭제` 링크**, **결과 모달·기록 카드 인증 카드 PNG(파일명 .png·1080×1350·30KB↑, 사진판·일러스트판)**, **기록 헤어라인 리스트(포획/방생 UI·배지 없음, 모바일 수정/삭제 레드 버튼 ≥44px 노출)**, **통계 KPI 4칸 · 뱃지 진열장 18종(필터 전체/획득/미획득 · 상세 모달 · 전용 SVG 엠블럼)**, **삭제 재계산(기록 카드·드로어 히스토리·결과 모달 삭제 → PB·수집률·통계·랭킹 즉시 반영 + 뱃지 이력 영구 보존·진행률만 현재 DB 기준)**, **랭킹(포디엄·리스트 뱃지 수·골드/실버/브론즈·is-me·내 순위 카드·수역/어종별 대물/기간 필터·비공개 상태)**, 통계, 프로필 모달(대표 뱃지 미리보기·전체 뱃지 보기·닉네임 변경·랭킹 공개 OFF/ON·비밀번호 오류/변경·로그아웃·재로그인), 모바일 6탭 균등 배치·글자 잘림 0, **모바일 사진 디코드(JPEG·PNG·WebP·빈 MIME JPEG·4000×3000 대형 JPEG·실제 HEIC 변환)·가짜 HEIC 매직바이트 감지·손상 JPEG 진단 메시지·사진 없이 등록·캐시 버스팅(`?v=20261229d`)·`_headers` Cache-Control·**2번 앱 아이콘(파비콘 6종·manifest·헤더 로고 img)·어종 전체 목록(바다 151/민물 82)·커스텀 드롭다운(`#rec-spot`·검색 가능한 `#rank-species`)·커스텀 날짜·시간 피커·인라인 추천 칩(포인트/분류 — 미끼 추천 제거)·네이티브 select/datalist/datetime-local 0건**, 콘솔 오류·`pageerror` 0건, 가로 넘침 0건
- 의도한 네트워크 오류(틀린 로그인 401, 비밀번호 변경 401, 중복 어종 409)만 분리 집계하고, 그 외 콘솔 오류·`pageerror`는 0건이어야 통과합니다.
- **숫자 입력 정제 QA(`numeric`)**: 숫자 입력 2개(체장·무게) `type=text`·`inputmode=decimal`·`autocomplete=off`·`type="number"` 0건, 실제 키보드 타이핑과 실제 붙여넣기(Ctrl+V)로 `#f-length` `dsv→""` `가나다→""` `1e5→15` `-12→12` `32.567→32.5` `12.3.4→12.3` · `#f-weight` `dfsadf→""` `0.859→0.85`, blur 정리(`12.`→`12`), 범위 초과 인라인 안내, 등록 요약 실시간 반영(채비 항목 없음), 범위 초과 제출 차단, 정제값으로 실제 등록 후 서버 저장값 일치(32.5 · 0.85 · lat/lng null), 결과 모달 × 44×44·aria·원 36px, 초대 코드 모달 영문 대문자·숫자 6자 정제·× 닫기, **위치(좌표)·채비 입력칸 0건**, 모바일 390 체장·무게 2열 유지, `desktop-numeric-fix-local.png`.
- **AI 자동 판별 토글 · 다시 판별 제외 QA(`aitoggle`)**: 헤더 우측 커스텀 토글(**기본 OFF**), 기본 OFF 상태 사진 업로드 → `/api/identify` 호출 0건·EXIF 촬영일시만·`자동 판별이 꺼져 있습니다` 안내+`AI로 판별하기` 버튼만, 수동 판별 1회 호출(exclude 없음), `다시 판별` → `exclude_ids=[2,1]`·`exclude_names=[우럭,광어]` 전송·서버 후처리로 우럭·광어 100% 제거 후 새 후보 볼락만 · 카드에 `제외한 후보: 우럭 · 광어`+`제외 초기화`, 새 사진으로 바꾸면 제외 목록 자동 초기화, ON 전환 → `localStorage['fdx_ai_auto']='1'`·자동 판별 재실행·새로고침 후 유지, 다시 OFF → 새로고침 유지·업로드해도 호출 0건.
- 헤드리스 환경에서 Chromium 라이브러리가 필요하면 `LD_LIBRARY_PATH` 를 지정하세요. (예: `/workspace/.cache/chromium-libs/usr/lib/x86_64-linux-gnu`)

### 스크린샷 (`/workspace/downloads/fishing-dex/`)

| 파일 | 내용 |
| --- | --- |
| `mobile-nav-light.png` | **390×660 라이트 스킨 하단 바 개편** — 불투명 흰 표면·경계선·비활성 `#475569`·활성 `도감` 둥근 필 + 3px 인디케이터·22px 아이콘 |
| `mobile-nav-dark.png` | **390×660 다크 스킨 하단 바 개편** — `#171D25` 표면·비활성 `#94A3B8`·활성 `#86CFE4` 필 |
| `mobile-species-flounder.png` | **390 폭 합성 시트** — `가자미` 검색 결과(문치가자미·용가자미·기름가자미·물가자미… 우안 가자미형) + `망둥어`→문절망둑(goby) + `광어`(좌안 넙치형) 카드 |
| `mobile-species-loach.png` | **390 폭** — 민물 `종개` 검색 결과 14종(참종개·기름종개·줄종개·점줄종개·왕종개·쌀미꾸리…) loach 체형 카드 전체 |
| `desktop-fish-gallery.png` | **1440×900 어종 일러스트 체형 비교 시트** — `silhouettes.js` 실제 렌더로 해부학적 체형 46종 한눈에 비교 |
| `mobile-ai-identify.png` | 390×660 AI 어종 판별 결과 후보 카드(우럭 88% · 광어 41% + 이유) |
| `desktop-numeric-fix.png` | 1440×900 숫자 입력 핫픽스 — 체장·무게·좌표 문자 차단 + AI 자동 판별 토글 + 좌표 1줄 `[위도][경도][현재 위치]` (라이브 실기 타이핑 검증 캡처) |
| `extras/desktop-numeric-fix-local.png` | 1440×900 로컬 QA — 좌표 1줄 + 체장 범위 인라인 안내 |
| `desktop-add-top.png` | 1440×900 조과 등록 단일 중앙 컬럼(680px) — 맨 위(01 사진 → AI 1줄 안내 → 02 수역·어종) |
| `desktop-add-bottom.png` | 1440×900 조과 등록 스크롤 맨 아래 — 하단 등록 요약 카드 + 풀폭 CTA |
| `desktop-add-redesigned.png` | 1440×900 단일 컬럼 조과 등록(AI 판별 후보 표시 상태) |
| `desktop-raid-nav.png` | 1440×900 레이드 화면 — 상단 6탭 `레이드` 활성 + 카드 `초대 링크` 버튼 |
| `mobile-raid-nav.png` | 390×660 레이드 목록 — 하단 6탭 `레이드` 활성 |
| `mobile-raids-list.png` | 390×660 레이드 목록(진행 중·종료됨 카드 · 카드 초대 링크 버튼) |
| `mobile-raid-detail.png` | 390×660 레이드 방 상세(요약·초대 코드·3기준 리더보드) |
| `mobile-raid-dark.png` | 390×660 레이드 방 상세 — 다크 스킨 |
| `mobile-theme-dark.png` · `mobile-theme-ivory.png` | 390×660 다크 스킨 · 아이보리 스킨 도감 |
| `mobile-profile-theme.png` | 390×660 프로필 모달의 화면 스킨 4칸 선택기 |
| `mobile-custom-datetime.png` | 390×660 커스텀 날짜·시간 피커(달력·시/분·지금·취소/적용) |
| `mobile-add-custom.png` | 390×660 등록 폼 — 바다 151종 전체 목록 + 안내 문구 + 커스텀 날짜 버튼 |
| `mobile-result-modal-fixed.png` | 390×660 등록 결과 모달 — 새 뱃지 획득 동시 표시에서도 물고기 미리보기 박스 유지 · 안내 문구 keep-all (PR #11) |
| `mobile-ssoljonggae-check.png` | 390×660 쏠종개 드로어 — catfish 체형 일러스트 · 메기·쏠종개류 · 독 주의 (PR #11) |
| `mobile-icon-check.png` | 390×660 라이브 도감 헤더의 2번 앱 아이콘 로고 |
| `desktop-badges.png` | 1440×900 통계 — KPI 4칸 + 내 뱃지 진열장 18종(획득 1 / 18, 그레이스케일 잠금 + 진행률) |
| `mobile-badges.png` | 390×660 통계 + 뱃지 진열장 |
| `mobile-dex-sea.png` | 390×660 도감 (하단 6탭) |
| `mobile-records.png` | 390×660 기록 — 헤어라인 인덱스 리스트 · 또렷한 `수정` / `삭제`(레드) 버튼 |
| `mobile-rankings.png` | 390×660 랭킹 — 포디엄 + 보유 뱃지 수(`뱃지 N`) + 내 순위 카드 |
| `mobile-profile.png` | 390×660 프로필 모달 — 대표 뱃지 미리보기 + `전체 뱃지 보기 →` |
| `desktop-login.png` · `desktop-dex-sea.png` · `desktop-rankings.png` | 데스크톱 로그인 · 바다 도감 · 랭킹 |
| `desktop-badges-all-earned.png` | (참고) 18종 전부 획득 색상 엠블럼 미리보기 |
| `catch-share-card.png` | Canvas 로 생성된 실제 1080×1350 인증 카드 샘플 |
| `extras/` | 프로필 모달·어종 드로어(히스토리 수정/삭제)·등록 폼·결과 모달(새 뱃지 쇼케이스)·통계 등 추가 캡처 |

---

## 9. 보안 메모 & 한계

- 세션은 HMAC-SHA256 서명 쿠키(**400일** — 브라우저가 허용하는 `Max-Age` 최대치, HttpOnly·SameSite=Lax, HTTPS에서 Secure)이며 `/api/auth/me` 접속 시 남은 기간이 350일 미만이면 자동으로 새 400일 쿠키로 슬라이딩 연장합니다. 단, 사용자가 브라우저 사이트 데이터/쿠키를 직접 삭제하거나 Safari ITP 처럼 서드파티/장기 쿠키를 제한하는 환경에서는 조기 만료될 수 있습니다. `uid` 로 DB 사용자를 재확인하며 로그아웃은 쿠키를 지우는 방식이라 브라우저 밖으로 유출된 기존 토큰은 만료 전까지 유효합니다 — 의심되면 `SESSION_SECRET` 을 교체하세요. 비밀번호 변경 시 기존 세션 토큰은 서명상 유효합니다(같은 uid).
- 브루트포스: 로그인 실패 IP당 10분 8회 → 429. 회원가입에는 별도 rate limit 이 없습니다.
- 랭킹은 `show_in_ranking=1` 사용자의 표시 이름과 집계 수치만 공개하며, 아이디(`username`)·좌표·포인트명·메모·비밀번호는 반환하지 않습니다. 포인트명은 랭킹 응답에 포함하지 않았습니다(옵션 미사용).
- 레이드는 **6자리 초대 코드를 아는 로그인 사용자만** 참가·열람할 수 있습니다(비멤버 상세/연결 403). 레이드 응답에는 비밀번호 해시·아이디·좌표·포인트명·메모·채비를 포함하지 않으며, 조과 피드와 리더보드 대표 기록도 사진·어종·체장·무게·시각만 보여 줍니다. 방장은 종료·삭제·강퇴만, 멤버는 본인 나가기만 할 수 있습니다.
- 타인의 사진은 랭킹 공개 사용자의 해당 어종 PB 사진만 볼 수 있습니다(비공개 전환 시 즉시 403). 사진 응답은 `Cache-Control: private`.
- `_headers` 로 CSP(`default-src 'self'`, `script-src 'self' 'sha256-…'` — `<head>` 의 스킨 초기화 인라인 스크립트 1개만 해시로 허용 · `unsafe-inline`/`unsafe-eval` 없음 · HEIC 변환 워커용 `worker-src 'self' blob:`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin` 을 설정합니다. 외부 지도 링크는 새 탭(`rel="noopener noreferrer"`)으로 엽니다.
- AI 어종 판별: 사용자가 고른 사진(1200px 압축본)만 Google Gemini API 로 전송하며 서버가 보관하지 않습니다. `GEMINI_API_KEY` 는 Cloudflare Pages Secret 으로만 저장하고 응답·로그·코드에 노출하지 않습니다.
- 정적 자산 캐시: HTML(`/`·`/*.html`)은 `no-cache`, CSS/JS/파비콘/아이콘/manifest/HEIC 변환기는 `public, max-age=0, must-revalidate`, 폰트만 1년 immutable. `index.html` 은 `styles.css?v=`, `app.js?v=`, 파비콘·아이콘·manifest `?v=` 쿼리 스트링으로 배포 즉시 새 자산을 받습니다.
- 금어기·금지체장은 **참고용**입니다. 법적 판단은 지자체·해양수산부 최신 고시를 확인하세요.
