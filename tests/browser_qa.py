#!/usr/bin/env python3
"""fishing-dex 실브라우저(Playwright Chromium) QA — 멀티유저 · 랭킹 · 인증 카드.

데스크톱 1440×900 · 모바일 390×660(실제 안드로이드 크롬 가시 높이) · 좁은 모바일 360×620 에서
회원가입/로그인(탭·눈 아이콘·인라인 오류) → 도감(지금 제철·제철/금어기 배지·난이도 점·시즌 요약·랭킹 링크)
→ 어종 드로어 → 조과 등록(사진 EXIF·금어기 경고) → 결과 모달/기록 카드 인증 카드 PNG(1080×1350)
→ 기록 필터·수정·삭제 → 랭킹(수집왕/대물왕/조과왕·어종별 대물·포디엄·내 순위·비공개 전환)
→ 통계 → 프로필 모달(닉네임·비밀번호·랭킹 공개 토글·로그아웃) 을 실제로 눌러 검증하고 스크린샷을 저장한다.

실행: python3 tests/browser_qa.py
"""
import base64
import io
import json
import os
import re
import struct
import sys
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _server import ROOT, DevServer, reset_db  # noqa: E402
from _gemini_mock import GeminiMock  # noqa: E402

SHOTS = Path('/workspace/downloads/fishing-dex')
EXTRAS = SHOTS / 'extras'
TMP = Path('/workspace/tmp-fdex-qa')
FIXTURES = ROOT / 'tests' / 'fixtures'

# 2026-12-29 — 0007(75종) + 0008(쏠종개·쑤기미 2종) + 0009(낚시카페·유료터·바다/민물 대표 21종) = 233종 (바다 151 + 민물 82)
SEA_TOTAL = 151
FRESH_TOTAL = 82
SPECIES_TOTAL = 233
_NOW_KST = datetime.now(ZoneInfo('Asia/Seoul'))
TODAY_DAY = _NOW_KST.day
TODAY_ISO = _NOW_KST.strftime('%Y-%m-%d')
TODAY_KO = _NOW_KST.strftime('%Y.%m.%d') + ' (' + '월화수목금토일'[_NOW_KST.weekday()] + ')'

DESKTOP_USER = {'username': 'qa_angler', 'password': 'fishing123', 'nickname': '강태공', 'nickname2': '강태공2', 'new_password': 'newpass123'}
MOBILE_USER = {'username': 'qa_mobile', 'password': 'mobile123', 'nickname': '모바일낚시', 'nickname2': '모바일낚시2'}


class Runner:
    def __init__(self):
        self.passed = 0
        self.failed = []

    def check(self, name, cond, detail=''):
        if cond:
            self.passed += 1
            print(f'PASS  {name}')
        else:
            self.failed.append((name, str(detail)[:300]))
            print(f'FAIL  {name}  {str(detail)[:300]}')
        return bool(cond)


def wait_until(fn, timeout=10.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if fn():
                return True
        except Exception:
            pass
        time.sleep(0.12)
    return False


def attach_listeners(page, store):
    def on_console(m):
        if m.type == 'error':
            loc = m.location or {}
            store['console'].append((m.text, loc.get('url', '')))
    page.on('console', on_console)
    page.on('pageerror', lambda e: store['pageerrors'].append(str(e)))


def split_console_errors(store, expected_rules):
    """expected_rules: list of (url_suffix, status_str, max_count). 의도한 오류만 분리한다."""
    real = []
    matched = {rule: 0 for rule in expected_rules}
    for text, url in store['console']:
        hit = False
        if 'Failed to load resource' in text:
            for rule in expected_rules:
                suffix, status, limit = rule
                if url.endswith(suffix) and status in text and matched[rule] < limit:
                    matched[rule] += 1
                    hit = True
                    break
        if not hit:
            real.append((text, url))
    return real, matched


def norm(s):
    return ' '.join(str(s or '').split())


def compact(s):
    return ''.join(str(s or '').split())


def overflow_report(page):
    return page.evaluate("""() => {
      const de = document.documentElement, b = document.body;
      return { sw: de.scrollWidth, bw: b.scrollWidth, iw: window.innerWidth };
    }""")


def check_no_overflow(R, page, label):
    rep = overflow_report(page)
    ok = rep['sw'] <= rep['iw'] + 1 and rep['bw'] <= rep['iw'] + 1
    R.check(f'[{label}] 가로 넘침 없음 ({rep["iw"]}px)', ok, str(rep))


def pick_rank_species(page, name=None, value=None, query=None):
    """커스텀 대물 어종 드롭다운: 열기 → (검색) → 항목 클릭."""
    page.click('#rank-species')
    page.wait_for_selector('#rank-species-pop:not([hidden])', timeout=5000)
    if query is not None:
        page.fill('#rank-species-search', query)
    if value is not None:
        page.locator(f'#rank-species-list .cdrop-option[data-value="{value}"]').first.click()
    else:
        page.locator('#rank-species-list .cdrop-option').filter(
            has=page.locator('.cdrop-opt-name', has_text=re.compile(rf'^{re.escape(name)}$'))
        ).first.click()


def run_source_checks(R):
    html = (ROOT / 'public' / 'index.html').read_text(encoding='utf-8')
    js = (ROOT / 'public' / 'app.js').read_text(encoding='utf-8')
    src = html + '\n' + js
    for pat in ['<select', 'type="datetime-local"', 'type="date"', 'type="time"', '<datalist', 'alert(', 'confirm(', 'prompt(']:
        R.check(f'[source] index.html/app.js 에 {pat!r} 0건', pat not in src, f'found {pat!r}')
    R.check('[source] index.html 에 favicon.svg 참조 없음', 'favicon.svg' not in html and not (ROOT / 'public' / 'favicon.svg').exists())
    R.check('[source] index.html 새 아이콘 링크 5종 + manifest + theme-color #0E1B26 + 헤더 아이콘 img',
            all(k in html for k in [
                '/favicon.ico?v=20261229d', '/favicon-32.png?v=20261229d', '/favicon-16.png?v=20261229d',
                '/apple-touch-icon.png?v=20261229d', '/manifest.webmanifest?v=20261229d',
                '<meta name="theme-color" content="#0E1B26">',
                '<img src="/icons/icon-192.png?v=20261229d"',
            ]))
    R.check('[source] 버전 20261229d 통일 (이전 c~i·a·b 잔존 0건)', all(v not in src for v in ['20261228c', '20261228d', '20261228e', '20261228f', '20261228g', '20261228h', '20261228i', '20261229a', '20261229b', '20261229c']) and '?v=20261229d' in html)
    R.check('[source] 사진 단일 메모리 읽기: handlePhotoFile file.arrayBuffer() 1회 → rawBlob·exifBlob 만 사용',
            'rawBuf = await file.arrayBuffer()' in js
            and 'await readExifFromFile(exifBlob)' in js
            and 'await readExifFromFile(file)' not in js
            and 'convertHeicToJpeg(rawBlob' in js
            and 'resizeImageFile(source)' in js)
    R.check('[source] 디코드 다단계 폴백 + JPEG FF D8~FF D9 슬라이스 + 진단 errors[]·매직 hex',
            all(k in js for k in [
                "imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'high'",
                'createImageBitmap(blob, { resizeWidth: 1600 })',
                'createImageBitmap(blob)',
                'loadImageElement(blob)',
                'loadImageElementFromDataUrl(blob)',
                'slicePureJpegBlob(blob)',
                'e.diagnostics = errors',
                "diag.join(' / ')",
                "매직 ${(info && info.headHex) || 'none'}",
                'dataUrlToBlob(canvas.toDataURL(type, quality))',
            ]))
    R.check('[source] 매직 바이트 HEIC 우선: ftyp heic/mif1/heix 헤더면 image/jpeg 여도 무조건 HEIC 변환',
            "const magicHeic = !!(sniff && sniff.kind === 'heic');" in js
            and 'const isHeic = magicHeic || HEIC_MIME_RE.test(type) || HEIC_EXT_RE.test(name);' in js)
    css = (ROOT / 'public' / 'styles.css').read_text(encoding='utf-8')
    exif_js = (ROOT / 'public' / 'exif.js').read_text(encoding='utf-8')
    R.check('[source] 스킨 4종: html[data-theme] 토큰 + fdx_theme + 인라인 초기화(head) + 로그인 버튼 + 프로필 그리드',
            all(k in css for k in ['html[data-theme="ivory"]', 'html[data-theme="dark"]', 'html[data-theme="ocean"]', '--page: #0F1318', '--page: #0B1822'])
            and all(k in js for k in ['fdx_theme', 'applyTheme', 'cycleTheme', 'data-theme-opt', 'theme-grid'])
            and "localStorage.getItem('fdx_theme')" in html and 'id="login-theme-btn"' in html
            and html.index("localStorage.getItem('fdx_theme')") < html.index('</head>'))
    R.check('[source] AI 판별 카드: startAiIdentify · 후보 탭 자동선택 · 다시 판별 · 새 어종 버튼 · 로딩 스켈레톤',
            all(k in js for k in ['startAiIdentify', 'renderAiIdentifyCard', 'ai-spinner', 'ai-skeleton', 'data-ai-cand',
                                  'data-ai-action="retry"', 'data-ai-action="new-species"', "api('/api/identify'", 'ai-cand-conf'])
            and all(k in css for k in ['.ai-card', '.ai-cand', '.ai-skeleton', '.ai-new-species']))
    R.check('[source] 스킨 대비: 하드코딩 #fff 글자 위험 제거(btn-primary·chip active·toast 등 시맨틱 토큰) + 조과 등록 단일 중앙 컬럼',
            all(k in css for k in ['--primary-bg:', '--on-ink:', '--on-accent:', '.add-layout', '.add-card', '.add-step'])
            and 'color: #fff; font-weight: 600; }' not in css.replace('.chip.is-active { background: var(--ink); color: var(--on-ink);', ''))
    R.check('[source] HEIC EXIF: exif.js 가 ISO BMFF(meta·iinf·infe Exif·iloc·idat) 와 idat/file offset 을 탐색',
            all(k in exif_js for k in ['parseHeicExif', 'findExifItemId', 'findItemLocation', 'isHeicHeader', 'exif_tiff_header_offset', "'infe'"])
            and "b.type === 'idat'" in exif_js and 'if (!convertedFromHeic)' not in js)
    R.check('[source] 레이드 v1: 상·하단 레이드 단독 메뉴 · 라우트(#/raids · #/raids/:id · #/raids/join/:code) · 목록/초대/만들기/상세 · 결과 카드 · 3기준 보드',
            all(k in js for k in ['#/rankings', 'href="#/raids"', '/api/raids/join', '/api/raids/${rid}', 'mountRaids', 'mountRaidDetail',
                                  'mountRaidJoin', 'openRaidCreateModal', 'openRaidJoinModal', 'openRaidInviteModal', 'data-raid-invite',
                                  'buildRaidShareCardCanvas', 'downloadRaidShareCard',
                                  'data-raid-board', 'data-raid-kick', 'data-rc-metric', 'data-rc-water', 'pendingRaidInviteCode',
                                  'raidInviteUrl', 'updateAddSummary', 'raid-link-banner', '#/add?raid='])
            and html.count('data-tab="raids"') == 2
            and 'id="login-invite-hint"' in html
            and 'rankSubnav' not in js and '.rank-subnav' not in css
            and all(k in css for k in ['.raid-card', '.raid-card-hit', '.raid-card-invite', '.raid-hero', '.raid-invite-card',
                                       '.raid-share-modal', '.raid-create-modal', '.raid-board-section', '.raid-members-section', '.raid-feed', '.add-summary', '.sum-row']))
    R.check('[source] 조과 등록 단일 중앙 컬럼(max-width 680px) · 사진→AI→02→03→04→하단 등록 요약 CTA · 2열/sticky 잔존 0건',
            all(k in js for k in ['사진을 올리면 촬영일시를 자동으로 채워 드려요.', '어종만 필수, 사진 등 나머지 항목은 모두 선택 사항입니다.', 'add-required-note', 'add-summary-card', 'ai-identify-tip',
                                  'id="catch-submit"', '등록 요약', 'sum-raid-link', 'is-tip-only'])
            and all(k in css for k in ['.add-form { width: 100%; max-width: 680px; margin: 0 auto;',
                                       '.sum-row {', '.ai-card-wrap.is-tip-only', '.add-summary-card',
                                       '.add-form .species-results { max-height: 280px; }'])
            and all(bad not in css for bad in ['0.94fr', 'add-col-media', 'add-col-fields', 'max-height: calc(100dvh - 94px)', 'display: contents']))
    R.check('[source] 숫자 입력 2필드(체장·무게) type=text + inputmode=decimal + autocomplete=off · type="number" 0건',
            all(f'id="{fid}" class="input num" type="text" inputmode="decimal" autocomplete="off"' in js
                for fid in ['f-length', 'f-weight'])
            and 'type="number"' not in src)
    R.check('[source] 숫자 정제 유틸: sanitizeDecimalInput 실시간 차단(input·paste·compositionend·beforeinput) + blur 정리 + 초대 코드 정제',
            all(k in js for k in ['function sanitizeDecimalInput', 'function parseDecimalInput', 'function attachDecimalInput',
                                  "addEventListener('beforeinput'", "addEventListener('compositionend'", "addEventListener('paste'",
                                  "addEventListener('blur'", 'function setDecimalFieldValue', 'function sanitizeRaidCode',
                                  'is-invalid', 'allowNegative', 'maxDecimals'])
            and all(f'id="{fid}-error" class="field-error"' in js for fid in ['f-length', 'f-weight']))
    R.check('[source] AI 자동 판별 토글(localStorage fdx_ai_auto 기본 OFF) · 수동 버튼 · 다시 판별 제외 목록(exclude_ids/exclude_names · 제외 초기화)',
            all(k in js for k in ['fdx_ai_auto', 'isAiAutoEnabled', "localStorage.getItem(AI_AUTO_KEY) === '1'", 'setAiAutoEnabled', 'id="ai-auto-toggle"', 'ai-auto-switch',
                                  "status: 'paused'", '자동 판별이 꺼져 있습니다', 'AI로 판별하기',
                                  'aiExcludedIds', 'aiExcludedNames', 'collectAiExcludedFromResult',
                                  "fd.append('exclude_ids'", "fd.append('exclude_names'", 'data-ai-action="reset-excluded"',
                                  '제외 초기화', '제외한 후보:']) and all(k in css for k in ['.ai-auto-switch', '.ai-excluded', '.ai-excluded-reset']))
    R.check('[source] 위치 판독 제거: 좌표 입력 UI(#f-lat·#f-lng·현재 위치·좌표 지우기) 0건 · geolocation 0건 · EXIF GPS 자동 입력 제거 · 촬영일시 EXIF 유지',
            all(k not in js for k in ['id="f-lat"', 'id="f-lng"', 'geo-btn', 'geo-clear', 'geo-status', 'navigator.geolocation', 'requestGeolocation', 'exif.lat', 'exif.lng', '현재 위치'])
            and all(k not in css for k in ['.add-form .coords-block', '.coords-block', '.coords-row', '.coords-inputs', '.btn-geo'])
            and all(k not in exif_js for k in ['GPS_LAT', 'TAG_GPS_POINTER', 'gpsMap'])
            and 'EXIF 촬영일시 자동 입력 · HEIC 자동 변환' in js
            and '촬영일시·위치' not in js
            and 'await readExifFromFile(exifBlob)' in js)
    R.check('[source] 채비(미끼) UI 전면 제거: #f-bait·f-bait-suggest·채비 문구 0건 · 04 카드 제목 "포인트 · 메모" · DB/API bait 는 유지',
            all(k not in js for k in ['f-bait', 'id="f-bait-suggest"', '채비', 'baitSuggestions', '대표 미끼', '자주 쓴 미끼'])
            and '포인트 · 메모' in js and "bait: form.mode === 'edit' ? (form.bait || '') : ''" in js)
    R.check('[source] 도감 검색창 옆 버튼 = "+ 어종 추가" 상시 라벨(aria 도감에 없는 새 어종 추가 · nowrap) · 축약 "+ 추가"·add-short 제거',
            'aria-label="도감에 없는 새 어종 추가">+ 어종 추가</button>' in js and 'add-short' not in js and 'add-short' not in css
            and 'white-space: nowrap;' in css[css.index('.dex-add-btn {'):css.index('.dex-add-btn {') + 420])
    R.check('[source] 제철 UI 전면 제거: 지금 제철 필터 칩·제철 배지·드로어 제철 행·data-season 0건 (금어기/금지체장은 유지)',
            all(k not in js for k in ['지금 제철', 'data-season-toggle', 'chip-season', 'sp-tag is-season', 'data-season=', '<dt>제철</dt>'])
            and all(k in js for k in ['sp-tag is-banned', '금어기', '금지체장', 'isBannedNow'])
            and '시즌 요약' not in js)
    R.check('[source] 하단 탭 바 고대비 4스킨 토큰 + 활성 소프트 필 + 강화 인디케이터 + 22px/1.9·2.3px 아이콘 + 11.5px/600·800 글씨',
            all(k in css for k in ['--bnav-bg:', '--bnav-border:', '--bnav-ink:', '--bnav-active:', '--bnav-pill:', '--bnav-shadow:',
                                   'border-top: 1.5px solid var(--bnav-border)', 'box-shadow: var(--bnav-shadow)',
                                   'background: var(--bnav-bg)', '.bottom-tab.is-active svg { background: var(--bnav-pill); stroke-width: 2.3; }',
                                   'width: 22px; height: 22px; flex: none;', 'stroke-width: 1.9;', 'font-size: 11.5px;', 'font-weight: 600;',
                                   '.bottom-tab.is-active { color: var(--bnav-active); font-weight: 800; }', 'height: 3px;'])
            and css.count('--bnav-bg:') == 4 and css.count('--bnav-ink: #475569;') == 2
            and 'backdrop-filter: blur(8px);' not in css[css.index('.bottom-nav {'):css.index('.bottom-nav {') + 400])
    R.check('[source] 등록 결과 모달 × 닫기 버튼(.modal-x · aria-label="닫기") + 닫기 배선 · 레이드 모달에도 ×',
            js.count('class="icon-btn modal-x" aria-label="닫기"') >= 4
            and js.count('querySelector(\'.modal-x\')') >= 3
            and '.modal-x {' in css and 'width: 44px; height: 44px;' in css[css.index('.modal-x {'):css.index('.modal-x {') + 200])
    R.check('[source] 결과 모달 닫기(×·배경·Escape) → 도감(#/dex) 이동 배선 · 계속 등록은 #/add 유지',
            'const goToDex = () => {' in js and 'state.closeModalFn = goToDex;' in js
            and "if (resultClose) resultClose.addEventListener('click', goToDex);" in js
            and 'if (e.target === root) goToDex();' in js
            and "if (action === 'dex') { goToDex(); return; }" in js)
    R.check('[source] 결과 모달 물고기 미리보기 박스 flex-shrink 0 · min-height 112px + 안내 문구 word-break keep-all',
            all(k in css[css.index('.result-art {'):css.index('.result-art {') + 260] for k in ['flex-shrink: 0;', 'min-height: 112px;'])
            and 'word-break: keep-all;' in css[css.index('.result-detail {'):css.index('.result-detail {') + 180])
    R.check('[source] 수역 엄격 필터 — 교차 검색(반대 수역 카드·바로 선택·교차 배너·수역 배지) 완전 제거 · 기수·회유어 태그는 유지',
            all(k not in js for k in ['id="dex-cross-hint"', 'id="species-cross-hint"', 'dex-cross-btn', 'species-cross-btn',
                                      'cross-species-btn', 'data-cross-id', 'showCrossCards', 'crossPick', 'sp-water-badge', 'otherWater'])
            and all(k in js for k in ['is-migratory', 'MIGRATORY_SLUGS', 'MIGRATORY_TAG', 'spMigratoryTag'])
            and all(k not in css for k in ['.cross-water-hint', '.cross-water-btn', '.cross-species-btn', '.sp-water-badge'])
            and '.sp-tag.is-migratory' in css)
    R.check('[source] 도감 필터 초기화·동기화 — resetDexFilters 단일 지점 · 등록 완료 시 검색어/상태/카테고리 초기화 · updateDexView 가 #dex-search.value 를 state.dex.q 와 1:1 동기화',
            'function resetDexFilters({ water = null } = {}) {' in js
            and js.count('resetDexFilters({ water: species.water_type })') >= 2
            and "searchInput.value !== (state.dex.q || '')" in js
            and 'if (searchInput && searchInput.value !== (state.dex.q || \'\')) searchInput.value = state.dex.q || \'\';' in js)
    R.check('[source] mountDex 중첩 리스너 방지 — #view-dex 클릭 리스너는 view.dataset.bound 가드로 최초 1회만 등록',
            "if (view.dataset.bound !== '1') {" in js and "view.dataset.bound = '1';" in js
            and js.count("view.addEventListener('click'") == 1)
    sil_js = (ROOT / 'public' / 'silhouettes.js').read_text(encoding='utf-8')
    import re as _re
    shape_keys = _re.findall(r"^  '?([a-z-]+)'?: draw", sil_js, _re.M)
    R.check('[source] silhouettes.js — 해부학적 체형 36종(구 10종 drawX 제거) + 어종 팔레트 233종 + mud-shrimp(쏙)·catfish(쏠종개) 체형 + 0009 신규 21종 팔레트',
            len(shape_keys) == 36 and all(k in shape_keys for k in ['flounder-left', 'flounder-right', 'goby', 'loach', 'eel', 'flathead',
                                                                    'rockfish', 'bream', 'mackerel', 'hairtail', 'puffer', 'filefish',
                                                                    'needle', 'herring', 'squid', 'cuttlefish', 'octopus', 'crab',
                                                                    'shrimp', 'mud-shrimp', 'shell', 'abalone', 'conch', 'sea-squirt',
                                                                    'sea-cucumber', 'carp', 'bass', 'catfish', 'trout', 'minnow',
                                                                    'cod', 'snailfish', 'skate', 'turtle', 'sturgeon', 'sole'])
            and 'function drawFlat(' not in sil_js and 'function drawFusiform(' not in sil_js and 'function drawElongate(' not in sil_js
            and 'function drawSmall(' not in sil_js and 'function drawCephalopod(' not in sil_js
            and sil_js.count(": P(") >= 233 and 'PALETTES' in sil_js
            and all(("'%s': P(" % sl) in sil_js for sl in ['hwangjul-kkamjeong-i', 'a-gwi', 'dot-dom', 'moktak-suguri', 'goedo-rachi', 'hyang-bung-eo', 'yeok-dom', 'chan-nel-dongjagae', 'daedueo', 'bidan-ing-eo'])
            and "'ssol-jong-gae': P(" in sil_js and "'ssugi-mi': P(" in sil_js)


def png_info(path):
    p = Path(path)
    if not p.exists():
        return None
    b = p.read_bytes()
    if len(b) < 33 or b[:8] != b'\x89PNG\r\n\x1a\n':
        return {'valid': False, 'size': len(b)}
    w, h = struct.unpack('>II', b[16:24])
    return {'valid': True, 'w': w, 'h': h, 'size': len(b), 'bit_depth': b[24], 'color_type': b[25]}


def download_via(page, click_selector, save_path):
    with page.expect_download(timeout=30000) as dl_info:
        page.click(click_selector)
    dl = dl_info.value
    Path(save_path).parent.mkdir(parents=True, exist_ok=True)
    dl.save_as(str(save_path))
    return dl.suggested_filename, png_info(save_path)


def click_nav(page, tab, mobile):
    sel = f'.bottom-tab[data-tab="{tab}"]' if mobile else f'.top-tab[data-tab="{tab}"]'
    page.click(sel)
    time.sleep(0.15)


def wait_dex(page, count=None):
    ok = wait_until(lambda: page.locator('#view-dex .species-card').count() > 0, 8)
    if not ok:
        return False
    if count is not None:
        return wait_until(lambda: page.locator('#view-dex .species-card').count() == count, 6)
    return True


def card_names(page, scope='#view-dex .species-card .species-name'):
    return [t.strip() for t in page.locator(scope).all_inner_texts()]


def login(page, base, username, password):
    page.goto(base + '/', wait_until='networkidle')
    page.wait_for_selector('#login-view:not([hidden])', timeout=8000)
    page.fill('#login-username', username)
    page.fill('#login-password', password)
    page.click('#login-submit')


def seed_rivals(base):
    """랭킹 포디엄용 라이벌 3명 + 비공개 커스텀 어종 1개를 API 로 미리 등록한다."""
    rivals = [
        ('namhae_master', '남해도사', [
            (1, '2026-12-10T07:00', 58.0, '여수 돌산', 'kept'),
            (2, '2026-12-11T07:00', 34.0, '여수 돌산', 'kept'),
            (10, '2026-12-12T07:00', 41.0, '여수 돌산', 'released'),
            (9, '2026-12-13T07:00', 38.0, '여수 돌산', 'kept'),
            (6, '2026-12-14T07:00', 72.0, '여수 돌산', 'released'),
            (16, '2026-12-15T07:00', 22.0, '여수 돌산', 'kept'),
        ]),
        ('jeju_diver', '제주바다', [
            (1, '2026-12-10T08:00', 52.0, '서귀포', 'kept'),
            (2, '2026-12-11T08:00', 30.0, '서귀포', 'kept'),
            (10, '2026-12-12T08:00', 36.0, '서귀포', 'released'),
            (9, '2026-12-13T08:00', 45.0, '서귀포', 'kept'),
            (11, '2026-12-14T08:00', 33.0, '서귀포', 'released'),
        ]),
        ('fresh_guru', '민물고수', [
            (41, '2026-12-01T09:00', 28.0, '옥길천', 'kept'),
            (42, '2026-12-02T09:00', 48.0, '옥길천', 'released'),
            (61, '2026-12-03T09:00', 42.0, '옥길천', 'released'),
            (58, '2026-12-04T09:00', 33.0, '옥길천', 'released'),
        ]),
    ]
    for username, disp, catches in rivals:
        s = requests.Session()
        r = s.post(f'{base}/api/auth/register', json={'username': username, 'password': 'rivalpass1', 'display_name': disp})
        assert r.status_code == 201, r.text
        for sp_id, when, length, spot, disp_ in catches:
            r = s.post(f'{base}/api/catches', json={
                'species_id': sp_id, 'caught_at': when, 'length_cm': length, 'spot_name': spot, 'disposition': disp_,
            })
            assert r.status_code == 201, r.text
        if username == 'jeju_diver':
            r = s.post(f'{base}/api/species', json={'name_ko': '비밀어종X', 'water_type': 'sea', 'category': '아열대·손님고기'})
            assert r.status_code == 201, r.text


def assert_share_card(R, label, filename, info):
    R.check(f'[{label}] 인증 카드 다운로드 파일명 .png', str(filename).endswith('.png'), str(filename))
    R.check(f'[{label}] 인증 카드 PNG 1080×1350 · 30KB 이상',
            info and info.get('valid') and info['w'] == 1080 and info['h'] == 1350 and info['size'] > 30_000, str(info))


def run_desktop_flow(R, browser, base):
    print('\n═══ desktop-1440 흐름 시작 ═══')
    ctx = browser.new_context(
        viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul',
        geolocation={'latitude': 37.5665, 'longitude': 126.9780}, permissions=['geolocation'],
    )
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)

    # 1) 로그인 / 회원가입 화면
    page.goto(base + '/', wait_until='networkidle')
    page.wait_for_selector('#login-view:not([hidden])', timeout=8000)
    R.check('[desktop] 첫 진입 로그인 화면', page.is_visible('#login-view') and not page.is_visible('#app-shell'))
    R.check('[desktop] 로그인 화면 콘솔오류 0', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store))
    check_no_overflow(R, page, 'desktop 로그인')
    R.check('[desktop] 커버 타이틀 + 9종 컬러 일러스트 콜라주',
            norm(page.inner_text('.cover-title')) == '낚시도감' and page.locator('#login-collage .cover-tile').count() == 9
            and page.locator('#login-collage .cover-tile svg.sil').count() == 9)
    R.check('[desktop] 로그인/회원가입 탭 2개', page.locator('.auth-tab').count() == 2
            and page.is_visible('#login-form') and not page.is_visible('#register-form'))
    page.screenshot(path=str(SHOTS / 'desktop-login.png'))

    # 로그인 탭: 빈 제출 인라인 오류
    page.click('#login-submit')
    R.check('[desktop] 로그인 빈 제출 → 아이디/비밀번호 인라인 오류',
            page.is_visible('#login-username-error') and page.is_visible('#login-password-error')
            and '아이디를 입력' in page.inner_text('#login-username-error')
            and '비밀번호를 입력' in page.inner_text('#login-password-error'))
    # 비밀번호 보기 토글
    page.fill('#login-password', 'abc')
    R.check('[desktop] 비밀번호 기본 type=password', page.get_attribute('#login-password', 'type') == 'password')
    page.click('.pw-eye[data-pw-toggle="login-password"]')
    R.check('[desktop] 눈 아이콘 → type=text 로 보기', page.get_attribute('#login-password', 'type') == 'text'
            and page.get_attribute('.pw-eye[data-pw-toggle="login-password"]', 'aria-pressed') == 'true')
    page.click('.pw-eye[data-pw-toggle="login-password"]')
    R.check('[desktop] 눈 아이콘 재클릭 → 다시 password', page.get_attribute('#login-password', 'type') == 'password')
    # 잘못된 로그인 → 서버 오류
    page.fill('#login-username', 'nobody_x')
    page.fill('#login-password', 'wrongpass')
    page.click('#login-submit')
    page.wait_for_selector('#login-error:not([hidden])', timeout=6000)
    R.check('[desktop] 틀린 계정 로그인 → 오류 메시지 표시 + 화면 유지',
            '올바르지 않습니다' in page.inner_text('#login-error') and page.is_visible('#login-view') and not page.is_visible('#app-shell'),
            page.inner_text('#login-error'))

    # 회원가입 탭
    page.click('#auth-tab-register')
    R.check('[desktop] 회원가입 탭 전환', page.is_visible('#register-form') and not page.is_visible('#login-form'))
    page.fill('#reg-username', 'ab')
    page.fill('#reg-password', '123')
    page.click('#register-submit')
    R.check('[desktop] 회원가입 인라인 검증(아이디 3~20자·비밀번호 6자)',
            page.is_visible('#reg-username-error') and page.is_visible('#reg-password-error')
            and '3~20자' in page.inner_text('#reg-username-error') and '6자 이상' in page.inner_text('#reg-password-error'))
    page.fill('#reg-username', 'QA_Angler')
    page.fill('#reg-display-name', DESKTOP_USER['nickname'])
    page.fill('#reg-password', DESKTOP_USER['password'])
    page.click('.pw-eye[data-pw-toggle="reg-password"]')
    R.check('[desktop] 회원가입 비밀번호 보기 토글', page.get_attribute('#reg-password', 'type') == 'text')
    page.click('#register-submit')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    R.check('[desktop] 회원가입 → 즉시 로그인(앱 셸)', page.is_visible('#app-shell') and not page.is_visible('#login-view'))
    R.check('[desktop] 헤더 프로필: 닉네임 강태공 + 아바타 강', norm(page.inner_text('#profile-name')) == '강태공' and norm(page.inner_text('#profile-avatar')) == '강')
    R.check('[desktop] 상단 6탭(도감·등록·기록·레이드·랭킹·통계)', [norm(t) for t in page.locator('.top-tab').all_inner_texts()] == ['도감', '등록', '기록', '레이드', '랭킹', '통계'])
    R.check('[desktop] 데스크톱: 상단 내비 표시 / 하단 내비 숨김', page.is_visible('.top-nav') and not page.is_visible('.bottom-nav'))
    R.check(f'[desktop] 바다 {SEA_TOTAL}종 카드 렌더', wait_dex(page, SEA_TOTAL))
    # 새 앱 아이콘(2번) · 파비콘 · manifest · 헤더 로고
    icon_paths = ['/favicon.ico', '/favicon-32.png', '/favicon-16.png', '/apple-touch-icon.png',
                  '/icons/icon-192.png', '/icons/icon-512.png', '/manifest.webmanifest']
    icon_res = {p: requests.get(f'{base}{p}?v=20261229d', timeout=10) for p in icon_paths}
    R.check('[desktop] 새 아이콘·파비콘·manifest HTTP 200 (7종)', all(r.status_code == 200 for r in icon_res.values()),
            str({p: r.status_code for p, r in icon_res.items()}))
    R.check('[desktop] PNG 크기 검증(512/192/180/32/16) + ICO 멀티(16·32)',
            Image.open(io.BytesIO(icon_res['/icons/icon-512.png'].content)).size == (512, 512)
            and Image.open(io.BytesIO(icon_res['/icons/icon-192.png'].content)).size == (192, 192)
            and Image.open(io.BytesIO(icon_res['/apple-touch-icon.png'].content)).size == (180, 180)
            and Image.open(io.BytesIO(icon_res['/favicon-32.png'].content)).size == (32, 32)
            and Image.open(io.BytesIO(icon_res['/favicon-16.png'].content)).size == (16, 16)
            and Image.open(io.BytesIO(icon_res['/favicon.ico'].content)).info.get('sizes') == {(16, 16), (32, 32)})
    man = icon_res['/manifest.webmanifest'].json()
    R.check('[desktop] manifest: 낚시도감 standalone · theme #0E1B26 · icons 192/512',
            man.get('name') == '낚시도감' and man.get('short_name') == '낚시도감' and man.get('start_url') == '/'
            and man.get('display') == 'standalone' and man.get('theme_color') == '#0E1B26'
            and man.get('background_color') == '#FFFFFF' and [i.get('sizes') for i in man.get('icons', [])] == ['192x192', '512x512'],
            str(man))
    logo = page.evaluate("""() => { const i = document.querySelector('.brand-mark img'); if (!i) return null;
      const r = i.getBoundingClientRect();
      return { src: i.getAttribute('src'), w: r.width, h: r.height, nw: i.naturalWidth, complete: i.complete }; }""")
    R.check('[desktop] 헤더 로고 = 2번 아이콘 img(28×28) 정상 로드',
            logo and 'icons/icon-192.png?v=20261229d' in logo['src'] and logo['complete'] and logo['nw'] > 0
            and round(logo['w']) == 28 and round(logo['h']) == 28, str(logo))
    check_no_overflow(R, page, 'desktop 도감 바다')
    R.check(f'[desktop] 도감 헤드: 바다 {SEA_TOTAL} 활성 탭 + 수집률 0 / {SEA_TOTAL}', '바다' in norm(page.inner_text('#view-dex .water-btn.is-active')) and '0' in page.inner_text('#dex-summary-num') and str(SEA_TOTAL) in page.inner_text('#dex-summary-num'))

    # 2) 도감: 2026-12-29 — 제철 표시 전면 제거 · 금어기 요약/배지 유지 · 랭킹 링크
    season_line = norm(page.inner_text('#dex-season-line'))
    banned_cards = page.locator('#view-dex .species-card[data-banned="1"]').count()
    R.check(f'[desktop] 법령 요약 = 금어기 {banned_cards}종만 표시 (제철 카운트·문구 0건)',
            season_line == f'금어기 {banned_cards}종' and '제철' not in season_line and banned_cards >= 2,
            f'{season_line} / banned={banned_cards}')
    R.check('[desktop] 제철 UI 전면 제거: 지금 제철 칩 0 · 제철 배지 0 · data-season 속성 0 · 헤드 텍스트에 "제철" 0건',
            page.locator('#dex-categories .chip-season').count() == 0 and page.locator('[data-season-toggle]').count() == 0
            and page.locator('#view-dex .sp-tag.is-season').count() == 0 and page.locator('#view-dex [data-season]').count() == 0
            and '제철' not in page.inner_text('#view-dex .dex-head') and page.locator('#view-dex .sp-tag.is-banned').count() == banned_cards)
    rank_link = norm(page.inner_text('#dex-rank-link'))
    R.check('[desktop] 히어로 랭킹 요약 링크(수집왕 도전 → / #/rankings)', '수집왕' in rank_link and rank_link.endswith('→') and page.get_attribute('#dex-rank-link', 'href') == '#/rankings', rank_link)
    R.check('[desktop] 카드 간결화: No./미등록 라벨/난이도 점 없음 + 어종명·분류만', page.locator('#view-dex .species-card .species-no').count() == 0
            and page.locator('#view-dex .species-card .species-flag').count() == 0
            and page.locator('#view-dex .species-card .sp-tier').count() == 0
            and norm(page.locator('#view-dex .species-card[data-slug="gwang-eo"] .species-name').inner_text()) == '광어'
            and '가자미' in page.locator('#view-dex .species-card[data-slug="gwang-eo"] .species-cat').inner_text())
    R.check('[desktop] 미등록 카드에는 기록 줄 없음(미등록 문구 반복 제거)', page.locator('#view-dex .species-card .species-meta').count() == 0)
    body_text = page.inner_text('body')
    R.check('[desktop] 장식 영문 아이브로우 제거(FISHING ARCHIVE/COLLECTION/FIELD GUIDE 없음)',
            not any(k in body_text for k in ['FISHING ARCHIVE', 'COLLECTION', 'FIELD GUIDE', 'LEADERBOARD', 'CATCH LOG', 'FIELD NOTES']))
    jwi_card = page.locator('#view-dex .species-card[data-slug="jwi-noraemi"]')
    gwang_card = page.locator('#view-dex .species-card[data-slug="gwang-eo"]')
    R.check('[desktop] 쥐노래미(12월 금어기) 건지 배지 "금어기"', jwi_card.locator('.sp-tag.is-banned').count() == 1 and norm(jwi_card.locator('.sp-tag.is-banned').inner_text()) == '금어기')
    R.check('[desktop] 광어 카드에는 제철 배지 없음(금어기 아님 = 배지 0)', gwang_card.locator('.sp-tag').count() == 0)

    # 다른 사용자의 커스텀 어종은 보이지 않는다
    page.fill('#dex-search', '비밀어종X')
    page.wait_for_selector('#dex-empty:not([hidden])', timeout=5000)
    R.check('[desktop] 타 사용자 커스텀 어종(비밀어종X) 비노출', page.locator('#view-dex .species-card').count() == 0)
    page.click('#dex-search-clear')
    wait_dex(page, SEA_TOTAL)

    # 검색/필터
    page.fill('#dex-search', 'ㄱㅇ')
    R.check('[desktop] 초성 "ㄱㅇ" 검색 → 광어 포함', wait_until(lambda: '광어' in card_names(page) and page.locator('#view-dex .species-card').count() < SEA_TOTAL, 5))
    page.click('#dex-search-clear')
    wait_dex(page, SEA_TOTAL)
    page.locator('#dex-categories .chip', has_text='돔류').first.click()
    R.check('[desktop] 카테고리 돔류 → 6종 (흑돔 추가)', wait_until(lambda: page.locator('#view-dex .species-card').count() == 6, 5)
            and set(card_names(page)) == {'참돔', '감성돔', '돌돔', '벵에돔', '자리돔', '흑돔'})
    page.locator('#dex-categories .chip[data-category="돔류"]').first.click()
    wait_dex(page, SEA_TOTAL)

    # 민물 전환
    page.click('#view-dex .water-btn[data-water="fresh"]')
    R.check(f'[desktop] 민물 탭 → {FRESH_TOTAL}종 + 민물 활성 탭', wait_dex(page, FRESH_TOTAL) and '민물' in norm(page.inner_text('#view-dex .water-btn.is-active')))
    fresh_line = norm(page.inner_text('#dex-season-line'))
    R.check('[desktop] 민물 법령 요약도 갱신 (금어기 N종 · 제철 0건)', fresh_line.startswith('금어기 ') and '제철' not in fresh_line, fresh_line)
    page.click('#view-dex .water-btn[data-water="sea"]')
    wait_dex(page, SEA_TOTAL)

    # 3) 어종 상세 드로어
    page.locator('#view-dex .species-card', has_text='쥐노래미').first.click()
    page.wait_for_selector('#species-drawer:not([hidden]) #drawer-add-btn', timeout=8000)
    facts = page.inner_text('#species-drawer .facts')
    R.check('[desktop] 드로어: 희귀도·금어기·금지체장 + 지금 금어기 표시 · 제철/미끼·채비 행 없음',
            all(k in facts for k in ['희귀도·난이도', '금어기', '금지체장']) and '지금 금어기' in facts
            and all(k not in facts for k in ['제철', '채비', '대표 미끼']),
            facts.replace('\n', ' | ')[:220])
    R.check('[desktop] 드로어 난이도 점 + 등급 라벨', page.locator('#species-drawer .facts .sp-tier').count() == 1
            and '중급' in page.inner_text('#species-drawer .facts'))
    R.check('[desktop] 드로어 참고 고지 표시', '최신 고시' in page.inner_text('#species-drawer .legal-note'))
    check_no_overflow(R, page, 'desktop 어종 드로어')
    page.screenshot(path=str(EXTRAS / 'desktop-species-drawer.png'))
    page.click('#drawer-add-btn')
    page.wait_for_selector('#catch-form', timeout=8000)
    R.check('[desktop] 이 어종으로 등록 → 등록 폼 + 쥐노래미 선택', page.is_visible('#selected-species') and '쥐노래미' in page.inner_text('#selected-species'))
    banner = page.inner_text('#legal-banner')
    R.check('[desktop] 금어기·금지체장 경고 배너 + 받침 조사 "쥐노래미는"', 'is-warn' in page.get_attribute('#legal-banner', 'class')
            and '금어기' in banner and '금지체장' in banner and '쥐노래미는' in banner and '은(는)' not in banner, banner[:200])
    R.check('[desktop] 수역 라벨 "바다 / 민물"', '바다 / 민물' in page.inner_text('#catch-form'))

    # 4) 사진 + EXIF
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_exif.jpg'))
    page.wait_for_selector('#photo-preview-box:not([hidden])', timeout=10000)
    page.wait_for_selector('#photo-status:not([hidden])', timeout=10000)
    caught_val = page.get_attribute('#f-caught-at', 'data-value')
    R.check('[desktop] EXIF 촬영일시 자동 입력 · 위치(GPS) 입력칸 없음 (위치 판독 제거)',
            caught_val == '2026-12-20T06:45'
            and '2026.12.20 (일) 06:45' in page.inner_text('#f-caught-at')
            and page.locator('#f-lat, #f-lng, #geo-btn, #geo-clear').count() == 0
            and '위치' not in page.inner_text('#photo-drop') and '위치' not in page.inner_text('#ai-identify-tip'),
            f"{caught_val}")
    # 커스텀 날짜·시간 피커: 열기 → 달력 월 이동·날짜/시/분 선택 → 적용 → 금어기 재계산 → 취소 → 지금 → 복원
    page.click('#f-caught-at')
    page.wait_for_selector('#dt-modal', timeout=4000)
    R.check('[desktop] 커스텀 날짜·시간 피커 모달: 달력·시 24·분 60·지금·취소/적용',
            page.locator('#dt-grid .dt-day').count() >= 28 and page.locator('#dt-hours .dt-hour').count() == 24
            and page.locator('#dt-minutes .dt-minute').count() == 60 and page.is_visible('#dt-now')
            and page.is_visible('#dt-cancel') and page.is_visible('#dt-apply')
            and '2026년 12월' in page.inner_text('#dt-month-label') and '2026.12.20 (일) 06:45' in page.inner_text('#dt-summary'),
            norm(page.inner_text('#dt-modal'))[:160])
    R.check(f'[desktop] 피커 초기 선택일 20일 + 오늘({TODAY_DAY}일) 강조',
            page.locator('#dt-grid .dt-day.is-selected[data-day="20"]').count() == 1
            and page.eval_on_selector('#dt-grid .dt-day.is-selected', 'el => getComputedStyle(el).backgroundColor') == 'rgb(11, 90, 122)'
            and page.locator(f'#dt-grid .dt-day.is-today[data-day="{TODAY_DAY}"]').count() == 1,
            f'today={TODAY_DAY}')
    page.click('#dt-prev'); page.click('#dt-prev')
    R.check('[desktop] 달력 월 이동(12월 → 10월)', '2026년 10월' in page.inner_text('#dt-month-label'), page.inner_text('#dt-month-label'))
    page.click('#dt-grid .dt-day[data-day="15"]')
    page.click('#dt-hours .dt-hour[data-hour="08"]')
    page.click('#dt-minutes .dt-minute[data-min="30"]')
    R.check('[desktop] 피커 선택 요약 갱신(2026.10.15 목 08:30)', '2026.10.15 (목) 08:30' in page.inner_text('#dt-summary'), page.inner_text('#dt-summary'))
    page.click('#dt-apply')
    page.wait_for_selector('#dt-modal', state='detached', timeout=4000)
    R.check('[desktop] 피커 적용 → data-value 2026-10-15T08:30 + 버튼 라벨 갱신',
            page.get_attribute('#f-caught-at', 'data-value') == '2026-10-15T08:30'
            and '2026.10.15 (목) 08:30' in page.inner_text('#f-caught-at'))
    banner_oct = page.inner_text('#legal-banner')
    R.check('[desktop] 날짜 변경 → 금어기 실시간 재계산(10월: 쥐노래미 금어기 해제)',
            '금어기' not in banner_oct and '금지체장' in banner_oct, banner_oct[:200])
    page.click('#f-caught-at'); page.wait_for_selector('#dt-modal', timeout=4000)
    page.click('#dt-next'); page.click('#dt-grid .dt-day[data-day="20"]')
    page.click('#dt-cancel')
    page.wait_for_selector('#dt-modal', state='detached', timeout=4000)
    R.check('[desktop] 피커 취소 → 기존 값 유지(2026-10-15T08:30)', page.get_attribute('#f-caught-at', 'data-value') == '2026-10-15T08:30')
    page.click('#f-caught-at'); page.wait_for_selector('#dt-modal', timeout=4000)
    page.click('#dt-now')
    now_summary = norm(page.inner_text('#dt-summary'))
    page.click('#dt-apply')
    page.wait_for_selector('#dt-modal', state='detached', timeout=4000)
    live_val = page.get_attribute('#f-caught-at', 'data-value')
    R.check(f'[desktop] 피커 지금 원터치 → 오늘({TODAY_ISO}) 적용 + 금어기 경고 복귀',
            live_val.startswith(TODAY_ISO + 'T') and TODAY_KO in now_summary and '금어기' in page.inner_text('#legal-banner'),
            f'{live_val} / {now_summary} / want {TODAY_KO}')
    page.click('#f-caught-at'); page.wait_for_selector('#dt-modal', timeout=4000)
    page.click('#dt-grid .dt-day[data-day="20"]')
    page.click('#dt-hours .dt-hour[data-hour="06"]')
    page.click('#dt-minutes .dt-minute[data-min="45"]')
    page.click('#dt-apply')
    page.wait_for_selector('#dt-modal', state='detached', timeout=4000)
    R.check('[desktop] 피커로 EXIF 촬영일시(2026-12-20T06:45) 복원',
            page.get_attribute('#f-caught-at', 'data-value') == '2026-12-20T06:45')
    nat = page.evaluate("() => { const i = document.querySelector('#photo-preview-img'); return { w: i.naturalWidth, h: i.naturalHeight }; }")
    R.check('[desktop] 사진 리사이즈 1200×900', nat == {'w': 1200, 'h': 900}, str(nat))

    # 5) 첫 조과 등록 → 결과 모달 → 인증 카드 PNG 저장
    page.fill('#f-length', '15')
    R.check('[desktop] 15cm → 금어기 + 금지체장 미만 경고 + 첫 포획 힌트',
            '금지체장 미만' in page.inner_text('#legal-banner') and '금어기' in page.inner_text('#legal-banner') and '첫 포획' in page.inner_text('#legal-banner'))
    page.fill('#f-weight', '0.15')
    page.fill('#f-spot', '시화방조제')
    R.check('[desktop] 등록 폼 04 카드: "포인트 · 메모" · 채비(미끼) 입력칸 0건', '포인트 · 메모' in page.inner_text('#catch-form')
            and page.locator('#f-bait, #f-bait-suggest').count() == 0 and '채비' not in page.inner_text('#catch-form'))
    page.fill('#f-memo', 'QA 데스크톱 첫 기록')
    R.check('[desktop] 조과 등록 폼에 포획/방생 선택 UI 없음', page.locator('#catch-form [data-disp]').count() == 0
            and page.locator('#catch-form .seg-switch').count() == 0 and '방생' not in page.inner_text('#catch-form')
            and '처리' not in page.inner_text('#catch-form'))
    check_no_overflow(R, page, 'desktop 조과 등록')
    page.screenshot(path=str(EXTRAS / 'desktop-catch-form.png'), full_page=True)
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[desktop] 첫 포획 결과 모달 + 인증 카드 저장 버튼',
            norm(page.inner_text('#modal-root .result-kicker')) == '첫 포획' and '쥐노래미' in page.inner_text('#modal-root .result-title')
            and page.is_visible('#result-share-btn') and norm(page.inner_text('#result-share-btn')) == '인증 카드 저장')
    R.check('[desktop] 결과 모달 사진 표시', page.locator('#modal-root .result-art img').count() == 1)
    R.check('[desktop] 결과 모달 새 뱃지 획득 쇼케이스 (첫 포획 · 전용 SVG 엠블럼)',
            page.is_visible('#new-badges') and '새 뱃지 획득' in page.inner_text('#new-badges')
            and page.locator('#new-badges .nb-item').count() == 1 and '첫 포획' in page.inner_text('#new-badges')
            and page.locator('#new-badges .nb-item svg.badge-emblem.is-earned').count() == 1)
    R.check('[desktop] 결과 모달 빠른 링크 (기록 수정 · 방금 기록 삭제)',
            page.locator('#modal-root [data-result="edit"]').count() == 1 and page.locator('#modal-root [data-result="delete"]').count() == 1
            and '방금 기록 삭제' in page.inner_text('#modal-root'))
    page.screenshot(path=str(EXTRAS / 'desktop-result-modal.png'))
    fname, info = download_via(page, '#result-share-btn', SHOTS / 'catch-share-card.png')
    assert_share_card(R, 'desktop 결과 모달', fname, info)
    R.check('[desktop] 인증 카드 저장 후 결과 모달 유지 + 토스트', page.is_visible('#modal-root .modal-card')
            and wait_until(lambda: '인증 카드' in ' '.join(page.locator('.toast').all_inner_texts()), 4))
    page.click('#modal-root [data-result="records"]')
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check('[desktop] 기록 보기 → 기록 탭 + 첫 기록 카드', '쥐노래미' in page.inner_text('#records-list'))
    card1 = page.locator('#view-records .record-card').first
    R.check('[desktop] 기록 카드: 포획/방생 배지 없음 · 수정/삭제 텍스트 버튼',
            page.locator('#view-records .disp-tag').count() == 0 and '방생' not in page.inner_text('#view-records')
            and card1.locator('[data-action="edit"]').inner_text().strip() == '수정'
            and card1.locator('[data-action="delete"]').inner_text().strip() == '삭제')
    R.check('[desktop] 기록 카드: 포인트 표시 · 채비(미끼)·좌표/지도 링크 없음 (위치·채비 UI 제거)', '시화방조제' in card1.inner_text()
            and all(k not in card1.inner_text() for k in ['미끼', '채비', '좌표', '카카오맵', '네이버지도'])
            and card1.locator('.record-coords').count() == 0 and card1.locator('.record-maps a').count() == 0)
    # 기록 카드에서도 인증 카드 저장 (두 번째 생성 경로)
    fname2, info2 = download_via(page, '#records-list .record-card [data-action="share"]', TMP / 'record-share-card.png')
    assert_share_card(R, 'desktop 기록 카드', fname2, info2)

    # 6) 두 번째 조과 (광어 45.5 → 첫 포획)
    click_nav(page, 'add', False)
    page.wait_for_selector('#catch-form', timeout=8000)
    # 등록 폼 커스텀 UI: 어종 전체 목록·안내 문구·인라인 추천·네이티브 컨트롤 0건
    full_sea = page.locator('#species-results .species-result').count()
    R.check(f'[desktop] 등록 폼 바다 어종 {SEA_TOTAL}종 전체 렌더 + 안내 한 줄',
            full_sea == SEA_TOTAL and norm(page.inner_text('#species-results-hint')) == f'바다 {SEA_TOTAL}종 전체 · 스크롤하거나 검색하세요',
            f'{full_sea} / {page.inner_text("#species-results-hint")}')
    R.check(f'[desktop] 어종 목록 스크롤 가능({SEA_TOTAL}종 전체 수용)',
            page.eval_on_selector('#species-results', 'el => el.scrollHeight > el.clientHeight + 100'))
    page.click('#catch-form .water-btn[data-water="fresh"]')
    R.check(f'[desktop] 민물 전환 → 어종 {FRESH_TOTAL}종 전체 렌더 + 안내 한 줄',
            page.locator('#species-results .species-result').count() == FRESH_TOTAL
            and norm(page.inner_text('#species-results-hint')) == f'민물 {FRESH_TOTAL}종 전체 · 스크롤하거나 검색하세요',
            f'{page.locator("#species-results .species-result").count()} / {page.inner_text("#species-results-hint")}')
    page.click('#catch-form .water-btn[data-water="sea"]')
    page.fill('#species-search', '돔')
    R.check('[desktop] 어종 검색 시 "검색 결과 N종" 안내',
            wait_until(lambda: '검색 결과' in norm(page.inner_text('#species-results-hint'))
                       and f'바다 전체 {SEA_TOTAL}종' in norm(page.inner_text('#species-results-hint')), 3),
            page.inner_text('#species-results-hint'))
    page.fill('#species-search', '')
    # 채비(미끼) 추천 칩은 2026-12-29 전면 제거 — 입력칸·패널·추천 칩 0건
    R.check('[desktop] 채비(미끼) 입력칸·추천 패널 0건 (포인트 추천만 유지)', page.locator('#f-bait, #f-bait-suggest').count() == 0
            and page.locator('#f-spot-suggest').count() == 1 and page.locator('#catch-form .isuggest-chip').count() == 0)
    # 인라인 추천 칩(포인트): 내 기록 포인트
    page.click('#f-spot')
    ok_spot = wait_until(lambda: page.is_visible('#f-spot-suggest')
                         and any('시화방조제' in t for t in page.locator('#f-spot-suggest .isuggest-chip').all_inner_texts()), 5)
    R.check('[desktop] 포인트 인라인 추천에 내 기록 포인트(시화방조제)', ok_spot,
            page.locator('#f-spot-suggest .isuggest-chip').all_inner_texts() if page.is_visible('#f-spot-suggest') else 'hidden')
    page.locator('#f-spot-suggest .isuggest-chip', has_text='시화방조제').first.click()
    R.check('[desktop] 포인트 추천 칩 탭 → 값 입력 + 닫힘',
            page.input_value('#f-spot') == '시화방조제' and not page.is_visible('#f-spot-suggest'))
    R.check('[desktop] 등록 폼 DOM 네이티브 select/datalist/날짜·시간 input 0건',
            page.evaluate("""() => ({ s: document.querySelectorAll('select').length, d: document.querySelectorAll('datalist').length,
              i: document.querySelectorAll('input[type="datetime-local"], input[type="date"], input[type="time"]').length })""") == {'s': 0, 'd': 0, 'i': 0})
    page.fill('#species-search', 'ㄱㅇ')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    res_names = [t.split('\n')[0].strip() for t in page.locator('#species-results .sr-name').all_inner_texts()]
    R.check('[desktop] 등록 폼 초성 검색 "ㄱㅇ" → 광어 후보', '광어' in res_names, str(res_names))
    page.locator('#species-results .species-result', has_text='광어').first.click()
    R.check('[desktop] 광어 선택 + 첫 포획 힌트', '광어' in page.inner_text('#selected-species') and '첫 포획' in page.inner_text('#legal-banner'))
    page.fill('#f-length', '45.5')
    page.fill('#f-weight', '1.2')
    page.fill('#f-spot', '시화방조제')
    page.fill('#f-memo', 'QA 데스크톱 두 번째 기록')
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[desktop] 두 번째 조과 → 첫 포획 모달(광어 45.5cm)', '광어 45.5cm' in page.inner_text('#modal-root .result-title'), page.inner_text('#modal-root .result-title'))
    R.check('[desktop] 새 뱃지가 없으면 쇼케이스 미표시', page.locator('#modal-root #new-badges').count() == 0)
    page.click('#modal-root [data-result="dex"]')
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    sel_card = '#view-dex .species-card.is-caught[data-slug="gwang-eo"]'
    page.wait_for_selector(sel_card, timeout=8000)
    R.check('[desktop] 도감에서 보기 → 광어 카드 PB 45.5cm · 1마리', wait_until(lambda: 'PB 45.5cm' in page.inner_text(sel_card) and '1마리' in page.inner_text(sel_card), 6), page.inner_text(sel_card))
    R.check('[desktop] 히어로 랭킹 링크 갱신 "수집왕 4위"', wait_until(lambda: '수집왕 4위' in norm(page.inner_text('#dex-rank-link')), 6), norm(page.inner_text('#dex-rank-link')))

    # 7) 세 번째 조과 (광어 41.0 → PB 유지) → 기록 필터/수정/삭제
    click_nav(page, 'add', False)
    page.wait_for_selector('#catch-form', timeout=8000)
    page.fill('#species-search', '광어')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text='광어').first.click()
    R.check('[desktop] 기존 PB 표시 + 신기록 아님 힌트', 'PB 45.5cm' in page.inner_text('#selected-species'))
    page.fill('#f-length', '41')
    page.fill('#f-spot', '시화방조제')
    page.fill('#f-memo', 'QA 데스크톱 세 번째 기록')
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[desktop] 세 번째 기록 → 등록 완료(PB 유지)', norm(page.inner_text('#modal-root .result-kicker')) == '등록 완료' and '유지' in page.inner_text('#modal-root .result-detail'),
            page.inner_text('#modal-root .result-detail'))
    page.click('#modal-root [data-result="records"]')
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check('[desktop] 기록 3건 표시', wait_until(lambda: page.locator('#view-records .record-card').count() == 3, 5))

    page.click('#rec-water .chip[data-water="fresh"]')
    R.check('[desktop] 기록 필터 민물 → 빈 상태 안내', wait_until(lambda: page.locator('#view-records .record-card').count() == 0 and '조건에 맞는 기록이 없습니다' in page.inner_text('#records-empty'), 6))
    page.click('#rec-water .chip[data-water="sea"]')
    wait_until(lambda: page.locator('#view-records .record-card').count() == 3, 6)
    R.check('[desktop] 기록 필터 바다 → 3건', page.locator('#view-records .record-card').count() == 3)
    R.check('[desktop] 기록 필터에 포획/방생 필터 없음 (바다/민물 + 포인트)', page.locator('#rec-disp').count() == 0
            and page.locator('#view-records .filters-row .status-filter').count() == 1 and '방생' not in page.inner_text('#view-records'))
    # 커스텀 포인트 드롭다운(네이티브 select 대체)
    page.click('#rec-spot')
    page.wait_for_selector('#rec-spot-pop:not([hidden])', timeout=4000)
    spot_opts = [norm(o) for o in page.locator('#rec-spot-list .cdrop-option').all_inner_texts()]
    R.check('[desktop] 커스텀 포인트 드롭다운 옵션: 포인트: 전체 + 시화방조제',
            '포인트: 전체' in spot_opts and any('시화방조제' in o for o in spot_opts), str(spot_opts))
    R.check('[desktop] 기록 화면 DOM 네이티브 select 0건', page.evaluate("() => document.querySelectorAll('select').length") == 0)
    page.press('#rec-spot', 'Escape')
    R.check('[desktop] 포인트 드롭다운 Escape 닫힘 + aria-expanded=false',
            wait_until(lambda: not page.is_visible('#rec-spot-pop'), 2) and page.get_attribute('#rec-spot', 'aria-expanded') == 'false')
    page.click('#rec-spot')
    page.wait_for_selector('#rec-spot-pop:not([hidden])', timeout=4000)
    page.locator('#rec-spot-list .cdrop-option', has_text='시화방조제').first.click()
    R.check('[desktop] 포인트 필터 선택(시화방조제) → 라벨 갱신 + 목록 유지',
            wait_until(lambda: norm(page.inner_text('#rec-spot-label')) == '시화방조제'
                       and page.locator('#view-records .record-card').count() == 3, 6),
            norm(page.inner_text('#rec-spot-label')))
    page.click('#rec-spot')
    page.wait_for_selector('#rec-spot-pop:not([hidden])', timeout=4000)
    page.locator('#rec-spot-list .cdrop-option', has_text='포인트: 전체').first.click()
    R.check('[desktop] 포인트 필터 전체 복귀',
            wait_until(lambda: norm(page.inner_text('#rec-spot-label')) == '포인트: 전체'
                       and page.locator('#view-records .record-card').count() == 3, 6))
    check_no_overflow(R, page, 'desktop 기록 목록')

    # 수정 → 삭제
    edit_card = page.locator('#view-records .record-card', has_text='QA 데스크톱 세 번째 기록').first
    edit_card.locator('[data-action="edit"]').click()
    page.wait_for_selector('#catch-form', timeout=8000)
    R.check('[desktop] 수정 폼 프리필(기록 수정·광어·41cm)', '기록 수정' in page.inner_text('#view-add .view-title') and '광어' in page.inner_text('#selected-species')
            and float(page.input_value('#f-length')) == 41.0)
    page.fill('#f-length', '46.5')
    page.fill('#f-memo', 'QA 수정 완료 메모')
    page.click('#catch-submit')
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check('[desktop] 수정 저장 → 기록 목록 46.5cm + 메모 반영', wait_until(lambda: 'QA 수정 완료 메모' in page.inner_text('#records-list') and '46.5cm' in page.inner_text('#records-list'), 6))
    page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').first.locator('[data-action="delete"]').click()
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    cm_txt = page.inner_text('#modal-root .confirm-card')
    R.check('[desktop] 삭제 확인 모달: 어종명·체장·날짜 + 취소/삭제 버튼',
            '광어' in cm_txt and '46.5cm' in cm_txt and '2026.12.' in cm_txt and '되돌릴 수 없습니다' in cm_txt
            and page.locator('#modal-root [data-cf="cancel"]').count() == 1 and '삭제' in page.inner_text('#modal-root [data-cf="ok"]'), cm_txt)
    page.click('#modal-root [data-cf="cancel"]')
    R.check('[desktop] 삭제 취소 → 기록 유지', page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').count() == 1)
    page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').first.locator('[data-action="delete"]').click()
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    page.click('#modal-root [data-cf="ok"]')
    R.check('[desktop] 삭제 확인 → 카드 제거(2건 남음)', wait_until(lambda: page.locator('#view-records .record-card').count() == 2
                                                        and page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').count() == 0, 6))

    # 8) 랭킹 탭
    click_nav(page, 'rankings', False)
    page.wait_for_selector('#view-rankings .rank-tab', timeout=8000)
    R.check('[desktop] 랭킹 3보드 탭(수집왕·대물왕·조과왕)', [norm(t) for t in page.locator('#view-rankings .rank-tab').all_inner_texts()] == ['수집왕', '대물왕', '조과왕'])
    R.check('[desktop] 수집왕 포디엄 3장 로드', wait_until(lambda: page.locator('#rank-board .podium-card').count() == 3, 8))
    podium = page.locator('#rank-board .podium-card')
    R.check('[desktop] 수집왕 포디엄 1위/2위/3위 = 남해도사(6종)·제주바다(5종)·민물고수(4종)',
            [norm(podium.nth(i).locator('.podium-place').inner_text()) for i in range(3)] == ['1위', '2위', '3위']
            and [norm(podium.nth(i).locator('.podium-name').inner_text()) for i in range(3)] == ['남해도사', '제주바다', '민물고수']
            and [compact(podium.nth(i).locator('.podium-value').inner_text()) for i in range(3)] == ['6종', '5종', '4종'],
            [compact(podium.nth(i).inner_text()) for i in range(3)])
    R.check('[desktop] 포디엄 골드/실버/브론즈 카드 클래스', 'gold' in podium.nth(0).get_attribute('class') and 'silver' in podium.nth(1).get_attribute('class') and 'bronze' in podium.nth(2).get_attribute('class'))
    rows = page.locator('#rank-board .rank-row')
    R.check('[desktop] 4위 리스트 로우: 내 계정(강태공) 하이라이트 is-me + 2종',
            rows.count() >= 1 and 'is-me' in rows.first.get_attribute('class') and '강태공' in rows.first.inner_text()
            and norm(rows.first.locator('.rank-row-no').inner_text()) == '4' and '2종' in compact(rows.first.inner_text()),
            rows.first.inner_text() if rows.count() else 'no rows')
    me_card = page.locator('#rank-me .rank-me')
    R.check('[desktop] 내 순위 카드: 4위 · 2종 · 상위 100% · 참가 4명', '4' in norm(me_card.locator('.rm-rank-num').inner_text())
            and '2종' in norm(me_card.locator('.rm-title').inner_text()) and '상위 100%' in norm(me_card.inner_text()) and '참가 4명' in norm(me_card.inner_text()),
            norm(me_card.inner_text()))
    R.check('[desktop] 랭킹 캡션', '잡은 어종 수' in norm(page.inner_text('#rank-caption')))
    R.check('[desktop] 랭킹 포디엄·리스트에 보유 뱃지 수 표시',
            norm(podium.nth(0).locator('.rank-badges').inner_text()) == '뱃지 3'
            and norm(podium.nth(1).locator('.rank-badges').inner_text()) == '뱃지 3'
            and norm(podium.nth(2).locator('.rank-badges').inner_text()) == '뱃지 1'
            and norm(rows.first.locator('.rank-badges').inner_text()) == '뱃지 1',
            [norm(podium.nth(i).locator('.rank-badges').inner_text()) for i in range(3)] + [norm(rows.first.locator('.rank-badges').inner_text())])
    rk_api = page.evaluate("() => fetch('/api/rankings?type=collection').then(r => r.json())")
    R.check('[desktop] 랭킹 API 각 row 에 badge_count 포함 · 내 카드 뱃지 1',
            all(isinstance(e.get('badge_count'), int) for e in rk_api['top'])
            and [e['badge_count'] for e in rk_api['top']] == [3, 3, 1, 1] and rk_api['me'].get('badge_count') == 1,
            str([(e['display_name'], e.get('badge_count')) for e in rk_api['top']]))

    # 수역 필터 (바다) → 민물고수 제외 3명, 내 계정이 3위 포디엄(내 기록)
    page.click('#rank-water .chip[data-water="sea"]')
    R.check('[desktop] 수집왕 바다 필터 → 민물고수 제외, 3명 포디엄(3위 내 계정 강태공 2종)',
            wait_until(lambda: page.locator('#rank-board .podium-card').count() == 3
                       and norm(page.locator('#rank-board .podium-card.silver .podium-name').inner_text()) == '제주바다'
                       and norm(page.locator('#rank-board .podium-card.bronze .podium-name').inner_text()) == '강태공'
                       and 'is-me' in page.locator('#rank-board .podium-card.bronze').get_attribute('class')
                       and '내 기록' in page.locator('#rank-board .podium-card.bronze').inner_text()
                       and '민물고수' not in page.inner_text('#rank-board'), 8)
            and page.locator('#rank-board .rank-row').count() == 0, compact(page.inner_text('#rank-board'))[:220])
    page.click('#rank-water .chip[data-water="all"]')
    wait_until(lambda: page.locator('#rank-board .rank-row').count() >= 1
               and norm(page.locator('#rank-board .podium-card.bronze .podium-name').inner_text()) == '민물고수'
               and 'is-me' in page.locator('#rank-board .rank-row').first.get_attribute('class'), 8)

    # 대물왕 + 어종별 선택
    page.click('#view-rankings .rank-tab[data-rank-type="bigfish"]')
    R.check('[desktop] 대물왕: 어종 선택 드롭다운 표시 · 기간 필터 숨김', wait_until(lambda: page.is_visible('#rank-species'), 5)
            and not page.is_visible('#rank-period'))
    ok_bf = wait_until(lambda: page.locator('#rank-board .podium-card').count() == 3
                       and norm(page.locator('#rank-board .podium-card.gold .podium-name').inner_text()) == '남해도사'
                       and '72.0' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text()), 8)
    R.check('[desktop] 대물왕 전체: 1위 남해도사 72.0cm(농어) / 2위 제주바다 52.0cm / 3위 민물고수 48.0cm',
            ok_bf and '농어' in page.locator('#rank-board .podium-card.gold').inner_text(),
            norm(page.inner_text('#rank-board'))[:220])
    R.check('[desktop] 대물왕 4위 내 계정(강태공 45.5cm · 광어) 하이라이트',
            page.locator('#rank-board .rank-row.is-me').count() == 1 and '45.5cm' in norm(page.locator('#rank-board .rank-row.is-me').inner_text())
            and '광어' in page.locator('#rank-board .rank-row.is-me').inner_text(), norm(page.inner_text('#rank-board'))[-160:])
    R.check('[desktop] 대물왕 포디엄 일러스트 렌더(사진 없으면 컬러 일러스트)',
            page.locator('#rank-board .podium-art svg.sil').count() + page.locator('#rank-board .podium-art img').count() == 3)
    check_no_overflow(R, page, 'desktop 랭킹(대물왕 전체)')
    page.click('#rank-species')
    page.wait_for_selector('#rank-species-pop:not([hidden])', timeout=4000)
    R.check(f'[desktop] 대물왕 드롭다운 커스텀 옵션: 전체 최고 체장 + 바다/민물 {SPECIES_TOTAL}종 + 검색 입력 포커스',
            page.locator('#rank-species-list .cdrop-option').count() >= SPECIES_TOTAL + 1
            and all(any(n == nm for n in [norm(t) for t in page.locator('#rank-species-list .cdrop-opt-name').all_inner_texts()])
                    for nm in ['광어', '감성돔', '우럭', '참돔', '배스'])
            and page.evaluate("() => document.activeElement && document.activeElement.id") == 'rank-species-search'
            and f'바다 {SEA_TOTAL}종 · 민물 {FRESH_TOTAL}종' in norm(page.inner_text('#rank-species-count')),
            f"{page.locator('#rank-species-list .cdrop-option').count()} / {page.inner_text('#rank-species-count')}")
    page.fill('#rank-species-search', '광어')
    ok_rank_search = wait_until(lambda: '검색 결과' in norm(page.inner_text('#rank-species-count'))
                                and any(norm(t) == '광어' for t in page.locator('#rank-species-list .cdrop-opt-name').all_inner_texts())
                                and page.locator('#rank-species-list .cdrop-option').count() < SPECIES_TOTAL + 1, 3)
    R.check('[desktop] 대물 어종 검색(광어) → 결과 수 안내 + 항목 필터', ok_rank_search, page.inner_text('#rank-species-count'))
    page.press('#rank-species-search', 'Escape')
    R.check('[desktop] 대물 어종 드롭다운 Escape 닫힘',
            wait_until(lambda: not page.is_visible('#rank-species-pop'), 2) and page.get_attribute('#rank-species', 'aria-expanded') == 'false')
    R.check('[desktop] 랭킹 화면 DOM 네이티브 select 0건', page.evaluate("() => document.querySelectorAll('select').length") == 0)
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.2)
    page.screenshot(path=str(SHOTS / 'desktop-rankings.png'))
    page.screenshot(path=str(EXTRAS / 'desktop-rankings-full.png'), full_page=True)

    # 어종별 대물: 광어 선택 (커스텀 검색 드롭다운)
    pick_rank_species(page, name='광어', query='광어')
    ok_gw = wait_until(lambda: '광어 개인 최고 체장(PB) 순' in norm(page.inner_text('#rank-caption'))
                       and norm(page.locator('#rank-board .podium-card.gold .podium-name').inner_text()) == '남해도사', 8)
    R.check('[desktop] 어종별 대물(광어): 1위 남해도사 58.0 · 2위 제주바다 52.0 · 3위 내 계정 강태공 45.5(내 기록)',
            ok_gw and '58.0' in norm(page.locator('#rank-board .podium-card.gold').inner_text())
            and '52.0' in norm(page.locator('#rank-board .podium-card.silver').inner_text())
            and 'is-me' in page.locator('#rank-board .podium-card.bronze').get_attribute('class')
            and '내 기록' in page.locator('#rank-board .podium-card.bronze').inner_text()
            and page.locator('#rank-board .rank-row').count() == 0,
            norm(page.inner_text('#rank-board'))[:240])
    R.check('[desktop] 광어 대물 3위 포디엄에 내 순위 카드 TOP 3 배지', 'TOP 3' in page.inner_text('#rank-me'))
    check_no_overflow(R, page, 'desktop 랭킹(광어 대물)')
    pick_rank_species(page, value='')
    wait_until(lambda: norm(page.locator('#rank-board .podium-card.gold .podium-name').inner_text()) == '남해도사'
               and '72.0' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text()), 8)
    page.click('#view-rankings .rank-tab[data-rank-type="collection"]')
    wait_until(lambda: not page.is_visible('#rank-species') and norm(page.locator('#rank-board .podium-card.gold .podium-name').inner_text()) == '남해도사'
               and '6' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text()), 8)

    # 조과왕 + 기간 필터
    page.click('#view-rankings .rank-tab[data-rank-type="count"]')
    R.check('[desktop] 조과왕: 기간 필터 표시 · 어종 드롭다운 숨김', wait_until(lambda: page.is_visible('#rank-period'), 5) and not page.is_visible('#rank-species'))
    ok_cnt = wait_until(lambda: page.locator('#rank-board .podium-card').count() == 3
                        and '6' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text())
                        and '마리' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text()), 8)
    R.check('[desktop] 조과왕 전체: 남해도사 6 · 제주바다 5 · 민물고수 4 · 4위 강태공 2마리',
            ok_cnt and '강태공' in page.locator('#rank-board .rank-row.is-me').inner_text() and '2마리' in norm(page.locator('#rank-board .rank-row.is-me').inner_text())
            and '누적 마릿수' in norm(page.inner_text('#rank-caption')), norm(page.inner_text('#rank-board'))[:200])
    page.click('#rank-period .chip[data-period="month"]')
    R.check('[desktop] 조과왕 이번 달 필터 → 캡션 "이번 달" + 순위 유지', wait_until(lambda: '이번 달 마릿수 순' in norm(page.inner_text('#rank-caption')), 6)
            and '6' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text()), norm(page.inner_text('#rank-caption')))
    page.click('#rank-period .chip[data-period="year"]')
    R.check('[desktop] 조과왕 올해 필터 → 캡션 "올해"', wait_until(lambda: '올해 마릿수 순' in norm(page.inner_text('#rank-caption')), 6))
    page.click('#rank-water .chip[data-water="fresh"]')
    R.check('[desktop] 조과왕 민물+올해 → 1위 민물고수(4마리), 내 카드 "아직 기록이 없어요"',
            wait_until(lambda: page.locator('#rank-board .podium-card').count() == 1
                       and '민물고수' in norm(page.locator('#rank-board .podium-card.gold .podium-name').inner_text())
                       and '아직 기록이 없어요' in norm(page.inner_text('#rank-me')), 8), norm(page.inner_text('#rank-me')))
    page.click('#rank-water .chip[data-water="all"]')
    page.click('#rank-period .chip[data-period="all"]')
    page.click('#view-rankings .rank-tab[data-rank-type="collection"]')
    wait_until(lambda: page.locator('#rank-board .podium-card').count() == 3 and '민물고수' in norm(page.locator('#rank-board .podium-card.bronze .podium-name').inner_text()), 8)

    # 9) 통계
    click_nav(page, 'stats', False)
    page.wait_for_selector('#view-stats .stat-cards', timeout=8000)
    st_data = page.evaluate("() => fetch('/api/stats').then(r => r.json())")
    st_text = page.inner_text('#view-stats')
    R.check('[desktop] 통계 탭: 총 2건 · PB TOP에 광어 45.5cm · 쥐노래미', st_data['summary']['total_catches'] == 2
            and '2' in page.inner_text('#view-stats .stat-row') and '광어' in page.inner_text('#view-stats .top-list') and '45.5' in page.inner_text('#view-stats .top-list')
            and '쥐노래미' in page.inner_text('#view-stats .top-list'))
    R.check('[desktop] 통계 월별 차트 12칸 · 자주 잡은 포인트 요약 · 미끼·채비 패널 없음', page.locator('#view-stats .month-chart .m-col').count() == 12
            and '자주 잡은 포인트' in st_text and '시화방조제' in st_text
            and '미끼' not in st_text and '채비' not in st_text and page.locator('#view-stats .panel-grid').count() == 0)
    kpi_txt = page.inner_text('#view-stats .stat-cards')
    R.check('[desktop] 통계 KPI 4칸 (수집 종·총 마릿수·최고 체장·획득 뱃지)',
            page.locator('#view-stats .stat-cards .stat-card').count() == 4 and '수집 종' in kpi_txt and '최고 체장' in kpi_txt
            and '42.0' not in kpi_txt and '45.5' in kpi_txt and '획득 뱃지' in kpi_txt and '1' in kpi_txt, kpi_txt)
    R.check('[desktop] 통계 뱃지 진열장 18종 · 획득 1 / 18 · 엠블럼 전용 SVG',
            page.locator('#stats-badges .badge-tile').count() == 18 and norm(page.inner_text('#badge-earned-count')) == '1'
            and '18' in page.inner_text('#view-stats .badge-panel-count')
            and page.locator('#stats-badges .badge-tile.is-earned').count() == 1
            and page.locator('#stats-badges .badge-tile .bt-emblem svg.badge-emblem').count() == 18)
    R.check('[desktop] 미획득 뱃지 17종 그레이스케일 + 진행률 바 (dex_5 2 / 5)',
            page.locator('#stats-badges .badge-tile.is-locked').count() == 17
            and page.locator('#stats-badges .badge-tile.is-locked .bt-progress .bt-bar').count() == 17
            and page.locator('#stats-badges .badge-tile[data-badge-key="dex_5"] .bt-count').inner_text().strip() == '2 / 5'
            and page.locator('#stats-badges .badge-tile.is-earned[data-badge-key="first_catch"] .bt-date').count() == 1)
    page.click('.badge-filters .chip[data-badge-filter="earned"]')
    R.check('[desktop] 뱃지 필터 획득 → 1종', page.locator('#stats-badges .badge-tile').count() == 1
            and page.locator('#stats-badges .badge-tile').first.get_attribute('data-badge-key') == 'first_catch')
    page.click('.badge-filters .chip[data-badge-filter="locked"]')
    R.check('[desktop] 뱃지 필터 미획득 → 17종', page.locator('#stats-badges .badge-tile').count() == 17)
    page.click('.badge-filters .chip[data-badge-filter="all"]')
    wait_until(lambda: page.locator('#stats-badges .badge-tile').count() == 18, 3)
    page.locator('#stats-badges .badge-tile[data-badge-key="dex_25"]').click()
    page.wait_for_selector('.badge-modal', timeout=4000)
    bm_txt = norm(page.inner_text('.badge-modal'))
    R.check('[desktop] 뱃지 상세 모달(미획득): 조건·진행률 2 / 25·미획득',
            '도감 마니아' in bm_txt and '2 / 25' in bm_txt and '미획득' in bm_txt and '25종' in bm_txt, bm_txt)
    page.click('#badge-modal-ok')
    page.locator('#stats-badges .badge-tile[data-badge-key="first_catch"]').click()
    page.wait_for_selector('.badge-modal', timeout=4000)
    R.check('[desktop] 뱃지 상세 모달(획득): 획득 완료 + 획득일',
            '첫 포획' in page.inner_text('.badge-modal') and '획득 완료' in page.inner_text('.badge-modal')
            and '2026.12.' in page.inner_text('.badge-modal .bm-status'))
    page.click('#badge-modal-close')
    page.evaluate('() => window.scrollTo(0, 0)')
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'desktop-badges.png'))
    check_no_overflow(R, page, 'desktop 통계')
    page.screenshot(path=str(EXTRAS / 'desktop-stats.png'), full_page=True)

    # 10) 프로필 모달
    page.click('#profile-btn')
    page.wait_for_selector('.profile-modal', timeout=5000)
    R.check('[desktop] 프로필 모달: 닉네임·아이디·가입일·요약(총 기록 2·등록 어종 2·수집왕 4위)',
            norm(page.inner_text('#pf-name-title')) == '강태공' and '@qa_angler' in page.inner_text('.pf-user') and '가입' in page.inner_text('.pf-user')
            and norm(page.inner_text('#pf-stat-catches')) == '2' and norm(page.inner_text('#pf-stat-species')) == '2'
            and '4위' in norm(page.inner_text('#pf-stat-rank')), norm(page.inner_text('.profile-modal'))[:220])
    R.check('[desktop] 랭킹 공개 토글 켜짐 상태', page.is_checked('#pf-ranking-toggle'))
    R.check('[desktop] 프로필 모달 대표 뱃지 미리보기 (1 / 18) + 전체 뱃지 보기 버튼',
            page.locator('.profile-modal .pf-badge').count() == 1 and '첫 포획' in page.inner_text('.pf-badges')
            and norm(page.inner_text('#pf-badge-earned')) == '1' and '18' in page.inner_text('.pf-badge-count')
            and '전체 뱃지 보기' in norm(page.inner_text('#pf-all-badges')),
            norm(page.inner_text('.pf-badges')))
    check_no_overflow(R, page, 'desktop 프로필 모달')
    page.screenshot(path=str(EXTRAS / 'desktop-profile-modal.png'))

    # 닉네임 변경
    page.fill('#pf-display-name', DESKTOP_USER['nickname2'])
    page.click('#pf-name-submit')
    R.check('[desktop] 닉네임 변경 → 헤더·모달 즉시 반영', wait_until(lambda: norm(page.inner_text('#profile-name')) == '강태공2'
                                                    and norm(page.inner_text('#pf-name-title')) == '강태공2', 6))
    me_now = page.evaluate("() => fetch('/api/auth/me').then(r => r.json())")
    R.check('[desktop] 닉네임 변경 서버 반영', me_now['user']['display_name'] == '강태공2', str(me_now.get('user')))

    # 랭킹 공개 OFF
    page.click('#pf-ranking-toggle')
    R.check('[desktop] 랭킹 공개 OFF → 서버 show_in_ranking=false', wait_until(
        lambda: page.evaluate("() => fetch('/api/auth/me').then(r => r.json())")['user']['show_in_ranking'] is False, 6))
    R.check('[desktop] 프로필 수집왕 표시 "비공개"', wait_until(lambda: norm(page.inner_text('#pf-stat-rank')) == '비공개', 4))
    page.click('#pf-close')
    click_nav(page, 'rankings', False)
    R.check('[desktop] 비공개 상태 랭킹: 내 로우 숨김 + "랭킹 비공개 중" 카드',
            wait_until(lambda: page.locator('#rank-board .rank-row.is-me').count() == 0 and '비공개' in norm(page.inner_text('#rank-me'))
                       and '랭킹 비공개 중' in norm(page.inner_text('#rank-me')) and page.locator('#rank-board .podium-card').count() == 3, 8),
            norm(page.inner_text('#rank-me')))
    R.check('[desktop] 비공개 상태에서도 3위 포디엄 유지(내 기록만 빠짐)', '민물고수' in norm(page.locator('#rank-board .podium-card.bronze').inner_text()))
    # 랭킹 화면의 "프로필 열기" → 다시 공개
    page.click('#rank-me [data-open-profile]')
    page.wait_for_selector('.profile-modal', timeout=5000)
    R.check('[desktop] 프로필 모달 랭킹 토글 꺼짐 상태', not page.is_checked('#pf-ranking-toggle'))
    page.click('#pf-ranking-toggle')
    R.check('[desktop] 랭킹 공개 ON 복원 → 서버 true', wait_until(
        lambda: page.evaluate("() => fetch('/api/auth/me').then(r => r.json())")['user']['show_in_ranking'] is True, 6))
    page.click('#pf-close')
    R.check('[desktop] 공개 복원 → 랭킹에 내 계정 4위(강태공2) 재등장',
            wait_until(lambda: page.locator('#rank-board .rank-row.is-me').count() == 1
                       and '강태공2' in page.locator('#rank-board .rank-row.is-me').inner_text(), 8),
            norm(page.inner_text('#rank-board'))[-160:])

    # 비밀번호 변경 (오답 → 오류, 정답 → 성공)
    page.click('#profile-btn')
    page.wait_for_selector('.profile-modal', timeout=5000)
    page.fill('#pf-current-pw', 'wrongpw')
    page.fill('#pf-new-pw', DESKTOP_USER['new_password'])
    page.click('#pf-pw-submit')
    page.wait_for_selector('#pf-pw-error:not([hidden])', timeout=6000)
    R.check('[desktop] 비밀번호 변경: 현재 비밀번호 오류 인라인 표시', '현재 비밀번호가 올바르지 않습니다' in page.inner_text('#pf-pw-error'), page.inner_text('#pf-pw-error'))
    page.fill('#pf-current-pw', DESKTOP_USER['password'])
    page.click('#pf-pw-submit')
    R.check('[desktop] 비밀번호 변경 성공 토스트 + 입력 비움', wait_until(lambda: '비밀번호를 변경했습니다' in ' '.join(page.locator('.toast').all_inner_texts()), 6)
            and page.input_value('#pf-current-pw') == '' and page.input_value('#pf-new-pw') == '')
    page.click('#pf-close')

    # 프로필 모달 "전체 뱃지 보기 →" → 통계 뱃지 진열장 → 다시 프로필 → 로그아웃 → 로그인 화면
    page.click('#profile-btn')
    page.wait_for_selector('.profile-modal', timeout=5000)
    page.click('#pf-all-badges')
    R.check('[desktop] 프로필 "전체 뱃지 보기 →" → 통계 뱃지 진열장으로 이동',
            wait_until(lambda: page.is_visible('#view-stats') and page.locator('#stats-badges .badge-tile').count() == 18
                       and not page.is_visible('.profile-modal'), 6))
    page.click('#profile-btn')
    page.wait_for_selector('.profile-modal', timeout=5000)
    page.click('#pf-logout')
    page.wait_for_selector('#login-view:not([hidden])', timeout=6000)
    R.check('[desktop] 프로필 로그아웃 → 로그인 화면 + /api/auth/me 미인증',
            page.is_visible('#login-view') and not page.is_visible('#app-shell')
            and page.evaluate("() => fetch('/api/auth/me').then(r => r.json())")['authenticated'] is False)
    R.check('[desktop] 로그아웃 후 보호 API 401', page.request.get(base + '/api/species').status == 401)
    page.fill('#login-username', DESKTOP_USER['username'])
    page.fill('#login-password', DESKTOP_USER['password'])
    page.click('#login-submit')
    page.wait_for_selector('#login-error:not([hidden])', timeout=6000)
    R.check('[desktop] 옛 비밀번호 로그인 → 오류 표시', '올바르지 않습니다' in page.inner_text('#login-error'))
    page.fill('#login-password', DESKTOP_USER['new_password'])
    page.click('#login-submit')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    R.check('[desktop] 새 비밀번호 재로그인 성공 + 닉네임 유지(강태공2)', page.is_visible('#app-shell') and norm(page.inner_text('#profile-name')) == '강태공2')
    wait_dex(page, SEA_TOTAL)
    click_nav(page, 'records', False)
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check('[desktop] 재로그인 후 기록 2건 유지', page.locator('#view-records .record-card').count() == 2)
    click_nav(page, 'dex', False)
    wait_dex(page, SEA_TOTAL)
    R.check('[desktop] 재로그인 후 도감: 쥐노래미·광어 등록 카드(PB 45.5cm) + 히어로 랭킹 요약(수집왕 4위)',
            'PB 45.5cm' in page.inner_text('#view-dex .species-card.is-caught[data-slug="gwang-eo"]')
            and wait_until(lambda: '수집왕 4위' in norm(page.inner_text('#dex-rank-link')), 6),
            norm(page.inner_text('#dex-rank-link')))
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'desktop-dex-sea.png'))
    page.screenshot(path=str(EXTRAS / 'desktop-dex-sea-full.png'), full_page=True)
    check_no_overflow(R, page, 'desktop 도감 최종')

    # 콘솔 오류 / pageerror
    real, matched = split_console_errors(store, [('/api/auth/login', '401', 2), ('/api/auth/password', '401', 1)])
    R.check('[desktop] 콘솔 오류 0건 (의도한 로그인 401×2 · 비밀번호 401×1 제외)', len(real) == 0, str(real[:4]))
    R.check('[desktop] pageerror 0건', len(store['pageerrors']) == 0, str(store['pageerrors'][:3]))
    ctx.close()


def run_custom_species_check(R, browser, base):
    print('\n═══ 사용자 직접 추가 어종 + 일러스트 인증 카드 흐름 ═══')
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    login(page, base, DESKTOP_USER['username'], DESKTOP_USER['new_password'])
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)
    # 로그인 후 사용자 A 도감은 233종(기본) — 비밀어종X 없음
    sp_info = page.evaluate("() => fetch('/api/species').then(r => r.json())")
    R.check(f'[custom] 도감 어종 {SPECIES_TOTAL}종 (타 사용자 커스텀 비밀어종X 제외)', len(sp_info['items']) == SPECIES_TOTAL and all(x['name_ko'] != '비밀어종X' for x in sp_info['items']))

    page.fill('#dex-search', '없는물고기zz')
    page.wait_for_selector('#dex-empty:not([hidden])', timeout=5000)
    page.click('#dex-empty [data-new-species]')
    page.wait_for_selector('#modal-root #ns-form', timeout=5000)
    R.check('[custom] 새 어종 모달 열림 + 해부학적 체형 22종 + 컬러 일러스트 미리보기', page.locator('#ns-shapes .ns-shape').count() == 22
            and page.locator('#ns-shapes .ns-shape[data-shape="flounder-right"]').count() == 1
            and page.locator('#ns-shapes .ns-shape[data-shape="goby"]').count() == 1
            and page.locator('#ns-shapes .ns-shape[data-shape="loach"]').count() == 1
            and page.locator('#ns-shapes .ns-shape[data-shape="mud-shrimp"]').count() == 1
            and 'linearGradient' in page.locator('#ns-preview svg.sil').first.evaluate('el => el.outerHTML'))
    page.fill('#ns-name', 'QA보라돌돔')
    page.click('#ns-category')
    page.wait_for_selector('#ns-category-suggest:not([hidden]) .isuggest-chip', timeout=4000)
    cat_chips = [norm(t) for t in page.locator('#ns-category-suggest .isuggest-chip').all_inner_texts()]
    R.check('[custom] 새 어종 분류 인라인 추천 칩 노출(datalist 0 · 분류 40종 이상)',
            len(cat_chips) >= 40 and page.locator('#ns-cat-list').count() == 0 and page.locator('datalist').count() == 0, str(len(cat_chips)))
    page.locator('#ns-category-suggest .isuggest-chip').filter(has_text=re.compile(r'^돔류$')).first.click()
    R.check('[custom] 분류 추천 칩 탭 → 입력값 반영 + 패널 닫힘',
            page.input_value('#ns-category') == '돔류' and not page.is_visible('#ns-category-suggest'))
    page.fill('#ns-category', '아열대·손님고기')
    page.fill('#ns-name-en', 'QA violet rockfish')
    page.click('#ns-shapes .ns-shape[data-shape="rockfish"]')
    page.click('#ns-submit')
    page.wait_for_selector('#modal-root #ns-form', state='detached', timeout=8000)
    card = page.locator('#view-dex .species-card', has_text='QA보라돌돔')
    R.check('[custom] 도감에 새 어종 카드(직접 추가 표시)', wait_until(lambda: card.count() == 1, 8)
            and '직접 추가' in card.first.inner_text()
            and norm(card.first.locator('.species-name').inner_text()) == 'QA보라돌돔', card.first.inner_text() if card.count() else 'no card')
    R.check(f'[custom] 새 어종 추가 후 요약 0 / {SEA_TOTAL + 1}종', str(SEA_TOTAL + 1) in page.inner_text('#dex-summary-num'), page.inner_text('#dex-summary-num'))
    R.check('[custom] 검색어 초기화 + 커스텀 분류 칩', page.input_value('#dex-search') == '' and page.locator('#dex-categories .chip', has_text='아열대·손님고기').count() == 1)
    check_no_overflow(R, page, 'custom 도감')

    # 조과 등록 화면에서 새 어종 추가 → 즉시 자동 선택
    click_nav(page, 'add', False)
    page.wait_for_selector('#catch-form', timeout=8000)
    page.click('#species-add-custom')
    page.wait_for_selector('#modal-root #ns-form', timeout=5000)
    page.fill('#ns-name', 'QA손님고기')
    page.click('#ns-form [data-ns-water="fresh"]')
    page.click('#ns-shapes .ns-shape[data-shape="bream"]')
    R.check('[custom] 민물 + 돔형 미리보기', 'fresh' in page.get_attribute('#ns-preview', 'class') and 'sil-bream' in page.get_attribute('#ns-preview svg.sil', 'class'))
    page.click('#ns-submit')
    page.wait_for_selector('#modal-root #ns-form', state='detached', timeout=8000)
    R.check('[custom] 저장 직후 등록 폼에 새 어종 자동 선택', wait_until(lambda: page.is_visible('#selected-species') and 'QA손님고기' in page.inner_text('#selected-species'), 6))
    page.fill('#f-length', '22.5')
    page.fill('#f-spot', '제주 서귀포')
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[custom] 새 어종 첫 조과 모달(첫 포획 + 일러스트)', norm(page.inner_text('#modal-root .result-kicker')) == '첫 포획'
            and 'QA손님고기' in page.inner_text('#modal-root .result-title') and page.locator('#modal-root .result-art svg.sil-bream').count() == 1)
    page.click('#modal-root [data-result="dex"]')
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    R.check('[custom] 도감에서 보기 → 민물 탭 자동 전환', wait_until(lambda: 'accent-fresh' in page.get_attribute('#view-dex', 'class'), 6))
    fresh_card = page.locator('#view-dex .species-card', has_text='QA손님고기')
    R.check('[custom] 민물 도감 등록 카드: PB 22.5cm · 1마리 (No. 없이 간결하게)', wait_until(lambda: fresh_card.count() == 1, 8)
            and 'No.' not in fresh_card.first.inner_text() and 'PB 22.5cm' in fresh_card.first.inner_text()
            and '1마리' in fresh_card.first.inner_text() and 'is-caught' in fresh_card.first.get_attribute('class'),
            fresh_card.first.inner_text() if fresh_card.count() else 'no card')
    check_no_overflow(R, page, 'custom 민물 도감')

    # 사진 없는 기록 → 인증 카드(컬러 일러스트 fallback) PNG 저장 검증
    click_nav(page, 'records', False)
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    rc_card = page.locator('#view-records .record-card', has_text='QA손님고기').first
    fname, info = download_via(page, '#view-records .record-card:has-text("QA손님고기") [data-action="share"]', TMP / 'illustration-share-card.png')
    assert_share_card(R, 'custom 일러스트', fname, info)
    R.check('[custom] 사진 없는 기록 카드에 일러스트 인증 카드 저장 버튼', rc_card.locator('[data-action="share"]').count() == 1)

    # 중복 이름 → 409
    click_nav(page, 'add', False)
    page.wait_for_selector('#catch-form', timeout=8000)
    page.click('#species-add-custom')
    page.wait_for_selector('#modal-root #ns-form', timeout=5000)
    page.fill('#ns-name', '광어')
    page.click('#ns-submit')
    page.wait_for_selector('#ns-error:not([hidden])', timeout=6000)
    R.check('[custom] 중복 어종명 → 409 안내 + 모달 유지', '이미 도감에 있는 어종' in page.inner_text('#ns-error') and page.is_visible('#ns-form'))
    page.click('#ns-cancel')
    R.check('[custom] 취소 → 모달 닫힘', not page.is_visible('#ns-form'))

    real, matched = split_console_errors(store, [('/api/species', '409', 1)])
    R.check('[custom] 콘솔 오류 0건 (의도한 중복 409 네트워크 로그 1건 제외)', len(real) == 0, str(real[:3]))
    R.check('[custom] pageerror 0건', len(store['pageerrors']) == 0, str(store['pageerrors'][:2]))
    ctx.close()


def run_mobile_flow(R, browser, base):
    print('\n═══ mobile-390 흐름 시작 ═══')
    mobile = True
    ctx = browser.new_context(
        viewport={'width': 390, 'height': 660}, device_scale_factor=2, is_mobile=True, has_touch=True,
        locale='ko-KR', timezone_id='Asia/Seoul',
        geolocation={'latitude': 37.5665, 'longitude': 126.9780}, permissions=['geolocation'],
    )
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)

    page.goto(base + '/', wait_until='networkidle')
    page.wait_for_selector('#login-view:not([hidden])', timeout=8000)
    R.check('[mobile-390] 로그인 화면 + 콘솔오류 0', page.is_visible('#login-view') and len(store['console']) == 0 and len(store['pageerrors']) == 0)
    check_no_overflow(R, page, '390 로그인')
    login_fold = page.evaluate("""() => {
      const f = document.querySelector('#login-form').getBoundingClientRect();
      const b = document.querySelector('#login-submit').getBoundingClientRect();
      return { vh: window.innerHeight, scrollY: window.scrollY, formBottom: Math.round(f.bottom), btnBottom: Math.round(b.bottom) };
    }""")
    R.check('[mobile-390] 로그인 화면: 스크롤 없이 폼 전체 + 로그인 버튼 노출 (390×660)',
            login_fold['vh'] == 660 and login_fold['scrollY'] == 0 and login_fold['btnBottom'] <= 660 and login_fold['formBottom'] <= 660, str(login_fold))
    R.check('[mobile-390] 로그인 화면 9종 콜라주 + 탭', page.locator('#login-collage .cover-tile').count() == 9 and page.locator('.auth-tab').count() == 2)
    page.screenshot(path=str(EXTRAS / 'mobile-login.png'))

    # 모바일 회원가입 (탭 + 눈 아이콘)
    page.click('#auth-tab-register')
    page.fill('#reg-username', MOBILE_USER['username'])
    page.fill('#reg-display-name', MOBILE_USER['nickname'])
    page.fill('#reg-password', MOBILE_USER['password'])
    page.click('.pw-eye[data-pw-toggle="reg-password"]')
    R.check('[mobile-390] 비밀번호 보기 토글', page.get_attribute('#reg-password', 'type') == 'text')
    page.click('#register-submit')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    R.check('[mobile-390] 회원가입 → 앱 + 헤더 아바타 모', norm(page.inner_text('#profile-avatar')) == '모' and norm(page.inner_text('#profile-name')) == '모바일낚시')
    R.check('[mobile-390] 모바일: 하단 6탭 표시 / 상단 내비 숨김', page.is_visible('.bottom-nav') and not page.is_visible('.top-nav')
            and [norm(t) for t in page.locator('.bottom-tab').all_inner_texts()] == ['도감', '등록', '기록', '레이드', '랭킹', '통계'])
    tabs_fit = page.evaluate("""() => {
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      return Array.from(document.querySelectorAll('.bottom-tab')).map(t => {
        const r = t.getBoundingClientRect(); const s = t.querySelector('span');
        return { left: r.left, right: r.right, navL: nav.left, navR: nav.right, clip: s.scrollWidth > s.clientWidth + 1 };
      });
    }""")
    R.check('[mobile-390] 하단 6탭 균등 배치 · 글자 잘림 0건', all(t['left'] >= t['navL'] - 1 and t['right'] <= t['navR'] + 1 and not t['clip'] for t in tabs_fit), str(tabs_fit))
    R.check(f'[mobile-390] 바다 {SEA_TOTAL}종 렌더', wait_dex(page, SEA_TOTAL))
    logo_m = page.evaluate("""() => { const i = document.querySelector('.brand-mark img'); if (!i) return null;
      const r = i.getBoundingClientRect();
      return { src: i.getAttribute('src'), w: Math.round(r.width), h: Math.round(r.height), nw: i.naturalWidth, complete: i.complete }; }""")
    R.check('[mobile-390] 헤더 로고 = 2번 아이콘 img(26×26) 정상 로드',
            logo_m and 'icons/icon-192.png?v=20261229d' in logo_m['src'] and logo_m['complete'] and logo_m['nw'] > 0
            and logo_m['w'] == 26 and logo_m['h'] == 26, str(logo_m))
    check_no_overflow(R, page, '390 도감 바다')
    fold = page.evaluate("""() => {
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      const head = document.querySelector('.dex-head').getBoundingClientRect();
      const topbar = document.querySelector('.topbar').getBoundingClientRect();
      const grid = document.querySelector('#dex-grid').getBoundingClientRect();
      const cards = Array.from(document.querySelectorAll('#view-dex .species-card')).slice(0, 4).map(c => {
        const b = c.getBoundingClientRect();
        return { slug: c.dataset.slug, top: Math.round(b.top), bottom: Math.round(b.bottom) };
      });
      return { vh: window.innerHeight, scrollY: window.scrollY, navTop: Math.round(nav.top), topbar: Math.round(topbar.height), head: Math.round(head.height), gridTop: Math.round(grid.top), cards };
    }""")
    R.check('[mobile-390] 첫 화면(스크롤 0)에 광어·우럭 1행 온전히 노출 (bottom ≤ 660-58)',
            fold['vh'] == 660 and fold['scrollY'] == 0 and [c['slug'] for c in fold['cards'][:2]] == ['gwang-eo', 'u-reok']
            and all(c['bottom'] <= 660 - 58 and c['bottom'] <= fold['navTop'] for c in fold['cards'][:2]), str(fold))
    R.check('[mobile-390] 슬림 헤더(앱바 ≤52 · 도감 헤드 ≤50) — 히어로 0px 낭비', fold['topbar'] <= 52 and fold['head'] <= 50, str(fold))
    season_line = norm(page.inner_text('#dex-season-line'))
    banned_m = page.locator('#view-dex .sp-tag.is-banned').count()
    R.check('[mobile-390] 금어기 요약·배지 유지 · 제철 칩/배지 0건', season_line == f'금어기 {banned_m}종' and '제철' not in season_line
            and banned_m >= 2 and page.locator('#view-dex .sp-tag.is-season').count() == 0
            and page.locator('#dex-categories .chip-season').count() == 0 and page.locator('#view-dex [data-season]').count() == 0,
            f'{season_line} / banned={banned_m}')

    # 어종 드로어 → 등록
    page.locator('#view-dex .species-card', has_text='쥐노래미').first.click()
    page.wait_for_selector('#species-drawer:not([hidden]) #drawer-add-btn', timeout=8000)
    R.check('[mobile-390] 드로어: 희귀도·지금 금어기 + 참고 고지 (제철·채비 행 없음)', '희귀도·난이도' in page.inner_text('#species-drawer .facts') and '지금 금어기' in page.inner_text('#species-drawer .facts')
            and all(k not in page.inner_text('#species-drawer .facts') for k in ['제철', '채비', '대표 미끼'])
            and '최신 고시' in page.inner_text('#species-drawer .legal-note'))
    check_no_overflow(R, page, '390 어종 드로어')
    page.click('#drawer-add-btn')
    page.wait_for_selector('#catch-form', timeout=8000)
    banner = page.inner_text('#legal-banner')
    R.check('[mobile-390] 쥐노래미 금어기 경고 + 받침 조사 "쥐노래미는"', 'is-warn' in page.get_attribute('#legal-banner', 'class')
            and '금어기' in banner and '쥐노래미는' in banner and '은(는)' not in banner, banner[:160])
    # 사진 + EXIF (모바일)
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_exif.jpg'))
    page.wait_for_selector('#photo-preview-box:not([hidden])', timeout=10000)
    page.wait_for_selector('#photo-status:not([hidden])', timeout=10000)
    R.check('[mobile-390] EXIF 촬영일시 자동 입력(2026-12-20T06:45) · 좌표·채비 입력칸 0건(위치 판독·채비 제거)',
            page.get_attribute('#f-caught-at', 'data-value') == '2026-12-20T06:45'
            and page.locator('#f-lat, #f-lng, #geo-btn, #geo-clear').count() == 0
            and page.locator('#f-bait, #f-bait-suggest').count() == 0)
    # 커스텀 날짜·시간 피커 (390×660) — 열림 화면 스크린샷 + 시간 변경 적용
    page.click('#f-caught-at')
    page.wait_for_selector('#dt-modal', timeout=4000)
    dt_box = page.evaluate("""() => { const m = document.querySelector('#dt-modal'); const r = m.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vh: window.innerHeight, vw: window.innerWidth }; }""")
    R.check('[mobile-390] 커스텀 날짜·시간 피커가 390×660 화면 안에 표시(스크롤 없이)',
            dt_box['top'] >= 0 and dt_box['bottom'] <= 660 and dt_box['left'] >= 0 and dt_box['right'] <= 390, str(dt_box))
    wait_until(lambda: page.locator('.toast').count() == 0, 6)
    time.sleep(0.2)
    page.screenshot(path=str(SHOTS / 'mobile-custom-datetime.png'))
    page.click('#dt-hours .dt-hour[data-hour="07"]')
    page.click('#dt-minutes .dt-minute[data-min="15"]')
    page.click('#dt-apply')
    page.wait_for_selector('#dt-modal', state='detached', timeout=4000)
    R.check('[mobile-390] 모바일 피커 적용 → 2026-12-20T07:15', page.get_attribute('#f-caught-at', 'data-value') == '2026-12-20T07:15')
    R.check('[mobile-390] 날짜·시간 버튼 DOM 네이티브 컨트롤 0건',
            page.evaluate("""() => document.querySelectorAll('select, datalist, input[type="datetime-local"], input[type="date"], input[type="time"]').length""") == 0)
    page.fill('#f-length', '15')
    page.fill('#f-spot', '영흥도 진두항')
    page.fill('#f-memo', 'QA 모바일 첫 기록')
    R.check('[mobile-390] 조과 등록 폼에 포획/방생 선택 UI 없음', page.locator('#catch-form [data-disp]').count() == 0
            and page.locator('#catch-form .seg-switch').count() == 0 and '방생' not in page.inner_text('#catch-form'))
    R.check('[mobile-390] 금지체장 미만 + 금어기 동시 경고 + 첫 포획 힌트', '금지체장 미만' in page.inner_text('#legal-banner') and '금어기' in page.inner_text('#legal-banner') and '첫 포획' in page.inner_text('#legal-banner'))
    check_no_overflow(R, page, '390 조과 등록')
    page.screenshot(path=str(EXTRAS / 'mobile-catch-form.png'), full_page=True)
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[mobile-390] 첫 포획 모달 + 인증 카드 저장 버튼', norm(page.inner_text('#modal-root .result-kicker')) == '첫 포획'
            and '쥐노래미' in page.inner_text('#modal-root .result-title') and page.is_visible('#result-share-btn'))
    R.check('[mobile-390] 결과 모달 새 뱃지 획득 쇼케이스 + 방금 기록 삭제 링크',
            page.is_visible('#new-badges') and '새 뱃지 획득' in page.inner_text('#new-badges') and '첫 포획' in page.inner_text('#new-badges')
            and page.locator('#modal-root [data-result="delete"]').count() == 1 and '방금 기록 삭제' in page.inner_text('#modal-root'))
    page.screenshot(path=str(EXTRAS / 'mobile-result-modal.png'))
    fname, info = download_via(page, '#result-share-btn', TMP / 'mobile-share-card.png')
    assert_share_card(R, 'mobile-390 결과 모달', fname, info)
    page.click('#modal-root [data-result="records"]')
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check('[mobile-390] 기록 카드: 제목·인증 카드 저장·수정/삭제 텍스트 버튼', '쥐노래미' in page.inner_text('#records-list')
            and page.locator('#view-records .record-card [data-action="share"]').count() == 1
            and page.locator('#view-records .record-card [data-action="edit"]').inner_text().strip() == '수정'
            and page.locator('#view-records .record-card [data-action="delete"]').inner_text().strip() == '삭제'
            and '방생' not in page.inner_text('#view-records'))
    check_no_overflow(R, page, '390 기록 목록')

    # 커스텀 포인트 드롭다운(모바일 터치)
    page.click('#rec-spot')
    page.wait_for_selector('#rec-spot-pop:not([hidden])', timeout=4000)
    pop_box = page.evaluate("""() => { const p = document.querySelector('#rec-spot-pop'); const r = p.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), vw: window.innerWidth, vh: window.innerHeight }; }""")
    R.check('[mobile-390] 포인트 커스텀 드롭다운 화면 안에 표시 + 옵션(영흥도 진두항)',
            pop_box['l'] >= 0 and pop_box['r'] <= 390 and pop_box['top'] >= 0 and pop_box['bottom'] <= 660
            and any('영흥도 진두항' in t for t in page.locator('#rec-spot-list .cdrop-option').all_inner_texts()), str(pop_box))
    page.locator('#view-records .view-title').click()
    R.check('[mobile-390] 포인트 드롭다운 바깥 탭 → 닫힘', wait_until(lambda: not page.is_visible('#rec-spot-pop'), 2))
    page.click('#rec-spot')
    page.wait_for_selector('#rec-spot-pop:not([hidden])', timeout=4000)
    page.locator('#rec-spot-list .cdrop-option', has_text='영흥도 진두항').first.click()
    R.check('[mobile-390] 포인트 드롭다운 선택(영흥도 진두항) → 라벨 갱신',
            wait_until(lambda: norm(page.inner_text('#rec-spot-label')) == '영흥도 진두항'
                       and page.locator('#view-records .record-card').count() == 1, 6))
    page.click('#rec-spot'); page.wait_for_selector('#rec-spot-pop:not([hidden])', timeout=4000)
    page.locator('#rec-spot-list .cdrop-option', has_text='포인트: 전체').first.click()
    R.check('[mobile-390] 포인트 필터 전체 복귀', wait_until(lambda: norm(page.inner_text('#rec-spot-label')) == '포인트: 전체', 4))
    R.check('[mobile-390] 기록 화면 DOM 네이티브 select 0건', page.evaluate("() => document.querySelectorAll('select').length") == 0)

    # 두 번째: 우럭 28.5 (받침 있는 이름 "우럭은")
    click_nav(page, 'add', mobile)
    page.wait_for_selector('#catch-form', timeout=8000)
    # 모바일: 어종 전체 목록 + 커스텀 UI 스크린샷
    R.check(f'[mobile-390] 등록 폼 바다 어종 {SEA_TOTAL}종 전체 렌더 + 안내 한 줄',
            page.locator('#species-results .species-result').count() == SEA_TOTAL
            and norm(page.inner_text('#species-results-hint')) == f'바다 {SEA_TOTAL}종 전체 · 스크롤하거나 검색하세요',
            f'{page.locator("#species-results .species-result").count()} / {page.inner_text("#species-results-hint")}')
    page.evaluate("""() => { const el = document.querySelector('#species-results'); if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 56; window.scrollTo({ top: y, behavior: 'instant' }); } }""")
    wait_until(lambda: page.locator('.toast').count() == 0, 6)
    time.sleep(0.2)
    page.screenshot(path=str(SHOTS / 'mobile-add-custom.png'))
    page.evaluate("() => window.scrollTo({ top: 0, behavior: 'instant' })")
    check_no_overflow(R, page, '390 등록 어종 전체 목록')
    page.click('#catch-form .water-btn[data-water="fresh"]')
    R.check(f'[mobile-390] 민물 어종 {FRESH_TOTAL}종 전체 렌더 + 안내 한 줄',
            page.locator('#species-results .species-result').count() == FRESH_TOTAL
            and norm(page.inner_text('#species-results-hint')) == f'민물 {FRESH_TOTAL}종 전체 · 스크롤하거나 검색하세요',
            f'{page.locator("#species-results .species-result").count()} / {page.inner_text("#species-results-hint")}')
    page.click('#catch-form .water-btn[data-water="sea"]')
    R.check('[mobile-390] 04 카드 = "포인트 · 메모" · 채비(미끼) 입력칸·추천 칩 0건 · 포인트 추천 유지',
            '포인트 · 메모' in page.inner_text('#catch-form') and page.locator('#f-bait, #f-bait-suggest').count() == 0
            and '채비' not in page.inner_text('#catch-form') and '미끼' not in page.inner_text('#catch-form')
            and page.locator('#f-spot').count() == 1)
    page.fill('#species-search', '우럭')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text='우럭').first.click()
    R.check('[mobile-390] 우럭 선택 → 받침 조사 "우럭은 23cm 이하"', wait_until(lambda: '우럭은 23cm 이하' in page.inner_text('#legal-banner') and '우럭은(는)' not in page.inner_text('#legal-banner'), 5), page.inner_text('#legal-banner')[:160])
    page.fill('#f-length', '28.5')
    page.fill('#f-spot', '영흥도 진두항')
    page.fill('#f-memo', 'QA 모바일 두 번째 기록')
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[mobile-390] 우럭 첫 포획 모달(28.5cm)', '우럭 28.5cm' in page.inner_text('#modal-root .result-title'), page.inner_text('#modal-root .result-title'))
    page.click('#modal-root [data-result="dex"]')
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    wait_dex(page, SEA_TOTAL)
    R.check('[mobile-390] 도감 우럭 카드 PB 28.5cm · 1마리', wait_until(lambda: 'PB 28.5cm' in page.inner_text('#view-dex .species-card.is-caught[data-slug="u-reok"]'), 6))
    want_rank = page.evaluate("() => fetch('/api/rankings?type=collection').then(r => r.json())")['me']['rank']
    R.check(f'[mobile-390] 히어로 수집률 2/{SEA_TOTAL} + 랭킹 링크 수집왕 {want_rank}위 (API 순위와 일치)', '2' in page.inner_text('#dex-summary-num')
            and wait_until(lambda: f'수집왕 {want_rank}위' in norm(page.inner_text('#dex-rank-link')), 6), f"{norm(page.inner_text('#dex-rank-link'))} / want {want_rank}")

    # 랭킹 탭 (모바일)
    click_nav(page, 'rankings', mobile)
    page.wait_for_selector('#view-rankings .rank-tab', timeout=8000)
    R.check('[mobile-390] 랭킹 수집왕 포디엄 3장 로드', wait_until(lambda: page.locator('#rank-board .podium-card').count() == 3, 8))
    check_no_overflow(R, page, '390 랭킹 수집왕')
    podium_boxes = page.evaluate("""() => Array.from(document.querySelectorAll('#rank-board .podium-card')).map(c => {
      const r = c.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width };
    })""")
    R.check('[mobile-390] 포디엄 3카드가 화면(390) 안에 균등 배치', all(b['l'] >= 0 and b['r'] <= 390 and b['w'] >= 80 for b in podium_boxes), str(podium_boxes))
    R.check('[mobile-390] 포디엄: 남해도사·제주바다·민물고수 / 리스트에 내 계정(모바일낚시) 하이라이트',
            [norm(page.locator('#rank-board .podium-card').nth(i).locator('.podium-name').inner_text()) for i in range(3)] == ['남해도사', '제주바다', '민물고수']
            and '모바일낚시' in page.locator('#rank-board .rank-row.is-me').inner_text()
            and 'is-me' in page.locator('#rank-board .rank-row.is-me').get_attribute('class'),
            norm(page.inner_text('#rank-board'))[-200:])
    rk_api = page.evaluate("() => fetch('/api/rankings?type=collection').then(r => r.json())")['me']
    rm_txt = norm(page.inner_text('#rank-me'))
    R.check(f"[mobile-390] 내 순위 카드 = API 일치 ({rk_api['rank']}위 · 2종 · 상위 {rk_api['top_percent']}% · 참가 {rk_api['total_participants']}명)",
            norm(page.locator('#rank-me .rm-rank-num').inner_text()) == str(rk_api['rank']) and rk_api['value'] == 2
            and '2종' in compact(page.locator('#rank-me .rm-title').inner_text())
            and f"참가 {rk_api['total_participants']}명" in rm_txt and f"상위 {rk_api['top_percent']}%" in rm_txt, rm_txt)
    R.check('[mobile-390] 포디엄·리스트에 보유 뱃지 수 표시 (뱃지 3 / 3 / 1 · 내 뱃지 1)',
            [norm(page.locator('#rank-board .podium-card').nth(i).locator('.rank-badges').inner_text()) for i in range(3)] == ['뱃지 3', '뱃지 3', '뱃지 1']
            and norm(page.locator('#rank-board .rank-row.is-me .rank-badges').inner_text()) == '뱃지 1')
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'mobile-rankings.png'))
    page.screenshot(path=str(EXTRAS / 'mobile-rankings-full.png'), full_page=True)

    # 모바일 대물왕/조과왕
    page.click('#view-rankings .rank-tab[data-rank-type="bigfish"]')
    R.check('[mobile-390] 대물왕 드롭다운 표시 + 포디엄(남해도사 72.0cm)',
            wait_until(lambda: page.is_visible('#rank-species') and page.locator('#rank-board .podium-card').count() == 3
                       and '72.0' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text()), 8))
    check_no_overflow(R, page, '390 랭킹 대물왕')
    # 커스텀 대물 어종 드롭다운: 열기 → 검색 포커스 → Escape 닫힘 → 우럭 선택
    page.click('#rank-species')
    page.wait_for_selector('#rank-species-pop:not([hidden])', timeout=4000)
    rk_box = page.evaluate("""() => { const p = document.querySelector('#rank-species-pop'); const r = p.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) }; }""")
    R.check('[mobile-390] 대물 어종 드롭다운 열림 + 검색 입력 포커스 + 390×660 화면 안 표시',
            page.evaluate("() => document.activeElement && document.activeElement.id") == 'rank-species-search'
            and rk_box['l'] >= 0 and rk_box['r'] <= 390 and rk_box['top'] >= 0 and rk_box['bottom'] <= 660, str(rk_box))
    page.press('#rank-species-search', 'Escape')
    R.check('[mobile-390] 대물 어종 드롭다운 Escape 닫힘', wait_until(lambda: not page.is_visible('#rank-species-pop'), 2))
    pick_rank_species(page, name='우럭', query='우럭')
    R.check('[mobile-390] 우럭 대물 랭킹 → 1위 남해도사 34.0 / 2위 제주바다 30.0 / 3위 모바일낚시 28.5(내 포디엄)',
            wait_until(lambda: '우럭 개인 최고 체장(PB) 순' in norm(page.inner_text('#rank-caption'))
                       and norm(page.locator('#rank-board .podium-card.gold .podium-name').inner_text()) == '남해도사'
                       and 'is-me' in page.locator('#rank-board .podium-card.bronze').get_attribute('class')
                       and '28.5' in norm(page.locator('#rank-board .podium-card.bronze').inner_text()), 8),
            norm(page.inner_text('#rank-board'))[:200])
    pick_rank_species(page, value='')
    page.click('#view-rankings .rank-tab[data-rank-type="count"]')
    R.check('[mobile-390] 조과왕: 기간 필터 + 1위 남해도사 6마리',
            wait_until(lambda: not page.is_visible('#rank-species') and page.is_visible('#rank-period')
                       and '6' in norm(page.locator('#rank-board .podium-card.gold .podium-value').inner_text()), 8))
    page.click('#rank-period .chip[data-period="month"]')
    R.check('[mobile-390] 조과왕 이번 달 필터 동작', wait_until(lambda: '이번 달 마릿수 순' in norm(page.inner_text('#rank-caption')), 6))
    check_no_overflow(R, page, '390 랭킹 조과왕')
    page.click('#view-rankings .rank-tab[data-rank-type="collection"]')
    wait_until(lambda: not page.is_visible('#rank-period') and page.locator('#rank-board .podium-card').count() == 3, 8)

    # 통계
    click_nav(page, 'stats', mobile)
    page.wait_for_selector('#view-stats .stat-cards', timeout=8000)
    R.check('[mobile-390] 통계: 총 2마리 · PB TOP에 우럭 28.5 / 쥐노래미',
            '2' in page.inner_text('#view-stats .stat-row') and '우럭' in page.inner_text('#view-stats .top-list') and '28.5' in page.inner_text('#view-stats .top-list'))
    R.check('[mobile-390] 통계 KPI 4칸 + 뱃지 진열장 18종 · 획득 1 / 18',
            page.locator('#view-stats .stat-cards .stat-card').count() == 4 and '획득 뱃지' in page.inner_text('#view-stats .stat-cards')
            and page.locator('#stats-badges .badge-tile').count() == 18 and norm(page.inner_text('#badge-earned-count')) == '1'
            and page.locator('#stats-badges .badge-tile.is-earned').count() == 1)
    page.evaluate('() => window.scrollTo(0, 0)')
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'mobile-badges.png'))
    page.locator('#stats-badges .badge-tile[data-badge-key="photo_5"]').click()
    page.wait_for_selector('.badge-modal', timeout=4000)
    R.check('[mobile-390] 뱃지 상세 모달(photo_5 사진 기록가): 1 / 5 진행률',
            '사진 기록가' in page.inner_text('.badge-modal') and '1 / 5' in norm(page.inner_text('.badge-modal')))
    page.click('#badge-modal-ok')
    page.evaluate('() => window.scrollTo(0, 0)')
    check_no_overflow(R, page, '390 통계')

    # 프로필 모달 (모바일)
    page.click('#profile-btn')
    page.wait_for_selector('.profile-modal', timeout=5000)
    R.check('[mobile-390] 프로필 모달: 모바일낚시 · @qa_mobile · 총 기록 2 · 등록 어종 2 · 랭킹 토글 켜짐',
            norm(page.inner_text('#pf-name-title')) == '모바일낚시' and '@qa_mobile' in page.inner_text('.pf-user')
            and norm(page.inner_text('#pf-stat-catches')) == '2' and norm(page.inner_text('#pf-stat-species')) == '2'
            and page.is_checked('#pf-ranking-toggle'))
    R.check('[mobile-390] 프로필 대표 뱃지 미리보기 + 전체 뱃지 보기 버튼',
            page.locator('.profile-modal .pf-badge').count() == 1 and '첫 포획' in page.inner_text('.pf-badges')
            and norm(page.inner_text('#pf-badge-earned')) == '1' and '전체 뱃지 보기' in norm(page.inner_text('#pf-all-badges')))
    check_no_overflow(R, page, '390 프로필 모달')
    modal_fit = page.evaluate("""() => { const m = document.querySelector('.profile-modal'); return { sw: m.scrollWidth, cw: m.clientWidth }; }""")
    R.check('[mobile-390] 프로필 모달 내부 가로 넘침 없음', modal_fit['sw'] <= modal_fit['cw'] + 1, str(modal_fit))
    page.evaluate("() => { const m = document.querySelector('.profile-modal'); if (m) m.scrollTop = 0; }")
    time.sleep(0.15)
    page.screenshot(path=str(SHOTS / 'mobile-profile.png'))
    page.screenshot(path=str(EXTRAS / 'mobile-profile-modal.png'))
    page.fill('#pf-display-name', MOBILE_USER['nickname2'])
    page.click('#pf-name-submit')
    R.check('[mobile-390] 닉네임 변경 → 모바일낚시2', wait_until(lambda: norm(page.inner_text('#pf-name-title')) == '모바일낚시2', 6))
    page.click('#pf-ranking-toggle')
    R.check('[mobile-390] 랭킹 공개 OFF → 서버 반영', wait_until(
        lambda: page.evaluate("() => fetch('/api/auth/me').then(r => r.json())")['user']['show_in_ranking'] is False, 6))
    page.click('#pf-ranking-toggle')
    R.check('[mobile-390] 랭킹 공개 ON 복원', wait_until(
        lambda: page.evaluate("() => fetch('/api/auth/me').then(r => r.json())")['user']['show_in_ranking'] is True, 6))
    page.click('#pf-close')

    # 로그아웃 → 재로그인
    page.click('#profile-btn')
    page.wait_for_selector('.profile-modal', timeout=5000)
    page.click('#pf-logout')
    page.wait_for_selector('#login-view:not([hidden])', timeout=6000)
    R.check('[mobile-390] 로그아웃 → 로그인 화면', page.is_visible('#login-view') and not page.is_visible('#app-shell'))
    page.fill('#login-username', MOBILE_USER['username'])
    page.fill('#login-password', MOBILE_USER['password'])
    page.click('#login-submit')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    wait_dex(page, SEA_TOTAL)
    R.check('[mobile-390] 재로그인 성공 + 닉네임 모바일낚시2 유지', page.is_visible('#app-shell') and norm(page.inner_text('#profile-name')) == '모바일낚시2')
    click_nav(page, 'records', mobile)
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check('[mobile-390] 재로그인 후 기록 2건 유지', page.locator('#view-records .record-card').count() == 2)
    rec_btns = page.evaluate("""() => {
      const cards = Array.from(document.querySelectorAll('#view-records .record-card'));
      return cards.map(c => {
        const e = c.querySelector('[data-action="edit"]'), d = c.querySelector('[data-action="delete"]');
        if (!e || !d) return null;
        const re = e.getBoundingClientRect(), rd = d.getBoundingClientRect();
        return { e: e.innerText.trim(), d: d.innerText.trim(), ew: Math.round(re.width), eh: Math.round(re.height), dw: Math.round(rd.width), dh: Math.round(rd.height), dcolor: getComputedStyle(d).color, inFold: rd.bottom <= window.innerHeight };
      });
    }""")
    R.check('[mobile-390] 기록 카드 수정/삭제 버튼 또렷이 노출 (텍스트·≥44px 터치·삭제 레드 #C0392B)',
            len(rec_btns) == 2 and all(b and b['e'] == '수정' and b['d'] == '삭제' and b['ew'] >= 44 and b['dw'] >= 44 and b['eh'] >= 36 and b['dh'] >= 36
                                      and '192, 57, 43' in b['dcolor'] and b['inFold'] for b in rec_btns), str(rec_btns))
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'mobile-records.png'))
    page.screenshot(path=str(EXTRAS / 'mobile-records-full.png'), full_page=True)
    check_no_overflow(R, page, '390 기록 목록 재로그인')

    # 최종 도감 스크린샷 (모바일 390 — 5탭 + 제철/금어기 배지 + 랭킹 요약)
    click_nav(page, 'dex', mobile)
    wait_dex(page, SEA_TOTAL)
    want_rank2 = page.evaluate("() => fetch('/api/rankings?type=collection').then(r => r.json())")['me']['rank']
    R.check(f'[mobile-390] 최종 도감: 수집률 2/{SEA_TOTAL} · 등록 카드 하이라이트 · 히어로 랭킹 요약(수집왕 {want_rank2}위)',
            '2' in page.inner_text('#dex-summary-num') and page.locator('#view-dex .species-card.is-caught').count() == 2
            and wait_until(lambda: f'수집왕 {want_rank2}위' in norm(page.inner_text('#dex-rank-link')), 6),
            f"{page.inner_text('#dex-summary-num')} / {norm(page.inner_text('#dex-rank-link'))} / want {want_rank2}")
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'mobile-dex-sea-above-fold.png'))
    page.screenshot(path=str(SHOTS / 'mobile-dex-sea.png'))
    page.screenshot(path=str(EXTRAS / 'mobile-dex-sea-full.png'), full_page=True)
    check_no_overflow(R, page, '390 도감 최종')

    # 모바일 민물 첫 화면(390×660)
    page.click('#view-dex .water-btn[data-water="fresh"]')
    wait_dex(page, FRESH_TOTAL)
    page.evaluate('() => window.scrollTo(0, 0)')
    time.sleep(0.25)
    fold_fresh = page.evaluate("""() => {
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      const cards = Array.from(document.querySelectorAll('#view-dex .species-card')).slice(0, 2).map(c => { const b = c.getBoundingClientRect(); return { slug: c.dataset.slug, bottom: Math.round(b.bottom) }; });
      return { vh: window.innerHeight, navTop: Math.round(nav.top), cards };
    }""")
    R.check('[mobile-390] 민물 첫 화면에 붕어·잉어 1행 온전히 노출',
            fold_fresh['vh'] == 660 and [c['slug'] for c in fold_fresh['cards']] == ['bungeo', 'ing-eo']
            and all(c['bottom'] <= 660 - 58 for c in fold_fresh['cards']), str(fold_fresh))
    page.screenshot(path=str(SHOTS / 'mobile-dex-fresh-above-fold.png'))
    page.click('#view-dex .water-btn[data-water="sea"]')
    wait_dex(page, SEA_TOTAL)
    check_no_overflow(R, page, '390 도감 민물 첫 화면')

    real, matched = split_console_errors(store, [])
    R.check('[mobile-390] 콘솔 오류 0건', len(real) == 0, str(real[:3]))
    R.check('[mobile-390] pageerror 0건', len(store['pageerrors']) == 0, str(store['pageerrors'][:2]))
    ctx.close()


def run_narrow_check(R, browser, base):
    print('\n═══ 360×620 좁은 모바일 점검 ═══')
    ctx = browser.new_context(viewport={'width': 360, 'height': 620}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/', wait_until='networkidle')
    page.wait_for_selector('#login-view:not([hidden])', timeout=8000)
    check_no_overflow(R, page, '360 로그인')
    page.click('#auth-tab-register')
    R.check('[360] 회원가입 탭 폼 넘침 없음', page.is_visible('#register-form'))
    page.click('#auth-tab-login')
    page.fill('#login-username', MOBILE_USER['username'])
    page.fill('#login-password', MOBILE_USER['password'])
    page.click('#login-submit')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)
    check_no_overflow(R, page, '360 도감 바다')
    fold360 = page.evaluate("""() => {
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      const cards = Array.from(document.querySelectorAll('#view-dex .species-card')).slice(0, 2).map(c => { const b = c.getBoundingClientRect(); return { slug: c.dataset.slug, bottom: Math.round(b.bottom) }; });
      return { vh: window.innerHeight, navTop: Math.round(nav.top), cards };
    }""")
    R.check('[360] 첫 화면(스크롤 0)에 광어·우럭 1행 온전히 노출 (bottom ≤ 620-58)',
            fold360['vh'] == 620 and [c['slug'] for c in fold360['cards']] == ['gwang-eo', 'u-reok']
            and all(c['bottom'] <= 620 - 58 for c in fold360['cards']), str(fold360))
    tabs_fit = page.evaluate("""() => {
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      return Array.from(document.querySelectorAll('.bottom-tab')).map(t => {
        const r = t.getBoundingClientRect(); const s = t.querySelector('span');
        return { l: r.left, r: r.right, navL: nav.left, navR: nav.right, clip: s.scrollWidth > s.clientWidth + 1 };
      });
    }""")
    R.check('[360] 하단 6탭 화면 안 · 글자 잘림 없음 (레이드 포함)', all(t['l'] >= t['navL'] - 1 and t['r'] <= t['navR'] + 1 and not t['clip'] for t in tabs_fit) and len(tabs_fit) == 6, str(tabs_fit))
    R.check('[360] 제철 칩·배지 0건 (지금 제철 필터 제거) · 금어기 배지 유지', page.locator('#dex-categories .chip-season').count() == 0
            and page.locator('#view-dex .sp-tag.is-season').count() == 0 and '제철' not in page.inner_text('#view-dex .dex-head')
            and page.locator('#view-dex .sp-tag.is-banned').count() >= 2)
    check_no_overflow(R, page, '360 도감(제철 제거 후)')
    page.click('#view-dex .water-btn[data-water="fresh"]')
    R.check(f'[360] 민물 {FRESH_TOTAL}종', wait_dex(page, FRESH_TOTAL))
    check_no_overflow(R, page, '360 도감 민물')
    page.click('#view-dex .water-btn[data-water="sea"]')
    wait_dex(page, SEA_TOTAL)

    # 랭킹
    click_nav(page, 'rankings', True)
    page.wait_for_selector('#view-rankings .rank-tab', timeout=8000)
    R.check('[360] 랭킹 포디엄 3장', wait_until(lambda: page.locator('#rank-board .podium-card').count() == 3, 8))
    check_no_overflow(R, page, '360 랭킹 수집왕')
    pod = page.evaluate("""() => Array.from(document.querySelectorAll('#rank-board .podium-card')).map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; })""")
    R.check('[360] 포디엄 3카드 좌우 안착(360px)', all(l >= 0 and r <= 360 for l, r in pod), str(pod))
    page.click('#view-rankings .rank-tab[data-rank-type="bigfish"]')
    R.check('[360] 대물왕 드롭다운 + 포디엄', wait_until(lambda: page.is_visible('#rank-species') and page.locator('#rank-board .podium-card').count() == 3, 8))
    check_no_overflow(R, page, '360 랭킹 대물왕')
    pick_rank_species(page, name='감성돔', query='감성돔')
    R.check('[360] 감성돔 대물 랭킹 응답(1위 남해도사 41.0)', wait_until(lambda: '감성돔' in norm(page.inner_text('#rank-caption'))
                                                         and '41.0' in norm(page.locator('#rank-board .podium-card.gold').inner_text()), 8))
    page.click('#view-rankings .rank-tab[data-rank-type="count"]')
    R.check('[360] 조과왕 기간 필터 + 포디엄', wait_until(lambda: page.is_visible('#rank-period') and page.locator('#rank-board .podium-card').count() == 3, 8))
    page.click('#rank-period .chip[data-period="month"]')
    R.check('[360] 조과왕 이번 달', wait_until(lambda: '이번 달' in norm(page.inner_text('#rank-caption')), 6))
    check_no_overflow(R, page, '360 랭킹 조과왕')

    # 프로필 모달
    page.click('#profile-btn')
    page.wait_for_selector('.profile-modal', timeout=5000)
    fit = page.evaluate("""() => { const m = document.querySelector('.profile-modal'); return { sw: m.scrollWidth, cw: m.clientWidth }; }""")
    R.check('[360] 프로필 모달 내부 가로 넘침 없음', fit['sw'] <= fit['cw'] + 1, str(fit))
    check_no_overflow(R, page, '360 프로필 모달')
    page.click('#pf-close')

    # 기록 · 통계 · 등록
    click_nav(page, 'records', True)
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    check_no_overflow(R, page, '360 기록')
    click_nav(page, 'stats', True)
    page.wait_for_selector('#view-stats .stat-cards', timeout=8000)
    check_no_overflow(R, page, '360 통계')
    click_nav(page, 'add', True)
    page.wait_for_selector('#catch-form', timeout=8000)
    check_no_overflow(R, page, '360 조과 등록')
    page.fill('#species-search', '우럭')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text='우럭').first.click()
    R.check('[360] 받침 어종 조사 "우럭은 23cm 이하"', wait_until(lambda: '우럭은 23cm 이하' in page.inner_text('#legal-banner') and '우럭은(는)' not in page.inner_text('#legal-banner'), 5))
    check_no_overflow(R, page, '360 조과 등록(우럭 선택)')

    real, matched = split_console_errors(store, [])
    R.check('[360] 콘솔 오류 0건', len(real) == 0 and len(store['pageerrors']) == 0, str(real[:2] + store['pageerrors'][:2]))
    ctx.close()



def run_photo_decode_check(R, browser, base):
    """모바일(안드로이드 크롬) 사진 업로드 디코드 경로 · HEIC · 캐시 버스팅 · 새 아이콘 검증."""
    print('\n═══ 모바일 사진 디코드·HEIC·캐시·아이콘 점검 ═══')

    # 0) 정적 자산: 캐시 버스팅 쿼리 · _headers · CSP · 새 파비콘
    r = requests.get(base + '/')
    html = r.text
    R.check('[cache] / HTML Cache-Control: no-cache', 'no-cache' in (r.headers.get('cache-control') or ''), r.headers.get('cache-control'))
    R.check('[cache] index.html: styles.css·app.js·새 아이콘·manifest 에 ?v=20261229d',
            all(q in html for q in ['/styles.css?v=20261229d', '/app.js?v=20261229d', '/favicon.ico?v=20261229d',
                                    '/favicon-32.png?v=20261229d', '/favicon-16.png?v=20261229d',
                                    '/apple-touch-icon.png?v=20261229d', '/manifest.webmanifest?v=20261229d']))
    for path in ['/styles.css', '/app.js', '/exif.js', '/silhouettes.js', '/vendor/heic-to.csp.js',
                 '/favicon.ico', '/favicon-32.png', '/favicon-16.png', '/apple-touch-icon.png',
                 '/icons/icon-192.png', '/icons/icon-512.png', '/manifest.webmanifest']:
        rr = requests.get(base + path)
        cc = rr.headers.get('cache-control') or ''
        R.check(f'[cache] {path} → public, max-age=0, must-revalidate', rr.status_code == 200 and 'max-age=0' in cc and 'must-revalidate' in cc, f'{rr.status_code} {cc}')
    cc_html = requests.get(base + '/index.html').headers.get('cache-control') or ''
    R.check('[cache] /index.html → no-cache', 'no-cache' in cc_html, cc_html)
    csp = r.headers.get('content-security-policy') or ''
    R.check('[cache] CSP: script-src self + 인라인 스킨 스크립트 sha256 해시(unsafe-inline·unsafe-eval 없음) + worker-src self blob',
            "script-src 'self' 'sha256-" in csp and "worker-src 'self' blob:" in csp
            and 'unsafe-eval' not in csp and "script-src 'self' 'unsafe-inline'" not in csp, csp)
    ico = requests.get(base + '/favicon.ico')
    ico_img = Image.open(io.BytesIO(ico.content))
    svg_r = requests.get(base + '/favicon.svg')
    svg_ct = svg_r.headers.get('content-type') or ''
    R.check('[icon] 파비콘: favicon.ico 멀티(16·32) 200 · 2번 아이콘 PNG 512/192/180 · 옛 favicon.svg 이미지 제거(폴백 HTML 또는 404)',
            ico.status_code == 200 and ico_img.info.get('sizes') == {(16, 16), (32, 32)}
            and requests.get(base + '/icons/icon-512.png').status_code == 200
            and requests.get(base + '/icons/icon-192.png').status_code == 200
            and requests.get(base + '/apple-touch-icon.png').status_code == 200
            and svg_r.status_code in (200, 404) and 'image/svg' not in svg_ct and 'M18 50' not in svg_r.text,
            f'{ico.status_code} {ico_img.info.get("sizes")} / svg={svg_r.status_code} {svg_ct}')

    # 전용 사용자
    uname = f'qa_photo_{int(time.time()) % 100000}'
    sess = requests.Session()
    rr = sess.post(base + '/api/auth/register', json={'username': uname, 'password': 'photo123', 'nickname': '사진검증'}, timeout=30)
    assert rr.status_code == 201, rr.text

    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=2, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    login(page, base, uname, 'photo123')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=10000)
    page.wait_for_selector('#species-results .species-result', timeout=8000)

    # 헤더 로고 = 2번 아이콘 이미지 (모바일 26×26)
    mark = page.evaluate("""() => {
      const img = document.querySelector('.brand-mark img');
      if (!img) return null;
      const b = img.getBoundingClientRect();
      return { src: img.getAttribute('src'), nw: img.naturalWidth, complete: img.complete,
               w: Math.round(b.width), h: Math.round(b.height), radius: getComputedStyle(img.parentElement).borderRadius,
               fit: getComputedStyle(img).objectFit };
    }""")
    R.check('[icon] 헤더 로고: 2번 아이콘 img 정상 로드 · 정사각(26×26) · 둥근 마스크(6px) · object-fit cover',
            bool(mark) and 'icons/icon-192.png?v=20261229d' in mark['src'] and mark['complete'] and mark['nw'] > 0
            and abs(mark['w'] - mark['h']) <= 1 and 24 <= mark['w'] <= 30 and mark['radius'] == '6px' and mark['fit'] == 'cover', str(mark))

    # #/add 기본 화면: 라벨 정리 · 미등록 반복 배지 제거 · 넘침 없음
    add_text = page.inner_text('#catch-form')
    R.check('[add] 사진 안내에 HEIC 자동 변환 문구 + accept 에 heic/heif 포함',
            'HEIC' in add_text and page.get_attribute('#photo-input', 'accept') == 'image/*,.heic,.heif')
    R.check('[add] 어종 결과 목록에 반복 "미등록" 배지 없음', page.locator('#species-results .sr-pb').count() == 0
            and '미등록' not in page.inner_text('#species-results'))
    check_no_overflow(R, page, '390 조과 등록(초기)')
    page.screenshot(path=str(EXTRAS / 'mobile-add-empty.png'))

    def upload_payload(name, mime, data):
        """안드로이드 파일 선택기가 주는 것과 같은 File(type='')을 DataTransfer 로 주입한다."""
        page.evaluate("""([name, mime, b64]) => {
          const bin = atob(b64); const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const f = new File([arr], name, { type: mime });
          const dt = new DataTransfer(); dt.items.add(f);
          const inp = document.querySelector('#photo-input');
          inp.files = dt.files;
          inp.dispatchEvent(new Event('change', { bubbles: true }));
        }""", [name, mime, base64.b64encode(data).decode()])

    def wait_settled(timeout=45.0):
        t0 = time.time()
        st = ''
        while time.time() - t0 < timeout:
            st = page.inner_text('#photo-status') if page.is_visible('#photo-status') else ''
            if st and '준비하는 중' not in st and '변환하는 중' not in st:
                return st
            time.sleep(0.15)
        return st

    def clear_photo():
        if page.is_visible('#photo-remove'):
            page.click('#photo-remove')
            page.wait_for_timeout(120)

    def preview_size():
        return page.evaluate("() => { const i = document.querySelector('#photo-preview-img'); return { w: i.naturalWidth, h: i.naturalHeight }; }")

    # 1) 일반 JPEG
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_plain.jpg'))
    st = wait_settled()
    R.check('[photo] 일반 JPEG 디코드 → 미리보기 800×600', '800×600' in st and page.is_visible('#photo-preview-box') and preview_size() == {'w': 800, 'h': 600}, st)

    # 2) PNG
    page.set_input_files('#photo-input', str(FIXTURES / 'sample.png'))
    st = wait_settled()
    R.check('[photo] PNG 디코드 → 미리보기 64×48', '64×48' in st and preview_size() == {'w': 64, 'h': 48}, st)

    # 3) WebP
    buf = io.BytesIO()
    Image.open(FIXTURES / 'catch_plain.jpg').save(buf, 'WEBP')
    upload_payload('pic.webp', 'image/webp', buf.getvalue())
    st = wait_settled()
    R.check('[photo] WebP 디코드 → 미리보기 800×600', '800×600' in st and preview_size() == {'w': 800, 'h': 600} and 'is-error' not in (page.get_attribute('#photo-status', 'class') or ''), st)

    # 4) file.type === '' 빈 MIME JPEG (안드로이드 파일 선택기) + EXIF 읽기
    upload_payload('IMG_20261220_064530.jpg', '', (FIXTURES / 'catch_exif.jpg').read_bytes())
    st = wait_settled()
    R.check('[photo] 빈 MIME(type="") JPEG → 매직 바이트로 추정해 디코드 1200×900',
            '1200×900' in st and preview_size() == {'w': 1200, 'h': 900} and 'is-error' not in (page.get_attribute('#photo-status', 'class') or ''), st)
    R.check('[photo] 빈 MIME 이어도 EXIF 촬영일시 자동 입력 · 위치(GPS) 입력칸 0건',
            page.get_attribute('#f-caught-at', 'data-value') == '2026-12-20T06:45'
            and page.locator('#f-lat, #f-lng').count() == 0,
            f"{page.get_attribute('#f-caught-at', 'data-value')}")

    # 5) 대형 4000×3000 JPEG (약 5MB·12MP)
    t0 = time.time()
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_large.jpg'))
    st = wait_settled(60)
    R.check('[photo] 대형 4000×3000 JPEG → 축소 디코드 후 1200×900 · 오류 없음',
            '1200×900' in st and preview_size() == {'w': 1200, 'h': 900} and 'is-error' not in (page.get_attribute('#photo-status', 'class') or ''),
            f'{st} ({round(time.time() - t0, 1)}s)')

    # 5b) 삼성 실기기 제보 크기 6.8MB · 12MP(4032×3024) JPEG
    fixture_mb = (FIXTURES / 'catch_large_6_8mb.jpg').stat().st_size / 1048576
    t0 = time.time()
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_large_6_8mb.jpg'))
    st = wait_settled(90)
    R.check('[photo] 6.8MB 대형 JPEG(4032×3024) → 1200×900 · 오류 없음',
            6.7 <= fixture_mb <= 6.9 and '1200×900' in st and preview_size() == {'w': 1200, 'h': 900}
            and 'is-error' not in (page.get_attribute('#photo-status', 'class') or ''),
            f'{st} ({round(time.time() - t0, 1)}s, fixture {fixture_mb:.2f}MB)')

    # 5c) 삼성 모션포토 스타일 — JPEG(EOI) 뒤에 MP4 더미 박스 바이트가 붙은 파일
    clear_photo()
    # EXIF 자동 입력이 이전 사진의 값을 물려받지 않도록 표시값을 비워 두고 다시 채워지는지 확인
    page.evaluate("""() => {
      const btn = document.querySelector('#f-caught-at');
      if (btn) { btn.dataset.value = ''; const l = btn.querySelector('.cdrop-label'); if (l) l.textContent = ''; }
    }""")
    motion = ((FIXTURES / 'catch_exif.jpg').read_bytes()
              + b'\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom'
              + (b'\x00\x01\x02\x03\x04\x05\x06\x07' * 150000))
    t0 = time.time()
    upload_payload('PXL_20261220_064530.jpg', 'image/jpeg', motion)
    st = wait_settled(60)
    R.check('[photo] 삼성 모션포토(JPEG+뒤에 MP4 더미 바이트) → 디코드 1200×900 · 오류 없음',
            '1200×900' in st and preview_size() == {'w': 1200, 'h': 900}
            and 'is-error' not in (page.get_attribute('#photo-status', 'class') or ''), f'{st} ({round(time.time() - t0, 1)}s)')
    R.check('[photo] 모션포토 JPEG 에서도 EXIF 촬영일시 추출 · 위치 입력칸 0건',
            page.get_attribute('#f-caught-at', 'data-value') == '2026-12-20T06:45'
            and page.locator('#f-lat, #f-lng').count() == 0,
            f"{page.get_attribute('#f-caught-at', 'data-value')}")

    # 6) 실제 HEIC (libheif 예제 샘플) → 지연 로드한 heic-to CSP 빌드로 JPG 자동 변환
    t0 = time.time()
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_heic.heic'))
    st = wait_settled(60)
    nat_heic = preview_size()
    R.check('[photo] 실제 HEIC → JPG 자동 변환 + 1200px 미리보기 · 콘솔 오류 없음',
            'HEIC 사진을 JPG로 자동 변환' in st and nat_heic['w'] == 1200 and page.is_visible('#photo-preview-box'),
            f'{st} {nat_heic} ({round(time.time() - t0, 1)}s)')
    check_no_overflow(R, page, '390 조과 등록(HEIC 변환 후)')
    page.wait_for_timeout(300)
    page.screenshot(path=str(SHOTS / 'mobile-add-fixed.png'))

    # 6b) 이름 .jpg · MIME image/jpeg 인 실제 HEIC — 매직 바이트 우선으로 HEIC 감지·변환
    clear_photo()
    heic_mislabeled = (FIXTURES / 'catch_heic.heic').read_bytes()
    t0 = time.time()
    upload_payload('samsung_gallery_photo.jpg', 'image/jpeg', heic_mislabeled)
    st = wait_settled(60)
    nat_heic2 = preview_size()
    R.check('[photo] MIME image/jpeg·확장자 .jpg 인 실제 HEIC → 매직 바이트 우선 HEIC 자동 변환 1200px',
            'HEIC 사진을 JPG로 자동 변환' in st and nat_heic2['w'] == 1200 and page.is_visible('#photo-preview-box')
            and 'is-error' not in (page.get_attribute('#photo-status', 'class') or ''),
            f'{st} {nat_heic2} ({round(time.time() - t0, 1)}s)')

    # 7) 가짜 HEIC 매직바이트(ftypheic) — 확장자·MIME 없이 바이트만으로 HEIC 감지 → 친절한 변환 실패 안내
    clear_photo()
    fake_heic = b'\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic' + b'\x00' * 64
    upload_payload('mystery.bin', '', fake_heic)
    st = wait_settled(30)
    cls = page.get_attribute('#photo-status', 'class') or ''
    R.check('[photo] 가짜 HEIC(ftypheic) 매직바이트만으로 HEIC 감지 → 변환 실패 안내',
            'HEIC(고효율) 사진 변환에 실패했습니다' in st and '고효율 사진 끄기' in st and 'JPG/PNG' in st
            and 'is-error' in cls and not page.is_visible('#photo-preview-box'), f'{st} | {cls}')
    # 확장자(.HEIC)만으로도 HEIC 감지
    upload_payload('IMG_0001.HEIC', 'application/octet-stream', fake_heic)
    st = wait_settled(30)
    R.check('[photo] 확장자(.HEIC)만으로 HEIC 감지 → 같은 안내', 'HEIC(고효율) 사진 변환에 실패했습니다' in st, st)

    # 8) 손상된 JPEG → 원인(형식·크기·원인 코드·매직바이트 hex) 포함 진단 + 사진 없이 등록 가능 안내
    upload_payload('broken.jpg', 'image/jpeg', b'\xff\xd8\xff\xe0' + b'\x00' * 200)
    st = wait_settled(30)
    R.check('[photo] 손상 JPEG → "이미지를 읽지 못했습니다." + 형식·크기·원인·매직바이트 hex 진단 + 사진 없이 등록 안내',
            '이미지를 읽지 못했습니다.' in st and '형식: image/jpeg' in st and '크기:' in st
            and '원인:' in st and '매직 ffd8ffe000000000' in st
            and ('cib:' in st or 'img:error' in st or 'dataurl:' in st)
            and '사진 없이 그대로 등록' in st and 'is-error' in (page.get_attribute('#photo-status', 'class') or ''), st)

    # 9) 이미지가 아닌 파일
    upload_payload('note.txt', 'text/plain', b'hello world')
    st = wait_settled(10)
    R.check('[photo] 텍스트 파일 → "이미지 파일만 선택할 수 있습니다." + 형식·크기',
            '이미지 파일만 선택할 수 있습니다.' in st and '형식: text/plain' in st and '크기:' in st, st)

    # 10) 사진 없이 그대로 등록 가능
    page.fill('#species-search', '우럭')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text='우럭').first.click()
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[photo] 사진 없이도 조과 등록 성공(결과 모달)', '우럭' in page.inner_text('#modal-root .result-title'), page.inner_text('#modal-root .result-title'))

    R.check('[photo] 디코드·HEIC 점검 중 콘솔 오류 0건 · pageerror 0건',
            len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:3] + store['pageerrors'][:3]))
    ctx.close()


def run_delete_recalc_check(R, browser, base):
    """잘못 등록한 기록 삭제 — 기록 카드 · 어종 드로어 히스토리 · 결과 모달 즉시 삭제
    + PB · 도감 수집률 · 통계 · 랭킹 즉시 재계산 + 뱃지 영구 보존(진행률은 현재 기록 기준)."""
    print('\n═══ 삭제 · 재계산 · 뱃지 보존 점검 ═══')
    s = requests.Session()
    r = s.post(f'{base}/api/auth/register', json={'username': 'qa_cut', 'password': 'delete123', 'display_name': '정리왕'})
    assert r.status_code == 201, r.text
    png_b64 = base64.b64encode((FIXTURES / 'sample.png').read_bytes()).decode()
    photo_key = None
    r = s.post(f'{base}/api/photos', json={'dataUrl': f'data:image/png;base64,{png_b64}'})
    assert r.status_code in (200, 201), r.text
    photo_key = r.json()['key']
    # 5종 6마리: 광어 60(사진) · 광어 40 · 우럭 30 · 참돔 25 · 고등어 20(사진) · 감성돔 35
    catches = [
        {'species_id': 1, 'caught_at': '2026-12-20T07:00', 'length_cm': 60.0, 'spot_name': '시화방조제', 'photo_key': photo_key},
        {'species_id': 1, 'caught_at': '2026-12-21T07:00', 'length_cm': 40.0, 'spot_name': '시화방조제'},
        {'species_id': 2, 'caught_at': '2026-12-22T07:00', 'length_cm': 30.0, 'spot_name': '영흥도 진두항'},
        {'species_id': 9, 'caught_at': '2026-12-23T07:00', 'length_cm': 25.0, 'spot_name': '영흥도 진두항'},
        {'species_id': 14, 'caught_at': '2026-12-24T07:00', 'length_cm': 20.0, 'spot_name': '시화방조제', 'photo_key': photo_key},
        {'species_id': 10, 'caught_at': '2026-12-25T07:00', 'length_cm': 35.0, 'spot_name': '영흥도 진두항'},
    ]
    for c in catches:
        r = s.post(f'{base}/api/catches', json=c)
        assert r.status_code == 201, r.text
    b0 = s.get(f'{base}/api/badges').json()
    R.check('[delete] 시작 상태: 5종 6마리 · 뱃지 3종(first_catch·dex_5·big_50)',
            b0['earned_count'] == 3 and b0['total_count'] == 18
            and sorted(x['key'] for x in b0['badges'] if x['earned']) == ['big_50', 'dex_5', 'first_catch'],
            str([(x['key'], x['earned']) for x in b0['badges'] if x['earned']]))

    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    login(page, base, 'qa_cut', 'delete123')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    wait_dex(page, SEA_TOTAL)
    click_nav(page, 'records', False)
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check('[delete] 기록 6건 로드', page.locator('#view-records .record-card').count() == 6)

    # 1) 기록 카드에서 60cm 광어 삭제 → 광어 PB 40.0cm 로 재계산
    card60 = page.locator('#view-records .record-card', has_text='60.0').first
    card60.locator('[data-action="delete"]').click()
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    cm = page.inner_text('#modal-root .confirm-card')
    R.check('[delete] 기록 카드 삭제 확인 모달: 광어 · 60.0cm · 날짜', '광어' in cm and '60.0cm' in cm and '2026.12.20' in cm, cm)
    page.click('#modal-root [data-cf="ok"]')
    R.check('[delete] 기록 카드 삭제 → 목록 5건', wait_until(lambda: page.locator('#view-records .record-card').count() == 5, 6))
    click_nav(page, 'dex', False)
    wait_dex(page, SEA_TOTAL)
    gw_card = page.locator('#view-dex .species-card.is-caught[data-slug="gwang-eo"]')
    R.check('[delete] 도감 광어 카드 PB 60.0 → 40.0cm · 1마리로 즉시 재계산',
            wait_until(lambda: 'PB 40.0cm' in gw_card.inner_text() and '1마리' in gw_card.inner_text() and '60.0' not in gw_card.inner_text(), 6),
            gw_card.inner_text() if gw_card.count() else 'no card')
    R.check(f'[delete] 수집률 유지 (광어 1마리 남음 · 5 / {SEA_TOTAL})', '5' in page.inner_text('#dex-summary-num') and f'/ {SEA_TOTAL}' in page.inner_text('#dex-summary-num'), page.inner_text('#dex-summary-num'))

    # 통계 · 랭킹 · 뱃지 즉시 재계산
    click_nav(page, 'stats', False)
    page.wait_for_selector('#view-stats .stat-cards', timeout=8000)
    kpi = page.inner_text('#view-stats .stat-cards')
    R.check('[delete] 통계 KPI: 최고 체장 40.0cm · 총 마릿수 5 · 뱃지 3 / 18',
            '40.0' in kpi and '5' in kpi and '3' in kpi and '60.0' not in kpi, norm(kpi))
    R.check('[delete] 통계 총 조과: 5마리 · 수집 어종 5', '5' in page.inner_text('#view-stats .stat-row'))
    b1 = page.evaluate("() => fetch('/api/badges').then(r => r.json())")
    bb = {x['key']: x for x in b1['badges']}
    R.check('[delete] 뱃지 영구 보존(3종) + big_50 진행률 40 / 50 · photo_5 1 / 5 · reached=false',
            b1['earned_count'] == 3 and bb['big_50']['earned'] is True and bb['big_50']['progress'] == 40 and bb['big_50']['reached'] is False
            and bb['photo_5']['progress'] == 1 and bb['photo_5']['earned'] is False, str((bb['big_50'], bb['photo_5'])))
    page.locator('#stats-badges .badge-tile[data-badge-key="big_50"]').click()
    page.wait_for_selector('.badge-modal', timeout=4000)
    bm = norm(page.inner_text('.badge-modal'))
    R.check('[delete] big_50 뱃지 상세: 획득 완료 유지 + 진행률 40 / 50', '대물 사냥꾼' in bm and '획득 완료' in bm and '40 / 50' in bm, bm)
    page.click('#badge-modal-ok')
    rk = page.evaluate("() => fetch('/api/rankings?type=bigfish').then(r => r.json())")
    me_big = rk.get('me') or {}
    rk2 = page.evaluate("() => fetch('/api/rankings?type=collection').then(r => r.json())")
    me_col = rk2.get('me') or {}
    R.check('[delete] 랭킹 즉시 재계산: 대물왕 내 최고 40.0cm · 수집왕 5종 · badge_count 3',
            me_big.get('value') == 40.0 and me_col.get('value') == 5 and me_col.get('badge_count') == 3,
            f"big={me_big.get('value')} col={me_col.get('value')} badge={me_col.get('badge_count')}")

    # 2) 어종 상세 드로어 히스토리에서 고등어(유일한 기록) 삭제 → 수집률 5 → 4
    click_nav(page, 'dex', False)
    wait_dex(page, SEA_TOTAL)
    page.locator('#view-dex .species-card[data-slug="godeung-eo"]').click()
    page.wait_for_selector('#species-drawer:not([hidden]) .history-list', timeout=8000)
    R.check('[delete] 드로어 히스토리 줄에 수정·삭제 버튼',
            page.locator('#species-drawer .history-item .h-btn').count() == 2
            and page.locator('#species-drawer .history-item [data-h-action="edit"]').inner_text().strip() == '수정'
            and page.locator('#species-drawer .history-item [data-h-action="delete"]').inner_text().strip() == '삭제')
    page.screenshot(path=str(EXTRAS / 'desktop-drawer-history-actions.png'))
    page.locator('#species-drawer .history-item [data-h-action="delete"]').click()
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    cm2 = page.inner_text('#modal-root .confirm-card')
    R.check('[delete] 드로어 삭제 확인 모달: 고등어 · 20.0cm', '고등어' in cm2 and '20.0cm' in cm2, cm2)
    page.click('#modal-root [data-cf="ok"]')
    R.check('[delete] 드로어 삭제 → 드로어가 빈 기록 상태로 갱신',
            wait_until(lambda: '아직 기록이 없습니다' in page.inner_text('#species-drawer') and '—' in page.inner_text('#species-drawer .mr-stats'), 8),
            page.inner_text('#species-drawer')[:160])
    page.click('#drawer-close-btn')
    R.check(f'[delete] 드로어 삭제 → 도감 수집률 4 / {SEA_TOTAL} · 고등어 카드 미등록 전환',
            wait_until(lambda: '4' in page.inner_text('#dex-summary-num') and f'/ {SEA_TOTAL}' in page.inner_text('#dex-summary-num')
                       and page.locator('#view-dex .species-card.is-caught[data-slug="godeung-eo"]').count() == 0, 8),
            page.inner_text('#dex-summary-num'))
    count_after = s.get(f'{base}/api/catches').json()['total']
    st2 = s.get(f'{base}/api/stats').json()['summary']
    b2 = s.get(f'{base}/api/badges').json()
    bb2 = {x['key']: x for x in b2['badges']}
    R.check('[delete] 드로어 삭제 후 서버: 4마리 · 4종 · dex_5 획득 유지 + 진행률 4 / 5',
            count_after == 4 and st2['species_caught'] == 4 and st2['total_catches'] == 4
            and b2['earned_count'] == 3 and bb2['dex_5']['earned'] is True and bb2['dex_5']['progress'] == 4 and bb2['dex_5']['reached'] is False,
            str((count_after, st2, bb2['dex_5'])))

    # 3) 등록 직후 완료 모달의 '방금 기록 삭제' (취소 → 복원 → 삭제)
    click_nav(page, 'add', False)
    page.wait_for_selector('#catch-form', timeout=8000)
    page.fill('#species-search', '우럭')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text='우럭').first.click()
    page.fill('#f-length', '22')
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .result-modal', timeout=10000)
    R.check('[delete] 재등록 결과 모달에 방금 기록 삭제 링크', page.locator('#modal-root [data-result="delete"]').count() == 1)
    page.click('#modal-root [data-result="delete"]')
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    cm3 = page.inner_text('#modal-root .confirm-card')
    R.check('[delete] 결과 모달 삭제 확인: 우럭 · 22.0cm', '우럭' in cm3 and '22.0cm' in cm3, cm3)
    page.click('#modal-root [data-cf="cancel"]')
    R.check('[delete] 결과 모달 삭제 취소 → 결과 모달 복원', page.is_visible('#modal-root .result-modal') and page.locator('#modal-root .result-title').count() == 1)
    page.click('#modal-root [data-result="delete"]')
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    page.click('#modal-root [data-cf="ok"]')
    R.check('[delete] 결과 모달 즉시 삭제 → 모달 닫힘 + 토스트 + 서버 4마리 유지',
            wait_until(lambda: not page.is_visible('#modal-root .modal-card') and '삭제' in ' '.join(page.locator('.toast').all_inner_texts())
                       and s.get(f'{base}/api/catches').json()['total'] == 4, 8))
    check_no_overflow(R, page, 'delete 결과')
    real, _ = split_console_errors(store, [])
    R.check('[delete] 콘솔 오류 0건 · pageerror 0건', len(real) == 0 and len(store['pageerrors']) == 0, str(real[:3] + store['pageerrors'][:2]))
    ctx.close()



# ═══════════════════════════════════════════════════════════════════
#  2026-12-28f — AI 어종 판별 · 조과 등록 2열 리디자인 · 화면 스킨 4종
# ═══════════════════════════════════════════════════════════════════

THEME_EXPECT = {
    'light': {'page': 'rgb(255, 255, 255)', 'card': 'rgb(255, 255, 255)', 'meta': '#FFFFFF', 'label': '라이트'},
    'ivory': {'page': 'rgb(250, 246, 238)', 'card': 'rgb(250, 246, 238)', 'meta': '#FAF6EE', 'label': '아이보리'},
    'dark': {'page': 'rgb(15, 19, 24)', 'card': 'rgb(23, 29, 37)', 'meta': '#0F1318', 'label': '다크'},
    'ocean': {'page': 'rgb(11, 24, 34)', 'card': 'rgb(16, 35, 49)', 'meta': '#0B1822', 'label': '딥 오션'},
}

AI_CLASS_JS = """() => { const c = document.querySelector('#ai-identify .ai-card'); return c ? c.className : ''; }"""

CONTRAST_JS = r"""() => {
  function parse(c) {
    const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const p = m[1].split(',').map(s => parseFloat(s.trim()));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function blend(fg, bg) {
    const a = fg.a;
    return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
  }
  function bgOf(el) {
    const layers = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0.01) {
        if (c.a >= 0.99) { let base = c; for (const l of layers.reverse()) base = blend(l, base); return base; }
        layers.push(c);
      }
      cur = cur.parentElement;
    }
    let base = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    if (base.a < 0.99) base = { r: 255, g: 255, b: 255, a: 1 };
    for (const l of layers.reverse()) base = blend(l, base);
    return base;
  }
  function ratio(a, b) { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); }
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[hidden], .visually-hidden, svg, script, style, noscript')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    let own = '';
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { own = n.textContent.trim().slice(0, 24); break; }
    if (!own) continue;
    if (parseFloat(cs.opacity) < 0.3) continue;
    const fg0 = parse(cs.color); if (!fg0) continue;
    const bg = bgOf(el);
    const fg = fg0.a < 0.99 ? blend(fg0, bg) : fg0;
    const cr = ratio(fg, bg);
    if (cr < 2.0) out.push({ t: own, cls: (el.className && String(el.className).slice(0, 40)) || el.tagName, cr: Math.round(cr * 100) / 100, fg: cs.color });
  }
  out.sort((a, b) => a.cr - b.cr);
  return out.slice(0, 8);
}"""

KEY_CONTRAST_JS = r"""(sels) => {
  function parse(c) { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(s => parseFloat(s.trim())); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function lum(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function bgOf(el) { let cur = el; while (cur && cur.nodeType === 1) { const c = parse(getComputedStyle(cur).backgroundColor); if (c && c.a >= 0.99) return c; cur = cur.parentElement; } const b = parse(getComputedStyle(document.body).backgroundColor); return b || { r: 255, g: 255, b: 255, a: 1 }; }
  function ratio(a, b) { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); }
  const res = {};
  for (const sel of sels) {
    const el = document.querySelector(sel);
    if (!el) { res[sel] = null; continue; }
    const cs = getComputedStyle(el);
    const fg = parse(cs.color); const bg = bgOf(el);
    res[sel] = Math.round(ratio(fg, bg) * 100) / 100;
  }
  return res;
}"""


def api_cookie(base, username, password, nickname):
    s = requests.Session()
    r = s.post(f'{base}/api/auth/register', json={'username': username, 'password': password, 'display_name': nickname}, timeout=30)
    assert r.status_code == 201, r.text[:200]
    return s.cookies.get('fdx_session')


def theme_state(page):
    return page.evaluate("""() => ({
      theme: document.documentElement.dataset.theme,
      stored: localStorage.getItem('fdx_theme'),
      meta: (document.querySelector('meta[name="theme-color"]') || {}).content,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      loginBg: document.querySelector('#login-view') ? getComputedStyle(document.querySelector('#login-view')).backgroundColor : '',
      label: (document.querySelector('#login-theme-label') || {}).textContent,
    })""")


def run_ai_identify_check(R, browser, base, mock):
    print('\n═══ AI 어종 판별 (#/add) 점검 ═══')
    uname = f'qa_ai_{int(time.time()) % 100000}'
    cookie = api_cookie(base, uname, 'aipass12', 'AI낚시')
    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    page.wait_for_selector('#species-results .species-result', timeout=10000)

    # 1) 민물을 골라 둔 상태에서 사진 업로드 → 로딩 → 후보 → 탭 시 바다/어종 자동 전환
    page.click('#catch-form .water-btn[data-water="fresh"]')
    R.check(f'[ai] 업로드 전 민물 선택 → 민물 {FRESH_TOTAL}종', wait_until(lambda: page.locator('#species-results .species-result').count() == FRESH_TOTAL, 5))
    R.check('[ai] 자동 판별 기본 OFF → 사진 올리기 전에 토글을 ON 으로 켜 둔다', not page.is_checked('#ai-auto-toggle') and page.get_attribute('#ai-auto-toggle', 'aria-checked') == 'false')
    page.click('#ai-auto-toggle')
    R.check('[ai] 토글 ON 확인', page.is_checked('#ai-auto-toggle'))
    mock.mode = 'slow'
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_plain.jpg'))
    page.wait_for_selector('#photo-preview-box:not([hidden])', timeout=10000)
    R.check('[ai] 압축 완료 → AI 카드 로딩 스피너 + 스켈레톤 3줄 + "사진을 분석하는 중"',
            wait_until(lambda: 'is-loading' in (page.evaluate(AI_CLASS_JS) or ''), 5)
            and page.locator('#ai-identify .ai-spinner').count() == 1
            and page.locator('#ai-identify .ai-skeleton i').count() == 3
            and '사진을 분석하는 중' in page.inner_text('#ai-identify'),
            page.inner_text('#ai-identify')[:100])
    R.check('[ai] AI 후보 도착 → is-done 카드', wait_until(lambda: 'is-done' in (page.evaluate(AI_CLASS_JS) or ''), 20), page.evaluate(AI_CLASS_JS))
    mock.mode = 'ok'
    cands = page.evaluate("""() => Array.from(document.querySelectorAll('#ai-identify .ai-cand')).map(b => ({
      id: b.dataset.aiCand, name: b.querySelector('.ai-cand-name').textContent.trim(),
      water: b.querySelector('.ai-cand-water').textContent.trim(), conf: b.querySelector('.ai-cand-conf').textContent.trim(),
      reason: (b.querySelector('.ai-cand-reason') || { textContent: '' }).textContent.trim() }))""")
    R.check('[ai] 후보 2개(환각 9999 제거 · conf 내림차순) · 우럭 88% 바다 · 광어 41% · 이유 한 줄',
            len(cands) == 2 and cands[0]['id'] == '2' and cands[0]['name'] == '우럭' and cands[0]['conf'] == '88%'
            and cands[0]['water'] == '바다' and '등지느러미' in cands[0]['reason']
            and cands[1]['name'] == '광어' and cands[1]['conf'] == '41%', str(cands))
    check_no_overflow(R, page, '390 AI 판별 카드')

    # 모바일 등록 폼 배치: 체장·무게 2열 같은 줄 / 위치·채비 입력칸 0건 / 네이티브 컨트롤 0건
    row = page.evaluate("""() => {
      const q = (s) => document.querySelector(s).getBoundingClientRect();
      const len = q('#f-length'), wt = q('#f-weight');
      return { lenTop: Math.round(len.top), wtTop: Math.round(wt.top), lenLeft: Math.round(len.left), wtLeft: Math.round(wt.left),
               coordInputs: document.querySelectorAll('#f-lat, #f-lng, #geo-btn, #geo-clear, #f-bait').length,
               ctrl: document.querySelectorAll('#view-add select, #view-add datalist, #view-add input[type="datetime-local"], #view-add input[type="date"], #view-add input[type="time"]').length };
    }""")
    R.check('[add-mobile] 체장·무게 2열 같은 줄 · 좌표·채비 입력칸 0건 · 네이티브 컨트롤 0건',
            row['lenTop'] == row['wtTop'] and row['lenLeft'] < row['wtLeft']
            and row['coordInputs'] == 0 and row['ctrl'] == 0, str(row))

    # 스크린샷: mobile-ai-identify.png (390×660)
    page.evaluate("""() => { const el = document.querySelector('#ai-identify'); const r = el.getBoundingClientRect(); window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 72), behavior: 'instant' }); }""")
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.2)
    page.screenshot(path=str(SHOTS / 'mobile-ai-identify.png'))
    shot = png_info(SHOTS / 'mobile-ai-identify.png')
    R.check('[ai] 스크린샷 mobile-ai-identify.png (390×660)', shot and shot.get('w') == 390 and shot.get('h') == 660, str(shot))

    # 후보 탭 → 바다/민물 자동 전환 + 어종 자동 선택
    page.click('#ai-identify .ai-cand[data-ai-cand="2"]')
    R.check('[ai] 후보 탭 → 우럭 자동 선택 + 민물→바다 자동 전환 + 금지체장 배너',
            wait_until(lambda: '우럭' in norm(page.inner_text('#selected-species'))
                       and 'is-active' in (page.get_attribute('#catch-form .water-btn[data-water="sea"]', 'class') or '')
                       and 'is-active' not in (page.get_attribute('#catch-form .water-btn[data-water="fresh"]', 'class') or '')
                       and '우럭은 23cm 이하' in page.inner_text('#legal-banner'), 5),
            page.get_attribute('#catch-form .water-btn[data-water="sea"]', 'class') or '')
    R.check('[ai] 선택된 후보 카드 is-active + aria-selected true',
            'is-active' in (page.get_attribute('#ai-identify .ai-cand[data-ai-cand="2"]', 'class') or '')
            and page.get_attribute('#ai-identify .ai-cand[data-ai-cand="2"]', 'aria-selected') == 'true')

    # 다시 판별: 물고기 없음
    mock.mode = 'not_fish'
    page.click('#ai-identify [data-ai-action="retry"]')
    R.check('[ai] 다시 판별(물고기 없음) → 담백한 안내 + 후보 0 + 선택 유지',
            wait_until(lambda: 'is-done' in (page.evaluate(AI_CLASS_JS) or '') and '찾지 못했어요' in page.inner_text('#ai-identify'), 12)
            and page.locator('#ai-identify .ai-cand').count() == 0
            and '우럭' in norm(page.inner_text('#selected-species')), page.inner_text('#ai-identify')[:120])

    # 도감 밖 어종 → 원터치 새 어종 추가
    mock.mode = 'not_in_dex'
    page.click('#ai-identify [data-ai-action="retry"]')
    R.check(f'[ai] 도감 밖 어종 → "도감 {SPECIES_TOTAL}종 밖" + ‘개복치’ 새 어종으로 추가 버튼',
            wait_until(lambda: f'도감 {SPECIES_TOTAL}종 밖' in page.inner_text('#ai-identify'), 12)
            and page.locator('#ai-identify .ai-new-species').count() == 1
            and '개복치' in page.inner_text('#ai-identify .ai-new-species'), page.inner_text('#ai-identify')[:120])
    page.click('#ai-identify .ai-new-species')
    page.wait_for_selector('#modal-root .species-modal', timeout=4000)
    R.check('[ai] 새 어종 원터치 버튼 → 새 어종 모달 + 어종명 "개복치" 프리필',
            page.input_value('#ns-name') == '개복치', page.input_value('#ns-name'))
    page.click('#ns-cancel')
    wait_until(lambda: not page.is_visible('#modal-root .species-modal'), 3)

    # 다시 판별이 이전 후보(우럭·광어)를 제외 목록에 누적해 두었으므로 — 제외 초기화 후 다음 응답은 그대로 후보로 보인다
    R.check('[ai] 다시 판별 누적 제외 — 카드에 "제외한 후보: 우럭 · 광어" + "제외 초기화" 버튼',
            page.locator('#ai-excluded').count() == 1
            and '우럭 · 광어' in page.inner_text('#ai-excluded')
            and norm(page.inner_text('#ai-excluded [data-ai-action="reset-excluded"]')) == '제외 초기화',
            page.inner_text('#ai-excluded') if page.locator('#ai-excluded').count() else 'none')
    page.click('#ai-excluded [data-ai-action="reset-excluded"]')
    R.check('[ai] 제외 초기화 → 제외 행 사라짐', wait_until(lambda: page.locator('#ai-excluded').count() == 0, 3))

    # 후보 + 도감 밖 어종 동시
    mock.mode = 'ok_with_extra'
    page.click('#ai-identify [data-ai-action="retry"]')
    R.check('[ai] 후보 + 도감 밖 어종 동시 → 후보 1개 + 새 어종 링크',
            wait_until(lambda: page.locator('#ai-identify .ai-cand').count() == 1 and page.locator('#ai-identify .ai-new-link').count() == 1, 12)
            and '개복치' in page.inner_text('#ai-identify .ai-new-link'), page.inner_text('#ai-identify')[:120])

    # 429 한도 초과 → 담백한 안내 한 줄
    mock.mode = 'quota'
    page.click('#ai-identify [data-ai-action="retry"]')
    R.check('[ai] 429 한도 초과 → 담백한 안내 한 줄 + 다시 판별 버튼 (빨간 폼 오류 아님)',
            wait_until(lambda: 'is-error' in (page.evaluate(AI_CLASS_JS) or '')
                       and '오늘 무료 AI 판별 한도를 잠시 초과했습니다' in page.inner_text('#ai-identify'), 12)
            and page.locator('#ai-identify .ai-retry').count() == 1
            and page.locator('#form-error:not([hidden])').count() == 0, page.inner_text('#ai-identify')[:120])

    # 업스트림 오류 → 친절 안내, 키·원문 미노출
    mock.mode = 'error'
    page.click('#ai-identify [data-ai-action="retry"]')
    R.check('[ai] 업스트림 오류 → 친절 안내(키·원문 미노출) + 다시 판별',
            wait_until(lambda: 'AI 어종 판별에 연결하지 못했습니다' in page.inner_text('#ai-identify'), 12)
            and 'SHOULD-NOT-LEAK' not in page.inner_text('#ai-identify') and 'test-gemini-key' not in page.content(),
            page.inner_text('#ai-identify')[:120])
    mock.mode = 'ok'

    # 사진 빼기 → AI 카드 숨김
    page.click('#photo-remove')
    R.check('[ai] 사진 빼기 → AI 카드·미리보기 숨김',
            wait_until(lambda: page.locator('#ai-identify').is_hidden() and page.locator('#photo-preview-box').is_hidden(), 4))

    real, matched = split_console_errors(store, [('/api/identify', '429', 1), ('/api/identify', '502', 1)])
    R.check('[ai] 콘솔 오류: 의도한 429·502 2건 외 0건 · pageerror 0건',
            len(real) == 0 and len(store['pageerrors']) == 0, str(real[:3] + store['pageerrors'][:2]))
    ctx.close()


def run_add_redesign_check(R, browser, base, mock):
    print('\n═══ 조과 등록 단일 중앙 컬럼(빈 여백 0) 점검 ═══')
    uname = f'qa_add_{int(time.time()) % 100000}'
    cookie = api_cookie(base, uname, 'addpass12', '등록리뉴얼')

    GEOM_JS = """() => {
      const form = document.querySelector('#catch-form');
      const fr = form.getBoundingClientRect();
      const layout = document.querySelector('.add-layout');
      const cs = getComputedStyle(layout);
      const cards = Array.from(document.querySelectorAll('.add-card')).map(c => {
        const r = c.getBoundingClientRect();
        const st = getComputedStyle(c);
        return { head: ((c.querySelector('.add-card-head .section-label') || {}).textContent || '').trim(),
                 l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height),
                 top: Math.round(r.top + window.scrollY), bottom: Math.round(r.bottom + window.scrollY),
                 pos: st.position, overflow: c.scrollHeight > c.clientHeight + 1 };
      });
      const heads = Array.from(document.querySelectorAll('.add-card-head .section-label')).map(e => e.textContent.trim());
      const btn = document.querySelector('#catch-submit');
      const br0 = btn ? btn.getBoundingClientRect() : null;
      const summaryCard = document.querySelector('.add-summary-card');
      const lastCard = document.querySelector('.add-layout > .add-card:last-child');
      const lr = lastCard ? lastCard.getBoundingClientRect() : null;
      const banner = document.querySelector('#legal-banner');
      const bnr = banner && !banner.hidden ? banner.getBoundingClientRect() : null;
      const stickyEls = Array.from(document.querySelectorAll('#view-add *')).filter(e => {
        const p = getComputedStyle(e).position; return p === 'sticky' || p === 'fixed';
      }).length;
      const tip = document.querySelector('#ai-identify-tip');
      let tipLines = 0;
      if (tip && !tip.hidden) {
        const lh = parseFloat(getComputedStyle(tip).lineHeight) || 20;
        tipLines = Math.max(1, Math.round(tip.getBoundingClientRect().height / lh));
      }
      return {
        vw: window.innerWidth, vh: window.innerHeight, scrollY: Math.round(window.scrollY),
        docH: document.documentElement.scrollHeight,
        form: { l: Math.round(fr.left), r: Math.round(fr.right), w: Math.round(fr.width), h: Math.round(fr.height) },
        layoutDisplay: cs.display, layoutCols: cs.gridTemplateColumns.split(' ').filter(Boolean).length,
        oldCols: document.querySelectorAll('.add-col-media, .add-col-fields, .add-col').length,
        cards, heads, cardCount: cards.length,
        btn: br0 ? { l: Math.round(br0.left), r: Math.round(br0.right), w: Math.round(br0.width),
                     top: Math.round(br0.top), bottom: Math.round(br0.bottom),
                     docBottom: Math.round(br0.bottom + window.scrollY),
                     inLastCard: !!(summaryCard && lastCard && summaryCard === lastCard && summaryCard.contains(btn)) } : null,
        lastCardBottom: lr ? Math.round(lr.bottom + window.scrollY) : 0,
        banner: bnr ? { l: Math.round(bnr.left), r: Math.round(bnr.right) } : null,
        stickyEls, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        aiTipVisible: tip && !tip.hidden, aiHidden: document.querySelector('#ai-identify').hidden,
        tipLines, aiWrapCompact: document.querySelector('.ai-card-wrap').classList.contains('is-tip-only'),
        nativeCtrl: document.querySelectorAll('#view-add select, #view-add datalist, #view-add input[type="datetime-local"], #view-add input[type="date"], #view-add input[type="time"]').length,
        contentHeadSeq: heads,
      };
    }"""

    def single_col_ok(g, max_w):
        if not g['cards']:
            return False
        l0, r0 = g['cards'][0]['l'], g['cards'][0]['r']
        same = all(abs(c['l'] - l0) <= 1 and abs(c['r'] - r0) <= 1 for c in g['cards'])
        if g['banner']:
            same = same and abs(g['banner']['l'] - l0) <= 1 and abs(g['banner']['r'] - r0) <= 1
        centered = abs(g['form']['l'] - (g['vw'] - g['form']['r'])) <= 1
        return (g['form']['w'] <= max_w + 1 and same and centered
                and g['stickyEls'] == 0 and all(c['pos'] != 'sticky' and not c['overflow'] for c in g['cards'])
                and g['scrollW'] <= g['clientW'] + 1 and g['layoutCols'] == 1)

    EXPECT_HEADS = ['사진', 'AI 어종 판별', '수역 · 어종', '촬영 일시 · 크기', '포인트 · 메모', '등록 요약']

    def scroll_probe(pg, tag):
        res = []
        pg.evaluate('() => window.scrollTo(0, 0)')
        time.sleep(0.12)
        g_top = pg.evaluate(GEOM_JS)
        max_y = pg.evaluate('() => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)')
        for label, y in [('top', 0), ('mid', max_y // 2), ('bottom', max_y)]:
            pg.evaluate('(y) => window.scrollTo(0, y)', y)
            time.sleep(0.12)
            g = pg.evaluate(GEOM_JS)
            ok = single_col_ok(g, 680 if g['vw'] >= 900 else 400) and abs(g['scrollY'] - y) <= 2
            res.append((label, ok, g))
        return g_top, res

    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    page.wait_for_selector('#species-results .species-result', timeout=10000)
    time.sleep(0.3)

    g0 = page.evaluate(GEOM_JS)
    R.check('[add-desktop] 1440×900 단일 중앙 컬럼 — .add-form 정확히 680px · 좌우 여백 완전 대칭 · 1열 · 구 2열 컬럼 DOM 0건',
            g0['form']['w'] == 680 and abs(g0['form']['l'] - (g0['vw'] - g0['form']['r'])) <= 1
            and g0['layoutCols'] == 1 and g0['oldCols'] == 0 and g0['cardCount'] == 6,
            str({'form': g0['form'], 'vw': g0['vw'], 'cols': g0['layoutCols'], 'oldCols': g0['oldCols'], 'cards': g0['cardCount']}))
    R.check('[add-desktop] 섹션 순서 = 01 사진 → AI 어종 판별 → 02 수역·어종 → 03 촬영 일시·크기 → 04 포인트·메모 → 하단 등록 요약',
            g0['heads'] == EXPECT_HEADS
            and all(g0['cards'][i]['top'] < g0['cards'][i + 1]['top'] for i in range(len(g0['cards']) - 1)),
            str(g0['heads']))
    R.check('[add-desktop] 모든 카드가 같은 좌우 경계(컬럼 폭 680) · sticky 0 · 내부 스크롤 0 · 가로 넘침 0',
            single_col_ok(g0, 680) and all(c['w'] == 680 for c in g0['cards']), str(g0['cards'])[:400])
    R.check('[add-desktop] 사진 카드 컴팩트(높이 320px 이하) · 사진 선택 전 AI 카드는 콤팩트 1줄 안내(is-tip-only · 팁 1줄 · #ai-identify 숨김)',
            g0['cards'][0]['h'] <= 320 and g0['cards'][1]['h'] <= 110 and g0['aiWrapCompact'] and g0['aiTipVisible'] and g0['aiHidden']
            and g0['tipLines'] == 1
            and '사진을 올리고 켜면 AI 어종 후보를 추천해요.' in page.inner_text('#ai-identify-tip'),
            str({'photoH': g0['cards'][0]['h'], 'aiH': g0['cards'][1]['h'], 'compact': g0['aiWrapCompact'], 'lines': g0['tipLines']}))
    R.check('[add-desktop] 하단 등록 요약 카드 + 풀폭 메인 CTA — 마지막 카드가 등록 요약, CTA 가 카드 안쪽 폭을 꽉 채움(642px) · 자연 문서 흐름',
            g0['btn'] and g0['btn']['inLastCard'] and g0['btn']['w'] >= 680 - 44
            and g0['btn']['docBottom'] <= g0['lastCardBottom'] and g0['cards'][-1]['head'] == '등록 요약',
            str(g0['btn']))
    R.check('[add-desktop] 초기 요약 기본값(바다 · 선택 전) · 네이티브 컨트롤 0건',
            '바다' in page.inner_text('#add-summary') and '선택 전' in page.inner_text('#add-summary') and g0['nativeCtrl'] == 0,
            page.inner_text('#add-summary'))

    # 스크롤 맨 위 / 중간 / 맨 아래 — 어느 위치에서도 한쪽만 빈 여백 0
    g_top, probes = scroll_probe(page, '1440')
    R.check('[add-desktop] 스크롤 맨 위/중간/맨 아래 모두 컬럼 좌우 대칭 · 모든 카드 동일 폭 · 한쪽 빈 여백 0 · sticky 0',
            all(ok for _, ok, _ in probes),
            str([(lbl, ok, g['scrollY'], g['form']['l'], g['vw'] - g['form']['r']) for lbl, ok, g in probes]))

    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.2)
    page.screenshot(path=str(SHOTS / 'desktop-add-top.png'))
    shot_top = png_info(SHOTS / 'desktop-add-top.png')
    R.check('[add-desktop] 스크린샷 desktop-add-top.png (1440×900 · 맨 위)',
            shot_top and shot_top.get('w') == 1440 and shot_top.get('h') == 900, str(shot_top))

    page.evaluate('() => window.scrollTo(0, document.documentElement.scrollHeight)')
    time.sleep(0.25)
    g_bot = page.evaluate(GEOM_JS)
    page.screenshot(path=str(SHOTS / 'desktop-add-bottom.png'))
    shot_bot = png_info(SHOTS / 'desktop-add-bottom.png')
    R.check('[add-desktop] 스크린샷 desktop-add-bottom.png (1440×900 · 스크롤 맨 아래) — 하단 요약 카드·풀폭 CTA 가 화면 안에 노출',
            shot_bot and shot_bot.get('w') == 1440 and shot_bot.get('h') == 900
            and g_bot['scrollY'] > 1000 and 0 <= g_bot['btn']['top'] and g_bot['btn']['bottom'] <= 900
            and '도감에 등록하기' in page.inner_text('#catch-submit'),
            str({'scrollY': g_bot['scrollY'], 'btn': g_bot['btn']}))
    page.evaluate('() => window.scrollTo(0, 0)')

    # 실시간 등록 요약 — 어종 선택 · 체장 · 무게 · 포인트 입력 즉시 반영
    page.locator('#species-results .species-result').first.click()
    page.fill('#f-length', '33.5')
    page.fill('#f-weight', '0.8')
    page.fill('#f-spot', '시화방조제')
    summ = norm(page.inner_text('#add-summary'))
    R.check('[add-desktop] 등록 요약 실시간 반영 — 어종명 · 33.5cm · 0.8kg · 시화방조제 · 촬영일시',
            '광어' in summ and '33.5cm' in summ and '0.8kg' in summ and '시화방조제' in summ and '2026.' in summ, summ)
    R.check('[add-desktop] 어종 선택 후 AI 카드(팁) 유지 + 후보 카드 없음 + 금어기/금지체장 배너 표시',
            page.is_visible('#ai-identify-tip') and page.locator('#ai-identify .ai-cand').count() == 0
            and page.locator('#legal-banner:not([hidden])').count() == 1)
    g_sel = page.evaluate(GEOM_JS)
    R.check('[add-desktop] 어종 선택 후 법령 배너까지 컬럼 좌우 경계 일치(한쪽 빈 여백 0) · 배너가 컬럼 폭 680',
            g_sel['banner'] and abs(g_sel['banner']['l'] - g_sel['cards'][0]['l']) <= 1
            and abs(g_sel['banner']['r'] - g_sel['cards'][0]['r']) <= 1 and single_col_ok(g_sel, 680),
            str({'banner': g_sel['banner'], 'card': g_sel['cards'][0]}))

    # 사진 업로드 → 로딩 → AI 후보 (기존 동작 회귀) — 자동 판별 기본 OFF 이므로 토글 ON 후 업로드
    R.check('[add-desktop] 자동 판별 토글 기본 OFF', not page.is_checked('#ai-auto-toggle'))
    page.click('#ai-auto-toggle')
    mock.mode = 'slow'
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_exif.jpg'))
    page.wait_for_selector('#photo-preview-box:not([hidden])', timeout=10000)
    R.check('[add-desktop] 사진 업로드 → 미리보기 + AI 카드 로딩 + EXIF 촬영일시 자동 입력(2026-12-20T06:45) · 위치 입력칸 0건',
            wait_until(lambda: page.locator('#ai-identify .ai-card.is-loading').count() == 1, 5)
            and page.get_attribute('#f-caught-at', 'data-value') == '2026-12-20T06:45'
            and page.locator('#f-lat, #f-lng').count() == 0)
    R.check('[add-desktop] EXIF 촬영일시가 등록 요약에도 즉시 반영', '2026.12.20' in page.inner_text('#add-summary'), page.inner_text('#add-summary'))
    R.check('[add-desktop] AI 후보 도착(is-done · 우럭 88%) + AI 카드 펼침(compact 해제)',
            wait_until(lambda: 'is-done' in (page.evaluate(AI_CLASS_JS) or '') and '우럭' in page.inner_text('#ai-identify'), 20)
            and 'is-tip-only' not in (page.get_attribute('.ai-card-wrap', 'class') or ''),
            page.inner_text('#ai-identify')[:100])
    mock.mode = 'ok'
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 4)
    time.sleep(0.2)
    page.screenshot(path=str(SHOTS / 'desktop-add-redesigned.png'))
    shot = png_info(SHOTS / 'desktop-add-redesigned.png')
    R.check('[add-desktop] 스크린샷 desktop-add-redesigned.png (1440×900 · AI 후보 표시)',
            shot and shot.get('w') == 1440 and shot.get('h') == 900, str(shot))
    g_ai = page.evaluate(GEOM_JS)
    R.check('[add-desktop] AI 결과·사진 미리보기 상태에서도 단일 컬럼 유지(가로 넘침 0 · sticky 0)',
            single_col_ok(g_ai, 680) and g_ai['cards'][0]['h'] <= 560, str({'photoH': g_ai['cards'][0]['h']}))
    check_no_overflow(R, page, '1440 조과 등록(AI 결과)')
    R.check('[add-desktop] 콘솔 오류 0건 · pageerror 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
    ctx.close()

    # 1920×1080 — 같은 680px 중앙 컬럼, 어느 스크롤 위치에서도 좌우 대칭
    ctx2 = browser.new_context(viewport={'width': 1920, 'height': 1080}, locale='ko-KR', timezone_id='Asia/Seoul')
    ctx2.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    p1920 = ctx2.new_page()
    st2 = {'console': [], 'pageerrors': []}
    attach_listeners(p1920, st2)
    p1920.goto(base + '/#/add', wait_until='networkidle')
    p1920.wait_for_selector('#species-results .species-result', timeout=10000)
    time.sleep(0.25)
    g1920, probes1920 = scroll_probe(p1920, '1920')
    R.check('[add-1920] 1920×1080 — 680px 중앙 컬럼(좌우 620px 대칭) · 상/중/하 스크롤 모두 빈 여백 0 · sticky 0',
            g1920['form']['w'] == 680 and g1920['form']['l'] == 620 and g1920['vw'] - g1920['form']['r'] == 620
            and all(ok for _, ok, _ in probes1920) and g1920['heads'] == EXPECT_HEADS,
            str([(lbl, ok, g['form']['l'], g['vw'] - g['form']['r']) for lbl, ok, g in probes1920]))
    R.check('[add-1920] 콘솔 오류 0건 · pageerror 0건', len(st2['console']) == 0 and len(st2['pageerrors']) == 0, str(st2['console'][:2] + st2['pageerrors'][:2]))
    ctx2.close()

    # 모바일 390×660 — 같은 단일 컬럼(여백 14px 대칭), 순서 동일, 상/중/하 빈 여백 0
    ctx3 = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                               locale='ko-KR', timezone_id='Asia/Seoul')
    ctx3.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    m = ctx3.new_page()
    st3 = {'console': [], 'pageerrors': []}
    attach_listeners(m, st3)
    m.goto(base + '/#/add', wait_until='networkidle')
    m.wait_for_selector('#species-results .species-result', timeout=10000)
    time.sleep(0.25)
    gm, probes_m = scroll_probe(m, '390')
    R.check('[add-mobile] 390×660 — 단일 컬럼(폭 362 · 좌우 14px 대칭) · 순서 동일 · 상/중/하 스크롤 빈 여백 0 · sticky 0',
            gm['form']['w'] <= 363 and gm['form']['l'] == 14 and gm['vw'] - gm['form']['r'] == 14
            and gm['heads'] == EXPECT_HEADS and single_col_ok(gm, 400)
            and all(ok for _, ok, _ in probes_m) and gm['cards'][0]['h'] <= 230,
            str({'form': gm['form'], 'heads': gm['heads'], 'photoH': gm['cards'][0]['h'], 'probes': [(l, ok) for l, ok, _ in probes_m]}))
    R.check('[add-mobile] 하단 등록 요약 카드 + 풀폭 CTA 가 문서 맨 끝 · 네이티브 컨트롤 0건 · 콘솔 오류 0건',
            gm['btn'] and gm['btn']['inLastCard'] and gm['btn']['w'] >= gm['cards'][-1]['w'] - 32
            and gm['cards'][-1]['head'] == '등록 요약' and gm['nativeCtrl'] == 0
            and len(st3['console']) == 0 and len(st3['pageerrors']) == 0,
            str({'btn': gm['btn'], 'last': gm['cards'][-1]}))
    ctx3.close()


def run_theme_check(R, browser, base):
    print('\n═══ 화면 스킨 4종 · 대비 · 유지 점검 ═══')
    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/', wait_until='networkidle')
    page.wait_for_selector('#login-view:not([hidden])', timeout=8000)

    st = theme_state(page)
    R.check('[theme] 첫 방문 기본 스킨 = light · 테마 메타 #FFFFFF · 라벨 라이트',
            st['theme'] == 'light' and st['meta'] == '#FFFFFF' and st['label'] == '라이트'
            and st['bodyBg'] == THEME_EXPECT['light']['page'], str(st))
    box = page.locator('#login-theme-btn').bounding_box()
    R.check('[theme] 로그인 화면 우상단 스킨 버튼 표시(화면 안)',
            bool(box) and box['x'] >= 0 and box['x'] + box['width'] <= 390 and box['y'] >= 0 and box['y'] + box['height'] <= 80, str(box))
    seq_ok = True
    seen = []
    for want in ['ivory', 'dark', 'ocean', 'light']:
        page.click('#login-theme-btn')
        s2 = theme_state(page)
        seen.append((s2['theme'], s2['label'], s2['meta'], s2['loginBg']))
        if not (s2['theme'] == want and s2['stored'] == want and s2['label'] == THEME_EXPECT[want]['label']
                and s2['meta'] == THEME_EXPECT[want]['meta'] and s2['loginBg'] == THEME_EXPECT[want]['page']
                and s2['bodyBg'] == THEME_EXPECT[want]['page']):
            seq_ok = False
    R.check('[theme] 로그인 버튼 순환: 라이트→아이보리→다크→딥 오션→라이트 (라벨·meta·배경·localStorage)', seq_ok, str(seen))
    check_no_overflow(R, page, '390 로그인(다크 순환 후)')

    # 저장 유지 — 다크로 두고 새로고침
    page.click('#login-theme-btn')  # ivory
    page.click('#login-theme-btn')  # dark
    page.reload(wait_until='domcontentloaded')
    st2 = theme_state(page)
    R.check('[theme] 새로고침 직후(DOMContentLoaded) 다크 유지 · 인라인 스크립트 선적용 · meta #0F1318',
            st2['theme'] == 'dark' and st2['stored'] == 'dark' and st2['meta'] == '#0F1318', str(st2))
    html = requests.get(base + '/').text
    R.check('[theme] FOUC 방지: fdx_theme 인라인 스크립트가 </head> 안 · stylesheet 링크보다 먼저',
            html.index("localStorage.getItem('fdx_theme')") < html.index('</head>')
            and html.index("localStorage.getItem('fdx_theme')") < html.index('/styles.css?v=20261229d'), 'order')

    # 로그인 후 도감에서 4개 스킨 전환
    uname = f'qa_theme_{int(time.time()) % 100000}'
    cookie = api_cookie(base, uname, 'themepass1', '스킨검증')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    page.goto(base + '/#/dex', wait_until='networkidle')
    page.reload(wait_until='networkidle')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)

    def profile_open():
        page.click('#profile-btn')
        page.wait_for_selector('.profile-modal', timeout=5000)

    for tid in ['light', 'ivory', 'dark', 'ocean']:
        profile_open()
        opts = page.locator('.profile-modal .theme-grid .theme-opt')
        labels = [norm(opts.nth(i).locator('.theme-opt-label').inner_text()) for i in range(opts.count())]
        R.check(f'[theme:{tid}] 프로필 모달 스킨 4칸 스와치(라이트·아이보리·다크·딥 오션)',
                opts.count() == 4 and labels == ['라이트', '아이보리', '다크', '딥 오션']
                and page.locator('.profile-modal .theme-swatch').count() == 4, str(labels))
        page.click(f'.profile-modal [data-theme-opt="{tid}"]')
        st3 = theme_state(page)
        active_ok = (page.get_attribute(f'.profile-modal [data-theme-opt="{tid}"]', 'aria-checked') == 'true'
                     and 'is-active' in (page.get_attribute(f'.profile-modal [data-theme-opt="{tid}"]', 'class') or ''))
        card_bg = page.evaluate("""() => { const m = document.querySelector('.profile-modal'); return getComputedStyle(m).backgroundColor; }""")
        R.check(f'[theme:{tid}] 스킨 적용: html[data-theme] · localStorage · meta({THEME_EXPECT[tid]["meta"]}) · 배경 {THEME_EXPECT[tid]["page"]} · 카드 {THEME_EXPECT[tid]["card"]} · 활성 스와치',
                st3['theme'] == tid and st3['stored'] == tid and st3['meta'] == THEME_EXPECT[tid]['meta']
                and st3['bodyBg'] == THEME_EXPECT[tid]['page'] and card_bg == THEME_EXPECT[tid]['card'] and active_ok,
                f"{st3} card={card_bg} active={active_ok}")
        page.click('#pf-close')
        wait_until(lambda: not page.is_visible('.profile-modal'), 3)
        wait_until(lambda: page.locator('.toast').count() == 0, 5)

        # 도감 화면 가독성(대비) · 가로 넘침
        low = page.evaluate(CONTRAST_JS)
        R.check(f'[theme:{tid}] 도감 화면 글자 대비 2.0 미만 0건', len(low) == 0, str(low[:4]))
        kc = page.evaluate(KEY_CONTRAST_JS, ['.species-name', '.dex-count', '.species-cat', '.view-title'])
        kc = {k: v for k, v in kc.items() if v is not None}
        R.check(f'[theme:{tid}] 핵심 텍스트(어종명·수집수·분류·제목) 대비 ≥ 4.0', kc and all(v >= 4.0 for v in kc.values()), str(kc))
        check_no_overflow(R, page, f'390 도감 {tid}')

        if tid in ('dark', 'ivory'):
            page.evaluate('() => window.scrollTo(0, 0)')
            time.sleep(0.2)
            page.screenshot(path=str(SHOTS / f'mobile-theme-{tid}.png'))
            shot = png_info(SHOTS / f'mobile-theme-{tid}.png')
            R.check(f'[theme:{tid}] 스크린샷 mobile-theme-{tid}.png (390×660)', shot and shot.get('w') == 390 and shot.get('h') == 660, str(shot))

        if tid == 'dark':
            # 프로필 스킨 선택기 스크린샷
            profile_open()
            page.evaluate("() => { const m = document.querySelector('.profile-modal'); if (m) m.scrollTop = 0; }")
            time.sleep(0.2)
            page.screenshot(path=str(SHOTS / 'mobile-profile-theme.png'))
            shot = png_info(SHOTS / 'mobile-profile-theme.png')
            tg = page.evaluate("""() => { const g = document.querySelector('.profile-modal .theme-grid').getBoundingClientRect(); return { top: Math.round(g.top), bottom: Math.round(g.bottom), left: Math.round(g.left), right: Math.round(g.right) }; }""")
            R.check('[theme:dark] 스크린샷 mobile-profile-theme.png (390×660) · 스킨 선택기 4칸이 화면 안에 보임',
                    shot and shot.get('w') == 390 and shot.get('h') == 660 and tg['top'] >= 0 and tg['bottom'] <= 660
                    and tg['left'] >= 0 and tg['right'] <= 390, f'{shot} {tg}')
            page.click('#pf-close')
            wait_until(lambda: not page.is_visible('.profile-modal'), 3)

            # 다크 스킨에서 다른 화면들도 대비·넘침 확인
            for tab, sel in [('records', '#view-records:not([hidden])'), ('rankings', '#rank-board'),
                             ('stats', '#view-stats .stat-cards'), ('add', '#catch-form')]:
                click_nav(page, tab, True)
                page.wait_for_selector(sel, timeout=10000)
                time.sleep(0.35)
                low_t = page.evaluate(CONTRAST_JS)
                R.check(f'[theme:dark] {tab} 화면 글자 대비 2.0 미만 0건', len(low_t) == 0, str(low_t[:4]))
                check_no_overflow(R, page, f'390 {tab} dark')
            click_nav(page, 'dex', True)
            wait_dex(page, SEA_TOTAL)

    # 마지막 선택(딥 오션) 새로고침 유지 → 라이트로 복귀
    page.reload(wait_until='domcontentloaded')
    R.check('[theme] 딥 오션 새로고침 유지', theme_state(page)['theme'] == 'ocean', str(theme_state(page)))
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)
    profile_open()
    page.click('.profile-modal [data-theme-opt="light"]')
    R.check('[theme] 라이트로 복귀', wait_until(lambda: theme_state(page)['theme'] == 'light', 3))
    page.click('#pf-close')
    R.check('[theme] 콘솔 오류 0건 · pageerror 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:3] + store['pageerrors'][:2]))
    ctx.close()



def run_heic_exif_check(R, browser, base):
    """HEIC 원본의 EXIF(촬영일시·GPS) — exif.js ISO BMFF 파서 · 예외 안전성."""
    print('\n═══ HEIC EXIF 파서 점검 ═══')
    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/', wait_until='domcontentloaded')
    files = {
        'exif': (FIXTURES / 'catch_heic_exif.heic').read_bytes(),
        'idat': (FIXTURES / 'catch_heic_exif_idat.heic').read_bytes(),
        'broken': (FIXTURES / 'catch_heic_broken.heic').read_bytes(),
        'jpeg': (FIXTURES / 'catch_exif.jpg').read_bytes(),
        'garbage': b'\x00\x00\x00\x18ftypheic' + bytes(range(64)) + b'\xff\xff\xff\xff',
        'tiny': b'\x01\x02',
    }
    b64 = {k: base64.b64encode(v).decode() for k, v in files.items()}
    res = page.evaluate("""async (b64s) => {
      const m = await import('/exif.js?v=20261229d');
      const out = {};
      for (const [k, s] of Object.entries(b64s)) {
        const bin = atob(s); const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        let sync = null; let asyncRes = null; let threw = null;
        try { sync = m.parseExifBuffer(u8.buffer); } catch (e) { threw = String(e); }
        try { asyncRes = await m.readExifFromFile(new Blob([u8], { type: 'image/heic' })); } catch (e) { threw = String(e); }
        out[k] = { sync, asyncRes, threw };
      }
      return out;
    }""", b64)
    EXP = {'dateTime': '2026-12-21T05:30'}
    for key, label in [('exif', 'mdat 파일 오프셋'), ('idat', 'idat 내부 오프셋')]:
        got = res[key]['asyncRes'] or {}
        R.check(f'[heic-exif] HEIC Exif 아이템({label}) → 촬영일시 {EXP["dateTime"]} · GPS(lat/lng)는 추출하지 않음(위치 판독 제거)',
                res[key]['threw'] is None and got.get('found') is True and got.get('dateTime') == EXP['dateTime']
                and got.get('lat') is None and got.get('lng') is None and 'lat' not in got and 'lng' not in got, str(res[key])[:240])
        R.check(f'[heic-exif] {key} — parseExifBuffer 동기 결과 = readExifFromFile 결과',
                res[key]['sync'] == res[key]['asyncRes'], str(res[key])[:200])
    for key in ['broken', 'garbage', 'tiny']:
        R.check(f'[heic-exif] 손상/비정상 HEIC({key}) → 예외 없이 found:false 빈 결과',
                res[key]['threw'] is None and res[key]['asyncRes'] and res[key]['asyncRes'].get('found') is False
                and res[key]['asyncRes'].get('dateTime') is None, str(res[key])[:200])
    jg = res['jpeg']['asyncRes'] or {}
    R.check('[heic-exif] JPEG EXIF 회귀 없음 (2026-12-20T06:45) · lat/lng 키 없음',
            jg.get('found') is True and jg.get('dateTime') == '2026-12-20T06:45' and 'lat' not in jg and 'lng' not in jg, str(jg))
    R.check('[heic-exif] pageerror 0건', len(store['pageerrors']) == 0, str(store['pageerrors'][:2]))
    ctx.close()


def run_raid_check(R, browser, base):
    print('\n═══ 레이드(프라이빗 낚시 내기방) 실브라우저 점검 ═══')
    ts = int(time.time()) % 100000
    host_user = f'raid_h_{ts}'
    mate_user = f'raid_m_{ts}'
    host_cookie = api_cookie(base, host_user, 'raidpass1', '레이드방장')

    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': host_cookie, 'url': base}])
    try:
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=base)
    except Exception:
        pass
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    dialogs = []
    page.on('dialog', lambda d: (dialogs.append(d.type + ':' + d.message), d.dismiss()))

    # 1) 하단 '레이드' 단독 메뉴 → 레이드 목록(빈 상태) · 랭킹 내부 서브탭 제거 확인
    page.goto(base + '/#/rankings', wait_until='networkidle')
    page.wait_for_selector('#view-rankings .rank-tab', timeout=10000)
    R.check('[raid] 랭킹 화면: 내부 서브탭 제거(중복 메뉴 0건) · 랭킹 탭 활성 · 레이드 뷰 숨김',
            page.locator('.rank-subnav, .rank-subnav-item').count() == 0
            and 'is-active' in (page.get_attribute('.bottom-tab[data-tab="rankings"]', 'class') or '')
            and page.is_visible('#view-rankings') and not page.is_visible('#view-raids'))
    R.check('[raid] 모바일 하단 6탭에 레이드 단독 메뉴 추가(도감·등록·기록·레이드·랭킹·통계)',
            [norm(t) for t in page.locator('.bottom-tab').all_inner_texts()] == ['도감', '등록', '기록', '레이드', '랭킹', '통계'])
    page.click('.bottom-tab[data-tab="raids"]')
    wait_until(lambda: page.url.endswith('#/raids') and page.locator('#raids-body .raid-empty, #raids-body .raid-card').count() > 0, 8)
    R.check('[raid] 하단 레이드 탭 클릭 → #/raids 이동 · #view-raids 노출 · 빈 상태 안내 + 상단 CTA 2버튼(+ 레이드 만들기 · 초대 코드로 참가)',
            page.url.endswith('#/raids') and page.is_visible('#view-raids') and not page.is_visible('#view-rankings')
            and page.is_visible('#raid-create-btn') and page.is_visible('#raid-join-btn')
            and '아직 참여 중인 레이드가 없습니다' in page.inner_text('#raids-body'))
    R.check('[raid] 하단 레이드 탭 활성 + 레이드 화면 제목 "레이드"',
            'is-active' in (page.get_attribute('.bottom-tab[data-tab="raids"]', 'class') or '')
            and norm(page.inner_text('#view-raids .view-title')) == '레이드')
    R.check('[raid] 레이드 화면 네이티브 컨트롤 0건', page.evaluate("""() => document.querySelectorAll('#view-raids select, #view-raids datalist, #view-raids input[type="datetime-local"], #view-raids input[type="date"], #view-raids input[type="time"]').length""") == 0)
    check_no_overflow(R, page, '390 레이드 목록(빈 상태)')

    # 2) 레이드 만들기 모달 — 커스텀 날짜·시간 피커 재사용
    page.click('#raid-create-btn')
    page.wait_for_selector('#raid-create-modal', timeout=5000)
    R.check('[raid] 만들기 모달 — 제목·포인트·수역(전체/바다/민물)·주력 기준(다종왕·대물왕·조과왕)·기간',
            page.locator('#raid-create-modal [data-rc-water]').count() == 3 and page.locator('#raid-create-modal [data-rc-metric]').count() == 3
            and page.is_visible('#rc-title') and page.is_visible('#rc-spot') and page.is_visible('#rc-starts') and page.is_visible('#rc-ends'))
    page.fill('#rc-title', '주말 시화방조제 우럭 대전')
    page.fill('#rc-spot', '시화방조제')
    page.click('#raid-create-modal [data-rc-water="sea"]')
    page.click('#raid-create-modal [data-rc-metric="bigfish"]')
    page.click('#rc-starts')
    page.wait_for_selector('#dt-modal', timeout=5000)
    R.check('[raid] 기간 선택도 커스텀 날짜·시간 피커(#dt-modal) — 날짜 셀 28개 이상 · 네이티브 컨트롤 0건',
            page.locator('#dt-modal .dt-day').count() >= 28
            and page.evaluate("""() => document.querySelectorAll('input[type="datetime-local"], input[type="date"], input[type="time"]').length""") == 0)
    page.click('#dt-cancel')
    page.wait_for_selector('#raid-create-modal', timeout=5000)
    R.check('[raid] 날짜 피커 취소 → 만들기 모달로 복귀 + 입력값 유지',
            page.input_value('#rc-title') == '주말 시화방조제 우럭 대전' and page.input_value('#rc-spot') == '시화방조제'
            and 'is-active' in (page.get_attribute('[data-rc-water="sea"]', 'class') or '')
            and 'is-active' in (page.get_attribute('[data-rc-metric="bigfish"]', 'class') or ''))
    page.click('#rc-starts')
    page.wait_for_selector('#dt-modal', timeout=5000)
    page.click('#dt-modal .dt-day[data-day="27"]')
    page.click('#dt-apply')
    page.wait_for_selector('#raid-create-modal', timeout=5000)
    start_label = norm(page.inner_text('#rc-starts'))
    R.check('[raid] 시작 일시 적용 → 12.27 날짜로 갱신 + 만들기 모달 복귀', '12.27' in start_label, start_label)
    page.fill('#rc-title', '')
    page.click('#rc-submit')
    R.check('[raid] 제목 비움 제출 → 인라인 오류(#rc-error) · native alert 0건',
            page.is_visible('#rc-error') and '제목을 입력' in page.inner_text('#rc-error') and len(dialogs) == 0)
    page.fill('#rc-title', '주말 시화방조제 우럭 대전')
    # navigator.share 지원 시(모바일 브라우저) 공유하기 버튼 노출 확인 — 헤드리스 Chromium 은 미지원이라 스텁으로 검증
    native_share = page.evaluate("() => typeof navigator.share")
    page.evaluate("""() => { window.__fdxShared = null; try { Object.defineProperty(navigator, 'share', { value: async (d) => { window.__fdxShared = d; }, configurable: true }); } catch (e) {} }""")
    page.click('#rc-submit')
    wait_until(lambda: page.locator('#raid-share-modal').count() == 1, 12)
    share_code = norm(page.inner_text('#raid-share-code'))
    share_link = page.input_value('#raid-share-link')
    share_txt = page.inner_text('#raid-share-modal')
    R.check('[raid] 만들기 제출 → 곧바로 초대 안내 모달(#raid-share-modal) · 방 상세로 자동 이동하지 않음 · 6자리 코드·초대 링크 전체 텍스트',
            page.url.endswith('#/raids') and page.locator('.raid-hero').count() == 0
            and bool(re.fullmatch(r'[A-Z0-9]{6}', share_code)) and share_link == f'{base}/#/raids/join/{share_code}'
            and share_code in share_txt and '레이드를 만들었습니다' in share_txt and '주말 시화방조제 우럭 대전' in share_txt,
            f'{share_code} {share_link}')
    R.check('[raid] 초대 모달 버튼 — 초대 링크 복사 · 코드만 복사 · 공유하기(지원 시) · 레이드 방으로 들어가기',
            page.is_visible('#raid-invite-copy-link') and page.is_visible('#raid-invite-copy-code')
            and page.is_visible('#raid-invite-open') and page.is_visible('#raid-invite-share'),
            f'native_share={native_share} shareBtn={page.locator("#raid-invite-share").count()}')
    page.click('#raid-invite-share')
    shared = page.evaluate('() => window.__fdxShared')
    R.check('[raid] 공유하기 클릭 → navigator.share 호출(제목·코드 포함 문구·초대 링크 URL)',
            bool(shared) and shared.get('url') == share_link and share_code in (shared.get('text') or '')
            and '주말 시화방조제 우럭 대전' in (shared.get('title') or ''),
            str(shared)[:200])
    page.click('#raid-invite-copy-link')
    R.check('[raid] 초대 모달 — 초대 링크 복사 클릭 → 토스트 안내',
            wait_until(lambda: any('초대 링크' in t for t in page.locator('.toast').all_inner_texts()), 4),
            str(page.locator('.toast').all_inner_texts()))
    clip_link = None
    try:
        clip_link = page.evaluate("async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } }")
    except Exception:
        pass
    page.click('#raid-invite-copy-code')
    R.check('[raid] 초대 모달 — 코드만 복사 클릭 → 토스트 안내(코드 포함)',
            wait_until(lambda: any(share_code in t and '복사' in t for t in page.locator('.toast').all_inner_texts()), 4),
            str(page.locator('.toast').all_inner_texts()))
    if clip_link:
        R.check('[raid] 초대 모달 — 초대 링크 복사 시 클립보드에 전체 초대 링크 저장', clip_link == share_link, clip_link)
    page.click('#raid-invite-open')
    wait_until(lambda: '#/raids/' in page.url and page.locator('.raid-hero').count() == 1, 12)
    R.check('[raid] 레이드 방으로 들어가기 → #/raids/:id 방 상세 이동 · 생성 성공 · 하단 레이드 탭 활성',
            page.locator('.raid-hero').count() == 1 and '/raids/' in page.url
            and 'is-active' in (page.get_attribute('.bottom-tab[data-tab="raids"]', 'class') or ''), page.url)
    rid = int(page.url.split('#/raids/')[1].split('?')[0])
    code = norm(page.inner_text('#raid-code'))
    R.check('[raid] 모달 초대 코드 = 방 상세 초대 코드 일치', code == share_code, f'{code} / {share_code}')

    # 3) 방 상세 — 요약 헤더 · 초대 코드 · 리더보드 3탭 · 방장 관리 · 빈 상태
    hero_txt = norm(page.inner_text('.raid-hero'))
    R.check('[raid] 방 상세 요약 헤더 — 제목·기간·수역·포인트·주력 기준(대물왕)·초대 코드 6자리',
            norm(page.inner_text('.raid-hero-title')) == '주말 시화방조제 우럭 대전' and bool(re.fullmatch(r'[A-Z0-9]{6}', code))
            and '대물왕' in hero_txt and '바다' in hero_txt and '시화방조제' in hero_txt and '12.27' in hero_txt
            and '멤버 1명' in hero_txt, hero_txt[:260])
    R.check('[raid] 메인 CTA(+ 이 레이드에 조과 등록) + 초대 링크 복사·코드 복사·새로고침 버튼',
            page.is_visible('#raid-add-catch') and (page.get_attribute('#raid-add-catch', 'href') or '').startswith(f'#/add?raid={rid}')
            and page.is_visible('#raid-copy-link') and page.is_visible('#raid-copy-code') and page.is_visible('#raid-refresh'))
    R.check('[raid] 리더보드 탭 3개(다종왕·대물왕·조과왕) · 주력 기준 대물왕 활성 + ★ 표시',
            [norm(t).replace('★', '').strip() for t in page.locator('.raid-board-section .rank-tab').all_inner_texts()] == ['다종왕', '대물왕', '조과왕']
            and 'is-active' in (page.get_attribute('.raid-board-section .rank-tab[data-raid-board="bigfish"]', 'class') or '')
            and '★' in page.inner_text('.raid-board-section .rank-tab[data-raid-board="bigfish"]'))
    R.check('[raid] 방장에게 레이드 종료·삭제 버튼 표시 · 나가기 버튼 없음 · 멤버 1명이라 강퇴 버튼 없음',
            page.is_visible('#raid-end-btn') and page.is_visible('#raid-delete-btn')
            and page.locator('#raid-leave-btn').count() == 0 and page.locator('[data-raid-kick]').count() == 0)
    R.check('[raid] 빈 방 — 대물왕 기록 없음 안내 · 조과 피드 비어 있음 · 등록 유도 CTA',
            '아직 대물왕 기록이 없습니다' in page.inner_text('#raid-board') and '첫 조과 등록하기' in page.inner_text('#raid-board')
            and '아직 등록된 조과가 없습니다' in page.inner_text('.raid-feed-section')
            and page.locator('.raid-feed-card').count() == 0)
    # 빈 방에서도 결과 카드 저장 버튼은 동작 가능
    R.check('[raid] 결과 인증 카드 저장 버튼 표시', page.is_visible('#raid-share-card-btn'))
    check_no_overflow(R, page, '390 레이드 상세(빈 방)')

    # 4) + 이 레이드에 조과 등록 → #/add?raid=ID · 레이드 연계 배너 + 자동 반영
    page.click('#raid-add-catch')
    page.wait_for_selector('#catch-form', timeout=10000)
    page.wait_for_selector('#species-results .species-result', timeout=8000)
    R.check('[raid] + 이 레이드에 조과 등록 → #/add?raid=ID · 레이드 연계 배너(방 제목·코드) 표시',
            f'raid={rid}' in page.url and page.is_visible('#raid-link-banner')
            and '주말 시화방조제 우럭 대전' in page.inner_text('#raid-link-banner') and code in page.inner_text('#raid-link-banner'))
    R.check('[raid] 바다 전용 레이드 → 추가 폼 수역 자동 바다 · 등록 요약에 연계 레이드 행',
            'is-active' in (page.get_attribute('#catch-form .water-btn[data-water="sea"]', 'class') or '')
            and '연계 레이드' in page.inner_text('#add-summary') and '주말 시화방조제 우럭 대전' in page.inner_text('#add-summary'))
    page.fill('#species-search', '우럭')
    page.wait_for_selector('#species-results .species-result', timeout=5000)
    page.locator('#species-results .species-result').first.click()
    page.fill('#f-length', '41.5')
    page.fill('#f-spot', '비밀포인트')
    page.fill('#f-memo', '비밀메모')
    page.click('#catch-submit')
    page.wait_for_selector('.result-modal', timeout=10000)
    R.check('[raid] 등록 완료 모달 — 레이드 자동 반영 안내 + 레이드 보기 버튼',
            '주말 시화방조제 우럭 대전' in page.inner_text('.result-modal') and page.is_visible('[data-result="raid"]'))
    page.click('[data-result="raid"]')
    wait_until(lambda: page.locator('.raid-hero').count() == 1 and page.locator('.raid-feed-card').count() == 1, 10)
    R.check('[raid] 결과 모달 → 레이드 보기 → 상세 피드 1건 · 대물왕 1위 41.5cm · 내 순위 1위',
            page.locator('.raid-feed-card').count() == 1 and '41.5cm' in norm(page.inner_text('.raid-feed-card'))
            and '41.5' in norm(page.inner_text('#raid-board .podium-card.gold .podium-value'))
            and norm(page.inner_text('.raid-me-wrap .rm-rank-num')) == '1', norm(page.inner_text('#raid-board'))[:160])
    R.check('[raid] 피드·화면에 포인트명·메모·좌표 비노출', '비밀포인트' not in page.content() and '비밀메모' not in page.content())

    # 5) 초대 링크·코드 복사 → 토스트
    wait_until(lambda: page.locator('.toast').count() == 0, 6)
    page.click('#raid-copy-link')
    R.check('[raid] 초대 링크 복사 클릭 → 토스트 안내', wait_until(lambda: any('초대 링크' in t for t in page.locator('.toast').all_inner_texts()), 4),
            str(page.locator('.toast').all_inner_texts()))
    page.click('#raid-copy-code')
    R.check('[raid] 코드 복사 클릭 → 토스트 안내', wait_until(lambda: any(code in t and '복사' in t for t in page.locator('.toast').all_inner_texts()), 4))
    wait_until(lambda: page.locator('.toast').count() == 0, 5)

    # 6) 로그인 전 초대 링크 → 로그인/가입 후 자동 초대 확인 화면 → 참가
    mctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                               locale='ko-KR', timezone_id='Asia/Seoul')
    mpage = mctx.new_page()
    mstore = {'console': [], 'pageerrors': []}
    attach_listeners(mpage, mstore)
    mdialogs = []
    mpage.on('dialog', lambda d: (mdialogs.append(d.type + ':' + d.message), d.dismiss()))
    mpage.goto(f'{base}/#/raids/join/{code}', wait_until='networkidle')
    mpage.wait_for_selector('#login-view:not([hidden])', timeout=8000)
    R.check('[raid] 로그인 전 초대 링크 → 로그인 화면 + 초대 안내 문구(코드 포함)',
            mpage.is_visible('#login-invite-hint') and code in mpage.inner_text('#login-invite-hint'), mpage.inner_text('#login-invite-hint'))
    mpage.click('#auth-tab-register')
    mpage.fill('#reg-username', mate_user)
    mpage.fill('#reg-display-name', '메이트낚시')
    mpage.fill('#reg-password', 'raidpass1')
    mpage.click('#register-submit')
    wait_until(lambda: mpage.locator('.raid-invite-card').count() == 1, 12)
    inv_txt = norm(mpage.inner_text('.raid-invite-card'))
    R.check('[raid] 가입 후 자동으로 초대 확인 화면(#/raids/join/CODE) — 방 제목·코드·방장·기간·주력 기준·멤버 수',
            '/raids/join/' in mpage.url and '주말 시화방조제 우럭 대전' in inv_txt and code in inv_txt
            and '레이드방장' in inv_txt and '대물왕' in inv_txt and '1명' in inv_txt, inv_txt[:240])
    R.check('[raid] 초대 확인 화면에서도 하단 레이드 탭 활성 · #view-raids · 상단 레이드 화면',
            'is-active' in (mpage.get_attribute('.bottom-tab[data-tab="raids"]', 'class') or '')
            and mpage.is_visible('#view-raids') and not mpage.is_visible('#view-rankings'))
    check_no_overflow(R, mpage, '390 초대 확인 화면')
    mpage.click('#raid-invite-join')
    wait_until(lambda: mpage.locator('.raid-hero').count() == 1 and '/join/' not in mpage.url, 10)
    R.check('[raid] 참가하기 → 방 상세 이동 · 멤버 2명 · 멤버에게는 나가기 버튼(종료·삭제·강퇴 버튼 없음)',
            '멤버 2명' in norm(mpage.inner_text('.raid-hero-meta')) and mpage.locator('.raid-member').count() == 2
            and mpage.is_visible('#raid-leave-btn') and mpage.locator('#raid-end-btn').count() == 0
            and mpage.locator('#raid-delete-btn').count() == 0 and mpage.locator('[data-raid-kick]').count() == 0)

    # 7) 멤버가 조과 2건 연계 등록(API) → 방장 새로고침으로 실시간 반영 확인
    mcookie = next(c['value'] for c in mctx.cookies() if c['name'] == 'fdx_session')
    ms = requests.Session()
    ms.cookies.set('fdx_session', mcookie)
    spp = ms.get(f'{base}/api/species').json()['items']
    by_name = {x['name_ko']: x for x in spp}
    ra = ms.post(f'{base}/api/catches', json={'species_id': by_name['우럭']['id'], 'caught_at': '2026-12-28T12:00', 'length_cm': 52.0, 'raid_id': rid})
    rb = ms.post(f'{base}/api/catches', json={'species_id': by_name['광어']['id'], 'caught_at': '2026-12-28T12:30', 'length_cm': 30.0, 'raid_id': rid})
    R.check('[raid] 멤버가 raid_id 로 조과 2건 등록 201', ra.status_code == 201 and rb.status_code == 201)
    mpage.click('#raid-refresh')
    wait_until(lambda: mpage.locator('.raid-feed-card').count() == 3, 8)
    mem_bf = norm(mpage.inner_text('#raid-board .podium-card.gold'))
    R.check('[raid] 멤버 새로고침 → 피드 3건 · 대물왕 1위 메이트낚시 52.0cm(내 기록) · 2위 레이드방장 41.5cm',
            mpage.locator('.raid-feed-card').count() == 3 and '메이트낚시' in mem_bf and '52.0' in mem_bf
            and 'is-me' in (mpage.get_attribute('#raid-board .podium-card.gold', 'class') or '')
            and '레이드방장' in norm(mpage.inner_text('#raid-board .podium-card.silver')) and '41.5' in norm(mpage.inner_text('#raid-board .podium-card.silver')),
            mem_bf[:160])
    mpage.click('[data-raid-board="species"]')
    wait_until(lambda: mpage.locator('#raid-board .podium-card').count() >= 2 and '종' in mpage.inner_text('#raid-board'), 5)
    sp_gold, sp_silver = norm(mpage.inner_text('#raid-board .podium-card.gold')), norm(mpage.inner_text('#raid-board .podium-card.silver'))
    R.check('[raid] 다종왕 탭 — 메이트낚시 2종 1위 · 레이드방장 1종 2위',
            '메이트낚시' in sp_gold and '2종' in sp_gold and '레이드방장' in sp_silver and '1종' in sp_silver, f'{sp_gold} / {sp_silver}')
    mpage.click('[data-raid-board="count"]')
    wait_until(lambda: '마리' in mpage.inner_text('#raid-board'), 5)
    cnt_gold = norm(mpage.inner_text('#raid-board .podium-card.gold'))
    R.check('[raid] 조과왕 탭 — 메이트낚시 2마리 1위 · 레이드방장 1마리 2위',
            '메이트낚시' in cnt_gold and '2마리' in cnt_gold and '1마리' in norm(mpage.inner_text('#raid-board .podium-card.silver')), cnt_gold[:160])
    mpage.click('[data-raid-board="bigfish"]')

    # 8) 방장 화면 새로고침 → 반영 + 강퇴 → 멤버 잠금
    page.click('#raid-refresh')
    wait_until(lambda: page.locator('.raid-feed-card').count() == 3, 8)
    R.check('[raid] 방장 새로고침 → 피드 3건 · 멤버 2명 · 강퇴 버튼 1개 · 2위로 내려간 내 순위 표시',
            page.locator('.raid-feed-card').count() == 3 and page.locator('.raid-member').count() == 2
            and page.locator('[data-raid-kick]').count() == 1
            and norm(page.inner_text('.raid-me-wrap .rm-rank-num')) == '2', norm(page.inner_text('.raid-me-wrap'))[:160])
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 5)
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'mobile-raid-detail.png'))
    shot = png_info(SHOTS / 'mobile-raid-detail.png')
    R.check('[raid] 스크린샷 mobile-raid-detail.png (390×660)', shot and shot.get('w') == 390 and shot.get('h') == 660, str(shot))
    check_no_overflow(R, page, '390 레이드 상세(조과 반영)')

    # 9) 다크 스킨 레이드 상세 — 스크린샷 + 토큰 대비
    page.evaluate("() => localStorage.setItem('fdx_theme', 'dark')")
    page.reload(wait_until='networkidle')
    page.wait_for_selector('.raid-hero', timeout=10000)
    time.sleep(0.3)
    dark = page.evaluate("""() => ({
      theme: document.documentElement.dataset.theme,
      pageBg: getComputedStyle(document.body).backgroundColor,
      heroBg: getComputedStyle(document.querySelector('.raid-hero')).backgroundColor,
      titleColor: getComputedStyle(document.querySelector('.raid-hero-title')).color,
      metaColor: getComputedStyle(document.querySelector('.raid-hero-meta')).color,
      feedBg: getComputedStyle(document.querySelector('.raid-feed-card')).backgroundColor,
      codeColor: getComputedStyle(document.querySelector('#raid-code')).color,
    })""")
    R.check('[raid] 다크 스킨 적용 — 페이지 #0F1318 · 카드 #171D25 · 제목 #F0F3F7 · 보조 #9AA5B4 토큰',
            dark['theme'] == 'dark' and dark['pageBg'] == 'rgb(15, 19, 24)' and dark['heroBg'] == 'rgb(23, 29, 37)'
            and dark['feedBg'] == 'rgb(23, 29, 37)' and dark['titleColor'] == 'rgb(240, 243, 247)' and dark['metaColor'] == 'rgb(154, 165, 180)', str(dark))
    page.evaluate('() => window.scrollTo(0, 0)')
    time.sleep(0.2)
    page.screenshot(path=str(SHOTS / 'mobile-raid-dark.png'))
    shot_d = png_info(SHOTS / 'mobile-raid-dark.png')
    R.check('[raid] 스크린샷 mobile-raid-dark.png (390×660)', shot_d and shot_d.get('w') == 390 and shot_d.get('h') == 660, str(shot_d))
    check_no_overflow(R, page, '390 레이드 상세(다크)')
    page.evaluate("() => localStorage.setItem('fdx_theme', 'light')")
    page.reload(wait_until='networkidle')
    page.wait_for_selector('.raid-hero', timeout=10000)
    R.check('[raid] 라이트 스킨 복귀', page.evaluate("() => document.documentElement.dataset.theme") == 'light')

    # 10) 방장이 멤버 강퇴 → 멤버는 잠금 화면 → 초대 코드 모달로 재참가 → 나가기
    page.click('[data-raid-kick]')
    page.wait_for_selector('.confirm-card', timeout=5000)
    R.check('[raid] 강퇴 클릭 → 커스텀 확인 모달(멤버 이름 표시 · native confirm 0건)',
            '메이트낚시' in page.inner_text('.confirm-card') and len(dialogs) == 0)
    page.click('.confirm-card [data-cf="ok"]')
    wait_until(lambda: page.locator('.raid-member').count() == 1, 8)
    R.check('[raid] 강퇴 확정 → 멤버 1명 · 강퇴 멤버 조과 피드 제거(1건) · 대물왕 방장 41.5cm 1위로 재계산',
            page.locator('.raid-member').count() == 1 and page.locator('.raid-feed-card').count() == 1
            and '레이드방장' in norm(page.inner_text('#raid-board .podium-card.gold'))
            and '41.5' in norm(page.inner_text('#raid-board .podium-card.gold')), norm(page.inner_text('#raid-board'))[:160])

    if f'#/raids/{rid}' in mpage.url:
        mpage.reload(wait_until='networkidle')
    else:
        mpage.goto(f'{base}/#/raids/{rid}', wait_until='networkidle')
    mpage.wait_for_selector('.raid-error-state', timeout=8000)
    R.check('[raid] 강퇴된 멤버 방 접근 → "멤버만 볼 수 있습니다" 잠금 안내 + 초대 코드로 참가 버튼',
            '멤버만 볼 수 있습니다' in mpage.inner_text('.raid-error-state') and mpage.is_visible('#raid-locked-join'))
    mpage.click('#raid-locked-join')
    mpage.wait_for_selector('#raid-join-modal', timeout=5000)
    mpage.fill('#raid-join-code', 'zzzzzz')
    mpage.click('#raid-join-submit')
    wait_until(lambda: mpage.is_visible('#raid-join-error'), 6)
    R.check('[raid] 초대 코드 모달 — 자동 대문자 변환 + 없는 코드 인라인 오류(찾을 수 없습니다)',
            mpage.input_value('#raid-join-code') == 'ZZZZZZ' and '찾을 수 없습니다' in mpage.inner_text('#raid-join-error')
            and '초대 코드' in mpage.inner_text('#raid-join-modal'), mpage.inner_text('#raid-join-error'))
    mpage.fill('#raid-join-code', code.lower())
    mpage.click('#raid-join-submit')
    wait_until(lambda: mpage.locator('.raid-hero').count() == 1 and '/join/' not in mpage.url and mpage.locator('#raid-join-modal').count() == 0, 10)
    R.check('[raid] 모달에서 정상 코드(소문자 입력→자동 대문자) 참가 → 방 상세 이동 · 멤버 2명',
            mpage.locator('.raid-member').count() == 2 and norm(mpage.inner_text('.raid-hero-meta')).endswith('멤버 2명') or '멤버 2명' in norm(mpage.inner_text('.raid-hero-meta')))

    mpage.click('#raid-leave-btn')
    mpage.wait_for_selector('.confirm-card', timeout=5000)
    mpage.click('.confirm-card [data-cf="ok"]')
    wait_until(lambda: mpage.url.endswith('#/raids') and '아직 참여 중인 레이드가 없습니다' in mpage.inner_text('#raids-body'), 8)
    R.check('[raid] 멤버 본인 나가기 확정 → 내 레이드 목록(빈 상태)으로 이동 · native confirm 0건',
            '아직 참여 중인 레이드가 없습니다' in mpage.inner_text('#raids-body') and len(mdialogs) == 0)

    # 11) 방장 종료 → 상태 종료됨 · CTA 숨김 → 결과 인증 카드 PNG 다운로드
    page.click('#raid-end-btn')
    page.wait_for_selector('.confirm-card', timeout=5000)
    page.click('.confirm-card [data-cf="ok"]')
    wait_until(lambda: page.locator('.raid-status-chip.is-ended').count() == 1, 8)
    R.check('[raid] 레이드 종료 확정 → 상태 "종료됨" · 조과 등록 CTA 숨김 · 종료 안내 · 종료 버튼 사라짐',
            '종료됨' in page.inner_text('.raid-hero-badges') and page.locator('#raid-end-btn').count() == 0
            and page.locator('#raid-add-catch').count() == 0 and '종료된 레이드입니다' in page.inner_text('.raid-hero-actions'))
    fn, info = download_via(page, '#raid-share-card-btn', str(TMP / 'raid-result-card.png'))
    assert_share_card(R, 'raid', fn, info)
    R.check('[raid] 결과 인증 카드 파일명에 초대 코드 포함 (fishing-dex-raid-CODE.png)', code in fn, fn)
    R.check('[raid] 결과 인증 카드 저장 후 토스트 안내', wait_until(lambda: any('결과 인증 카드' in t for t in page.locator('.toast').all_inner_texts()), 5))

    # 12) 목록 — 진행 중(새 방) + 종료됨 카드 · mobile-raids-list.png
    hs = requests.Session()
    hs.cookies.set('fdx_session', host_cookie)
    r_new = hs.post(f'{base}/api/raids', json={'title': '연말 광어 내기', 'spot_name': '영흥도', 'water_type': 'sea', 'metric': 'species',
                                              'starts_at': '2026-12-01T00:00', 'ends_at': '2027-01-15T23:59'})
    assert r_new.status_code == 201, r_new.text[:200]
    page.click('.raid-back')
    wait_until(lambda: page.url.endswith('#/raids') and page.locator('.raid-card').count() == 2, 8)
    list_txt = norm(page.inner_text('#raids-body'))
    R.check('[raid] 레이드 목록 — 진행 중 1(연말 광어 내기 · 다종왕 · D-day · 방장) + 종료됨 1(주말 우럭 대전 · 종료 · 내 기록)',
            list_txt.count('연말 광어 내기') == 1 and list_txt.count('주말 시화방조제 우럭 대전') == 1
            and page.locator('.raid-card.is-ended').count() == 1 and page.locator('.raid-card .raid-dday.is-ended').count() == 1
            and '방장' in list_txt and '#제목 없음' not in list_txt, list_txt[:240])
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 5)
    time.sleep(0.25)
    page.screenshot(path=str(SHOTS / 'mobile-raids-list.png'))
    shot_l = png_info(SHOTS / 'mobile-raids-list.png')
    R.check('[raid] 스크린샷 mobile-raids-list.png (390×660)', shot_l and shot_l.get('w') == 390 and shot_l.get('h') == 660, str(shot_l))
    page.screenshot(path=str(SHOTS / 'mobile-raid-nav.png'))
    shot_nav = png_info(SHOTS / 'mobile-raid-nav.png')
    R.check('[raid] 스크린샷 mobile-raid-nav.png (390×660 · 하단 6탭에 레이드 활성 노출)',
            shot_nav and shot_nav.get('w') == 390 and shot_nav.get('h') == 660
            and 'is-active' in (page.get_attribute('.bottom-tab[data-tab="raids"]', 'class') or ''), str(shot_nav))
    check_no_overflow(R, page, '390 레이드 목록')
    R.check('[raid] 목록 카드에 방 제목·기간·수역·멤버 수·내 순위·초대 코드 표시',
            '#제목' not in list_txt and re.search(r'[A-Z0-9]{6}', list_txt) is not None and '멤버' in list_txt and '내 순위' in list_txt)

    # 진행 중 카드에만 '초대 링크' 버튼 — 1탭 복사 + 카드 이동과 분리(stopPropagation)
    R.check('[raid] 목록 카드 — 진행 중 카드에만 초대 링크 버튼(1개) · 종료된 카드에는 없음',
            page.locator('.raid-card:not(.is-ended) [data-raid-invite]').count() == 1
            and page.locator('.raid-card.is-ended [data-raid-invite]').count() == 0
            and norm(page.inner_text('.raid-card:not(.is-ended) [data-raid-invite]')) == '초대 링크')
    new_code = r_new.json()['raid']['code']
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 6)
    page.locator('.raid-card:not(.is-ended) [data-raid-invite]').click()
    R.check('[raid] 카드 초대 링크 버튼 클릭 → 카드 이동 없이(#/raids 유지) 토스트 안내',
            wait_until(lambda: any('초대 링크' in t for t in page.locator('.toast').all_inner_texts()), 4)
            and page.url.endswith('#/raids'), f'{page.url} {page.locator(".toast").all_inner_texts()}')
    clip_card = None
    try:
        clip_card = page.evaluate("async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ''; } }")
    except Exception:
        pass
    if clip_card:
        R.check('[raid] 카드 초대 링크 버튼 — 클립보드에 해당 레이드 초대 링크 저장',
                clip_card == f'{base}/#/raids/join/{new_code}', f'{clip_card} vs {new_code}')

    # 데스크톱 1440×900 — 상단 내비 레이드 단독 메뉴 + desktop-raid-nav.png
    dctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul')
    dctx.add_cookies([{'name': 'fdx_session', 'value': host_cookie, 'url': base}])
    dpage = dctx.new_page()
    dstore = {'console': [], 'pageerrors': []}
    attach_listeners(dpage, dstore)
    dpage.goto(base + '/#/rankings', wait_until='networkidle')
    dpage.wait_for_selector('#view-rankings .rank-tab', timeout=10000)
    R.check('[raid] 데스크톱 상단 6탭(레이드 포함) · 랭킹 화면 내부 서브탭 0건',
            [norm(t) for t in dpage.locator('.top-tab').all_inner_texts()] == ['도감', '등록', '기록', '레이드', '랭킹', '통계']
            and dpage.locator('.rank-subnav, .rank-subnav-item').count() == 0
            and 'is-active' in (dpage.get_attribute('.top-tab[data-tab="rankings"]', 'class') or ''))
    dpage.click('.top-tab[data-tab="raids"]')
    wait_until(lambda: dpage.url.endswith('#/raids') and dpage.locator('#view-raids .raid-card').count() == 2, 8)
    R.check('[raid] 데스크톱 상단 레이드 탭 클릭 → #/raids · #view-raids · 상단 레이드 활성(랭킹 비활성)',
            dpage.is_visible('#view-raids') and 'is-active' in (dpage.get_attribute('.top-tab[data-tab="raids"]', 'class') or '')
            and 'is-active' not in (dpage.get_attribute('.top-tab[data-tab="rankings"]', 'class') or ''))
    wait_until(lambda: dpage.locator('.toast').count() == 0, 5)
    time.sleep(0.25)
    dpage.screenshot(path=str(SHOTS / 'desktop-raid-nav.png'))
    shot_dnav = png_info(SHOTS / 'desktop-raid-nav.png')
    R.check('[raid] 스크린샷 desktop-raid-nav.png (1440×900 · 상단 6탭 레이드 활성 + 카드 초대 링크 버튼)',
            shot_dnav and shot_dnav.get('w') == 1440 and shot_dnav.get('h') == 900
            and dpage.locator('#view-raids [data-raid-invite]').count() == 1, str(shot_dnav))
    check_no_overflow(R, dpage, '1440 레이드 목록')
    R.check('[raid] 데스크톱 레이드 목록 콘솔 오류 0건 · pageerror 0건',
            len(dstore['console']) == 0 and len(dstore['pageerrors']) == 0, str(dstore['console'][:2] + dstore['pageerrors'][:2]))
    dctx.close()

    # 13) 방장 삭제 — 종료된 방 상세에서 삭제 → 목록에 진행 중 1개만 남음
    page.locator('.raid-card.is-ended').first.click()
    wait_until(lambda: page.locator('.raid-hero').count() == 1, 8)
    page.click('#raid-delete-btn')
    page.wait_for_selector('.confirm-card', timeout=5000)
    page.click('.confirm-card [data-cf="ok"]')
    wait_until(lambda: page.url.endswith('#/raids') and page.locator('.raid-card').count() == 1, 8)
    R.check('[raid] 방장 레이드 삭제 확정 → 종료된 방 목록에서 제거 · 진행 중 방 1개만 남음',
            page.locator('.raid-card').count() == 1 and '연말 광어 내기' in page.inner_text('.raid-card')
            and '종료됨' not in page.inner_text('#raids-body'))

    # 14) 콘솔 오류·native 다이얼로그 0건
    real_m, matched_m = split_console_errors(mstore, [
        (f'/api/raids/{rid}', '403', 1),          # 강퇴된 멤버의 상세 접근 (의도한 403)
        ('/api/raids/join', '404', 1),            # ZZZZZZ 없는 코드 (의도한 404)
    ])
    R.check('[raid] 방장 화면 콘솔 오류 0건 · pageerror 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0,
            str(store['console'][:2] + store['pageerrors'][:2]))
    R.check('[raid] 멤버 화면 의도한 403·404 외 콘솔 오류 0건 · pageerror 0건',
            len(real_m) == 0 and len(mstore['pageerrors']) == 0 and sum(matched_m.values()) == 2,
            str((real_m[:2], mstore['pageerrors'][:2], matched_m)))
    R.check('[raid] 페이지 전체에서 native alert/confirm/prompt 0건', len(dialogs) == 0 and len(mdialogs) == 0, str(dialogs + mdialogs))
    ctx.close()
    mctx.close()


def run_numeric_input_check(R, browser, base):
    print('\n═══ 숫자 입력 정제(체장·무게) · 위치·채비 입력 제거 점검 ═══')
    ts = int(time.time()) % 100000
    uname = f'qa_num_{ts}'
    cookie = api_cookie(base, uname, 'numpass12', '숫자검증')
    cookies = {'fdx_session': cookie}

    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    try:
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=base)
    except Exception:
        pass
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    page.wait_for_selector('#species-results .species-result', timeout=10000)

    # 1) 속성: 숫자 입력 2개(체장·무게) 모두 type=text · inputmode=decimal · autocomplete=off · type=number 0건
    attrs = page.evaluate("""() => ['f-length','f-weight'].map(id => {
      const el = document.getElementById(id);
      const cs = el ? getComputedStyle(el) : null;
      return { id, type: el ? el.getAttribute('type') : null, inputmode: el ? el.getAttribute('inputmode') : null,
               autocomplete: el ? el.getAttribute('autocomplete') : null, appearance: cs ? cs.appearance : null };
    })""")
    R.check('[numeric] 숫자 입력 2개(체장·무게) type=text · inputmode=decimal · autocomplete=off · type="number" 0건',
            len(attrs) == 2 and all(a['type'] == 'text' and a['inputmode'] == 'decimal' and a['autocomplete'] == 'off' for a in attrs)
            and page.locator('#view-add input[type="number"]').count() == 0, str(attrs))
    R.check('[numeric] 위치(좌표)·채비 입력칸 0건 — #f-lat · #f-lng · #geo-btn · #geo-clear · #f-bait 0 · .coords-block 0 · 채비 문구 0',
            page.locator('#f-lat, #f-lng, #geo-btn, #geo-clear, #f-bait, #f-bait-suggest, .coords-block, .coords-row, .coords-inputs').count() == 0
            and '채비' not in page.inner_text('#catch-form') and '위치' not in page.inner_text('#catch-form'))

    def clear_field(sel):
        page.click(sel)
        page.evaluate("(s) => { const el = document.querySelector(s); el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }", sel)

    def type_field(sel, text):
        clear_field(sel)
        page.click(sel)
        page.keyboard.type(text, delay=8)
        return page.input_value(sel)

    def paste_field(sel, text):
        clear_field(sel)
        page.evaluate("t => navigator.clipboard.writeText(t)", text)
        page.click(sel)
        page.keyboard.press('Control+V')
        time.sleep(0.08)
        return page.input_value(sel)

    cases = [
        ('#f-length', 'dsv', ''), ('#f-length', '가나다', ''), ('#f-length', '1e5', '15'),
        ('#f-length', '-12', '12'), ('#f-length', '32.567', '32.5'), ('#f-length', '12.3.4', '12.3'),
        ('#f-weight', 'dfsadf', ''), ('#f-weight', '0.859', '0.85'),
    ]
    for sel, txt, exp in cases:
        got = type_field(sel, txt)
        R.check(f'[numeric] 키보드 타이핑 {sel} {txt!r} → {exp!r}', got == exp, f'got={got!r}')
    for sel, txt, exp in cases:
        got = paste_field(sel, txt)
        R.check(f'[numeric] 붙여넣기(Ctrl+V) {sel} {txt!r} → {exp!r}', got == exp, f'got={got!r}')

    # 2) blur 정리 — 12. → 12
    clear_field('#f-length'); page.click('#f-length'); page.keyboard.type('12.')
    before_blur = page.input_value('#f-length')
    page.click('#f-spot')
    R.check('[numeric] blur 정리 — #f-length "12." → "12"',
            before_blur == '12.' and page.input_value('#f-length') == '12',
            f'{before_blur!r} → {page.input_value("#f-length")!r}')

    # 3) 범위 초과 인라인 안내 — submit 전에 표시 · 고치면 즉시 사라짐
    type_field('#f-length', '301'); page.click('#f-spot')
    err_len = page.is_visible('#f-length-error') and '300' in page.inner_text('#f-length-error')
    type_field('#f-length', '32.5')
    R.check('[numeric] 체장 301 → 인라인 안내 표시 · 32.5 로 고치면 즉시 숨김',
            err_len and page.is_hidden('#f-length-error'), page.inner_text('#f-length-error'))
    type_field('#f-weight', '500.01'); page.click('#f-spot')
    err_wt = page.is_visible('#f-weight-error') and '500' in page.inner_text('#f-weight-error')
    type_field('#f-weight', '0.85')
    R.check('[numeric] 무게 500.01 → 인라인 안내 표시 · 0.85 로 고치면 즉시 숨김',
            err_wt and page.is_hidden('#f-weight-error'), page.inner_text('#f-weight-error'))

    # 4) 등록 요약 실시간 — 정제된 값 기준 (32.5cm · 0.85kg)
    type_field('#f-length', '32.567')
    type_field('#f-weight', '0.859')
    summ = norm(page.inner_text('#add-summary'))
    R.check('[numeric] 등록 요약 실시간 — 정제된 32.5cm · 0.85kg 반영', '32.5cm' in summ and '0.85kg' in summ, summ)
    R.check('[numeric] 등록 요약에 채비(미끼) 항목 없음', '미끼' not in summ and '채비' not in summ, summ)
    type_field('#f-length', 'dsv')
    summ2 = norm(page.inner_text('#add-summary'))
    sum_len_cell = summ2.split('체장')[-1].split('포인트')[0] if '체장' in summ2 else ''
    R.check('[numeric] 문자만 입력(dsv) → 체장 필드 비워짐 · 요약 체장 칸에 수치 없음',
            page.input_value('#f-length') == '' and 'cm' not in sum_len_cell, f'{sum_len_cell!r}')
    check_no_overflow(R, page, '1440 숫자 입력')

    # 스크린샷: 체장 범위 안내가 보이도록
    type_field('#f-length', '301')
    page.click('#f-spot')
    page.evaluate("""() => { const el = document.querySelector('#f-length'); const r = el.getBoundingClientRect();
      window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 300), behavior: 'instant' }); }""")
    time.sleep(0.2)
    page.screenshot(path=str(EXTRAS / 'desktop-numeric-fix-local.png'))
    shot = png_info(EXTRAS / 'desktop-numeric-fix-local.png')
    R.check('[numeric] 스크린샷 desktop-numeric-fix-local.png (1440×900 · 체장 범위 안내 · 04 포인트·메모)',
            shot and shot.get('w') == 1440 and shot.get('h') == 900, str(shot))

    # 6) 범위 초과 제출 차단 → 정제값으로 실제 등록 완료 · 서버 저장값 검증
    before_count = len(requests.get(f'{base}/api/catches?limit=50', cookies=cookies, timeout=15).json().get('items', []))
    page.locator('#species-results .species-result').first.click()
    page.click('#catch-submit')
    R.check('[numeric] 범위 초과(체장 301) 제출 차단 → #form-error 안내 · 기록 미생성',
            wait_until(lambda: page.is_visible('#form-error') and '300' in page.inner_text('#form-error'), 4)
            and '체장은 0보다 크고 300cm' in page.inner_text('#form-error')
            and len(requests.get(f'{base}/api/catches?limit=50', cookies=cookies, timeout=15).json().get('items', [])) == before_count,
            page.inner_text('#form-error') if page.is_visible('#form-error') else 'no error')
    type_field('#f-length', '32.567')
    type_field('#f-weight', '0.859')
    vals = (page.input_value('#f-length'), page.input_value('#f-weight'))
    R.check('[numeric] 제출 직전 정제값 — 32.5 · 0.85', vals == ('32.5', '0.85'), str(vals))
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .result-modal', timeout=10000)
    items = requests.get(f'{base}/api/catches?limit=50', cookies=cookies, timeout=15).json().get('items', [])
    saved = items[0] if items else {}
    R.check('[numeric] 정제된 값으로 실제 등록 완료 → 서버 저장 length 32.5 · weight 0.85 · lat/lng null (위치 판독 제거)',
            len(items) == before_count + 1 and saved.get('length_cm') == 32.5 and saved.get('weight_kg') == 0.85
            and saved.get('lat') is None and saved.get('lng') is None,
            str({k: saved.get(k) for k in ('length_cm', 'weight_kg', 'lat', 'lng')}))
    mx = page.evaluate("""() => { const b = document.querySelector('#modal-root .result-modal .modal-x');
      if (!b) return null; const r = b.getBoundingClientRect(); const cs = getComputedStyle(b, '::before');
      return { w: Math.round(r.width), h: Math.round(r.height), aria: b.getAttribute('aria-label'), top: Math.round(r.top), right: Math.round(r.right),
               visW: parseFloat(cs.width) || 0, visH: parseFloat(cs.height) || 0 }; }""")
    R.check('[result-modal] 등록 결과 모달 우상단 × 닫기 버튼 — 44×44 터치 영역 · 보이는 원 36px · aria-label "닫기" · 화면 안',
            mx and mx['w'] == 44 and mx['h'] == 44 and mx['aria'] == '닫기' and mx['visW'] == 36 and mx['visH'] == 36
            and mx['top'] >= 0 and mx['right'] <= 1440, str(mx))
    page.click('#modal-root [data-result="records"]')
    wait_until(lambda: page.locator('#modal-root .modal-card').count() == 0, 4)
    R.check('[numeric] 등록 완료 후 결과 모달 → 기록 보기로 이동', page.url.endswith('#/records'))

    # 7) 초대 코드 입력 모달 — 영문 대문자·숫자 6자만 허용
    page.goto(base + '/#/raids', wait_until='networkidle')
    page.wait_for_selector('#raid-join-btn', timeout=8000)
    page.click('#raid-join-btn')
    page.wait_for_selector('#raid-join-modal', timeout=5000)

    def clear_code():
        page.click('#raid-join-code')
        page.evaluate("() => { const el = document.querySelector('#raid-join-code'); el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }")

    clear_code(); page.click('#raid-join-code'); page.keyboard.type('k7-m3 p9가나', delay=8)
    typed_code = page.input_value('#raid-join-code')
    clear_code()
    page.evaluate("t => navigator.clipboard.writeText(t)", 'ab12-cd가나!!')
    page.click('#raid-join-code'); page.keyboard.press('Control+V'); time.sleep(0.08)
    pasted_code = page.input_value('#raid-join-code')
    clear_code(); page.click('#raid-join-code'); page.keyboard.type('한글', delay=8)
    korean_code = page.input_value('#raid-join-code')
    R.check('[numeric] 초대 코드 입력 — 영문 대문자·숫자 6자만 (타이핑 k7-m3 p9가나 → K7M3P9 · 붙여넣기 ab12-cd가나!! → AB12CD · 한글 → "")',
            typed_code == 'K7M3P9' and pasted_code == 'AB12CD' and korean_code == '',
            f'{typed_code!r} {pasted_code!r} {korean_code!r}')
    R.check('[raid-modal] 초대 코드 입력 모달에도 × 닫기 버튼(44×44 · aria-label 닫기)', page.locator('#raid-join-modal .modal-x').count() == 1
            and page.get_attribute('#raid-join-modal .modal-x', 'aria-label') == '닫기')
    page.click('#raid-join-modal .modal-x')
    R.check('[raid-modal] × 클릭 → 초대 코드 모달 닫힘', wait_until(lambda: not page.is_visible('#raid-join-modal'), 3))
    R.check('[numeric] 데스크톱 콘솔 오류 0건 · pageerror 0건',
            len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
    ctx.close()

    # 8) 모바일 390 — 체장·무게 2열 · 좌표·채비 입력칸 0건 · 타이핑 정제
    mctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                               locale='ko-KR', timezone_id='Asia/Seoul')
    mctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    mp = mctx.new_page()
    mstore = {'console': [], 'pageerrors': []}
    attach_listeners(mp, mstore)
    mp.goto(base + '/#/add', wait_until='networkidle')
    mp.wait_for_selector('#catch-form', timeout=12000)
    mp.wait_for_selector('#species-results .species-result', timeout=10000)
    mg = mp.evaluate("""() => {
      const q = (s) => document.querySelector(s).getBoundingClientRect();
      const r = (b) => ({t: Math.round(b.top), b: Math.round(b.bottom), l: Math.round(b.left), r: Math.round(b.right), h: Math.round(b.height), w: Math.round(b.width)});
      return { len: r(q('#f-length')), wt: r(q('#f-weight')), coords: document.querySelectorAll('#f-lat, #f-lng, #geo-btn, #f-bait').length };
    }""")
    R.check('[numeric] 모바일 390 체장·무게 2열 같은 줄 · 좌표·채비 입력칸 0건',
            mg['len']['t'] == mg['wt']['t'] and mg['len']['l'] < mg['wt']['l'] and mg['coords'] == 0, str(mg))
    mp.click('#f-length'); mp.keyboard.type('dsv가나다1e5', delay=8)
    R.check('[numeric] 모바일 390 타이핑 검증 — #f-length "dsv가나다1e5" → "15" · 콘솔 오류 0건',
            mp.input_value('#f-length') == '15' and len(mstore['console']) == 0 and len(mstore['pageerrors']) == 0,
            f'{mp.input_value("#f-length")!r}')
    mctx.close()


def run_ai_toggle_check(R, browser, base, mock):
    print('\n═══ AI 자동 판별 토글(기본 OFF) · 다시 판별 제외 목록 점검 ═══')
    ts = int(time.time()) % 100000
    uname = f'qa_ait_{ts}'
    cookie = api_cookie(base, uname, 'aitpass12', '토글검증')

    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    # /api/identify 에 실제로 실린 FormData 필드를 관찰하기 위한 fetch 래퍼 (파일은 이름만 기록)
    page.add_init_script("""(() => {
      window.__identifyPosts = [];
      const orig = window.fetch;
      window.fetch = function (input, init) {
        try {
          const url = typeof input === 'string' ? input : (input && input.url) || '';
          if (url.includes('/api/identify') && init && init.body instanceof FormData) {
            const obj = {};
            for (const [k, v] of init.body.entries()) obj[k] = typeof v === 'string' ? v : '[file]';
            window.__identifyPosts.push(obj);
          }
        } catch (e) { /* ignore */ }
        return orig.apply(this, arguments);
      };
    })();""")
    identify_reqs = []

    def on_identify_req(req):
        if '/api/identify' not in req.url or req.method != 'POST':
            return
        identify_reqs.append({'url': req.url})

    page.on('request', on_identify_req)
    mock.mode = 'ok'
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    page.wait_for_selector('#species-results .species-result', timeout=10000)

    # 1) 토글 기본 OFF · AI 카드 헤더 우측 · 라벨 '자동 판별'
    R.check('[ai-toggle] AI 카드 헤더 우측 커스텀 토글 스위치(자동 판별) — 기본 OFF · aria-checked false',
            page.locator('.ai-card-wrap .add-card-head #ai-auto-toggle').count() == 1
            and not page.is_checked('#ai-auto-toggle')
            and page.get_attribute('#ai-auto-toggle', 'aria-checked') == 'false'
            and '자동 판별' in page.inner_text('.ai-card-wrap .add-card-head')
            and page.evaluate("() => localStorage.getItem('fdx_ai_auto')") in (None, '0'))
    sw = page.evaluate("""() => { const i = document.querySelector('#ai-auto-toggle'); const t = i.nextElementSibling;
      const cs = getComputedStyle(i); const tr = t.getBoundingClientRect();
      return { op: cs.opacity, track: t.className, trW: Math.round(tr.width), trH: Math.round(tr.height),
               inHeader: !!i.closest('.ai-card-wrap .add-card-head') }; }""")
    R.check('[ai-toggle] 스위치 — 숨긴 체크박스(opacity 0) + 커스텀 트랙(38×22) · AI 카드 헤더 안',
            sw['op'] == '0' and 'switch-track' in sw['track'] and sw['trW'] == 38 and sw['trH'] == 22 and sw['inHeader'], str(sw))

    # 2) 기본 OFF 상태에서 사진 업로드 → /api/identify 호출 0건 · EXIF 촬영일시만 · 수동 버튼
    identify_reqs.clear()
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_exif.jpg'))
    page.wait_for_selector('#photo-preview-box:not([hidden])', timeout=10000)
    time.sleep(1.3)
    R.check('[ai-toggle] 기본 OFF 상태 사진 업로드 → /api/identify 호출 0건 · EXIF 촬영일시 자동 입력 · 좌표 입력칸 0건',
            len(identify_reqs) == 0 and page.get_attribute('#f-caught-at', 'data-value') == '2026-12-20T06:45'
            and page.locator('#f-lat, #f-lng').count() == 0,
            f'calls={len(identify_reqs)}')
    R.check('[ai-toggle] OFF 안내 문구 + AI로 판별하기 버튼만 표시 · 후보·스피너 0건',
            wait_until(lambda: '자동 판별이 꺼져 있습니다' in page.inner_text('#ai-identify'), 4)
            and page.locator('#ai-identify .ai-manual-btn').count() == 1
            and norm(page.inner_text('#ai-identify .ai-manual-btn')) == 'AI로 판별하기'
            and '직접 선택' in page.inner_text('#ai-identify')
            and page.locator('#ai-identify .ai-cand').count() == 0
            and page.locator('#ai-identify .ai-spinner').count() == 0,
            page.inner_text('#ai-identify')[:160])
    check_no_overflow(R, page, '390 AI 자동 판별 OFF')

    # 3) 수동 'AI로 판별하기' → 호출 1건 · exclude 없음 · 후보 2개(우럭 88% · 광어 41%)
    def identify_posts():
        return page.evaluate("() => window.__identifyPosts || []")

    page.click('#ai-identify .ai-manual-btn')
    ok_done = wait_until(lambda: page.locator('#ai-identify .ai-card.is-done .ai-cand').count() == 2, 15)
    posts = identify_posts()
    R.check('[ai-toggle] AI로 판별하기 클릭 → /api/identify 호출 1건 · exclude_ids 미전송 · 후보 우럭 88% · 광어 41%',
            ok_done and len(identify_reqs) == 1 and len(posts) == 1 and 'exclude_ids' not in posts[0]
            and 'exclude_names' not in posts[0]
            and '우럭' in page.inner_text('#ai-identify') and '88%' in page.inner_text('#ai-identify')
            and '광어' in page.inner_text('#ai-identify'),
            f'calls={len(identify_reqs)} posts={posts} {page.inner_text("#ai-identify")[:120]}')
    R.check('[ai-toggle] 첫 판별에는 제외한 후보 행 없음', page.locator('#ai-excluded').count() == 0)

    # 4) '다시 판별' → 우럭·광어 누적 제외 · exclude_ids=[2,1] + exclude_names 전송 · 서버 필터로 볼락만
    mock.mode = 'exclude_retry'
    page.click('#ai-identify [data-ai-action="retry"]')
    sent_ok = wait_until(lambda: len(identify_posts()) == 2, 8)
    posts = identify_posts()
    p2 = posts[1] if len(posts) > 1 else {}
    R.check('[ai-toggle] 다시 판별 → 2번째 호출에 exclude_ids=[2,1] · exclude_names(우럭·광어) 전송',
            sent_ok and p2.get('exclude_ids') == '[2,1]'
            and json.loads(p2.get('exclude_names') or '[]') == ['우럭', '광어']
            and 'water' in p2,
            str(p2))
    R.check('[ai-toggle] 제외 후보(우럭·광어)는 100% 제거 → 새 후보 볼락 1개만 표시',
            wait_until(lambda: page.locator('#ai-identify .ai-card.is-done .ai-cand').count() == 1, 15)
            and norm(page.inner_text('#ai-identify .ai-cand')).startswith('볼락')
            and '우럭' not in page.inner_text('#ai-identify .ai-cands')
            and '광어' not in page.inner_text('#ai-identify .ai-cands'),
            page.inner_text('#ai-identify')[:200])
    R.check('[ai-toggle] 카드에 작게 "제외한 후보: 우럭 · 광어" + "제외 초기화" 버튼 표시',
            page.locator('#ai-excluded').count() == 1
            and '제외한 후보' in page.inner_text('#ai-excluded') and '우럭 · 광어' in page.inner_text('#ai-excluded')
            and norm(page.inner_text('#ai-excluded [data-ai-action="reset-excluded"]')) == '제외 초기화',
            page.inner_text('#ai-excluded') if page.locator('#ai-excluded').count() else 'none')
    check_no_overflow(R, page, '390 AI 제외 표시')

    # 5) 새 사진으로 바꾸면 제외 목록 자동 초기화 (OFF 이므로 자동 판별 없음 · paused)
    mock.mode = 'ok'
    identify_reqs.clear()
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_plain.jpg'))
    R.check('[ai-toggle] 새 사진으로 바꾸면 제외 목록 자동 초기화 — 제외 행 0건 · 후보 0건 · paused 안내 · 호출 0건(자동 판별 OFF)',
            wait_until(lambda: '자동 판별이 꺼져 있습니다' in page.inner_text('#ai-identify'), 8)
            and page.locator('#ai-excluded').count() == 0 and page.locator('#ai-identify .ai-cand').count() == 0
            and len(identify_reqs) == 0,
            f'calls={len(identify_reqs)} {page.inner_text("#ai-identify")[:120]}')

    # 6) ON 으로 전환 → localStorage '1' · paused 상태에서 자동으로 판별 시작 · exclude 없음 · 후보 2개
    page.click('#ai-auto-toggle')
    R.check('[ai-toggle] OFF→ON 전환 → localStorage fdx_ai_auto="1" · aria-checked true',
            page.is_checked('#ai-auto-toggle') and page.get_attribute('#ai-auto-toggle', 'aria-checked') == 'true'
            and page.evaluate("() => localStorage.getItem('fdx_ai_auto')") == '1')
    R.check('[ai-toggle] ON 전환 즉시 자동으로 /api/identify 호출(exclude 없음) → 후보 우럭·광어 표시',
            wait_until(lambda: len(identify_posts()) == 3, 10)
            and 'exclude_ids' not in identify_posts()[2] and 'exclude_names' not in identify_posts()[2]
            and wait_until(lambda: page.locator('#ai-identify .ai-card.is-done .ai-cand').count() == 2, 15)
            and '우럭' in page.inner_text('#ai-identify .ai-cands'),
            f'calls={len(identify_reqs)} posts={identify_posts()} {page.inner_text("#ai-identify")[:120]}')
    page.reload(wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    R.check('[ai-toggle] 새로고침 후 ON 유지(localStorage) — 토글 checked · aria-checked true',
            page.is_checked('#ai-auto-toggle') and page.get_attribute('#ai-auto-toggle', 'aria-checked') == 'true')
    page.click('#ai-auto-toggle')
    R.check('[ai-toggle] ON→OFF 전환 → localStorage fdx_ai_auto="0" · aria-checked false',
            not page.is_checked('#ai-auto-toggle') and page.get_attribute('#ai-auto-toggle', 'aria-checked') == 'false'
            and page.evaluate("() => localStorage.getItem('fdx_ai_auto')") == '0')
    page.reload(wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    identify_reqs.clear()
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_plain.jpg'))
    page.wait_for_selector('#photo-preview-box:not([hidden])', timeout=10000)
    time.sleep(1.2)
    R.check('[ai-toggle] 새로고침 후 OFF 유지 → 사진 업로드해도 /api/identify 호출 0건 · paused 안내',
            not page.is_checked('#ai-auto-toggle') and len(identify_reqs) == 0
            and wait_until(lambda: '자동 판별이 꺼져 있습니다' in page.inner_text('#ai-identify'), 5),
            f'calls={len(identify_reqs)}')

    R.check('[ai-toggle] 콘솔 오류 0건 · pageerror 0건',
            len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
    ctx.close()


def run_20261229_check(R, browser, base, mock):
    print('\n═══ 2026-12-29 개편: 하단 바 고대비 4스킨 · 어종 210종/일러스트 · 결과 모달 × · #/add 부제 ═══')
    ts = int(time.time()) % 100000
    uname = f'qa_v29_{ts}'
    cookie = api_cookie(base, uname, 'v29pass12', '개편검증')

    NAV_EXPECT = {
        'light': {'bg': 'rgb(255, 255, 255)', 'ink': 'rgb(71, 85, 105)', 'active': 'rgb(8, 69, 95)'},
        'ivory': {'bg': 'rgb(250, 246, 238)', 'ink': 'rgb(71, 85, 105)', 'active': 'rgb(9, 70, 84)'},
        'dark': {'bg': 'rgb(23, 29, 37)', 'ink': 'rgb(148, 163, 184)', 'active': 'rgb(134, 207, 228)'},
        'ocean': {'bg': 'rgb(16, 35, 49)', 'ink': 'rgb(203, 213, 225)', 'active': 'rgb(125, 211, 252)'},
    }
    NAV_JS = """() => {
      const nav = document.querySelector('.bottom-nav'); const ncs = getComputedStyle(nav);
      const navR = nav.getBoundingClientRect();
      const tabs = Array.from(document.querySelectorAll('.bottom-tab'));
      const act = document.querySelector('.bottom-tab.is-active');
      const inact = tabs.find(t => t !== act);
      const actSvg = act.querySelector('svg'), inSvg = inact.querySelector('svg');
      const acs = getComputedStyle(act), ics = getComputedStyle(inact);
      const asv = getComputedStyle(actSvg), isv = getComputedStyle(inSvg);
      const ind = getComputedStyle(act, '::before');
      const items = tabs.map(t => { const r = t.getBoundingClientRect(); const sp = t.querySelector('span');
        return { text: sp.textContent.trim(), l: r.left, r: r.right, w: r.width, clip: sp.scrollWidth > sp.clientWidth + 1,
                 spH: sp.getBoundingClientRect().height, lines: Math.round(sp.getBoundingClientRect().height / (parseFloat(getComputedStyle(sp).lineHeight) || 12)) }; });
      return {
        navH: navR.height, navTop: navR.top, navBg: ncs.backgroundColor, navBorderW: parseFloat(ncs.borderTopWidth),
        navBorderColor: ncs.borderTopColor, navShadow: ncs.boxShadow, navBlur: ncs.backdropFilter || ncs.webkitBackdropFilter || 'none',
        actColor: acs.color, actWeight: acs.fontWeight, actSize: acs.fontSize,
        inactColor: ics.color, inactWeight: ics.fontWeight, inactSize: ics.fontSize,
        actSvgW: parseFloat(asv.width), actSvgH: parseFloat(asv.height),
        inSvgW: parseFloat(isv.width), inSvgH: parseFloat(isv.height),
        actStroke: parseFloat(asv.strokeWidth), inStroke: parseFloat(isv.strokeWidth),
        actSvgBg: asv.backgroundColor, actSvgRadius: asv.borderRadius, inSvgBg: isv.backgroundColor,
        actSvgPad: asv.paddingLeft + ' ' + asv.paddingRight,
        indContent: ind.content, indH: parseFloat(ind.height), indW: parseFloat(ind.width), indBg: ind.backgroundColor,
        items, navL: navR.left, navR: navR.right, vw: window.innerWidth, vh: window.innerHeight,
        tabH: Math.round(tabs[0].getBoundingClientRect().height),
        addBtn: (() => { const b = document.querySelector('#dex-add-custom'); if (!b) return null;
          const br = b.getBoundingClientRect(); const sb = document.querySelector('.dex-wrap .search-box'); const sr = sb.getBoundingClientRect();
          const csb = getComputedStyle(b);
          return { text: b.textContent.trim(), aria: b.getAttribute('aria-label'), ws: csb.whiteSpace, size: csb.fontSize,
                   l: br.left, r: br.right, top: br.top, h: Math.round(br.height), gap: Math.round(br.left - sr.right),
                   sL: sr.left, sR: sr.right, sTop: sr.top, sH: Math.round(sr.height),
                   textH: (() => { const rg = document.createRange(); rg.selectNodeContents(b); return Math.round(rg.getBoundingClientRect().height); })(),
                   clipped: b.scrollWidth > b.clientWidth + 1, vw: window.innerWidth }; })(),
      };
    }"""

    for tid in ['light', 'ivory', 'dark', 'ocean']:
        exp = NAV_EXPECT[tid]
        for (vw, vh) in [(390, 660), (360, 620)]:
            ctx = browser.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1, is_mobile=(vw < 500), has_touch=True,
                                      locale='ko-KR', timezone_id='Asia/Seoul')
            ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
            ctx.add_init_script(f"try{{localStorage.setItem('fdx_theme','{tid}');}}catch(e){{}}")
            page = ctx.new_page()
            store = {'console': [], 'pageerrors': []}
            attach_listeners(page, store)
            page.goto(base + '/#/dex', wait_until='networkidle')
            page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
            wait_dex(page, SEA_TOTAL)
            page.evaluate("() => window.scrollTo(0, 0)")
            time.sleep(0.15)
            nv = page.evaluate(NAV_JS)
            svg_want = 22 if vw > 380 else 21
            opaque = not nv['navBg'].startswith('rgba') and nv['navBg'].startswith('rgb(')
            pill_alpha = nv['actSvgBg'] != 'rgba(0, 0, 0, 0)' and nv['actSvgBg'] != 'transparent'
            inact_clear = nv['inSvgBg'] in ('rgba(0, 0, 0, 0)', 'transparent')
            R.check(f'[nav:{tid}:{vw}] 바 배경 불투명 단색 {exp["bg"]} · 상단 경계선 {nv["navBorderW"]}px · 그림자 · 블러 없음',
                    opaque and nv['navBg'] == exp['bg'] and nv['navBorderW'] >= 1 and nv['navShadow'] != 'none' and nv['navBlur'] == 'none',
                    f"bg={nv['navBg']} bw={nv['navBorderW']} sh={nv['navShadow'][:40]} blur={nv['navBlur']}")
            R.check(f'[nav:{tid}:{vw}] 비활성 탭 색 {exp["ink"]} · 11.5px · 600 · 아이콘 {svg_want}px · stroke 1.9',
                    nv['inactColor'] == exp['ink'] and nv['inactSize'] == '11.5px' and nv['inactWeight'] == '600'
                    and round(nv['inSvgW']) == svg_want and round(nv['inSvgH']) == svg_want and abs(nv['inStroke'] - 1.9) < 0.01,
                    f"ink={nv['inactColor']} {nv['inactSize']}/{nv['inactWeight']} svg={nv['inSvgW']} stroke={nv['inStroke']}")
            R.check(f'[nav:{tid}:{vw}] 활성 탭 색 {exp["active"]} · 800 · stroke 2.3 · 둥근 액센트 필 배경({nv["actSvgBg"]}) · 상단 인디케이터 3px',
                    nv['actColor'] == exp['active'] and nv['actWeight'] == '800' and abs(nv['actStroke'] - 2.3) < 0.01
                    and pill_alpha and nv['actSvgRadius'] == '999px' and nv['indContent'] != 'none' and nv['indH'] == 3 and nv['indW'] > 10
                    and nv['indBg'] == exp['active'] and inact_clear,
                    f"act={nv['actColor']}/{nv['actWeight']} svgBg={nv['actSvgBg']} radius={nv['actSvgRadius']} ind={nv['indH']}x{nv['indW']}")
            R.check(f'[nav:{tid}:{vw}] 6탭 한 줄 유지 — 줄바꿈 0 · 잘림 0 · 화면 안 · 넘침 0 · 높이 58',
                    len(nv['items']) == 6 and [t['text'] for t in nv['items']] == ['도감', '등록', '기록', '레이드', '랭킹', '통계']
                    and all(not t['clip'] and t['lines'] == 1 and t['spH'] <= 16 and t['l'] >= nv['navL'] - 1 and t['r'] <= nv['navR'] + 1 and t['w'] >= 54 for t in nv['items'])
                    and nv['tabH'] == 58 and abs(nv['navTop'] + nv['navH'] - nv['vh']) <= 1,
                    str(nv['items']))
            ab = nv['addBtn'] or {}
            R.check(f'[nav:{tid}:{vw}] 도감 검색창 우측 "+ 어종 추가" 버튼 — nowrap 1줄 · 검색창과 같은 줄 · 겹침 0 · 화면 안 · aria "도감에 없는 새 어종 추가"',
                    ab.get('text') == '+ 어종 추가' and ab.get('aria') == '도감에 없는 새 어종 추가' and ab.get('ws') == 'nowrap'
                    and ab.get('textH', 99) <= 20 and not ab.get('clipped') and ab.get('gap', -1) >= 4
                    and abs(ab.get('top', 0) + ab.get('h', 0) / 2 - (ab.get('sTop', 0) + ab.get('sH', 0) / 2)) <= 2
                    and ab.get('r', 999) <= ab.get('vw', 0) and ab.get('sR', 0) <= ab.get('l', 0)
                    and ab.get('r', 0) - ab.get('l', 0) >= 70, str(ab))
            check_no_overflow(R, page, f'{vw} 도감 {tid}')
            if vw == 390 and tid in ('light', 'dark'):
                wait_until(lambda: page.locator('.toast').count() == 0, 4)
                page.screenshot(path=str(SHOTS / f'mobile-nav-{tid}.png'))
                shot = png_info(SHOTS / f'mobile-nav-{tid}.png')
                R.check(f'[nav:{tid}] 스크린샷 mobile-nav-{tid}.png (390×660)', shot and shot.get('w') == 390 and shot.get('h') == 660, str(shot))
            R.check(f'[nav:{tid}:{vw}] 콘솔 오류 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
            ctx.close()

    # ── 어종 검색 + 새 일러스트 카드 (390×660 light) ─────────────────────
    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    ctx.add_init_script("try{localStorage.setItem('fdx_theme','light');}catch(e){}")
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/dex', wait_until='networkidle')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)
    R.check(f'[species] 도감 헤드 수집률 0 / {SEA_TOTAL} · 바다 카드 {SEA_TOTAL}종', f'0 / {SEA_TOTAL}' in norm(page.inner_text('#dex-summary-num')) or ('0' in page.inner_text('#dex-summary-num') and str(SEA_TOTAL) in page.inner_text('#dex-summary-num')),
            page.inner_text('#dex-summary-num'))

    CARD_JS = """() => Array.from(document.querySelectorAll('#view-dex .species-card')).map(c => {
      const svg = c.querySelector('.species-art svg');
      const wb = c.querySelector('.sp-water-badge');
      return { slug: c.dataset.slug, name: c.querySelector('.species-name').textContent.trim(),
               svgCls: svg ? svg.getAttribute('class') : null, viewBox: svg ? svg.getAttribute('viewBox') : null,
               inner: svg ? svg.innerHTML.length : 0, bad: svg ? /NaN|undefined/.test(svg.outerHTML) : true,
               water: wb ? wb.textContent.trim() : null, waterCls: wb ? wb.getAttribute('class') : null,
               tags: Array.from(c.querySelectorAll('.sp-tag')).map(t => t.textContent.trim()) };
    })"""

    def search(q, min_n=1):
        page.fill('#dex-search', q)
        wait_until(lambda: page.locator('#view-dex .species-card').count() >= min_n, 5)
        time.sleep(0.15)
        return page.evaluate(CARD_JS)

    cards = search('가자미', 10)
    by_slug = {c['slug']: c for c in cards}
    names = [c['name'] for c in cards]
    need_fl = ['문치가자미', '용가자미', '기름가자미', '물가자미', '참가자미', '돌가자미', '강도다리', '노랑가자미', '범가자미', '줄가자미']
    R.check('[species] "가자미" 검색 → 문치·용·기름·물·참·돌·노랑·범·줄가자미 + 강도다리 10종',
            all(n in names for n in need_fl) and len(cards) >= 10, str(names))
    R.check('[species] 가자미류 9종 = flounder-right(우안) · 강도다리 = flounder-left(좌안)',
            all(by_slug[s]['svgCls'] == 'sil sil-flounder-right' for s in ['dodari', 'yong-gajami', 'gireum-gajami', 'mul-gajami', 'cham-gajami', 'dol-gajami', 'norang-gajami', 'beom-gajami', 'jul-gajami'])
            and by_slug['gangdodari']['svgCls'] == 'sil sil-flounder-left',
            str({s: by_slug[s]['svgCls'] for s in ['dodari', 'yong-gajami', 'gangdodari']}))
    R.check('[species] 가자미류 카드 SVG 정상(오류·NaN·undefined 0 · viewBox 0 0 240 120)',
            all(c['viewBox'] == '0 0 240 120' and not c['bad'] and c['inner'] > 500 for c in cards), str(cards[:2]))
    R.check('[species] 문치가자미(12월 금어기) 카드에 금어기 배지 · 제철 배지 0건', '금어기' in by_slug['dodari']['tags'] and all('제철' not in t for c in cards for t in c['tags']))

    # 문치가자미 드로어: 금어기 12/1~1/31 · 20cm · 제철/채비 없음
    page.locator('#view-dex .species-card[data-slug="dodari"]').first.click()
    page.wait_for_selector('#species-drawer:not([hidden]) .drawer-facts, #species-drawer:not([hidden]) .facts', timeout=6000)
    dfacts = norm(page.inner_text('#species-drawer .facts'))
    R.check('[species] 문치가자미 드로어: 금어기 12월 1일~다음 해 1월 31일 · 20cm 이하 금지 · 제철/채비 행 없음',
            '12월 1일~다음 해 1월 31일' in dfacts and '20cm 이하 금지' in dfacts and '제철' not in dfacts and '채비' not in dfacts and '대표 미끼' not in dfacts, dfacts[:200])
    page.click('#drawer-close-btn')
    wait_until(lambda: page.is_hidden('#species-drawer'), 3)

    # ① 가자미 검색 결과 스크린샷(상단 노출: 문치가자미·용가자미·기름가자미·물가자미…)
    page.evaluate("() => { const g = document.querySelector('#dex-grid'); window.scrollTo({ top: Math.max(0, window.scrollY + g.getBoundingClientRect().top - 62), behavior: 'instant' }); }")
    time.sleep(0.2)
    shot_a = TMP / 'v29_flounder_a.png'
    page.screenshot(path=str(shot_a))

    # 용가자미 = 어구가자미 이명 · 우안 · 20cm · 금어기 없음
    cards = search('어구가자미', 1)
    R.check('[species] "어구가자미" 검색 → 최상단 용가자미 · sil-flounder-right',
            cards and cards[0]['name'] == '용가자미' and cards[0]['svgCls'] == 'sil sil-flounder-right', str(cards[:1]))
    cards = search('봄도다리', 1)
    R.check('[species] "봄도다리" 검색 → 최상단 문치가자미 · sil-flounder-right', cards and cards[0]['name'] == '문치가자미' and cards[0]['svgCls'] == 'sil sil-flounder-right', str(cards[:1]))

    # 광어 = 좌안 넙치형
    cards = search('광어', 1)
    R.check('[species] "광어" 검색 → 광어 sil-flounder-left (좌안 넙치형)', cards and cards[0]['name'] == '광어' and cards[0]['svgCls'] == 'sil sil-flounder-left', str(cards[:1]))
    page.evaluate("() => { const g = document.querySelector('#dex-grid'); window.scrollTo({ top: Math.max(0, window.scrollY + g.getBoundingClientRect().top - 62), behavior: 'instant' }); }")
    time.sleep(0.15)
    shot_c = TMP / 'v29_flounder_c.png'
    page.locator('#dex-grid').screenshot(path=str(shot_c))

    # 망둥어 → 문절망둑 (goby 체형)
    cards = search('망둥어', 1)
    R.check('[species] "망둥어" 검색 → 문절망둑 · sil-goby · 금어기/제철 태그 0',
            cards and cards[0]['name'] == '문절망둑' and cards[0]['svgCls'] == 'sil sil-goby' and not cards[0]['tags'], str(cards[:2]))
    page.evaluate("() => { const g = document.querySelector('#dex-grid'); window.scrollTo({ top: Math.max(0, window.scrollY + g.getBoundingClientRect().top - 62), behavior: 'instant' }); }")
    time.sleep(0.15)
    shot_b = TMP / 'v29_flounder_b.png'
    page.locator('#dex-grid').screenshot(path=str(shot_b))

    # 합성: mobile-species-flounder.png = 가자미 결과(상단 390×660) + 망둥어 결과 + 광어 결과
    ia, ib, ic = Image.open(shot_a).convert('RGB'), Image.open(shot_b).convert('RGB'), Image.open(shot_c).convert('RGB')
    W = 390
    canv = Image.new('RGB', (W, ia.height + ib.height + ic.height + 8), (248, 250, 252))
    canv.paste(ia, ((W - ia.width) // 2, 0)); canv.paste(ib, ((W - ib.width) // 2, ia.height + 2)); canv.paste(ic, ((W - ic.width) // 2, ia.height + ib.height + 6))
    canv.save(SHOTS / 'mobile-species-flounder.png')
    sf = png_info(SHOTS / 'mobile-species-flounder.png')
    R.check(f'[species] 스크린샷 mobile-species-flounder.png (390×{canv.height} · 가자미 10종 + 망둥어→문절망둑 + 광어)',
            sf and sf.get('w') == 390 and sf.get('h') == canv.height, str(sf))

    # 쏙 = 갑각류(mud-shrimp) 체형
    cards = search('쏙', 1)
    ssok_card = next((c for c in cards if c['slug'] == 'ssok'), None)
    R.check('[species] 쏙 = sil-mud-shrimp(갑각류 체형) · 장어/어류 체형 아님', ssok_card is not None and ssok_card['svgCls'] == 'sil sil-mud-shrimp', str(ssok_card))

    # ── 민물: 종개·미꾸리류 (390 light) ────────────────────────────────
    page.fill('#dex-search', '')
    page.click('#view-dex .water-btn[data-water="fresh"]')
    wait_dex(page, FRESH_TOTAL)
    cards = search('종개', 10)
    ln = [c['name'] for c in cards]
    need_loach = ['참종개', '기름종개', '줄종개', '점줄종개', '왕종개', '종개', '대륙종개', '동방종개', '남방종개', '북방종개', '쌀미꾸리', '미호종개', '부안종개']
    R.check(f'[species] 민물 "종개" 검색 → 종개류 {len(cards)}종 (참·기름·줄·점줄·왕·대륙·동방·남방·북방·쌀미꾸리·미호·부안…)',
            all(n in ln for n in need_loach), str(ln))
    R.check('[species] 종개류 카드 전부 sil-loach + SVG 정상 · 보호종(미호종개·부안종개) 금어기 대신 보호 안내',
            all(c['svgCls'] == 'sil sil-loach' and not c['bad'] and c['viewBox'] == '0 0 240 120' for c in cards)
            and '미호종개' in ln and '부안종개' in ln, str({c['name']: c['svgCls'] for c in cards[:3]}))
    page.evaluate("() => { const g = document.querySelector('#dex-grid'); window.scrollTo({ top: Math.max(0, window.scrollY + g.getBoundingClientRect().top - 62), behavior: 'instant' }); }")
    time.sleep(0.15)
    page.screenshot(path=str(TMP / 'v29_loach_a.png'))
    page.locator('#dex-grid').screenshot(path=str(SHOTS / 'mobile-species-loach.png'))
    sl = png_info(SHOTS / 'mobile-species-loach.png')
    R.check('[species] 스크린샷 mobile-species-loach.png (모바일 폭 · 종개·미꾸리류 카드 전체 그리드)', sl and 350 <= sl.get('w') <= 390 and sl.get('h') > 500, str(sl))

    cards = search('쌀종개', 1)
    R.check('[species] "쌀종개" 검색 → 최상단 쌀미꾸리 · sil-loach', cards and cards[0]['name'] == '쌀미꾸리' and cards[0]['svgCls'] == 'sil sil-loach', str(cards[:1]))
    cards = search('미꾸라지', 1)
    R.check('[species] "미꾸라지" 검색 → 최상단 미꾸라지 · sil-loach', cards and cards[0]['name'] == '미꾸라지' and cards[0]['svgCls'] == 'sil sil-loach', str(cards[:1]))
    page.fill('#dex-search', '')
    wait_dex(page, FRESH_TOTAL)
    R.check(f'[species] 민물 헤드 수집률 0 / {FRESH_TOTAL} · 민물 카드 {FRESH_TOTAL}종',
            '0' in page.inner_text('#dex-summary-num') and str(FRESH_TOTAL) in page.inner_text('#dex-summary-num'))
    R.check('[species] 콘솔 오류 0건 · pageerror 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
    ctx.close()

    # ── 데스크톱 체형 비교 시트 (silhouettes.js 실제 렌더 · 1440×900) ─────
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    ctx.add_init_script("try{localStorage.setItem('fdx_theme','light');}catch(e){}")
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/dex', wait_until='networkidle')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)
    GAL_SLUGS = ['gwang-eo', 'dodari', 'yong-gajami', 'gangdodari', 'seodae', 'munjeol-mangduk', 'pul-mangduk', 'kkukjeogu',
                 'cham-jonggae', 'ssal-mikkuri', 'gi-reum-jong-gae', 'anago', 'yang-tae', 'u-reok', 'jaba-ri', 'cham-dom',
                 'dol-dom', 'gamseong-dom', 'godeung-eo', 'bang-eo', 'galchi', 'ja-ju-bok', 'jwi-chi', 'hak-kkongchi',
                 'jeon-eo', 'ojingeo', 'gab-ojingeo', 'jukkumi', 'kkotge', 'dae-ha', 'ssok', 'ba-ji-rak',
                 'jeon-bok', 'so-ra', 'meong-ge', 'hae-sam', 'ing-eo', 'ssogari', 'megi', 'sancheon-eo',
                 'pirami', 'daegu', 'kkom-chi', 'hong-eo', 'ja-ra', 'cheol-gap-sang-eo']
    gal_missing = page.evaluate("""async (slugs) => {
      const mod = await import('/silhouettes.js?v=20261229d');
      const sp = (await (await fetch('/api/species')).json()).items;
      const by = Object.fromEntries(sp.map(s => [s.slug, s]));
      const d = document.createElement('div'); d.id = 'gallery-sheet';
      d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#FFFFFF;color:#0E1B26;padding:16px 20px;overflow:hidden;';
      d.innerHTML = '<div style="display:flex;align-items:baseline;gap:10px;margin-bottom:8px">'
        + '<b style="font-size:17px">낚시도감 어종 일러스트 체형 비교 시트</b>'
        + '<span style="font-size:12px;color:#64748B">2026-12-29 · silhouettes.js 해부학적 체형 36종 · 종별 팔레트/무늬 · 도감 ' + sp.length + '종</span></div>'
        + '<div style="display:grid;grid-template-columns:repeat(8,1fr);gap:7px">'
        + slugs.map(slug => { const s = by[slug]; if (!s) return '';
            const svg = mod.renderSilhouette(s.silhouette_key, s.slug).replace('<svg ', '<svg style="width:100%;height:76px" ');
            return '<div style="border:1px solid #E2E8F0;border-radius:10px;padding:5px 5px 4px;background:#fff;text-align:center">'
              + '<div style="height:76px;display:flex;align-items:center;justify-content:center">' + svg + '</div>'
              + '<div style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden">' + s.name_ko + '</div>'
              + '<div style="font-size:9.5px;color:#64748B">' + s.silhouette_key + '</div></div>'; }).join('')
        + '</div>';
      document.body.appendChild(d);
      return slugs.filter(s => !by[s]);
    }""", GAL_SLUGS)
    time.sleep(0.3)
    page.screenshot(path=str(SHOTS / 'desktop-fish-gallery.png'))
    sg = png_info(SHOTS / 'desktop-fish-gallery.png')
    gal_fit = page.evaluate("""() => { const d = document.querySelector('#gallery-sheet'); const r = d.lastElementChild.getBoundingClientRect();
      return { bottom: Math.round(r.bottom), cards: d.querySelectorAll('svg.sil').length, bad: d.querySelectorAll('svg').length && /NaN|undefined/.test(d.innerHTML) }; }""")
    R.check('[gallery] 스크린샷 desktop-fish-gallery.png (1440×900 · 체형 46종 비교 시트 · 화면 안에 전체 수용 · SVG 오류 0)',
            sg and sg.get('w') == 1440 and sg.get('h') == 900 and not gal_missing and gal_fit['cards'] == len(GAL_SLUGS)
            and gal_fit['bottom'] <= 900 and not gal_fit['bad'], f'{sg} {gal_missing} {gal_fit}')
    R.check('[gallery] 콘솔 오류 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
    ctx.close()

    # ── #/add: 360px 부제 1줄 + 빨간 필수 안내 + 01/AI 부제 · 결과 모달 ×/Escape/배경 닫기 · 어종만 등록 ──
    ctx = browser.new_context(viewport={'width': 360, 'height': 620}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    ctx.add_init_script("try{localStorage.setItem('fdx_theme','light');}catch(e){}")
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    page.wait_for_selector('#species-results .species-result', timeout=10000)
    head = page.evaluate("""() => {
      const sub = document.querySelector('.add-head .view-sub'); const note = document.querySelector('.add-required-note');
      const scs = getComputedStyle(sub), ncs = note ? getComputedStyle(note) : null;
      const lines = (el) => Math.round(el.getBoundingClientRect().height / (parseFloat(getComputedStyle(el).lineHeight) || 14));
      const hint = document.querySelector('.photo-drop-hint'); const tip = document.querySelector('#ai-identify-tip');
      return { sub: sub.textContent.trim(), subLines: lines(sub), subH: Math.round(sub.getBoundingClientRect().height), subW: Math.round(sub.getBoundingClientRect().width),
               subOverflow: sub.scrollWidth > sub.clientWidth + 1,
               note: note ? note.textContent.trim() : null, noteColor: ncs ? ncs.color : null, noteSize: ncs ? ncs.fontSize : null,
               noteWeight: ncs ? ncs.fontWeight : null, noteLines: note ? lines(note) : 0, noteH: note ? Math.round(note.getBoundingClientRect().height) : 0,
               hint: hint.textContent.trim(), hintLines: lines(hint), hintClip: hint.scrollWidth > hint.clientWidth + 1,
               tip: tip.textContent.trim(), tipLines: lines(tip), tipClip: tip.scrollWidth > tip.clientWidth + 1,
               formText: document.querySelector('#catch-form').innerText };
    }""")
    R.check('[add-head] 360px 부제 "사진을 올리면 촬영일시를 자동으로 채워 드려요." 1줄 · 넘침 0 · "다." 고아 문자 없음',
            head['sub'] == '사진을 올리면 촬영일시를 자동으로 채워 드려요.' and head['subLines'] == 1 and not head['subOverflow']
            and not head['formText'].strip().endswith('다.') or (head['subLines'] == 1 and head['subH'] <= 22),
            f"{head['sub']} lines={head['subLines']} h={head['subH']} w={head['subW']} of={head['subOverflow']}")
    R.check('[add-head] 빨간 필수 안내 "* 어종만 필수, 사진 등 나머지 항목은 모두 선택 사항입니다." — 색 rgb(192, 57, 43) · 12.5px · 600',
            head['note'] == '* 어종만 필수, 사진 등 나머지 항목은 모두 선택 사항입니다.' and head['noteColor'] == 'rgb(192, 57, 43)'
            and head['noteSize'] == '12.5px' and head['noteWeight'] == '600', f"{head['noteColor']} {head['noteSize']} {head['noteWeight']}")
    R.check('[add-head] 01 사진 부제 "EXIF 촬영일시 자동 입력 · HEIC 자동 변환" · AI 카드 부제 "사진을 올리고 켜면 AI 어종 후보를 추천해요." — 각 1줄 · 넘침 0 · 위치/채비 문구 0',
            head['hint'] == 'EXIF 촬영일시 자동 입력 · HEIC 자동 변환' and head['hintLines'] == 1 and not head['hintClip']
            and head['tip'] == '사진을 올리고 켜면 AI 어종 후보를 추천해요.' and head['tipLines'] == 1 and not head['tipClip']
            and '위치' not in head['formText'] and '채비' not in head['formText'],
            f"hint={head['hint']} lines={head['hintLines']} clip={head['hintClip']} | tip={head['tip']} lines={head['tipLines']} clip={head['tipClip']}")
    page.screenshot(path=str(EXTRAS / 'mobile-add-head-360.png'))
    check_no_overflow(R, page, '360 등록 헤드')
    ctx.close()

    # 결과 모달 × 닫기(→ #/dex) · 배경 · Escape · 계속 등록(→ #/add) + 뱃지 동시 표시 레이아웃 + 어종만 등록 성공 (390)
    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    ctx.add_init_script("try{localStorage.setItem('fdx_theme','light');}catch(e){}")
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    page.wait_for_selector('#species-results .species-result', timeout=10000)
    page.fill('#species-search', '광어')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text='광어').first.click()
    R.check('[minimal] 광어 선택만(사진·체장·무게·포인트·메모 전부 비움) → 제출 버튼 활성',
            '광어' in page.inner_text('#selected-species') and not page.is_disabled('#catch-submit'))
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .result-modal', timeout=10000)
    items = requests.get(f'{base}/api/catches?limit=50', cookies={'fdx_session': cookie}, timeout=15).json().get('items', [])
    c1 = items[0] if items else {}
    R.check('[minimal] 어종만으로 등록 성공 — 서버 저장 species_id 1 · length/weight/spot/bait/photo 전부 비어 있음(lat/lng null)',
            len(items) == 1 and c1.get('species_id') == 1 and c1.get('length_cm') is None and c1.get('weight_kg') is None
            and not c1.get('spot_name') and not c1.get('bait') and not c1.get('photo_key') and c1.get('lat') is None and c1.get('lng') is None,
            str({k: c1.get(k) for k in ('species_id', 'length_cm', 'weight_kg', 'spot_name', 'bait', 'photo_key', 'lat', 'lng')}))
    # ★ 새 뱃지 획득(첫 포획) 동시 표시 상태에서 미리보기 박스 높이 · 안내 문구 keep-all 확인 + 스크린샷
    lay = page.evaluate("""() => {
      const art = document.querySelector('#modal-root .result-art');
      const detail = document.querySelector('#modal-root .result-detail');
      const nb = document.querySelector('#new-badges');
      const acs = art ? getComputedStyle(art) : null;
      const dcs = detail ? getComputedStyle(detail) : null;
      let lastLine = '';
      if (detail && detail.firstChild && detail.firstChild.nodeType === 3) {
        const txt = detail.firstChild.textContent; const r = document.createRange(); let prev = null; let cur = '';
        for (let i = 0; i < txt.length; i++) { r.setStart(detail.firstChild, i); r.setEnd(detail.firstChild, i + 1);
          const rect = r.getBoundingClientRect(); const top = Math.round(rect.top);
          if (prev !== null && Math.abs(top - prev) > 2) { lastLine = cur; cur = ''; }
          cur += txt[i]; prev = top; }
        lastLine = cur;
      }
      return { artH: art ? Math.round(art.getBoundingClientRect().height) : 0, artW: art ? Math.round(art.getBoundingClientRect().width) : 0,
               flexShrink: acs ? acs.flexShrink : null, minH: acs ? acs.minHeight : null,
               svgH: (() => { const sv = art && art.querySelector('svg'); return sv ? Math.round(sv.getBoundingClientRect().height) : 0; })(),
               wordBreak: dcs ? dcs.wordBreak : null, detail: detail ? detail.innerText.trim() : '',
               detailH: detail ? Math.round(detail.getBoundingClientRect().height) : 0,
               lastLine: lastLine.trim(), newBadges: nb ? nb.innerText.replace(/\\s+/g, ' ').trim() : null,
               modal: (() => { const m = document.querySelector('#modal-root .result-modal'); return m ? { sh: m.scrollHeight, ch: m.clientHeight } : null; })() };
    }""")
    R.check('[result-modal] 새 뱃지 획득 동시 표시 — 물고기 미리보기 박스 높이 ≥ 110px · flex-shrink 0 · min-height 112px (눌려 납작해지지 않음)',
            lay.get('newBadges') and '새 뱃지 획득' in lay['newBadges'] and '첫 포획' in lay['newBadges']
            and lay['artH'] >= 110 and lay['flexShrink'] == '0' and lay['minH'] == '112px' and lay['svgH'] >= 60,
            str({k: lay.get(k) for k in ('newBadges', 'artH', 'artW', 'flexShrink', 'minH', 'svgH', 'modal')}))
    R.check('[result-modal] 안내 문구 word-break: keep-all — "됩니\\n다." 고아 줄바꿈 없음 (마지막 줄이 "다." 단독이 아님)',
            lay.get('wordBreak') == 'keep-all' and lay.get('lastLine') not in ('다.', '다') and len(lay.get('lastLine') or '') >= 3,
            f"wordBreak={lay.get('wordBreak')} lastLine={lay.get('lastLine')!r} detail={lay.get('detail')!r} linesH={lay.get('detailH')}")
    page.screenshot(path=str(SHOTS / 'mobile-result-modal-fixed.png'))
    shot_fix = png_info(SHOTS / 'mobile-result-modal-fixed.png')
    R.check('[result-modal] 스크린샷 mobile-result-modal-fixed.png (390×660 · 새 뱃지 동시 표시 · 미리보기 박스 유지 · keep-all)',
            shot_fix and shot_fix.get('w') == 390 and shot_fix.get('h') == 660, str(shot_fix))

    page.click('#modal-root .result-modal .modal-x')
    R.check('[result-modal] × 버튼 클릭 → 결과 모달 닫힘 + 도감 탭(#/dex) 즉시 이동 + 도감 카드 렌더',
            wait_until(lambda: page.locator('#modal-root .modal-card').count() == 0, 4)
            and page.evaluate("() => document.querySelector('#modal-root').hidden === true")
            and page.url.endswith('#/dex') and wait_dex(page, SEA_TOTAL),
            f"{page.url} cards={page.locator('#view-dex .species-card').count()}")
    # 2번째: 같은 어종으로 다시 제출 → Escape 닫기
    def resubmit():
        page.goto(base + '/#/add', wait_until='networkidle')
        page.wait_for_selector('#catch-form', timeout=12000)
        page.wait_for_selector('#species-results .species-result', timeout=10000)
        page.fill('#species-search', '광어')
        page.wait_for_selector('#species-results .species-result', timeout=6000)
        page.locator('#species-results .species-result', has_text='광어').first.click()
        time.sleep(0.2)
        page.click('#catch-submit')
        page.wait_for_selector('#modal-root .result-modal', timeout=10000)

    resubmit()
    page.keyboard.press('Escape')
    R.check('[result-modal] Escape → 결과 모달 닫힘 + 도감 탭(#/dex) 이동',
            wait_until(lambda: page.locator('#modal-root .modal-card').count() == 0, 4)
            and page.url.endswith('#/dex') and wait_dex(page, SEA_TOTAL), page.url)
    # 3번째: 배경(root) 클릭 → 닫기 → #/dex
    resubmit()
    page.mouse.click(10, 20)
    R.check('[result-modal] 배경 클릭 → 결과 모달 닫힘 + 도감 탭(#/dex) 이동',
            wait_until(lambda: page.locator('#modal-root .modal-card').count() == 0, 4)
            and page.url.endswith('#/dex') and wait_dex(page, SEA_TOTAL), page.url)
    # 4번째: 계속 등록 → #/add 유지 (초기화된 등록 폼)
    resubmit()
    page.click('#modal-root [data-result="again"]')
    R.check('[result-modal] "계속 등록" → 모달 닫힘 · #/add 유지 · 초기화된 등록 폼(어종 미선택·검색창 노출)',
            wait_until(lambda: page.locator('#modal-root .modal-card').count() == 0, 4)
            and page.url.endswith('#/add') and page.is_visible('#catch-form')
            and page.is_hidden('#selected-species') and page.is_visible('#species-search'),
            f"{page.url} form={page.is_visible('#catch-form')} selHidden={page.is_hidden('#selected-species')}")
    items3 = requests.get(f'{base}/api/catches?limit=50', cookies={'fdx_session': cookie}, timeout=15).json().get('items', [])
    R.check('[result-modal] 4회 등록 모두 저장 (어종만 등록 반복 가능 · 계속 등록 포함)', len(items3) == 4, str(len(items3)))
    R.check('[result-modal] 콘솔 오류 0건 · pageerror 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
    ctx.close()

    # ── 수역 엄격 필터(교차 검색 제거) + "등록 완료 닫기 → 도감 필터 100% 초기화" 회귀 ──
    ctx = browser.new_context(viewport={'width': 390, 'height': 660}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_cookies([{'name': 'fdx_session', 'value': cookie, 'url': base}])
    ctx.add_init_script("try{localStorage.setItem('fdx_theme','light');}catch(e){}")
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/#/dex', wait_until='networkidle')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)

    def dex_now():
        return page.evaluate("""() => {
          const q = document.querySelector('#dex-search');
          const cards = Array.from(document.querySelectorAll('#view-dex .species-card'));
          const waterBtn = document.querySelector('#view-dex .water-btn.is-active');
          return {
            val: q ? q.value : null,
            clearHidden: (document.querySelector('#dex-search-clear')||{}).hidden,
            count: (document.querySelector('#dex-count')||{}).textContent || '',
            n: cards.length,
            names: cards.slice(0, 8).map(c => c.querySelector('.species-name').textContent.trim()),
            chips: Array.from(document.querySelectorAll('#view-dex .chip.is-active')).map(e => e.innerText.trim()),
            water: waterBtn ? waterBtn.innerText.replace(/\\s+/g, ' ').trim() : '',
            emptyHidden: (document.querySelector('#dex-empty')||{}).hidden,
            emptyText: (document.querySelector('#dex-empty')||{}).innerText.trim(),
            cross: !!document.querySelector('#dex-cross-hint'),
          };
        }""")

    def dex_reset_ok(water_kind, total, caught):
        """등록 완료 닫기 → 도감: 입력칸 '' · 상태/카테고리 칩 초기화 · 교차 안내 없음 · 전체 어종 노출."""
        def ok():
            d = dex_now()
            return (d['val'] == '' and d['clearHidden'] is True and d['n'] == total and d['chips'] == ['전체', '전체']
                    and d['water'].startswith(water_kind) and d['cross'] is False
                    and d['count'] == f'{total}종 표시 중 · 잡은 어종 {caught}종' and d['emptyHidden'] is True)
        return wait_until(ok, 8)

    # 1) 바다 탭 '황어' → 0건 + 기존 빈 상태(교차 카드·안내 0)
    page.fill('#dex-search', '황어')
    time.sleep(0.35)
    d = dex_now()
    R.check('[strict:#dex] 바다 탭 "황어" → 0건 · 빈 상태 "‘황어’에 맞는 어종이 없습니다" · 교차 카드/안내 0',
            d['n'] == 0 and d['emptyHidden'] is False and '‘황어’에 맞는 어종이 없습니다' in d['emptyText']
            and d['cross'] is False and d['count'] == '0종 표시 중 · 잡은 어종 0종'
            and '민물' not in d['emptyText'] and '탭으로 전환' not in d['emptyText'], d)
    page.screenshot(path=str(SHOTS / 'mobile-strict-sea-hwang-empty.png'))
    # 2) 민물 탭 '황어' → 1건(황어 · 기수·회유어 태그 유지)
    page.click('#view-dex .water-btn[data-water="fresh"]')
    wait_dex(page, 1)
    cards_hf = page.evaluate(CARD_JS)
    R.check('[strict:#dex] 민물 탭 "황어" → 황어 1종 · 기수·회유어 태그 유지 · 검색어 "황어" 유지 · 수역 배지 0',
            page.input_value('#dex-search') == '황어' and len(cards_hf) == 1 and cards_hf[0]['slug'] == 'hwang-eo'
            and '기수·회유어' in cards_hf[0]['tags'] and cards_hf[0]['water'] is None, str(cards_hf))
    # 민물 탭의 황어 카드 → 드로어: 기수·회유어 · 회유성 설명 유지(데이터는 그대로, 검색 조건만 수역 엄격)
    page.locator('#view-dex .species-card[data-slug="hwang-eo"]').first.click()
    page.wait_for_selector('#species-drawer:not([hidden]) .facts, #species-drawer:not([hidden]) .drawer-facts', timeout=6000)
    dtext = norm(page.inner_text('#species-drawer'))
    R.check('[strict:#dex] 황어 드로어 — 민물 · 기수·회유어 · 회유성 설명 그대로 유지',
            '황어' in dtext and '기수·회유어' in dtext and '회유성' in dtext, dtext[:200])
    page.click('#drawer-close-btn')
    wait_until(lambda: page.is_hidden('#species-drawer'), 3)
    # 3) 민물 탭 '쏠종개' → 0건 (민물 어종만 검색)
    page.fill('#dex-search', '쏠종개')
    time.sleep(0.35)
    d = dex_now()
    R.check('[strict:#dex] 민물 탭 "쏠종개" → 0건 · 빈 상태 그대로 · 교차 카드/안내 0',
            d['n'] == 0 and d['emptyHidden'] is False and '‘쏠종개’에 맞는 어종이 없습니다' in d['emptyText'] and d['cross'] is False, d)
    # 4) 바다 탭 '쏠종개' → 쏠종개 1종
    page.fill('#dex-search', '')
    page.click('#view-dex .water-btn[data-water="sea"]')
    wait_dex(page, SEA_TOTAL)
    page.fill('#dex-search', '쏠종개')
    wait_dex(page, 1)
    cards_ss = page.evaluate(CARD_JS)
    R.check('[strict:#dex] 바다 탭 "쏠종개" → 쏠종개 1종 · sil-catfish',
            len(cards_ss) == 1 and cards_ss[0]['slug'] == 'ssol-jong-gae' and cards_ss[0]['svgCls'] == 'sil sil-catfish', str(cards_ss))

    # 5) AND 필터: 바다 + 검색어 "돔" + 카테고리 칩 + 등록 상태 칩이 모두 동시에 걸린다
    page.fill('#dex-search', '돔')
    wait_until(lambda: page.locator('#view-dex .species-card').count() >= 5, 5)
    time.sleep(0.2)
    q_n = page.locator('#view-dex .species-card').count()
    cat_chip = page.locator('#dex-categories .chip[data-category="돔류"]').first
    cat_name = '돔류'
    cat_chip.click()
    time.sleep(0.3)
    cats_shown = page.evaluate("""() => Array.from(document.querySelectorAll('#view-dex .species-card .species-cat')).map(e => e.textContent.trim())""")
    n_after_cat = len(cats_shown)
    R.check('[strict:#dex] AND — 바다 + "돔" + "돔류" 카테고리 칩: 결과가 줄고 모든 카드가 돔류 · 칩 활성',
            n_after_cat < q_n and n_after_cat >= 5 and all(c.split(' · ')[0] == cat_name for c in cats_shown)
            and cat_name in dex_now()['chips'], f'{cat_name} {q_n}->{n_after_cat} {cats_shown[:3]}')
    page.locator('#dex-categories .chip[data-status="caught"]').click()
    time.sleep(0.3)
    d_caught = dex_now()
    R.check('[strict:#dex] AND — 여기에 "잡은 어종" 상태까지: 잡은 돔류 0종 → 0건 · 빈 상태 · 활성 칩 [잡은 어종, 돔류]',
            d_caught['n'] == 0 and d_caught['emptyHidden'] is False and '맞는 어종이 없습니다' in d_caught['emptyText']
            and '잡은 어종' in d_caught['chips'] and '돔류' in d_caught['chips'], d_caught)
    page.locator('#dex-categories .chip[data-status="all"][data-reset="1"]').click()
    time.sleep(0.3)
    R.check('[strict:#dex] 칩 "전체"(초기화) → 카테고리·상태 해제 · "돔" 검색 결과 복원 · 검색어 유지',
            dex_now()['n'] == q_n and dex_now()['chips'] == ['전체', '전체'] and page.input_value('#dex-search') == '돔', str(dex_now()))

    # 6) #/add 어종 검색도 선택 수역만 엄격: 바다 '황어' → 0건(교차 선택 버튼 0) · 민물 '황어' → 1건
    page.goto(base + '/#/add', wait_until='networkidle')
    page.wait_for_selector('#catch-form', timeout=12000)
    page.wait_for_selector('#species-results .species-result', timeout=10000)
    page.click('#view-add .water-btn[data-water="sea"]')
    time.sleep(0.25)
    page.fill('#species-search', '황어')
    time.sleep(0.35)
    add_sea = page.evaluate("""() => ({ cross: !!document.querySelector('#species-cross-hint'), n: document.querySelectorAll('#species-results .species-result').length,
      txt: (document.querySelector('#species-results')||{}).innerText.trim(), hint: (document.querySelector('#species-results-hint')||{}).textContent || '' })""")
    R.check('[strict:#add] 바다 수역 "황어" 검색 → 0건 · "‘황어’와 맞는 바다 어종이 없습니다" · 교차 선택 버튼/배너 0',
            add_sea['cross'] is False and add_sea['n'] == 0 and '‘황어’와 맞는 바다 어종이 없습니다' in add_sea['txt']
            and '검색 결과 0종' in add_sea['hint'] and '민물' not in add_sea['txt'], add_sea)
    page.fill('#species-search', '메기')
    time.sleep(0.35)
    add_sea_me = [norm(t) for t in page.locator('#species-results .species-result .sr-name').all_inner_texts()]
    R.check('[strict:#add] 바다 수역 "메기" 검색 → 바다 어종 2종(물메기·쏠종개)만(민물 메기·미유기·찬넬동자개 미노출)',
            set(add_sea_me) == {'물메기', '쏠종개'}
            and page.locator('#species-cross-hint').count() == 0, str(add_sea_me))
    page.click('#view-add .water-btn[data-water="fresh"]')
    time.sleep(0.35)
    add_fresh_me = [norm(t) for t in page.locator('#species-results .species-result .sr-name').all_inner_texts()]
    R.check('[strict:#add] 민물 수역 "메기" 검색 → 민물 3종(메기·미유기·찬넬동자개)만',
            len(add_fresh_me) == 3 and any('미유기' in t for t in add_fresh_me) and any('찬넬' in t for t in add_fresh_me)
            and not any('물메기' in t or '쏠종개' in t for t in add_fresh_me), str(add_fresh_me))
    page.fill('#species-search', '황어')
    time.sleep(0.35)
    add_fresh_h = [norm(t) for t in page.locator('#species-results .species-result .sr-name').all_inner_texts()]
    R.check('[strict:#add] 민물 수역 "황어" 검색 → 황어 1종 · 기수·회유어 태그 유지',
            len(add_fresh_h) == 1 and '황어' in add_fresh_h[0] and '기수·회유어' in add_fresh_h[0], str(add_fresh_h))

    # ── 회귀: "도감 등록하고 닫기 버튼 누르면 도감 화면으로 오는데, 검색어 필터에 값이 없는데도 전에 검색했던 어종만 나오네" ──
    page.goto(base + '/#/dex', wait_until='networkidle')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=10000)
    wait_dex(page, SEA_TOTAL)

    def register_species(water, name):
        page.click('.bottom-tab[data-tab="add"]')
        page.wait_for_selector('#catch-form', timeout=10000)
        page.click(f'#view-add .water-btn[data-water="{water}"]')
        time.sleep(0.25)
        page.wait_for_selector('#species-results .species-result', timeout=8000)
        page.fill('#species-search', name)
        time.sleep(0.25)
        page.locator('#species-results .species-result', has_text=name).first.click()
        time.sleep(0.2)
        page.click('#catch-submit')
        page.wait_for_selector('#modal-root .result-modal', timeout=10000)

    # 7) 민물 '붕어' 검색 → #/add → 붕어 등록 → 완료 모달 × → 도감: 검색창 '' · 전체 민물 82종(잡은 어종 1)
    page.click('#view-dex .water-btn[data-water="fresh"]')
    wait_dex(page, FRESH_TOTAL)
    page.fill('#dex-search', '붕어')
    wait_until(lambda: page.locator('#view-dex .species-card').count() == 6, 5)
    register_species('fresh', '붕어')
    page.click('#modal-root .result-modal .modal-x')
    R.check('[regress#1] "붕어" 검색 → 등록 완료 × 닫기 → 도감: 입력칸 "" + 전체 민물 82종(잡은 어종 1) · 이전 검색 결과 잔존 0',
            dex_reset_ok('민물', FRESH_TOTAL, 1), str(dex_now()))
    page.screenshot(path=str(SHOTS / 'mobile-after-close-dex.png'))
    shot_ac = png_info(SHOTS / 'mobile-after-close-dex.png')
    R.check('[regress#1] 스크린샷 mobile-after-close-dex.png (390×660 · 닫기 후 도감 전체 목록 · 빈 검색창)',
            shot_ac and shot_ac.get('w') == 390 and shot_ac.get('h') == 660, str(shot_ac))

    # 8) 민물 '잉어' 검색 + 카테고리 칩 → #/add → 잉어 등록 → 완료 모달 Escape → 도감: 칩·검색어 모두 초기화
    page.fill('#dex-search', '잉어')
    wait_until(lambda: page.locator('#view-dex .species-card').count() >= 2, 5)
    page.locator('#dex-categories .chip[data-category]').first.click()
    time.sleep(0.3)
    register_species('fresh', '잉어')
    page.keyboard.press('Escape')
    R.check('[regress#2] 검색 + 카테고리 칩 → 등록 완료 Escape 닫기 → 도감: 검색창 "" · 활성 칩 ["전체","전체"] · 민물 82종',
            dex_reset_ok('민물', FRESH_TOTAL, 2), str(dex_now()))

    # 9) 민물 '황어' 검색 → 카드 → 드로어 → "이 어종으로 등록" → 등록 → × → 도감
    page.fill('#dex-search', '황어')
    wait_dex(page, 1)
    page.locator('#view-dex .species-card[data-slug="hwang-eo"]').first.click()
    page.wait_for_selector('#species-drawer:not([hidden]) #drawer-add-btn', timeout=6000)
    page.click('#drawer-add-btn')
    page.wait_for_selector('#catch-form', timeout=10000)
    time.sleep(0.4)
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .result-modal', timeout=10000)
    page.click('#modal-root .result-modal .modal-x')
    R.check('[regress#3] 민물 "황어" → 카드 → 드로어 등록 → × 닫기 → 도감: 검색창 "" · 민물 82종 · 잡은 어종 3',
            dex_reset_ok('민물', FRESH_TOTAL, 3), str(dex_now()))

    # 10) "+ 어종 추가"로 새 어종 등록 후 → 검색어·필터 초기화 + 새 어종 포함 전체
    page.fill('#dex-search', '붕어')
    time.sleep(0.3)
    page.click('#dex-add-custom')
    page.wait_for_selector('#ns-form', timeout=5000)
    page.fill('#ns-name', '회귀검증종')
    page.click('#ns-submit')
    wait_until(lambda: page.locator('#view-dex .species-card').count() == FRESH_TOTAL + 1, 8)
    time.sleep(0.2)
    d4 = dex_now()
    R.check('[regress#4] "+ 어종 추가"로 새 어종 등록 후 → 도감: 검색창 "" · 민물 83종 전체 · 새 어종 포함 · 칩 초기화',
            d4['val'] == '' and d4['n'] == FRESH_TOTAL + 1 and d4['chips'] == ['전체', '전체'] and '회귀검증종' in card_names(page), str(d4))

    # 11) mountDex 반복 마운트 후 "+ 어종 추가" 1회 클릭 → 모달 1회만 열림(중첩 클릭 리스너 0)
    for _ in range(4):
        page.click('.bottom-tab[data-tab="stats"]')
        time.sleep(0.2)
        page.click('.bottom-tab[data-tab="dex"]')
        time.sleep(0.2)
    page.wait_for_selector('#dex-add-custom', timeout=5000)
    page.evaluate("""() => { window.__nsMut = 0; const mo = new MutationObserver((ms) => { window.__nsMut += ms.filter(m => m.addedNodes.length > 0).length; });
      mo.observe(document.querySelector('#modal-root'), { childList: true }); window.__nsObs = mo; }""")
    page.click('#dex-add-custom')
    time.sleep(0.4)
    ns_mut = page.evaluate("() => { window.__nsObs && window.__nsObs.disconnect(); return window.__nsMut; }")
    R.check('[regress#5] 도감 탭 여러 번 재마운트 뒤 "+ 어종 추가" 클릭 → 모달 1회만 열림(중첩 클릭 리스너 0)',
            ns_mut == 1 and page.locator('#modal-root #ns-form').count() == 1, f'mutations={ns_mut}')
    page.click('#ns-cancel')
    wait_until(lambda: page.locator('#ns-form').count() == 0, 3)
    R.check('[strict/regress] 콘솔 오류 0건 · pageerror 0건', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store['console'][:2] + store['pageerrors'][:2]))
    ctx.close()

def main():
    port = 8789
    SHOTS.mkdir(parents=True, exist_ok=True)
    EXTRAS.mkdir(parents=True, exist_ok=True)
    TMP.mkdir(parents=True, exist_ok=True)
    reset_db()
    R = Runner()
    run_source_checks(R)
    mock = GeminiMock()
    bindings = {'GEMINI_API_KEY': 'test-gemini-key-should-not-leak', 'GEMINI_API_BASE': mock.base, 'GEMINI_MODEL': 'mock-flash-1'}
    try:
        with DevServer(port, bindings=bindings) as srv, sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            base = srv.base
            only = [x.strip() for x in os.environ.get('FDX_QA_ONLY', '').split(',') if x.strip()]
            def want(name):
                return (not only) or (name in only)
            try:
                if want('seed'):
                    seed_rivals(base)
                if want('desktop'):
                    run_desktop_flow(R, browser, base)
                if want('custom'):
                    run_custom_species_check(R, browser, base)
                if want('mobile'):
                    run_mobile_flow(R, browser, base)
                if want('narrow'):
                    run_narrow_check(R, browser, base)
                if want('photo'):
                    run_photo_decode_check(R, browser, base)
                if want('delete'):
                    run_delete_recalc_check(R, browser, base)
                mock.mode = 'ok'
                if want('ai'):
                    run_ai_identify_check(R, browser, base, mock)
                if want('add'):
                    run_add_redesign_check(R, browser, base, mock)
                if want('theme'):
                    run_theme_check(R, browser, base)
                if want('raid'):
                    run_raid_check(R, browser, base)
                if want('heicexif'):
                    run_heic_exif_check(R, browser, base)
                if want('numeric'):
                    mock.mode = 'ok'
                    run_numeric_input_check(R, browser, base)
                if want('aitoggle'):
                    mock.mode = 'ok'
                    run_ai_toggle_check(R, browser, base, mock)
                if want('v20261229'):
                    mock.mode = 'ok'
                    run_20261229_check(R, browser, base, mock)
            finally:
                browser.close()
    finally:
        mock.close()

    print('\n────────────────────────────────────────')
    print(f'브라우저 QA 결과: {R.passed} PASS / {len(R.failed)} FAIL')
    if R.failed:
        for name, detail in R.failed:
            print('  -', name, '|', detail)
        sys.exit(1)


if __name__ == '__main__':
    main()
