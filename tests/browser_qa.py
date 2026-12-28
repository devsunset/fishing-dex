#!/usr/bin/env python3
"""fishing-dex 실브라우저(Playwright Chromium) QA.

데스크톱 1440×900 · 모바일 390×844 · 좁은 모바일 360×740 에서
로그인 → 도감 탭/검색/필터 → 어종 상세 → 조과 등록(사진 EXIF·리사이즈·금어기/금지체장 경고·PB 판정)
→ 기록 필터/수정/삭제 → 통계 갱신 → 로그아웃 을 실제로 눌러 검증하고 스크린샷을 저장한다.

실행: python3 tests/browser_qa.py
"""
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _server import ROOT, DevServer, reset_db  # noqa: E402

SHOTS = Path('/workspace/downloads/fishing-dex')
EXTRAS = SHOTS / 'extras'
FIXTURES = ROOT / 'tests' / 'fixtures'
PASSWORD = '1234'

for p in (ROOT / '.dev.vars',):
    if p.exists():
        for line in p.read_text(encoding='utf-8').splitlines():
            if line.startswith('ADMIN_PASSWORD='):
                PASSWORD = line.split('=', 1)[1].strip()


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


def real_console_errors(store):
    """로그인 실패(비밀번호 오류 401)는 의도된 테스트라 그 네트워크 로그만 분리한다."""
    real = []
    expected = []
    for text, url in store['console']:
        if 'Failed to load resource' in text and '401' in text and url.endswith('/api/auth/login'):
            expected.append((text, url))
        else:
            real.append((text, url))
    return real, expected


def overflow_report(page):
    return page.evaluate("""() => {
      const de = document.documentElement, b = document.body;
      return { sw: de.scrollWidth, bw: b.scrollWidth, iw: window.innerWidth };
    }""")


def check_no_overflow(R, page, label):
    rep = overflow_report(page)
    ok = rep['sw'] <= rep['iw'] + 1 and rep['bw'] <= rep['iw'] + 1
    R.check(f'[{label}] 가로 넘침 없음 ({rep["iw"]}px)', ok, str(rep))


def login(page, base, pw=PASSWORD):
    page.goto(base + '/', wait_until='networkidle')
    page.wait_for_selector('#login-view:not([hidden])', timeout=8000)
    page.fill('#login-password', pw)
    page.click('#login-submit')


def wait_dex(page, count=None):
    ok = wait_until(lambda: page.locator('#view-dex .species-card').count() > 0, 8)
    if not ok:
        return False
    if count is not None:
        return wait_until(lambda: page.locator('#view-dex .species-card').count() == count, 6)
    return True


def card_names(page, scope='#view-dex .species-card .species-name'):
    return [t.strip() for t in page.locator(scope).all_inner_texts()]


def click_nav(page, tab, mobile):
    sel = f'.bottom-tab[data-tab="{tab}"]' if mobile else f'.top-tab[data-tab="{tab}"]'
    page.click(sel)
    time.sleep(0.15)


def get_current_hash(page):
    return page.evaluate('() => location.hash')


def run_flow(R, browser, base, *, label, viewport, mobile, species_query, species_name, species_slug,
             spot, len_a, len_b, len_c, len_edit, shots=False):
    print(f'\n═══ {label} 흐름 시작 ═══')
    ctx = browser.new_context(
        viewport=viewport,
        device_scale_factor=2 if mobile else 1,
        is_mobile=mobile,
        has_touch=mobile,
        locale='ko-KR',
        timezone_id='Asia/Seoul',
        geolocation={'latitude': 37.5665, 'longitude': 126.9780},
        permissions=['geolocation'],
    )
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    memo_a = f'QA {label} 첫 기록'
    memo_c = f'QA {label} 세 번째 기록'

    # 1) 첫 화면: 로그인
    page.goto(base + '/', wait_until='networkidle')
    R.check(f'[{label}] 첫 진입 로그인 화면', page.is_visible('#login-view') and not page.is_visible('#app-shell'))
    R.check(f'[{label}] 로그인 화면 콘솔오류 0', len(store['console']) == 0 and len(store['pageerrors']) == 0, str(store))
    check_no_overflow(R, page, f'{label} 로그인')
    R.check(f'[{label}] 로그인 화면 에디토리얼 타이틀(FISHING DEX · 낚시도감)',
            'FISHING DEX' in page.inner_text('#login-view') and '낚시도감' in page.inner_text('#login-view'))
    if shots and not mobile:
        page.screenshot(path=str(SHOTS / 'desktop-login.png'))
    if shots and mobile:
        page.screenshot(path=str(EXTRAS / 'mobile-login.png'))

    # 2) 로그인 실패
    page.fill('#login-password', '9999')
    page.click('#login-submit')
    page.wait_for_selector('#login-error:not([hidden])', timeout=5000)
    err_text = page.inner_text('#login-error')
    R.check(f'[{label}] 잘못된 비밀번호 → 오류 표시', '비밀번호가 올바르지 않습니다' in err_text, err_text)
    R.check(f'[{label}] 실패 후 로그인 화면 유지', page.is_visible('#login-view') and not page.is_visible('#app-shell'))

    # 3) 로그인 성공
    page.fill('#login-password', PASSWORD)
    page.click('#login-submit')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=8000)
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    R.check(f'[{label}] 로그인 성공 → 앱 표시', page.is_visible('#app-shell') and not page.is_visible('#login-view'))
    R.check(f'[{label}] 도감 탭 기본 열림', page.is_visible('#view-dex'))
    if mobile:
        R.check(f'[{label}] 모바일 하단 내비 표시 / 상단 내비 숨김', page.is_visible('.bottom-nav') and not page.is_visible('.top-nav'))
    else:
        R.check(f'[{label}] 데스크톱 상단 내비 표시 / 하단 내비 숨김', page.is_visible('.top-nav') and not page.is_visible('.bottom-nav'))
    R.check(f'[{label}] 바다 90종 카드 렌더', wait_dex(page, 90))
    check_no_overflow(R, page, f'{label} 도감 바다')
    R.check(f'[{label}] 요약 "0 / 90종"', '0' in page.inner_text('#dex-summary-num') and '90' in page.inner_text('#dex-summary-num'), page.inner_text('#dex-summary-num'))
    R.check(f'[{label}] 아웃도어 매거진 히어로 타이틀(바다 어종 도감) + 카드 일러스트 컬러',
            page.inner_text('#dex-hero-title').strip() == '바다 어종 도감'
            and page.locator('#view-dex .species-card .species-art svg.sil').count() > 0
            and 'linearGradient' in page.locator('#view-dex .species-card .species-art svg.sil').first.evaluate('el => el.outerHTML'))

    # 4) 바다/민물 탭 전환
    page.click('#view-dex .water-btn[data-water="fresh"]')
    R.check(f'[{label}] 민물 탭 → 45종', wait_dex(page, 45))
    R.check(f'[{label}] 민물 탭 활성/요약', 'is-active' in page.get_attribute('#view-dex .water-btn[data-water="fresh"]', 'class')
            and '45' in page.inner_text('#dex-summary-num') and 'accent-fresh' in page.get_attribute('#view-dex', 'class'),
            page.inner_text('#dex-summary-num'))
    R.check(f'[{label}] 민물 히어로 타이틀(민물 어종 도감)', page.inner_text('#dex-hero-title').strip() == '민물 어종 도감', page.inner_text('#dex-hero-title'))
    check_no_overflow(R, page, f'{label} 도감 민물')
    if shots and not mobile:
        page.evaluate('() => window.scrollTo(0, 0)')
        time.sleep(0.25)
        page.screenshot(path=str(SHOTS / 'desktop-dex-fresh.png'))
    page.click('#view-dex .water-btn[data-water="sea"]')
    R.check(f'[{label}] 바다 탭 복귀 → 90종', wait_dex(page, 90))

    # 5) 초성 검색 + 일반 검색 + 지우기
    page.fill('#dex-search', 'ㄱㅇ')
    R.check(f'[{label}] 초성 "ㄱㅇ" 검색 결과 표시', wait_until(lambda: 1 <= page.locator('#view-dex .species-card').count() < 90, 5))
    names = card_names(page)
    R.check(f'[{label}] 초성 "ㄱㅇ" → 광어 포함', '광어' in names, str(names))
    R.check(f'[{label}] 검색어 지우기 버튼 표시', page.is_visible('#dex-search-clear'))
    page.click('#dex-search-clear')
    R.check(f'[{label}] 지우기 → 90종 복귀', wait_dex(page, 90))
    page.fill('#dex-search', '쥐노래미')
    R.check(f'[{label}] 이름 검색 "쥐노래미" → 1종', wait_until(lambda: page.locator('#view-dex .species-card').count() == 1, 5))
    page.fill('#dex-search', '없는물고기zz')
    page.wait_for_selector('#dex-empty:not([hidden])', timeout=5000)
    R.check(f'[{label}] 없는 검색어 → 빈 상태 안내', '맞는 어종이 없습니다' in page.inner_text('#dex-empty'), page.inner_text('#dex-empty'))
    page.click('#dex-search-clear')
    R.check(f'[{label}] 검색 초기화 → 90종', wait_dex(page, 90))

    # 6) 상태 필터 / 카테고리 필터
    page.click('#dex-status .chip[data-status="caught"]')
    time.sleep(0.2)
    n_caught = page.locator('#view-dex .species-card').count()
    n_uncaught_classes = page.locator('#view-dex .species-card:not(.is-caught)').count()
    R.check(f'[{label}] "잡은 어종" 필터는 잡은 카드만', n_uncaught_classes == 0, f'count={n_caught}')
    page.click('#dex-status .chip[data-status="uncaught"]')
    time.sleep(0.2)
    n_uncaught = page.locator('#view-dex .species-card').count()
    n_caught_classes = page.locator('#view-dex .species-card.is-caught').count()
    R.check(f'[{label}] "미등록" 필터는 미등록 카드만', n_caught_classes == 0, f'count={n_uncaught}')
    R.check(f'[{label}] 잡은 어종 + 미등록 = 90', n_caught + n_uncaught == 90, f'{n_caught}+{n_uncaught}')
    page.click('#dex-status .chip[data-status="all"]')
    wait_dex(page, 90)

    # 카테고리 돔류
    page.locator('#dex-categories .chip', has_text='돔류').first.click()
    R.check(f'[{label}] 카테고리 "돔류" → 5종', wait_until(lambda: page.locator('#view-dex .species-card').count() == 5, 5),
            str(page.locator('#view-dex .species-card').count()))
    R.check(f'[{label}] 돔류 카드 목록', set(card_names(page)) == {'참돔', '감성돔', '돌돔', '벵에돔', '자리돔'}, str(card_names(page)))
    page.locator('#dex-categories .chip', has_text='전체').first.click()
    R.check(f'[{label}] 카테고리 전체 → 90종', wait_dex(page, 90))

    # 7) 어종 상세 드로어
    page.locator('#view-dex .species-card', has_text=species_name).first.click()
    page.wait_for_selector('#species-drawer:not([hidden]) #drawer-add-btn', timeout=8000)
    R.check(f'[{label}] 어종 상세 드로어 열림', page.is_visible('#species-drawer') and page.is_visible('#drawer-backdrop'))
    title = page.inner_text('#species-drawer .drawer-title')
    R.check(f'[{label}] 드로어 제목 = {species_name}', species_name in title, title)
    facts_text = page.inner_text('#species-drawer .facts')
    R.check(f'[{label}] 드로어 제철/미끼/금어기/금지체장 표시',
            all(k in facts_text for k in ['제철', '대표 미끼', '금어기', '금지체장']), facts_text[:120])
    R.check(f'[{label}] 드로어 참고 고지 표시', '최신 고시' in page.inner_text('#species-drawer .legal-note'))
    R.check(f'[{label}] 미등록 어종은 기록 없음 안내', '아직 기록이 없습니다' in page.inner_text('#species-drawer'))
    check_no_overflow(R, page, f'{label} 어종 드로어')
    if shots and not mobile:
        page.screenshot(path=str(EXTRAS / 'desktop-species-drawer.png'))

    # "+ 이 어종으로 등록" → 등록 폼
    page.click('#drawer-add-btn')
    page.wait_for_selector('#catch-form', timeout=8000)
    R.check(f'[{label}] 이 어종으로 등록 → 폼 이동 + 어종 선택됨',
            species_slug in get_current_hash(page) and page.is_visible('#selected-species')
            and species_name in page.inner_text('#selected-species'), get_current_hash(page))
    R.check(f'[{label}] 선택 어종은 검색창 숨김', not page.is_visible('#species-search'))
    R.check(f'[{label}] 금어기/금지체장 배너 표시', page.is_visible('#legal-banner') and '금지체장' in page.inner_text('#legal-banner'))
    banner_init = page.inner_text('#legal-banner')
    R.check(f'[{label}] 경고 배너 한국어 받침 조사({species_name}는 · 은(는) 없음)',
            f'{species_name}는' in banner_init and '은(는)' not in banner_init, banner_init[:160])
    form_text = page.inner_text('#catch-form')
    R.check(f'[{label}] 수역 라벨 "바다 / 민물" 표시 · "물때 구분" 없음',
            '바다 / 민물' in form_text and '물때' not in form_text, form_text[:120].replace('\n', ' | '))

    # 8) 사진 첨부 → EXIF 자동 입력 + 리사이즈
    page.set_input_files('#photo-input', str(FIXTURES / 'catch_exif.jpg'))
    page.wait_for_selector('#photo-preview-box:not([hidden])', timeout=10000)
    page.wait_for_selector('#photo-status:not([hidden])', timeout=10000)
    ps = page.inner_text('#photo-status')
    R.check(f'[{label}] EXIF 촬영일시 자동 입력', page.input_value('#f-caught-at') == '2026-12-20T06:45', page.input_value('#f-caught-at'))
    R.check(f'[{label}] EXIF GPS 좌표 자동 입력',
            page.input_value('#f-lat') == '37.353472' and page.input_value('#f-lng') == '126.775056',
            f"{page.input_value('#f-lat')}, {page.input_value('#f-lng')}")
    R.check(f'[{label}] 사진 상태 문구(EXIF+리사이즈)', 'EXIF에서' in ps and '1200×' in ps, ps)
    nat = page.evaluate("() => { const i = document.querySelector('#photo-preview-img'); return { w: i.naturalWidth, h: i.naturalHeight, src: i.src.slice(0, 5) }; }")
    R.check(f'[{label}] 미리보기 이미지 로드(1200px 이하)', nat['w'] == 1200 and nat['h'] == 900 and nat['src'] == 'blob:', str(nat))

    # 9) 금지체장 경고 배너 (종에 따라 다르므로 공통 규칙으로 확인)
    page.fill('#f-length', '10')
    banner_cls = page.get_attribute('#legal-banner', 'class')
    R.check(f'[{label}] 10cm 입력 → 금지체장 경고 배너(is-warn)',
            'is-warn' in banner_cls and '금지체장 미만' in page.inner_text('#legal-banner'), banner_cls)
    R.check(f'[{label}] 경고 배너에 참고용 고지', '최신 고시' in page.inner_text('#legal-banner'))
    page.fill('#f-length', '')
    if species_slug == 'jwi-noraemi':
        # 2026-12-20 은 쥐노래미 금어기(11/1~12/31) → 날짜만으로도 경고
        R.check(f'[{label}] 쥐노래미 12/20 → 금어기 경고 자동 표시',
                'is-warn' in page.get_attribute('#legal-banner', 'class') and '금어기' in page.inner_text('#legal-banner'),
                page.inner_text('#legal-banner')[:160])
        page.fill('#f-caught-at', '2026-06-15T10:00')
        time.sleep(0.2)
        R.check(f'[{label}] 날짜 6/15 변경 → 금어기 경고 해제',
                'is-warn' not in page.get_attribute('#legal-banner', 'class'), page.get_attribute('#legal-banner', 'class'))
        page.fill('#f-caught-at', '2026-12-20T06:45')
        time.sleep(0.2)
        R.check(f'[{label}] 날짜 12/20 복귀 → 금어기 경고 재표시',
                'is-warn' in page.get_attribute('#legal-banner', 'class'), page.get_attribute('#legal-banner', 'class'))

    # 10) 현재 위치 버튼 / 지우기
    page.click('#geo-btn')
    R.check(f'[{label}] 현재 위치 → 좌표 입력',
            wait_until(lambda: page.input_value('#f-lat') == '37.5665' and page.input_value('#f-lng') == '126.978', 6),
            f"{page.input_value('#f-lat')}, {page.input_value('#f-lng')}")
    R.check(f'[{label}] 위치 안내 문구', '현재 위치를 좌표로' in page.inner_text('#geo-status'), page.inner_text('#geo-status'))
    R.check(f'[{label}] 좌표 지우기 버튼 표시', page.is_visible('#geo-clear'))
    page.click('#geo-clear')
    R.check(f'[{label}] 좌표 지우기 → 입력 비움', page.input_value('#f-lat') == '' and page.input_value('#f-lng') == '' and not page.is_visible('#geo-clear'))
    page.click('#geo-btn')
    wait_until(lambda: page.input_value('#f-lat') == '37.5665', 6)

    # 11) 나머지 필드 (첫 기록)
    if species_slug == 'jwi-noraemi':
        # 첫 기록은 금어기·금지체장 경고 상태(15cm, 방생) 그대로 저장해 화면을 남긴다
        page.fill('#f-length', str(len_a))
        page.fill('#f-weight', '0.08')
        page.fill('#f-bait', '갯지렁이, 지그헤드')
        page.fill('#f-spot', spot)
        page.fill('#f-memo', memo_a + ' (방생)')
        page.click('.seg-btn[data-disp="released"]')
        R.check(f'[{label}] 금어기+금지체장 동시 경고', page.inner_text('#legal-banner').count('금지체장 미만') >= 1 and '금어기' in page.inner_text('#legal-banner'))
        R.check(f'[{label}] 첫 포획 안내(PB 힌트)', '첫 포획' in page.inner_text('#legal-banner'))
        check_no_overflow(R, page, f'{label} 조과 등록')
        if shots:
            page.screenshot(path=str(SHOTS / 'mobile-catch-form.png'), full_page=True)
            page.screenshot(path=str(EXTRAS / 'mobile-catch-form-viewport.png'))
    else:
        page.fill('#f-length', str(len_a))
        page.fill('#f-weight', '0.35')
        page.fill('#f-bait', '생새우, 지그헤드')
        page.fill('#f-spot', spot)
        page.fill('#f-memo', memo_a)
        R.check(f'[{label}] 신기록/PB 힌트 문구', '첫 포획' in page.inner_text('#legal-banner'))
        check_no_overflow(R, page, f'{label} 조과 등록')
        if shots:
            page.screenshot(path=str(EXTRAS / 'desktop-catch-form.png'), full_page=True)

    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    kicker = page.inner_text('#modal-root .result-kicker')
    m_title = page.inner_text('#modal-root .result-title')
    m_detail = page.inner_text('#modal-root .result-detail')
    R.check(f'[{label}] 첫 등록 결과 모달 "첫 포획"', kicker == '첫 포획' and species_name in m_title, f'{kicker} / {m_title}')
    R.check(f'[{label}] 첫 등록 모달에 PB 문구', 'PB' in m_detail, m_detail)
    R.check(f'[{label}] 모달에 어종 일러스트/사진 표시', page.locator('#modal-root .result-art svg, #modal-root .result-art img').count() == 1)
    if shots:
        page.screenshot(path=str(EXTRAS / f'{label}-result-modal.png'))
    page.click('#modal-root [data-result="records"]')
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check(f'[{label}] 기록 보기 → 기록 탭 + 방금 기록 표시',
            page.is_visible('#view-records') and species_name in page.inner_text('#records-list')
            and str(len_a) in page.inner_text('#records-list'), page.inner_text('#records-list')[:120])
    card_a_loc = page.locator('#view-records .record-card', has_text=memo_a).first
    page.wait_for_selector('#records-list .record-card', timeout=6000)
    card_a = card_a_loc.inner_text()
    R.check(f'[{label}] 첫 기록 카드: 포인트·미끼·좌표 링크',
            spot in card_a and '미끼' in card_a and '카카오맵' in card_a and '네이버지도' in card_a and '어항 지도' in card_a, card_a[:200])
    links = card_a_loc.locator('a').evaluate_all(
        "els => els.map(a => ({href: a.href, target: a.target, rel: a.rel}))")
    R.check(f'[{label}] 외부 지도 링크 3종(새 탭·noopener)',
            len(links) >= 3 and all(l['target'] == '_blank' and 'noopener' in l['rel'] for l in links)
            and any('map.kakao.com' in l['href'] and '37.5665' in l['href'] for l in links)
            and any('map.naver.com' in l['href'] and '126.978' in l['href'] for l in links)
            and any('harbor-fishing-map.pages.dev' in l['href'] for l in links), str(links))
    if species_slug == 'jwi-noraemi':
        R.check(f'[{label}] 방생 기록 표시', '방생' in card_a and 'PB' in card_a, card_a[:120])

    # 12) 두 번째 조과 (더 큰 체장 → 신기록) — 상단/하단 "등록" 탭에서 검색으로 선택
    click_nav(page, 'add', mobile)
    page.wait_for_selector('#catch-form', timeout=8000)
    R.check(f'[{label}] 등록 탭 새 폼 열림', not page.is_visible('#selected-species'))
    page.fill('#species-search', species_query)
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    res_names = [t.split('\n')[0].strip() for t in page.locator('#species-results .sr-name').all_inner_texts()]
    R.check(f'[{label}] 폼 초성 검색 "{species_query}" → {species_name} 후보', species_name in res_names, str(res_names))
    page.locator('#species-results .species-result', has_text=species_name).first.click()
    R.check(f'[{label}] 검색 결과 선택 → 선택 카드 표시', page.is_visible('#selected-species') and species_name in page.inner_text('#selected-species'))
    R.check(f'[{label}] 기존 기록 표시(미등록 아님)', 'PB' in page.inner_text('#selected-species'), page.inner_text('#selected-species'))
    page.fill('#f-length', str(len_b))
    page.fill('#f-spot', spot)
    page.fill('#f-bait', '생새우')
    if not mobile:
        page.fill('#f-caught-at', '2026-11-05T07:00')
    delta_b = len_b - len_a
    R.check(f'[{label}] 신기록 힌트 표시', '신기록' in page.inner_text('#legal-banner') and f'+{delta_b:.1f}cm' in page.inner_text('#legal-banner').replace(' ', ''), page.inner_text('#legal-banner')[-140:])
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    kicker = page.inner_text('#modal-root .result-kicker')
    m_title = page.inner_text('#modal-root .result-title')
    m_detail = page.inner_text('#modal-root .result-detail')
    R.check(f'[{label}] 두 번째 기록 → "신기록" 모달', kicker == '신기록' and f'+{delta_b:.1f}cm' in m_title and f'{len_b:.1f}cm' in m_detail, f'{kicker} / {m_title} / {m_detail}')
    page.click('#modal-root [data-result="dex"]')
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    sel_card = '#view-dex .species-card.is-caught[data-slug="%s"]' % species_slug
    page.wait_for_selector(sel_card, timeout=8000)
    ok_dex_upd = wait_until(lambda: f'PB {len_b:.1f}cm' in page.inner_text(sel_card) and '2마리' in page.inner_text(sel_card), 8)
    R.check(f'[{label}] 도감에서 보기 → 도감 탭 + PB/마릿수 갱신',
            ok_dex_upd and page.is_visible('#view-dex') and get_current_hash(page) == '#/dex',
            page.inner_text(sel_card) if page.locator(sel_card).count() else 'no card')

    # 13) 세 번째 조과 (더 작은 체장 → PB 아님) → 결과 모달 확인 후 기록에서 삭제
    click_nav(page, 'add', mobile)
    page.wait_for_selector('#catch-form', timeout=8000)
    page.fill('#species-search', species_name)
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text=species_name).first.click()
    page.fill('#f-length', str(len_c))
    page.fill('#f-spot', spot)
    page.fill('#f-memo', memo_c)
    if not mobile:
        page.fill('#f-caught-at', '2026-11-06T08:00')
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    kicker = page.inner_text('#modal-root .result-kicker')
    m_detail = page.inner_text('#modal-root .result-detail')
    R.check(f'[{label}] 세 번째 기록 → "등록 완료"(PB 유지)', kicker == '등록 완료' and f'{len_b:.1f}cm' in m_detail and '유지' in m_detail, f'{kicker} / {m_detail}')
    page.click('#modal-root [data-result="records"]')
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    n_before = page.locator('#view-records .record-card').count()
    R.check(f'[{label}] 기록 3건 표시', wait_until(lambda: page.locator('#view-records .record-card').count() == n_before and n_before >= 3, 5), str(n_before))

    # 14) 기록 필터 (바다/민물 · 포획/방생 · 포인트)
    page.click('#rec-water .chip[data-water="fresh"]')
    wait_until(lambda: page.locator('#view-records .record-card').count() == 0 and page.is_visible('#records-empty'), 6)
    R.check(f'[{label}] 기록 필터 "민물" → 민물 기록 없음(빈 상태 안내)',
            page.locator('#view-records .record-card').count() == 0 and '조건에 맞는 기록이 없습니다' in page.inner_text('#records-empty'),
            page.locator('#view-records .record-card').count())
    page.click('#rec-water .chip[data-water="sea"]')
    wait_until(lambda: page.locator('#view-records .record-card').count() >= 3, 6)
    R.check(f'[{label}] 기록 필터 "바다" → 바다만', all(t.strip() == '바다' for t in page.locator('#view-records .record-water').all_inner_texts()))
    page.click('#rec-disp .chip[data-disp="released"]')
    ok_rel = wait_until(lambda: page.locator('#view-records .record-card .disp-tag.released').count() == page.locator('#view-records .record-card').count()
                        and (page.locator('#view-records .record-card').count() >= 1 or page.is_visible('#records-empty')), 6)
    R.check(f'[{label}] 기록 필터 "방생" → 방생만(또는 없음 안내)', ok_rel,
            f"cards={page.locator('#view-records .record-card').count()}")
    page.click('#rec-disp .chip[data-disp="kept"]')
    ok_kept = wait_until(lambda: page.locator('#view-records .record-card').count() >= 1
                         and page.locator('#view-records .record-card .disp-tag.kept').count() == page.locator('#view-records .record-card').count(), 6)
    R.check(f'[{label}] 기록 필터 "포획" → 포획만', ok_kept,
            f"cards={page.locator('#view-records .record-card').count()}")
    page.click('#rec-disp .chip[data-disp=""]')
    wait_until(lambda: page.locator('#view-records .record-card').count() >= n_before, 6)
    spot_opts = page.locator('#rec-spot option').all_inner_texts()
    R.check(f'[{label}] 포인트 필터 옵션에 "{spot}"', any(spot in o for o in spot_opts), str(spot_opts))
    page.select_option('#rec-spot', label=spot)
    ok_spot = wait_until(lambda: page.locator('#view-records .record-card').count() >= 1
                         and all(spot in t for t in page.locator('#view-records .record-spot').all_inner_texts()), 6)
    R.check(f'[{label}] 포인트 필터 적용 → 해당 포인트만', ok_spot,
            str(page.locator('#view-records .record-spot').all_inner_texts()))
    page.select_option('#rec-spot', label='포인트: 전체')
    wait_until(lambda: page.locator('#view-records .record-card').count() >= n_before, 6)
    check_no_overflow(R, page, f'{label} 기록 목록')
    if shots:
        wait_until(lambda: page.locator('.toast').count() == 0, 6)
        page.screenshot(path=str(EXTRAS / ('mobile-records.png' if mobile else 'desktop-records.png')), full_page=True)

    # 15) 기록 수정: 가장 최근(세 번째) 기록의 메모/체장 수정
    edit_card = page.locator('#view-records .record-card', has_text=memo_c).first
    edit_card.locator('[data-action="edit"]').click()
    page.wait_for_selector('#catch-form', timeout=8000)
    R.check(f'[{label}] 수정 폼 열림("기록 수정") + 프리필',
            '기록 수정' in page.inner_text('#view-add .view-title') and float(page.input_value('#f-length')) == float(len_c),
            f"{page.inner_text('#view-add .view-title')} / {page.input_value('#f-length')}")
    R.check(f'[{label}] 수정 폼 어종/포인트 프리필', species_name in page.inner_text('#selected-species') and page.input_value('#f-spot') == spot)
    page.fill('#f-length', str(len_edit))
    page.fill('#f-memo', 'QA 수정 완료 메모')
    page.click('#catch-submit')
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    ok_edit = wait_until(lambda: 'QA 수정 완료 메모' in page.inner_text('#records-list'), 6)
    R.check(f'[{label}] 수정 저장 → 기록 목록 반영', ok_edit and f'{len_edit:.1f}cm' in page.inner_text('#records-list'), page.inner_text('#records-list')[:200])
    R.check(f'[{label}] 수정 토스트 표시', wait_until(lambda: '수정했습니다' in ' '.join(page.locator('.toast').all_inner_texts()), 3))

    # 16) 기록 삭제: 방금 수정한(원래 세 번째) 기록 → 확인 모달 취소 → 다시 삭제
    target = page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').first
    target.locator('[data-action="delete"]').click()
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    R.check(f'[{label}] 삭제 확인 모달', '기록을 삭제할까요' in page.inner_text('#modal-root .confirm-card'))
    page.click('#modal-root [data-cf="cancel"]')
    R.check(f'[{label}] 삭제 취소 → 기록 유지', page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').count() == 1)
    page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').first.locator('[data-action="delete"]').click()
    page.wait_for_selector('#modal-root .confirm-card', timeout=5000)
    page.click('#modal-root [data-cf="ok"]')
    R.check(f'[{label}] 삭제 확인 → 카드 제거 + 토스트',
            wait_until(lambda: page.locator('#view-records .record-card', has_text='QA 수정 완료 메모').count() == 0, 6)
            and wait_until(lambda: '삭제했습니다' in ' '.join(page.locator('.toast').all_inner_texts()), 4))

    # 17) 통계: 이 흐름에서 남긴 2건(첫 기록 + 두 번째 기록) 반영 확인
    click_nav(page, 'stats', mobile)
    page.wait_for_selector('#view-stats .stat-cards', timeout=8000)
    R.check(f'[{label}] 통계 탭 렌더', page.is_visible('#view-stats .stat-cards'))
    st_text = page.inner_text('#view-stats')
    st_data = page.evaluate("() => fetch('/api/stats').then(r => r.json())")
    R.check(f'[{label}] 통계 요약 일치(API↔화면)',
            st_data['summary']['total_catches'] >= 2 and str(st_data['summary']['total_catches']) in st_text, str(st_data['summary']))
    R.check(f'[{label}] 통계 상단 바다/민물 수집 카드', page.locator('#view-stats .stat-card.sea').count() == 1 and page.locator('#view-stats .stat-card.fresh').count() == 1)
    R.check(f'[{label}] 월별 차트 12칸', page.locator('#view-stats .month-chart .m-col').count() == 12)
    cur_cnt = page.locator('#view-stats .month-chart .m-col.is-current .m-count').inner_text().strip()
    min_cur = 1 if not mobile else 2
    R.check(f'[{label}] 이번 달 막대 = 이번 달 조과 수', int(cur_cnt) == sum(m['count'] for m in st_data['monthly'] if m['ym'] == st_data['monthly'][-1]['ym']) and int(cur_cnt) >= min_cur, cur_cnt)
    R.check(f'[{label}] PB TOP 5에 {species_name} {len_b:.1f}cm 표시',
            species_name in page.inner_text('#view-stats .top-list') and f'{len_b:.1f}' in page.inner_text('#view-stats .top-list'),
            page.inner_text('#view-stats .top-list')[:160])
    R.check(f'[{label}] 자주 잡은 포인트에 "{spot}"', spot in page.inner_text('#view-stats .panel-grid'))
    R.check(f'[{label}] 자주 쓴 미끼에 "생새우"', '생새우' in page.inner_text('#view-stats .panel-grid'))
    # 삭제한 기록이 통계에서도 빠졌는지 (이번 흐름에서 만든 메모가 통계 수치와 불일치하지 않는지)
    R.check(f'[{label}] 통계 총 마릿수 = API 총계', str(st_data['summary']['total_catches']) in page.inner_text('#view-stats .stat-row'))
    check_no_overflow(R, page, f'{label} 통계')
    if shots:
        wait_until(lambda: page.locator('.toast').count() == 0, 6)
        page.screenshot(path=str(EXTRAS / ('mobile-stats.png' if mobile else 'desktop-stats.png')), full_page=True)

    # 18) 도감 탭 최종 상태 스크린샷 (도감 바다 탭)
    click_nav(page, 'dex', mobile)
    wait_dex(page, 90)
    page.click('#view-dex .water-btn[data-water="sea"]')
    time.sleep(0.2)
    if page.locator('#view-dex .species-card', has_text=species_name).count():
        card = page.inner_text('#view-dex .species-card:has-text("%s")' % species_name)
        R.check(f'[{label}] 도감 카드 최종: PB {len_b:.1f}cm · 2마리', f'PB {len_b:.1f}cm' in card and '2마리' in card, card)
    page.evaluate('() => window.scrollTo(0, 0)')
    wait_until(lambda: page.locator('.toast').count() == 0, 6)
    time.sleep(0.2)
    if shots:
        if mobile:
            page.screenshot(path=str(SHOTS / 'mobile-dex-sea.png'))
            page.screenshot(path=str(EXTRAS / 'mobile-dex-sea-full.png'), full_page=True)
        else:
            page.screenshot(path=str(SHOTS / 'desktop-dex-sea.png'))
            page.screenshot(path=str(EXTRAS / 'desktop-dex-sea-full.png'), full_page=True)
    check_no_overflow(R, page, f'{label} 도감 최종')

    # 19) 로그아웃 → 세션 해제 확인 → 재로그인
    page.click('#logout-btn')
    page.wait_for_selector('#login-view:not([hidden])', timeout=5000)
    R.check(f'[{label}] 로그아웃 → 로그인 화면', page.is_visible('#login-view') and not page.is_visible('#app-shell'))
    me = page.evaluate("() => fetch('/api/auth/me').then(r => r.json())")
    R.check(f'[{label}] 로그아웃 후 /api/auth/me → 미인증', me.get('authenticated') is False, str(me))
    status_species = page.request.get(base + '/api/species').status
    R.check(f'[{label}] 로그아웃 후 보호 API → 401', status_species == 401, str(status_species))
    login(page, base)
    page.wait_for_selector('#app-shell:not([hidden])', timeout=8000)
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    R.check(f'[{label}] 재로그인 성공', page.is_visible('#app-shell') and page.is_visible('#view-dex'))
    click_nav(page, 'records', mobile)
    page.wait_for_selector('#view-records .record-card', timeout=8000)
    R.check(f'[{label}] 재로그인 후 기록 유지', page.locator('#view-records .record-card').count() >= 2)
    page.click('#logout-btn')
    page.wait_for_selector('#login-view:not([hidden])', timeout=5000)

    # 콘솔 오류 / pageerror
    real, expected = real_console_errors(store)
    R.check(f'[{label}] 콘솔 오류 0건 (의도한 로그인 실패 401 네트워크 로그 {len(expected)}건 제외)', len(real) == 0, str(real[:3]))
    R.check(f'[{label}] pageerror 0건', len(store['pageerrors']) == 0, str(store['pageerrors'][:3]))

    ctx.close()


def run_narrow_check(R, browser, base):
    print('\n═══ 360×740 좁은 모바일 점검 ═══')
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)
    page.goto(base + '/', wait_until='networkidle')
    page.wait_for_selector('#login-view:not([hidden])', timeout=8000)
    check_no_overflow(R, page, '360 로그인')
    page.fill('#login-password', PASSWORD)
    page.click('#login-submit')
    page.wait_for_selector('#app-shell:not([hidden])', timeout=8000)
    wait_dex(page, 90)
    check_no_overflow(R, page, '360 도감 바다')
    page.click('#view-dex .water-btn[data-water="fresh"]')
    wait_dex(page, 45)
    check_no_overflow(R, page, '360 도감 민물')
    page.click('#view-dex .water-btn[data-water="sea"]')
    wait_dex(page, 90)
    page.locator('#view-dex .species-card').first.click()
    page.wait_for_selector('#species-drawer:not([hidden]) #drawer-add-btn', timeout=8000)
    check_no_overflow(R, page, '360 어종 드로어')
    page.click('#drawer-close-btn')
    click_nav(page, 'add', True)
    page.wait_for_selector('#catch-form', timeout=8000)
    check_no_overflow(R, page, '360 조과 등록')
    R.check('[360] 수역 라벨 "바다 / 민물"', '바다 / 민물' in page.inner_text('#catch-form'))
    page.fill('#species-search', '우럭')
    page.wait_for_selector('#species-results .species-result', timeout=6000)
    page.locator('#species-results .species-result', has_text='우럭').first.click()
    ok_ureok = wait_until(lambda: '우럭은' in page.inner_text('#legal-banner'), 5)
    nb = page.inner_text('#legal-banner')
    R.check('[360] 받침 어종 조사 "우럭은 23cm 이하" 표시', ok_ureok and '우럭은 23cm 이하' in nb and '우럭은(는)' not in nb, nb[:160])
    check_no_overflow(R, page, '360 조과 등록(우럭 선택)')
    click_nav(page, 'records', True)
    page.wait_for_selector('#view-records .records-filters', timeout=8000)
    time.sleep(0.4)
    check_no_overflow(R, page, '360 기록')
    click_nav(page, 'stats', True)
    page.wait_for_selector('#view-stats .stat-cards', timeout=8000)
    check_no_overflow(R, page, '360 통계')
    real, expected = real_console_errors(store)
    R.check('[360] 콘솔 오류 0건', len(real) == 0 and len(store['pageerrors']) == 0, str(real[:2] + store['pageerrors'][:2]))
    ctx.close()


def run_custom_species_check(R, browser, base):
    """새 희귀 어종 직접 추가 → 즉시 자동 선택 → 도감 표시 + 컬러 일러스트 렌더 검증."""
    print('\n═══ 새 어종 직접 추가 흐름 ═══')
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul')
    page = ctx.new_page()
    store = {'console': [], 'pageerrors': []}
    attach_listeners(page, store)

    login(page, base)
    page.wait_for_selector('#app-shell:not([hidden])', timeout=8000)
    wait_dex(page, 90)

    # 1) 도감 탭: 검색 결과 없음 → 빈 상태의 '직접 추가' 버튼
    page.fill('#dex-search', '없는물고기zz')
    page.wait_for_selector('#dex-empty:not([hidden])', timeout=5000)
    R.check('[custom] 도감 빈 검색 결과에 새 어종 직접 추가 버튼',
            page.locator('#dex-empty [data-new-species]').count() == 1)
    page.click('#dex-empty [data-new-species]')
    page.wait_for_selector('#modal-root #ns-form', timeout=5000)
    R.check('[custom] 새 어종 모달 열림 + 체형 10종 선택지',
            page.is_visible('#ns-form') and page.locator('#ns-shapes .ns-shape').count() == 10)
    R.check('[custom] 모달 미리보기 컬러 일러스트(그라데이션)',
            page.locator('#ns-preview svg.sil').count() == 1
            and 'linearGradient' in page.locator('#ns-preview svg.sil').first.evaluate('el => el.outerHTML'))
    page.fill('#ns-name', 'QA보라돌돔')
    page.fill('#ns-category', '아열대·손님고기')
    page.fill('#ns-name-en', 'QA violet rockfish')
    page.click('#ns-shapes .ns-shape[data-shape="rockfish"]')
    R.check('[custom] 체형 선택 → 미리보기 rockfish 로 교체',
            'is-active' in page.get_attribute('#ns-shapes .ns-shape[data-shape="rockfish"]', 'class')
            and 'sil-rockfish' in page.get_attribute('#ns-preview svg.sil', 'class'))
    page.click('#ns-submit')
    page.wait_for_selector('#modal-root #ns-form', state='detached', timeout=8000)
    card = page.locator('#view-dex .species-card', has_text='QA보라돌돔')
    R.check('[custom] 도감에 새 어종 카드 표시', wait_until(lambda: card.count() == 1, 8))
    ctext = card.first.inner_text() if card.count() else ''
    R.check('[custom] 카드: 직접 추가 표시 + No. 136 + 분류',
            '직접 추가' in ctext and 'No. 136' in ctext and '아열대·손님고기' in ctext, ctext.replace('\n', ' | '))
    svg_html = card.first.locator('.species-art svg.sil').evaluate('el => el.outerHTML') if card.count() else ''
    R.check('[custom] 카드 컬러 일러스트 렌더(rockfish·그라데이션·유색 패스)',
            'sil-rockfish' in svg_html and 'linearGradient' in svg_html and 'fill="url(#fg-' in svg_html, svg_html[:120])
    R.check('[custom] 새 어종 추가 후 요약 0 / 91종', '91' in page.inner_text('#dex-summary-num'), page.inner_text('#dex-summary-num'))
    R.check('[custom] 도감 검색어 초기화', page.input_value('#dex-search') == '')
    check_no_overflow(R, page, 'custom 도감')

    # 2) 조과 등록 화면: 찾는 어종 없음 → 새 어종 직접 추가 → 즉시 자동 선택
    click_nav(page, 'add', False)
    page.wait_for_selector('#catch-form', timeout=8000)
    R.check('[custom] 조과 등록 화면 새 어종 직접 추가 버튼 표시', page.is_visible('#species-add-custom'))
    page.fill('#species-search', '찾을수없는어종zz')
    page.wait_for_selector('#species-results .species-results-empty', timeout=5000)
    R.check('[custom] 검색 결과 없음 안내 + 하단 직접 추가 버튼 유지',
            page.is_visible('#species-add-custom') and '없습니다' in page.inner_text('#species-results'))
    page.click('#species-add-custom')
    page.wait_for_selector('#modal-root #ns-form', timeout=5000)
    page.fill('#ns-name', 'QA손님고기')
    page.click('#ns-form [data-ns-water="fresh"]')
    page.click('#ns-shapes .ns-shape[data-shape="bream"]')
    R.check('[custom] 민물 + 돔형 선택 → 미리보기 fresh·bream',
            'fresh' in page.get_attribute('#ns-preview', 'class')
            and 'sil-bream' in page.get_attribute('#ns-preview svg.sil', 'class'))
    page.click('#ns-submit')
    page.wait_for_selector('#modal-root #ns-form', state='detached', timeout=8000)
    R.check('[custom] 저장 직후 등록 폼에 새 어종 자동 선택',
            wait_until(lambda: page.is_visible('#selected-species') and 'QA손님고기' in page.inner_text('#selected-species'), 6),
            page.inner_text('#selected-species') if page.is_visible('#selected-species') else 'not selected')
    R.check('[custom] 선택 후 검색창·직접추가 버튼 숨김',
            not page.is_visible('#species-search') and not page.is_visible('#species-add-custom'))
    R.check('[custom] 선택 어종 일러스트 표시',
            page.locator('#selected-species .ss-art svg.sil-bream').count() == 1)
    R.check('[custom] 새 어종 한국어 조사 안내(받침 있는 이름)',
            'QA손님고기' in page.inner_text('#legal-banner') or '기타·희귀종' in page.inner_text('#selected-species'),
            page.inner_text('#legal-banner')[:120])

    page.fill('#f-length', '22.5')
    page.fill('#f-spot', '제주 서귀포')
    page.fill('#f-bait', '생새우')
    page.click('#catch-submit')
    page.wait_for_selector('#modal-root .modal-card', timeout=10000)
    R.check('[custom] 새 어종 첫 조과 결과 모달(첫 포획 + 컬러 일러스트)',
            page.inner_text('#modal-root .result-kicker').strip() == '첫 포획'
            and 'QA손님고기' in page.inner_text('#modal-root .result-title')
            and page.locator('#modal-root .result-art svg.sil-bream').count() == 1)
    page.click('#modal-root [data-result="dex"]')
    page.wait_for_selector('#view-dex:not([hidden])', timeout=8000)
    R.check('[custom] 도감에서 보기 → 민물 탭 자동 전환', wait_until(lambda: 'accent-fresh' in page.get_attribute('#view-dex', 'class'), 6))
    fresh_card = page.locator('#view-dex .species-card', has_text='QA손님고기')
    R.check('[custom] 민물 도감에 등록 카드 표시(직접 추가 + PB 22.5cm)', wait_until(lambda: fresh_card.count() == 1, 8))
    ftext = fresh_card.first.inner_text() if fresh_card.count() else ''
    R.check('[custom] 등록 카드: No. 137 · 직접 추가 · PB 22.5cm · 1마리',
            'No. 137' in ftext and '직접 추가' in ftext and 'PB 22.5cm' in ftext and '1마리' in ftext
            and 'is-caught' in fresh_card.first.get_attribute('class'), ftext.replace('\n', ' | '))
    check_no_overflow(R, page, 'custom 민물 도감')

    # 3) 중복 이름으로 추가 시도 → 409 오류 표시 유지
    click_nav(page, 'add', False)
    page.wait_for_selector('#catch-form', timeout=8000)
    page.click('#species-add-custom')
    page.wait_for_selector('#modal-root #ns-form', timeout=5000)
    page.fill('#ns-name', '광어')
    page.click('#ns-submit')
    page.wait_for_selector('#ns-error:not([hidden])', timeout=6000)
    R.check('[custom] 중복 어종명 → 409 안내 + 모달 유지',
            '이미 도감에 있는 어종' in page.inner_text('#ns-error') and page.is_visible('#ns-form'),
            page.inner_text('#ns-error'))
    page.click('#ns-cancel')
    R.check('[custom] 취소 → 모달 닫힘', not page.is_visible('#ns-form'))

    real, expected = real_console_errors(store)
    # 의도한 중복 이름 409 응답의 네트워크 로그는 분리한다
    dup_logs = [e for e in real if '409' in e[0] and e[1].endswith('/api/species')]
    real = [e for e in real if e not in dup_logs]
    R.check(f'[custom] 콘솔 오류 0건 (의도한 중복 409 네트워크 로그 {len(dup_logs)}건 제외)',
            len(real) == 0 and len(store['pageerrors']) == 0, str(real[:2] + store['pageerrors'][:2]))
    ctx.close()


def main():
    port = 8789
    SHOTS.mkdir(parents=True, exist_ok=True)
    EXTRAS.mkdir(parents=True, exist_ok=True)
    reset_db()
    R = Runner()
    with DevServer(port) as srv, sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        base = srv.base
        try:
            run_flow(
                R, browser, base,
                label='desktop-1440',
                viewport={'width': 1440, 'height': 900}, mobile=False,
                species_query='ㄱㅇ', species_name='광어', species_slug='gwang-eo',
                spot='시화방조제', len_a=41.0, len_b=45.0, len_c=38.0, len_edit=46.5,
                shots=True,
            )
            run_flow(
                R, browser, base,
                label='mobile-390',
                viewport={'width': 390, 'height': 844}, mobile=True,
                species_query='ㅈㄴㄹㅁ', species_name='쥐노래미', species_slug='jwi-noraemi',
                spot='영흥도 진두항', len_a=15.0, len_b=28.5, len_c=22.0, len_edit=29.0,
                shots=True,
            )
            run_narrow_check(R, browser, base)
            run_custom_species_check(R, browser, base)
        finally:
            browser.close()

    print('\n────────────────────────────────────────')
    print(f'브라우저 QA 결과: {R.passed} PASS / {len(R.failed)} FAIL')
    if R.failed:
        for name, detail in R.failed:
            print('  -', name, '|', detail)
        sys.exit(1)


if __name__ == '__main__':
    main()
