#!/usr/bin/env python3
"""fishing-dex 백엔드 API 실제 호출 E2E 테스트.

로컬 wrangler pages dev(D1 + Functions)를 띄워 모든 엔드포인트를 실제 HTTP 로 검증한다.
- 멀티유저 회원가입·로그인·프로필·비밀번호·로그아웃·브루트포스
- 멀티유저 데이터 격리(조과·커스텀 어종·사진·통계)
- 랭킹(수집왕·대물왕 전체/어종별·조과왕 all/year/month·수역 필터·show_in_ranking 제외·me 순위)
- 기존 기능(어종 233종 = 바다 151 + 민물 82, 방언/이명 검색, 초성 검색, EXIF 사진 D1 저장, 금어기/금지체장, PB 판정, 통계) 전량

실행: python3 tests/api_e2e.py [--port 8788] [--no-reset]
"""
import argparse
import base64
import csv
import hashlib
import hmac as hmac_mod
import io
import json
import sys
import time
import urllib.parse
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _server import ROOT, DevServer, reset_db, ensure_migrated  # noqa: E402

FIXTURES = ROOT / 'tests' / 'fixtures'

# 2026-12-29 — 0007(75종) + 0008(쏠종개·쑤기미 2종) + 0009(낚시카페·유료터·바다/민물 대표 21종) = 233종 (바다 151 + 민물 82)
SEA_TOTAL = 151
FRESH_TOTAL = 82
SPECIES_TOTAL = 233
CUSTOM_SORT_START = SPECIES_TOTAL + 1


class Runner:
    def __init__(self):
        self.passed = 0
        self.failed = []

    def check(self, name, cond, detail=''):
        if cond:
            self.passed += 1
            print(f'PASS  {name}')
        else:
            self.failed.append((name, detail))
            print(f'FAIL  {name}  {detail}')
        return bool(cond)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8788)
    ap.add_argument('--no-reset', action='store_true')
    args = ap.parse_args()

    if args.no_reset:
        ensure_migrated()
    else:
        reset_db()

    R = Runner()
    with DevServer(args.port) as srv:
        B = srv.base
        run_all(R, B)
    run_identify_checks(R, port_a=args.port + 2, port_b=args.port + 3)

    print('\n────────────────────────────────────────')
    print(f'API E2E 결과: {R.passed} PASS / {len(R.failed)} FAIL')
    if R.failed:
        for name, detail in R.failed:
            print('  -', name, detail)
        sys.exit(1)


def register(session, B, username, password, display_name=None):
    payload = {'username': username, 'password': password}
    if display_name is not None:
        payload['display_name'] = display_name
    return session.post(f'{B}/api/auth/register', json=payload)


def login(session, B, username, password):
    return session.post(f'{B}/api/auth/login', json={'username': username, 'password': password})


SESSION_TTL = 400 * 24 * 60 * 60


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b'=').decode()


def decode_token_payload(token: str) -> dict:
    body = token.split('.')[0]
    return json.loads(base64.urlsafe_b64decode(body + '=' * (-len(body) % 4)))


def session_secret() -> str:
    """로컬 .dev.vars 의 SESSION_SECRET 을 읽어 테스트용 서명 토큰을 만들 때만 쓴다(출력하지 않음)."""
    for line in (ROOT / '.dev.vars').read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        k, sep, v = line.partition('=')
        if sep and k.strip() == 'SESSION_SECRET':
            return v.strip()
    raise RuntimeError('SESSION_SECRET 을 .dev.vars 에서 찾지 못했습니다.')


def make_session_token(uid: int, username: str, exp_offset: int, iat_offset: int = 0) -> str:
    now = int(time.time())
    payload = {'uid': uid, 'username': username, 'iat': now + iat_offset, 'exp': now + exp_offset}
    body = b64url(json.dumps(payload, separators=(',', ':')).encode())
    sig = b64url(hmac_mod.new(session_secret().encode(), body.encode(), hashlib.sha256).digest())
    return f'{body}.{sig}'


def set_cookie_token(resp):
    """응답 Set-Cookie 헤더의 fdx_session 토큰(디코딩된 값)을 돌려준다."""
    sc = resp.headers.get('set-cookie', '')
    for part in sc.split(';'):
        part = part.strip()
        if part.startswith('fdx_session='):
            return urllib.parse.unquote(part[len('fdx_session='):])
    return None


def me_with_token(B, tok, method='GET'):
    """쿠키 헤더를 직접 지정해 me 로 요청(세션 병합 없이 Set-Cookie 만 검사)."""
    return requests.request(method, f'{B}/api/auth/me', headers={'cookie': f'fdx_session={tok}'})


def run_all(R, B):
    anon = requests.Session()
    PW_A = 'secret123'
    PW_A2 = 'newsecret456'

    # ── 0. health & 정적 파일 ────────────────────────────────
    r = anon.get(f'{B}/api/health')
    j = r.json()
    R.check('health 200', r.status_code == 200 and j.get('ok') is True, str(j))
    R.check(f'health species={SPECIES_TOTAL}', j.get('species') == SPECIES_TOTAL, str(j))
    R.check('health photo_storage=d1', j.get('photo_storage') == 'd1', str(j))
    r = anon.get(f'{B}/')
    R.check('index.html 200 + 로그인/회원가입 탭', r.status_code == 200 and '낚시도감' in r.text and 'auth-tab' in r.text and '회원가입' in r.text)
    r = anon.get(f'{B}/styles.css')
    R.check('styles.css 200', r.status_code == 200 and '--sea' in r.text and '.podium' in r.text)
    r = anon.get(f'{B}/app.js')
    R.check('app.js 200 (rankings + share card)', r.status_code == 200 and 'renderSilhouette' in r.text
            and 'mountRankings' in r.text and 'buildShareCardCanvas' in r.text)
    app_js_e = anon.get(f'{B}/app.js?v=20261229d')
    app_js = app_js_e.text
    R.check('app.js?v=20261229d 200 + 캐시 버스팅', app_js_e.status_code == 200 and 'mountRankings' in app_js)
    html_root = anon.get(f'{B}/').text
    R.check('index.html ?v=20261229d 통일 (styles/app/아이콘/manifest)',
            all(q in html_root for q in ['/styles.css?v=20261229d', '/app.js?v=20261229d', '/favicon.ico?v=20261229d',
                                         '/apple-touch-icon.png?v=20261229d', '/manifest.webmanifest?v=20261229d']),
            html_root[:120])
    R.check('app.js 회귀: 단일 메모리 읽기(file.arrayBuffer 1회) → rawBlob·exifBlob 만 사용',
            'rawBuf = await file.arrayBuffer()' in app_js
            and 'await readExifFromFile(exifBlob)' in app_js
            and 'await readExifFromFile(file)' not in app_js
            and 'convertHeicToJpeg(rawBlob' in app_js
            and 'resizeImageFile(source)' in app_js)
    R.check('app.js 회귀: 매직바이트 HEIC 우선 감지(image/jpeg 여도 ftyp heic/mif1/heix 면 HEIC)',
            "const magicHeic = !!(sniff && sniff.kind === 'heic');" in app_js
            and 'const isHeic = magicHeic || HEIC_MIME_RE.test(type) || HEIC_EXT_RE.test(name);' in app_js)
    R.check('app.js 회귀: 디코드 폴백(resize+orient → resize → plain → Image → dataURL → 순수 JPEG 슬라이스)',
            all(k in app_js for k in [
                "imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'high'",
                'createImageBitmap(blob, { resizeWidth: 1600 })',
                'createImageBitmap(blob)',
                'loadImageElement(blob)',
                'loadImageElementFromDataUrl(blob)',
                'slicePureJpegBlob(blob)',
                "jpeg-cib", "jpeg-img", "jpeg-dataurl",
                'dataUrlToBlob(canvas.toDataURL(type, quality))',
            ]))
    R.check('app.js 회귀: 실패 진단 errors[] + 원인: + 매직바이트 8바이트 hex',
            'e.diagnostics = errors' in app_js and "diag.join(' / ')" in app_js
            and '원인: ${shortReason}' in app_js and "매직 ${(info && info.headHex) || 'none'}" in app_js
            and 'hexBytesHex(head, 8)' in app_js)
    r = anon.get(f'{B}/exif.js')
    R.check('exif.js 200', r.status_code == 200 and 'parseExifBuffer' in r.text)
    r = anon.get(f'{B}/silhouettes.js')
    R.check('silhouettes.js 200', r.status_code == 200 and 'linearGradient' in r.text and 'PALETTES' in r.text)
    r = anon.get(f'{B}/favicon.ico')
    R.check('favicon.ico 200 (2번 아이콘 멀티 16·32)', r.status_code == 200 and r.content[:4] == b'\x00\x00\x01\x00')
    r = anon.get(f'{B}/favicon-32.png')
    R.check('favicon-32.png 200', r.status_code == 200 and r.content[:8] == b'\x89PNG\r\n\x1a\n')
    r = anon.get(f'{B}/fonts/PretendardVariable.woff2')
    R.check('Pretendard font 200', r.status_code == 200 and len(r.content) > 100000)

    # ── 1. 비로그인 보호 / 회원가입 검증 / 로그인 ─────────────────
    r = anon.get(f'{B}/api/species')
    R.check('no-auth species → 401', r.status_code == 401 and r.json().get('ok') is False, str(r.json()))
    r = anon.get(f'{B}/api/auth/me')
    R.check('no-auth me → 200 authenticated=false', r.status_code == 200 and r.json().get('authenticated') is False, str(r.text[:120]))
    R.check('no-auth catches → 401', anon.get(f'{B}/api/catches').status_code == 401)
    R.check('no-auth stats → 401', anon.get(f'{B}/api/stats').status_code == 401)
    R.check('no-auth rankings → 401', anon.get(f'{B}/api/rankings').status_code == 401)
    R.check('no-auth PATCH me → 401', anon.patch(f'{B}/api/auth/me', json={'display_name': 'x'}).status_code == 401)
    R.check('no-auth password change → 401', anon.post(f'{B}/api/auth/password', json={'current_password': 'a', 'new_password': 'bbbbbb'}).status_code == 401)
    R.check('no-auth logout → 401', anon.post(f'{B}/api/auth/logout').status_code == 401)
    R.check('no-auth rankings type=bigfish → 401', anon.get(f'{B}/api/rankings', params={'type': 'bigfish'}).status_code == 401)

    reg = requests.Session()
    r = reg.post(f'{B}/api/auth/register', data='not-json', headers={'content-type': 'application/json'})
    R.check('register invalid JSON → 400', r.status_code == 400, str(r.status_code))
    r = reg.post(f'{B}/api/auth/register', data='[]', headers={'content-type': 'application/json'})
    R.check('register JSON array → 400', r.status_code == 400)

    bad_regs = [
        ('missing username', {'password': 'secret123'}, 'username'),
        ('empty username', {'username': '', 'password': 'secret123'}, 'username'),
        ('username too short', {'username': 'ab', 'password': 'secret123'}, 'username'),
        ('username too long', {'username': 'a' * 21, 'password': 'secret123'}, 'username'),
        ('username bad chars', {'username': 'bad name!', 'password': 'secret123'}, 'username'),
        ('username hyphen', {'username': 'bad-name', 'password': 'secret123'}, 'username'),
        ('username korean', {'username': '강경희', 'password': 'secret123'}, 'username'),
        ('password too short', {'username': 'valid_name', 'password': '12345'}, 'password'),
        ('password missing', {'username': 'valid_name'}, 'password'),
        ('password too long', {'username': 'valid_name', 'password': 'x' * 129}, 'password'),
        ('display_name number', {'username': 'valid_name', 'password': 'secret123', 'display_name': 123}, 'display_name'),
        ('display_name too long', {'username': 'valid_name', 'password': 'secret123', 'display_name': '가' * 21}, 'display_name'),
    ]
    bad_ok = True
    for label, payload, field in bad_regs:
        rr = reg.post(f'{B}/api/auth/register', json=payload)
        jj = rr.json() if rr.headers.get('content-type', '').startswith('application/json') else {}
        if rr.status_code != 400 or jj.get('field') != field or jj.get('ok') is not False:
            bad_ok = False
            print('    unexpected register reject', label, rr.status_code, rr.text[:140])
    R.check(f'register validation rejects {len(bad_regs)} bad payloads (400 + field)', bad_ok)
    R.check('failed registrations set no cookie', not reg.cookies.get('fdx_session'))

    # 첫 가입자 (대문자 포함 → 소문자 정규화, 첫 사용자 = admin)
    s = requests.Session()
    r = register(s, B, 'Angler_One', PW_A, '강태공')
    j = r.json()
    user_a = j.get('user') or {}
    R.check('register valid → 201 + immediate session', r.status_code == 201 and j.get('ok') is True and j.get('authenticated') is True, r.text[:300])
    R.check('username normalized lowercase', user_a.get('username') == 'angler_one', str(user_a))
    R.check('register profile fields', user_a.get('display_name') == '강태공' and user_a.get('role') == 'admin'
            and user_a.get('show_in_ranking') is True and isinstance(user_a.get('id'), int) and bool(user_a.get('created_at')), str(user_a))
    R.check('register response leaks no password hash', 'password' not in json.dumps(j).lower(), str(j)[:200])
    sc = r.headers.get('set-cookie', '')
    R.check('register session cookie HttpOnly/SameSite=Lax/Path/Max-Age=400d',
            'fdx_session=' in sc and 'HttpOnly' in sc and 'SameSite=Lax' in sc and 'Path=/' in sc and 'Max-Age=34560000' in sc, sc[:200])
    token_a = s.cookies.get('fdx_session')
    R.check('session token has 2 parts', bool(token_a) and token_a.count('.') == 1)
    try:
        payload_b64 = token_a.split('.')[0]
        payload_json = json.loads(base64.urlsafe_b64decode(payload_b64 + '=' * (-len(payload_b64) % 4)))
        R.check('session payload has uid/username/exp', payload_json.get('uid') == user_a.get('id')
                and payload_json.get('username') == 'angler_one' and isinstance(payload_json.get('exp'), int), str(payload_json))
    except Exception as exc:  # noqa: BLE001
        R.check('session payload has uid/username/exp', False, str(exc))

    r = register(s, B, 'angler_one', 'another123')
    R.check('duplicate username → 409', r.status_code == 409 and r.json().get('field') == 'username', f'{r.status_code} {r.text[:120]}')
    r = register(requests.Session(), B, 'ANGLER_ONE', 'another123')
    R.check('duplicate username case-insensitive → 409', r.status_code == 409, str(r.status_code))

    # display_name 미입력 → username 으로 기본값 (기록 없는 보조 계정)
    tmp = requests.Session()
    r = register(tmp, B, 'NoNick_User', 'secret123')
    jt = r.json().get('user') or {}
    R.check('register without display_name → username default + role user',
            r.status_code == 201 and jt.get('display_name') == 'nonick_user' and jt.get('role') == 'user', r.text[:200])
    r = register(requests.Session(), B, '  Spaced_Name  ', 'secret123', '  이름  정리  ')
    jn = r.json().get('user') or {}
    R.check('username trimmed + display_name spaces collapsed',
            r.status_code == 201 and jn.get('username') == 'spaced_name' and jn.get('display_name') == '이름 정리', str(jn))

    # me (즉시 로그인 상태)
    r = s.get(f'{B}/api/auth/me')
    me = r.json()
    R.check('me with cookie → 200 authenticated', r.status_code == 200 and me.get('authenticated') is True, str(me)[:200])
    mu = me.get('user') or {}
    R.check('me user fields complete', {'id', 'username', 'display_name', 'show_in_ranking', 'role', 'created_at'} <= set(mu.keys())
            and mu.get('show_in_ranking') is True and 'password' not in json.dumps(me).lower(), str(mu))
    R.check('me summary zeros for new user', me.get('summary') == {'total_catches': 0, 'species_caught': 0}, str(me.get('summary')))

    # 로그인 검증
    lv = requests.Session()
    R.check('login invalid JSON → 400', lv.post(f'{B}/api/auth/login', data='not-json', headers={'content-type': 'application/json'}).status_code == 400)
    r = lv.post(f'{B}/api/auth/login', json={})
    R.check('login empty body → 400 field username', r.status_code == 400 and r.json().get('field') == 'username', f'{r.status_code} {r.text[:120]}')
    r = lv.post(f'{B}/api/auth/login', json={'username': 'angler_one'})
    R.check('login missing password → 400 field password', r.status_code == 400 and r.json().get('field') == 'password', f'{r.status_code} {r.text[:120]}')
    r = lv.post(f'{B}/api/auth/login', json={'username': 'angler_one', 'password': PW_A + 'x'})
    R.check('login wrong password → 401', r.status_code == 401 and '올바르지 않습니다' in r.json().get('error', ''), f'{r.status_code} {r.text[:120]}')
    r = lv.post(f'{B}/api/auth/login', json={'username': 'no_such_user', 'password': 'whatever1'})
    R.check('login unknown username → 401 (same generic message)', r.status_code == 401 and '올바르지 않습니다' in r.json().get('error', ''), f'{r.status_code} {r.text[:120]}')
    R.check('failed logins set no cookie', not lv.cookies.get('fdx_session'))

    s2 = requests.Session()
    r = login(s2, B, 'ANGLER_ONE', PW_A)
    j = r.json()
    R.check('login uppercase username + correct password → 200', r.status_code == 200 and j.get('ok') is True
            and j.get('authenticated') is True and (j.get('user') or {}).get('username') == 'angler_one', r.text[:200])
    sc = r.headers.get('set-cookie', '')
    R.check('login cookie HttpOnly/SameSite=Lax/Path/Max-Age=400d',
            'fdx_session=' in sc and 'HttpOnly' in sc and 'SameSite=Lax' in sc and 'Path=/' in sc and 'Max-Age=34560000' in sc, sc[:200])
    R.check('login cookie Secure only on https (local http no Secure)', 'Secure' not in sc, sc[:200])
    token = s2.cookies.get('fdx_session')

    # 위조/쓰레기 쿠키
    bad = requests.Session()
    bad.cookies.set('fdx_session', token.split('.')[0] + '.AAAA' + token.split('.')[1][4:])
    r = bad.get(f'{B}/api/auth/me')
    R.check('tampered cookie → me authenticated=false', r.status_code == 200 and r.json().get('authenticated') is False, str(r.text[:120]))
    bad.cookies.set('fdx_session', 'garbage.token')
    R.check('garbage cookie → species 401', bad.get(f'{B}/api/species').status_code == 401)
    bad.cookies.set('fdx_session', token.split('.')[0] + '.' + token.split('.')[1])
    R.check('valid signature + valid payload → 200', bad.get(f'{B}/api/auth/me').json().get('authenticated') is True)

    # ── 슬라이딩 세션 갱신: 400일 TTL, 남은 기간 < 350일이면 GET /api/auth/me 가 새 400일 쿠키를 재발급 ──
    fresh_payload = decode_token_payload(token)
    R.check('login token exp = now + 400d', abs(fresh_payload['exp'] - (int(time.time()) + SESSION_TTL)) <= 5, str(fresh_payload['exp'] - int(time.time())))
    r = s2.get(f'{B}/api/auth/me')
    R.check('fresh 400d cookie → me 200 without re-issuing Set-Cookie',
            r.status_code == 200 and r.json().get('authenticated') is True and 'set-cookie' not in r.headers, str(r.headers.get('set-cookie'))[:160])

    # 기존 30일 토큰(만료까지 30일 남음 < 350일) → 첫 me 호출에서 즉시 400일 쿠키로 승격
    legacy_token = make_session_token(user_a['id'], 'angler_one', 30 * 24 * 60 * 60, iat_offset=0)
    r = me_with_token(B, legacy_token)
    sc = r.headers.get('set-cookie', '')
    upgraded = set_cookie_token(r)
    R.check('legacy 30d token → me authenticated + Set-Cookie Max-Age=34560000',
            r.status_code == 200 and r.json().get('authenticated') is True
            and 'fdx_session=' in sc and 'Max-Age=34560000' in sc and 'HttpOnly' in sc and 'SameSite=Lax' in sc, sc[:200])
    R.check('upgraded token differs and exp ≈ now + 400d',
            bool(upgraded) and upgraded != legacy_token
            and abs(decode_token_payload(upgraded)['exp'] - (int(time.time()) + SESSION_TTL)) <= 5
            and decode_token_payload(upgraded)['uid'] == user_a['id'], str(decode_token_payload(upgraded)) if upgraded else 'no token')
    r = me_with_token(B, upgraded)
    R.check('upgraded cookie works on next me & is not re-issued again',
            r.json().get('authenticated') is True and 'set-cookie' not in r.headers, str(r.headers.get('set-cookie'))[:160])

    # 경계값: 남은 351일 → 갱신 안 함 / 남은 349일 → 갱신
    t351 = make_session_token(user_a['id'], 'angler_one', 351 * 24 * 60 * 60)
    r = me_with_token(B, t351)
    R.check('remaining 351d → me 200 & no Set-Cookie',
            r.json().get('authenticated') is True and 'set-cookie' not in r.headers, str(r.headers.get('set-cookie'))[:160])
    t349 = make_session_token(user_a['id'], 'angler_one', 349 * 24 * 60 * 60)
    r = me_with_token(B, t349)
    sc = r.headers.get('set-cookie', '')
    refreshed = set_cookie_token(r)
    R.check('remaining 349d → me re-issues 400d Set-Cookie',
            r.json().get('authenticated') is True and 'Max-Age=34560000' in sc
            and bool(refreshed) and refreshed != t349, sc[:200])
    R.check('349d refresh keeps same uid', bool(refreshed) and decode_token_payload(refreshed)['uid'] == user_a['id'])

    # 갱신 불가 케이스: DB 에 없는 uid · 만료된 토큰 · 위조 토큰 → authenticated=false, Set-Cookie 없음
    r = me_with_token(B, make_session_token(999999, 'ghost_user', 10 * 24 * 60 * 60))
    R.check('short token for missing user → authenticated=false & no Set-Cookie',
            r.status_code == 200 and r.json().get('authenticated') is False and 'set-cookie' not in r.headers, str(r.headers.get('set-cookie'))[:160])
    r = me_with_token(B, make_session_token(user_a['id'], 'angler_one', -60))
    R.check('expired token → authenticated=false & no Set-Cookie',
            r.status_code == 200 and r.json().get('authenticated') is False and 'set-cookie' not in r.headers, str(r.text[:120]))
    r = me_with_token(B, legacy_token.split('.')[0] + '.AAAA' + legacy_token.split('.')[1][4:])
    R.check('tampered legacy token → no refresh', r.json().get('authenticated') is False and 'set-cookie' not in r.headers, str(r.text[:120]))

    # 승격된 세션도 로그아웃 시 Max-Age=0 으로 즉시 해제
    r = requests.post(f'{B}/api/auth/logout', headers={'cookie': f'fdx_session={upgraded}'})
    sc = r.headers.get('set-cookie', '')
    R.check('logout after upgrade clears cookie Max-Age=0', r.status_code == 200 and 'Max-Age=0' in sc and sc.strip().startswith('fdx_session=;'), sc[:160])
    r = me_with_token(B, '')
    R.check('after upgraded logout (no cookie) me → authenticated=false & no Set-Cookie',
            r.json().get('authenticated') is False and 'set-cookie' not in r.headers)

    # CSRF origin guard
    r = s.post(f'{B}/api/catches', json={}, headers={'origin': 'https://evil.example'})
    R.check('cross-origin POST → 403', r.status_code == 403, f'{r.status_code} {r.text[:120]}')
    r = s.patch(f'{B}/api/auth/me', json={'display_name': '해커'}, headers={'origin': 'https://evil.example'})
    R.check('cross-origin PATCH me → 403', r.status_code == 403, str(r.status_code))

    # PATCH /api/auth/me — 닉네임 / 랭킹 공개
    r = s.patch(f'{B}/api/auth/me', json={'display_name': '강경희테스터'})
    j = r.json()
    R.check('PATCH display_name → 200 reflected', r.status_code == 200 and (j.get('user') or {}).get('display_name') == '강경희테스터', r.text[:200])
    R.check('PATCH display_name persisted in me', s.get(f'{B}/api/auth/me').json()['user']['display_name'] == '강경희테스터')
    R.check('PATCH empty display_name → 400', s.patch(f'{B}/api/auth/me', json={'display_name': '   '}).status_code == 400)
    R.check('PATCH display_name >20 → 400', s.patch(f'{B}/api/auth/me', json={'display_name': '가' * 21}).status_code == 400)
    R.check('PATCH non-string display_name → 400', s.patch(f'{B}/api/auth/me', json={'display_name': 123}).status_code == 400)
    R.check('PATCH invalid show_in_ranking → 400', s.patch(f'{B}/api/auth/me', json={'show_in_ranking': 'maybe'}).status_code == 400)
    R.check('PATCH empty body → 400', s.patch(f'{B}/api/auth/me', json={}).status_code == 400)
    r = s.patch(f'{B}/api/auth/me', json={'show_in_ranking': False})
    R.check('PATCH show_in_ranking=false → user false', r.status_code == 200 and (r.json().get('user') or {}).get('show_in_ranking') is False, r.text[:160])
    R.check('me GET reflects show_in_ranking=false', s.get(f'{B}/api/auth/me').json()['user']['show_in_ranking'] is False)
    r = s.patch(f'{B}/api/auth/me', json={'show_in_ranking': 1})
    R.check('PATCH show_in_ranking=1 → user true', r.status_code == 200 and (r.json().get('user') or {}).get('show_in_ranking') is True, r.text[:160])
    r = s.patch(f'{B}/api/auth/me', json={'display_name': '  강 태 공  '})
    R.check('PATCH display_name trims/collapses spaces', r.status_code == 200 and r.json()['user']['display_name'] == '강 태 공', r.text[:160])
    s.patch(f'{B}/api/auth/me', json={'display_name': '강태공'})

    # 비밀번호 변경
    R.check('password change wrong current → 401', s.post(f'{B}/api/auth/password', json={'current_password': 'wrongpw', 'new_password': 'abcdef1'}).status_code == 401)
    R.check('password change short new → 400', s.post(f'{B}/api/auth/password', json={'current_password': PW_A, 'new_password': '123'}).status_code == 400)
    R.check('password change missing current → 400', s.post(f'{B}/api/auth/password', json={'new_password': 'abcdef1'}).status_code == 400)
    r = s.post(f'{B}/api/auth/password', json={'current_password': PW_A, 'new_password': PW_A2})
    R.check('password change valid → 200', r.status_code == 200 and r.json().get('changed') is True, r.text[:160])
    p = requests.Session()
    r = login(p, B, 'angler_one', PW_A)
    R.check('old password login → 401', r.status_code == 401, str(r.status_code))
    s3 = requests.Session()
    r = login(s3, B, 'angler_one', PW_A2)
    R.check('new password login → 200 (also resets failures)', r.status_code == 200, f'{r.status_code} {r.text[:120]}')

    # ── 2. 어종 목록/검색 (사용자 A 기준 233종) ─────────────────
    r = s.get(f'{B}/api/species')
    d = r.json()
    items = d['items']
    R.check(f'species list 200 & {SPECIES_TOTAL}종', r.status_code == 200 and len(items) == SPECIES_TOTAL, str(len(items)))
    sea = [x for x in items if x['water_type'] == 'sea']
    fresh = [x for x in items if x['water_type'] == 'fresh']
    R.check(f'sea {SEA_TOTAL} / fresh {FRESH_TOTAL}', len(sea) == SEA_TOTAL and len(fresh) == FRESH_TOTAL, f'{len(sea)}/{len(fresh)}')
    R.check(f'summary totals {SEA_TOTAL}/{FRESH_TOTAL}/{SPECIES_TOTAL}', d['summary']['sea']['total'] == SEA_TOTAL and d['summary']['fresh']['total'] == FRESH_TOTAL and d['summary']['total']['total'] == SPECIES_TOTAL)
    R.check('all uncaught initially', d['summary']['total']['caught'] == 0 and all(not x['caught'] for x in items))
    R.check('all built-in species is_custom=false', all(x.get('is_custom') is False for x in items))
    R.check('categories sea/fresh non-empty', len(d['categories']['sea']) >= 8 and len(d['categories']['fresh']) >= 6,
            f"{len(d['categories']['sea'])}/{len(d['categories']['fresh'])}")
    need = {'id', 'slug', 'name_ko', 'name_en', 'water_type', 'category', 'tier', 'season_text', 'banned_period',
            'min_size_cm', 'typical_bait', 'description', 'silhouette_key', 'aliases', 'catch_count', 'pb_cm', 'caught', 'is_custom'}
    R.check('species item fields complete (incl. tier)', all(need <= set(x.keys()) for x in items))
    R.check('all tier values 1..3', all(x['tier'] in (1, 2, 3) for x in items), str({x['tier'] for x in items}))
    by = {x['slug']: x for x in items}
    R.check('tier natural mapping (광어/우럭=1, 참다랑어/자바리/만새기=3, 감성돔/참돔=3 or 2)',
            by['gwang-eo']['tier'] == 1 and by['u-reok']['tier'] == 1 and by['cham-da-rang-eo']['tier'] == 3
            and by['jaba-ri']['tier'] == 3 and by['man-sae-gi']['tier'] == 3 and by['gamseong-dom']['tier'] >= 2,
            str({k: by[k]['tier'] for k in ['gwang-eo', 'u-reok', 'cham-da-rang-eo', 'jaba-ri', 'man-sae-gi', 'gamseong-dom']}))
    NEW_SHAPES = {'flounder-left', 'flounder-right', 'sole', 'goby', 'loach', 'eel', 'flathead', 'rockfish', 'bream',
                  'mackerel', 'hairtail', 'puffer', 'filefish', 'needle', 'herring', 'squid', 'cuttlefish', 'octopus',
                  'crab', 'shrimp', 'mud-shrimp', 'shell', 'abalone', 'conch', 'sea-squirt', 'sea-cucumber', 'carp',
                  'bass', 'catfish', 'trout', 'minnow', 'cod', 'snailfish', 'skate', 'turtle', 'sturgeon'}
    shapes_used = set(x['silhouette_key'] for x in items)
    R.check('all silhouette keys are new anatomical 36 shapes (구 10종 키 잔존 0)',
            shapes_used <= NEW_SHAPES and not (shapes_used & {'flat', 'fusiform', 'elongate', 'small', 'cephalopod'}), str(shapes_used))
    R.check('해부학적 체형 30종 이상 실제 사용 (10개 체형 돌려쓰기 아님)', len(shapes_used) >= 30, str(len(shapes_used)))
    R.check('slugs unique', len({x['slug'] for x in items}) == SPECIES_TOTAL)
    R.check('names unique', len({x['name_ko'] for x in items}) == SPECIES_TOTAL)
    R.check(f'sort_order 1..{SPECIES_TOTAL} global (sea 1~{SEA_TOTAL}, fresh {SEA_TOTAL + 1}~{SPECIES_TOTAL})',
            sorted(x['sort_order'] for x in sea) == list(range(1, SEA_TOTAL + 1))
            and sorted(x['sort_order'] for x in fresh) == list(range(SEA_TOTAL + 1, SPECIES_TOTAL + 1)))
    # ── 2-1. 2026-12-29 추가 75종: 사용자 지적 어종 + 방언/이명 검색 + 해부학적 체형 매핑 ──
    MUST_HAVE = ['문절망둑', '풀망둑', '검정망둑', '점망둑', '꾹저구', '문치가자미', '용가자미', '기름가자미', '물가자미',
                 '참가자미', '돌가자미', '강도다리', '노랑가자미', '범가자미', '줄가자미', '용서대', '참종개', '기름종개',
                 '줄종개', '점줄종개', '왕종개', '동방종개', '남방종개', '북방종개', '종개', '대륙종개', '쌀미꾸리', '미꾸리',
                 '미꾸라지', '수수미꾸리', '미호종개', '부안종개', '개볼락', '불볼락', '황점볼락', '쏨뱅이', '미거지',
                 '수조기', '흑돔', '가숭어', '밴댕이', '준치', '웅어', '망상어', '미역치', '꼴뚜기', '흰꼴뚜기', '참꼴뚜기',
                 '반원니꼴뚜기', '키조개', '바지락', '가리비', '전복', '소라', '멍게', '해삼', '개불', '미더덕', '대하',
                 '젓새우', '닭새우', '버들개', '돌고기', '가는돌고기', '어름치', '각시붕어', '납자루', '왜몰개', '몰개',
                 '잉붕어', '돌마자', '꼬치동자개', '눈동자개', '자가사리', '퉁가리', '미유기', '황복', '브라운송어', '참게',
                 '쏠종개', '쑤기미']
    have_names = {x['name_ko'] for x in items}
    missing = [n for n in MUST_HAVE if n not in have_names]
    R.check(f'필수 추가 어종 {len(MUST_HAVE)}종 전부 포함', not missing, str(missing))
    alias_hits = {
        '망둥어': '문절망둑', '망둥이': '문절망둑', '문저리': '문절망둑', '꼬시래기': '문절망둑', '운저리': '문절망둑', '동태망둥어': '문절망둑',
        '어구가자미': '용가자미', '포항가자미': '용가자미', '아구다리': '용가자미', '뱃가자미': '용가자미',
        '봄도다리': '문치가자미', '도다리': '문치가자미', '문치가자미': '문치가자미',
        '미주구리': '기름가자미', '살가자미': '물가자미', '호시가자미': '물가자미',
        '쌀종개': '쌀미꾸리', '살종개': '쌀미꾸리', '하늘고기': '쌀미꾸리', '개미꾸리': '쌀미꾸리',
        '빠가사리': '동자개', '참홍어': '홍어', '노랑가오리': '가오리', '간자미': '가오리', '따돔': '독가시치',
        '장대': '양태', '열기': '불볼락', '민꽃게': '돌게', '산메기': '미유기', '농달치': '왜몰개',
        '쓸종개': '쏠종개', '씉종개': '쏠종개', '바다메기': '쏠종개', '쐬미': '쑤기미',
        '밀황어': '황어', '황어사리': '황어', '울진황어': '황어',
    }
    alias_bad = []
    for q, want in alias_hits.items():
        rr = s.get(f'{B}/api/species', params={'q': q}).json()['items']
        names = [x['name_ko'] for x in rr]
        if want not in names or names[0] != want:
            alias_bad.append((q, want, names[:4]))
    R.check(f'방언·이명 검색 {len(alias_hits)}건 → 표준명 최상단 HIT', not alias_bad, str(alias_bad))
    rr = s.get(f'{B}/api/species', params={'q': '물가자미'}).json()['items']
    R.check('물가자미 검색 → 기름가자미(방언 물가자미) + 물가자미 둘 다', {'기름가자미', '물가자미'} <= {x['name_ko'] for x in rr}, str([x['name_ko'] for x in rr]))
    rr = s.get(f'{B}/api/species', params={'q': '종개'}).json()['items']
    R.check('종개 검색 → 종개·참종개·줄종개·점줄종개·왕종개 등 종개류 다수', len({'종개', '참종개', '줄종개', '점줄종개', '왕종개'} & {x['name_ko'] for x in rr}) == 5, str([x['name_ko'] for x in rr]))
    # 해부학적 체형 매핑 (주요 어종 50종+ 1:1 확인 — 엉뚱한 매핑 0건)
    SHAPE_EXPECT = {
        'gwang-eo': 'flounder-left', 'gangdodari': 'flounder-left',
        'dodari': 'flounder-right', 'yong-gajami': 'flounder-right', 'gireum-gajami': 'flounder-right',
        'mul-gajami': 'flounder-right', 'cham-gajami': 'flounder-right', 'dol-gajami': 'flounder-right',
        'norang-gajami': 'flounder-right', 'beom-gajami': 'flounder-right', 'jul-gajami': 'flounder-right',
        'seodae': 'sole', 'yong-seodae': 'sole',
        'munjeol-mangduk': 'goby', 'pul-mangduk': 'goby', 'geomjeong-mangduk': 'goby', 'jeom-mangduk': 'goby',
        'kkukjeogu': 'goby', 'mil-eo': 'goby', 'dong-sa-ri': 'goby',
        'cham-jonggae': 'loach', 'jul-jonggae': 'loach', 'jeomjul-jonggae': 'loach', 'wang-jonggae': 'loach',
        'ssal-mikkuri': 'loach', 'mi-kku-ri': 'loach', 'mikkuraji': 'loach', 'gi-reum-jong-gae': 'loach', 'susu-mikkuri': 'loach',
        'anago': 'eel', 'gaetjang-eo': 'eel', 'baemjang-eo': 'eel', 'gae-bul': 'eel',
        'yang-tae': 'flathead',
        'u-reok': 'rockfish', 'bol-lak': 'rockfish', 'jwi-noraemi': 'rockfish', 'gae-bollak': 'rockfish',
        'bul-bollak': 'rockfish', 'hwangjeom-bollak': 'rockfish', 'jaba-ri': 'rockfish', 'neung-seong-eo': 'rockfish', 'sseum-baeng-i': 'rockfish',
        'cham-dom': 'bream', 'gamseong-dom': 'bream', 'dol-dom': 'bream', 'beng-e-dom': 'bream', 'heuk-dom': 'bream',
        'godeung-eo': 'mackerel', 'samchi': 'mackerel', 'bang-eo': 'mackerel', 'cham-da-rang-eo': 'mackerel', 'im-yeon-su-eo': 'mackerel',
        'galchi': 'hairtail',
        'ja-ju-bok': 'puffer', 'jol-bok': 'puffer', 'kka-chi-bok': 'puffer', 'hwang-bok': 'puffer',
        'jwi-chi': 'filefish', 'mal-jwi-chi': 'filefish', 'gaek-ju-ri': 'filefish',
        'hak-kkongchi': 'needle', 'kkongchi': 'needle', 'kkanari': 'needle',
        'jeon-eo': 'herring', 'cheong-eo': 'herring', 'myeolchi': 'herring', 'sung-eo': 'herring', 'ga-sung-eo': 'herring', 'jun-chi': 'herring',
        'ojingeo': 'squid', 'hanchi': 'squid', 'kkol-ttugi': 'squid', 'banwonni-kkol-ttugi': 'squid',
        'gab-ojingeo': 'cuttlefish',
        'muneo': 'octopus', 'nakji': 'octopus', 'jukkumi': 'octopus', 'dol-mun-eo': 'octopus',
        'daege': 'crab', 'kkotge': 'crab', 'dol-ge': 'crab', 'bul-eun-dae-ge': 'crab', 'cham-ge': 'crab',
        'dae-ha': 'shrimp', 'jeot-sae-u': 'shrimp', 'dak-sae-u': 'shrimp', 'ssok': 'mud-shrimp',
        'ba-ji-rak': 'shell', 'ki-jo-gae': 'shell', 'ga-ri-bi': 'shell', 'jeon-bok': 'abalone', 'so-ra': 'conch',
        'meong-ge': 'sea-squirt', 'mi-deo-deok': 'sea-squirt', 'hae-sam': 'sea-cucumber',
        'ing-eo': 'carp', 'bungeo': 'carp', 'hyang-eo': 'carp',
        'ssogari': 'bass', 'baeseu': 'bass', 'kkeokji': 'bass', 'nong-eo': 'bass', 'gamulchi': 'bass',
        'megi': 'catfish', 'dongjagae': 'catfish', 'jagasari': 'catfish', 'tunggari': 'catfish', 'kkochi-dongjagae': 'catfish',
        'sancheon-eo': 'trout', 'mujigae-song-eo': 'trout', 'yeolmok-eo': 'trout', 'yeon-eo': 'trout', 'brown-song-eo': 'trout', 'eun-eo': 'trout',
        'pirami': 'minnow', 'galgyeoni': 'minnow', 'beodeulchi': 'minnow', 'swi-ri': 'minnow', 'beodeulgae': 'minnow', 'molgae': 'minnow',
        'daegu': 'cod', 'myeongtae': 'cod', 'dorumuk': 'cod',
        'kkom-chi': 'snailfish', 'mul-me-gi': 'snailfish', 'mi-geoji': 'snailfish', 'be-do-ra-chi': 'snailfish',
        'hong-eo': 'skate', 'ga-o-ri': 'skate', 'ja-ra': 'turtle', 'cheol-gap-sang-eo': 'sturgeon',
        'ssol-jong-gae': 'catfish', 'ssugi-mi': 'rockfish',
    }
    shape_bad = [(sl, exp, by[sl]['silhouette_key']) for sl, exp in SHAPE_EXPECT.items() if sl not in by or by[sl]['silhouette_key'] != exp]
    R.check(f'해부학적 체형 매핑 {len(SHAPE_EXPECT)}종 1:1 정확 (엉뚱한 매핑 0건)', not shape_bad, str(shape_bad[:6]))
    R.check('쏙 = mud-shrimp 갑각류 체형 (장어/어류 체형 0건)', by['ssok']['silhouette_key'] == 'mud-shrimp' and by['ssok']['category'] == '갯벌·갑각류', str(by['ssok']['silhouette_key']))
    # ── 2-2. 0008 추가: 쏠종개(바다 메기류 독어종) · 쑤기미(독어종) · 황어 교차 수역 설명 ──
    R.check('쏠종개 = 바다(sea) · 메기·쏠종개류 · catfish 체형 · 영문명 Striped eel catfish · 독 주의 설명',
            by['ssol-jong-gae']['water_type'] == 'sea' and by['ssol-jong-gae']['category'] == '메기·쏠종개류'
            and by['ssol-jong-gae']['silhouette_key'] == 'catfish' and by['ssol-jong-gae']['name_en'] == 'Striped eel catfish'
            and '독' in by['ssol-jong-gae']['description'] and '수염' in by['ssol-jong-gae']['description']
            and all(a in by['ssol-jong-gae']['aliases'] for a in ['쓸종개', '씉종개', '바다메기'])
            and by['ssol-jong-gae']['tier'] == 2 and by['ssol-jong-gae']['banned_period'] == '',
            str({k: by['ssol-jong-gae'].get(k) for k in ('water_type', 'category', 'silhouette_key', 'name_en', 'aliases', 'tier')}))
    R.check('쑤기미 = 바다(sea) · 독어종·기타 · rockfish 체형 · 영문명 Devil stinger · 독 주의 설명',
            by['ssugi-mi']['water_type'] == 'sea' and by['ssugi-mi']['category'] == '독어종·기타'
            and by['ssugi-mi']['silhouette_key'] == 'rockfish' and by['ssugi-mi']['name_en'] == 'Devil stinger'
            and '독' in by['ssugi-mi']['description'] and by['ssugi-mi']['tier'] == 3, str(by['ssugi-mi'])[:220])
    R.check('황어 description — "바다(동해 백사장·방파제)와 강을 오가는 회유성 잉어과 어종" 명시 + 이명 밀황어·황어사리·울진황어',
            by['hwang-eo']['water_type'] == 'fresh'
            and '바다(동해 백사장·방파제)와 강을 오가는 회유성 잉어과 어종' in by['hwang-eo']['description']
            and all(a in by['hwang-eo']['aliases'] for a in ['황어회', '붉은띠', '밀황어', '황어사리', '울진황어']),
            str({k: by['hwang-eo'].get(k) for k in ('water_type', 'description', 'aliases')}))
    r_sea_h = s.get(f'{B}/api/species', params={'q': '황어', 'water': 'sea'}).json()['items']
    r_fresh_h = s.get(f'{B}/api/species', params={'q': '황어', 'water': 'fresh'}).json()['items']
    R.check('황어 = 민물 전용 — 수역 조건 엄격 필터(바다 0건 · 민물 1건, 교차 노출 없음)', len(r_sea_h) == 0 and len(r_fresh_h) == 1 and r_fresh_h[0]['name_ko'] == '황어',
            f'{len(r_sea_h)}/{len(r_fresh_h)}')
    r_fresh_s = s.get(f'{B}/api/species', params={'q': '쏠종개', 'water': 'fresh'}).json()['items']
    r_sea_s = s.get(f'{B}/api/species', params={'q': '쏠종개', 'water': 'sea'}).json()['items']
    R.check('쏠종개 = 바다 전용 — 수역 조건 엄격 필터(민물 0건 · 바다 1건)', len(r_fresh_s) == 0 and len(r_sea_s) == 1 and r_sea_s[0]['name_ko'] == '쏠종개',
            f'{len(r_fresh_s)}/{len(r_sea_s)}')
    r_ssol = s.get(f'{B}/api/species', params={'q': '씉종개'}).json()['items']
    R.check('"씉종개" 검색 → 쏠종개 최상단 HIT (바다)', r_ssol and r_ssol[0]['name_ko'] == '쏠종개' and r_ssol[0]['water_type'] == 'sea', str(r_ssol[:2]))
    # ── 2-3. 0009 추가: 낚시카페·유료터·생활·선상·갯바위 대표 어종 21종 + 이명 보강 + 회유성 설명 ──
    NEW_0009 = [
        # name_ko, slug, water, category, shape, name_en, tier
        ('황줄깜정이', 'hwangjul-kkamjeong-i', 'sea', '벵에돔·황돔류', 'bream', 'Brassy chub', 2),
        ('독돔', 'dok-dom', 'sea', '아귀·독돔류', 'bream', 'Banjofish', 2),
        ('아귀', 'a-gwi', 'sea', '아귀·독돔류', 'flathead', 'Blackmouth angler', 2),
        ('놀래기', 'nol-lae-gi', 'sea', '놀래기·혹돔류', 'bream', 'Wrasse', 2),
        ('어렝놀래기', 'eoreng-nollae-gi', 'sea', '놀래기·혹돔류', 'bream', 'Cocktail wrasse', 2),
        ('정어리', 'jeong-eo-ri', 'sea', '전어·청어류', 'herring', 'Japanese pilchard', 1),
        ('복섬', 'bok-seom', 'sea', '복어류', 'puffer', 'Grass puffer', 1),
        ('검복', 'geom-bok', 'sea', '복어류', 'puffer', 'Purple puffer', 1),
        ('돗돔', 'dot-dom', 'sea', '바리류', 'bass', 'Striped jewfish', 3),
        ('곰치', 'gom-chi', 'sea', '장어류', 'eel', 'Kidako moray', 2),
        ('목탁수구리', 'moktak-suguri', 'sea', '홍어·가오리류', 'skate', 'Bowmouth guitarfish', 3),
        ('갯가재', 'gaet-gajae', 'sea', '갯벌·갑각류', 'mud-shrimp', 'Japanese mantis shrimp', 1),
        ('꽃새우', 'kkot-sae-u', 'sea', '새우류', 'shrimp', 'Southern rough shrimp', 1),
        ('보리새우', 'bori-sae-u', 'sea', '새우류', 'shrimp', 'Fleshy prawn', 1),
        ('장치', 'jang-chi', 'sea', '꼼치·물메기류', 'snailfish', 'Pacific jellynose fish', 1),
        ('괴도라치', 'goedo-rachi', 'sea', '베도라치류', 'snailfish', 'Fringed blenny', 1),
        ('향붕어', 'hyang-bung-eo', 'fresh', '붕어·잉어류', 'carp', 'Hybrid crucian carp', 1),
        ('역돔', 'yeok-dom', 'fresh', '외래어종', 'bream', 'Nile tilapia', 2),
        ('찬넬동자개', 'chan-nel-dongjagae', 'fresh', '메기·동자개류', 'catfish', 'Channel catfish', 2),
        ('대두어', 'daedueo', 'fresh', '붕어·잉어류', 'carp', 'Bighead carp', 1),
        ('비단잉어', 'bidan-ing-eo', 'fresh', '붕어·잉어류', 'carp', 'Koi', 1),
    ]
    new_bad = []
    for nm, sl, wt, cat, shp, en, tr in NEW_0009:
        x = by.get(sl)
        if not x:
            new_bad.append((sl, 'missing'))
            continue
        if not (x['name_ko'] == nm and x['water_type'] == wt and x['category'] == cat and x['silhouette_key'] == shp
                and x['name_en'] == en and x['tier'] == tr):
            new_bad.append((sl, x['name_ko'], x['water_type'], x['category'], x['silhouette_key'], x['name_en'], x['tier']))
        if not (x['min_size_cm'] is None and x['banned_period'] == '' and x['ban_start_mmdd'] is None and x['ban_end_mmdd'] is None):
            new_bad.append((sl, 'legal-not-blank'))
        if not x['description'] or len(x['description']) < 30:
            new_bad.append((sl, 'desc-short'))
    R.check(f'0009 신규 21종 = 이름·수역·분류·체형·영문명·tier 일치 · 금어기/금지체장 미확인값 빈값(지어내기 0)', not new_bad, str(new_bad[:6]))
    R.check('0009 신규 21종 id 1078~1098 · 바다 16종 sort 136~151 · 민물 5종 sort 229~233',
            all(by[item[1]]['id'] == 1078 + i for i, item in enumerate(NEW_0009))
            and [by[item[1]]['sort_order'] for item in NEW_0009 if by[item[1]]['water_type'] == 'sea'] == list(range(136, 152))
            and [by[item[1]]['sort_order'] for item in NEW_0009 if by[item[1]]['water_type'] == 'fresh'] == [229, 230, 231, 232, 233],
            str([(item[1], by[item[1]]['id'], by[item[1]]['sort_order']) for item in NEW_0009]))
    sil_src = requests.get(f'{B}/silhouettes.js', timeout=15).text
    pal_bad = [sl for (_, sl, *_rest) in NEW_0009 if ("'%s': P(" % sl) not in sil_src]
    R.check('0009 신규 21종 전부 silhouettes.js 팔레트 1:1 존재 · 팔레트 총 233종', not pal_bad and sil_src.count(': P(') >= 233, str(pal_bad))
    shape_bad_0009 = [(sl, by[sl]['silhouette_key']) for (_, sl, *_rest) in NEW_0009 if by[sl]['silhouette_key'] not in NEW_SHAPES]
    R.check('0009 신규 21종 체형 키 전부 해부학적 36체형 안', not shape_bad_0009, str(shape_bad_0009))
    search_bad = []
    for (nm, sl, *_rest) in NEW_0009:
        rr = s.get(f'{B}/api/species', params={'q': nm}).json()['items']
        names = [x['name_ko'] for x in rr]
        # '놀래기'·'보리새우'는 다른 어종 이름·이명(용치놀래기·황놀래기·젓새우)에도 걸려 부분 일치로 포함되면 HIT
        ok = (names and names[0] == nm) or nm in ('놀래기', '보리새우') and nm in names
        if not ok:
            search_bad.append((nm, names[:3]))
    R.check('0009 신규 21종 이름 검색 → 최상단 HIT (놀래기·보리새우는 부분 일치 포함)', not search_bad, str(search_bad[:5]))
    alias_0009 = {
        '찬넬메기': '찬넬동자개', '붕메기': '찬넬동자개', '미국메기': '찬넬동자개', '틸라피아': '역돔', '나일틸라피아': '역돔',
        '상어가오리': '목탁수구리', '가라스': '돗돔', '아꾸': '아귀', '전복치': '괴도라치', '꼬리치': '장치', '노장치': '장치',
        '황금비단잉어': '비단잉어', '코이': '비단잉어', '밀치': '가숭어', '은갈치': '갈치', '박하지': '돌게', '줄돔': '돌돔',
        '마자': '참마자', '코셍이': '놀래기', '어랭놀래기': '어렝놀래기', '갯돔': '돌돔',
    }
    alias_0009_bad = []
    for q, want in alias_0009.items():
        rr = s.get(f'{B}/api/species', params={'q': q}).json()['items']
        names = [x['name_ko'] for x in rr]
        if want not in names or names[0] != want:
            alias_0009_bad.append((q, want, names[:3]))
    R.check(f'0009 이명·방언 검색 {len(alias_0009)}건 → 표준명 최상단 HIT', not alias_0009_bad, str(alias_0009_bad))
    rr = s.get(f'{B}/api/species', params={'q': '아구'}).json()['items']
    R.check('"아구" 검색 → 아귀 포함(용가자미 어구가자미·아구다리에도 걸림)', '아귀' in [x['name_ko'] for x in rr], str([x['name_ko'] for x in rr]))
    R.check('회유성 설명 보강 — 은어·뱀장어 description 에 "회유성" · 황어·연어도 회유성 유지',
            all('회유성' in by[sl]['description'] for sl in ('eun-eo', 'baemjang-eo', 'hwang-eo', 'yeon-eo')),
            str({sl: by[sl]['description'][:40] for sl in ('eun-eo', 'baemjang-eo', 'hwang-eo', 'yeon-eo')}))
    R.check('복섬·검복 description 에 복어독 주의(【독 주의】) · 곰치 이빨·독샘 주의',
            '복어독' in by['bok-seom']['description'] and '복어독' in by['geom-bok']['description'] and '독샘' in by['gom-chi']['description'])

    # 법정 데이터 스팟 체크 (수산자원관리법 시행령 별표 기준)
    R.check('광어 min 35 / no ban', by['gwang-eo']['min_size_cm'] == 35 and by['gwang-eo']['banned_period'] == '')
    R.check('우럭(조피볼락) min 23', by['u-reok']['min_size_cm'] == 23)
    R.check('쥐노래미 min 20 / 금어기 11-01~12-31',
            by['jwi-noraemi']['min_size_cm'] == 20 and by['jwi-noraemi']['ban_start_mmdd'] == '11-01' and by['jwi-noraemi']['ban_end_mmdd'] == '12-31')
    R.check('도다리 금어기 12-01~01-31 / min 20',
            by['dodari']['ban_start_mmdd'] == '12-01' and by['dodari']['ban_end_mmdd'] == '01-31' and by['dodari']['min_size_cm'] == 20)
    R.check('고등어 min 21 / 금어기 5-01~05-31 (해양수산부장관 고시 기간 반영)',
            by['godeung-eo']['min_size_cm'] == 21 and by['godeung-eo']['banned_period']
            and by['godeung-eo']['ban_start_mmdd'] == '05-01' and by['godeung-eo']['ban_end_mmdd'] == '05-31')
    R.check('꽃게 min 6.4 / ban text but no fixed months',
            by['kkotge']['min_size_cm'] == 6.4 and by['kkotge']['banned_period'] and by['kkotge']['ban_start_mmdd'] is None)
    R.check('참돔 24 / 감성돔 25(5월 금어기) / 돌돔 24',
            by['cham-dom']['min_size_cm'] == 24 and by['gamseong-dom']['min_size_cm'] == 25 and by['gamseong-dom']['ban_start_mmdd'] == '05-01' and by['dol-dom']['min_size_cm'] == 24)
    R.check('농어 30 / 대구 35(1-16~2-15) / 방어 30',
            by['nong-eo']['min_size_cm'] == 30 and by['daegu']['min_size_cm'] == 35 and by['daegu']['ban_start_mmdd'] == '01-16' and by['bang-eo']['min_size_cm'] == 30)
    R.check('민물 82종은 금지체장 NULL · 고정 금어기는 연어(10/1~11/30)뿐 · 나머지는 보호종/관찰종 안내 문구만',
            all(x['min_size_cm'] is None for x in fresh)
            and all(x['ban_start_mmdd'] is None for x in fresh if x['slug'] != 'yeon-eo')
            and by['yeon-eo']['ban_start_mmdd'] == '10-01' and by['yeon-eo']['ban_end_mmdd'] == '11-30'
            and all((not x['banned_period']) or ('포획·채취 절대 금지' in x['banned_period'] or '관찰종' in x['banned_period']) or x['slug'] == 'yeon-eo' for x in fresh))
    R.check('확장 대표종 포함 (혹돔·자바리·참다랑어·만새기·무늬오징어·쏙)',
            {'혹돔', '자바리', '참다랑어', '만새기', '무늬오징어', '쏙'} <= {x['name_ko'] for x in sea})
    R.check('확장 민물 대표종 포함 (떡붕어·끄리·쉬리·철갑상어·줄납자루)',
            {'떡붕어', '끄리', '쉬리', '철갑상어', '줄납자루'} <= {x['name_ko'] for x in fresh})
    R.check('다금바리 alias → 자바리', [x['name_ko'] for x in items if x['name_ko'] == '자바리' and '다금바리' in x['aliases']] == ['자바리'])

    # 2026.7.1 시행령 별표 1·2 — 2026-12-29 추가·보정분 검증
    R.check('문치가자미: 금어기 12-01~01-31 · 금지체장 20cm · 이명 도다리/봄도다리',
            by['dodari']['name_ko'] == '문치가자미' and by['dodari']['ban_start_mmdd'] == '12-01' and by['dodari']['ban_end_mmdd'] == '01-31'
            and by['dodari']['min_size_cm'] == 20 and '도다리' in by['dodari']['aliases'] and '봄도다리' in by['dodari']['aliases'])
    R.check('용가자미(어구가자미): 20cm · 금어기 없음',
            by['yong-gajami']['min_size_cm'] == 20 and not by['yong-gajami']['banned_period'] and by['yong-gajami']['ban_start_mmdd'] is None
            and '어구가자미' in by['yong-gajami']['aliases'])
    R.check('참가자미 20 · 기름가자미 20 · 돌가자미/강도다리/노랑가자미/범가자미/줄가자미/물가자미 법정값 없음(오기 0)',
            by['cham-gajami']['min_size_cm'] == 20 and by['gireum-gajami']['min_size_cm'] == 20
            and all(by[sl]['min_size_cm'] is None and not by[sl]['banned_period'] for sl in
                    ['dol-gajami', 'gangdodari', 'norang-gajami', 'beom-gajami', 'jul-gajami', 'mul-gajami']))
    R.check('감성돔 25·5/1~31 · 참돔 24 · 돌돔 24 · 광어(넙치) 35 · 농어 30 · 우럭(조피볼락) 23 · 볼락 15',
            by['gamseong-dom']['min_size_cm'] == 25 and by['gamseong-dom']['ban_start_mmdd'] == '05-01' and by['gamseong-dom']['ban_end_mmdd'] == '05-31'
            and by['cham-dom']['min_size_cm'] == 24 and by['dol-dom']['min_size_cm'] == 24 and by['gwang-eo']['min_size_cm'] == 35
            and by['nong-eo']['min_size_cm'] == 30 and by['u-reok']['min_size_cm'] == 23 and by['bol-lak']['min_size_cm'] == 15)
    R.check('쥐노래미 20·11/1~12/31 · 대구 35·1/16~2/15 · 방어 30 · 삼치 5/1~31',
            by['jwi-noraemi']['min_size_cm'] == 20 and by['jwi-noraemi']['ban_start_mmdd'] == '11-01' and by['jwi-noraemi']['ban_end_mmdd'] == '12-31'
            and by['daegu']['min_size_cm'] == 35 and by['daegu']['ban_start_mmdd'] == '01-16' and by['daegu']['ban_end_mmdd'] == '02-15'
            and by['bang-eo']['min_size_cm'] == 30 and by['samchi']['ban_start_mmdd'] == '05-01' and by['samchi']['ban_end_mmdd'] == '05-31')
    R.check('고등어 21·5/1~31(고시) · 갈치 항문장 18·7/1~31 · 참조기(보구치) 15·7/1~31 · 전어 5/1~7/15',
            by['godeung-eo']['min_size_cm'] == 21 and by['godeung-eo']['ban_start_mmdd'] == '05-01' and by['godeung-eo']['ban_end_mmdd'] == '05-31'
            and by['galchi']['min_size_cm'] == 18 and by['galchi']['ban_start_mmdd'] == '07-01' and by['galchi']['ban_end_mmdd'] == '07-31'
            and by['bo-gu-chi']['min_size_cm'] == 15 and by['bo-gu-chi']['ban_start_mmdd'] == '07-01' and by['bo-gu-chi']['ban_end_mmdd'] == '07-31'
            and by['jeon-eo']['ban_start_mmdd'] == '05-01' and by['jeon-eo']['ban_end_mmdd'] == '07-15')
    R.check('말쥐치 18·5/1~7/31 · 민어 33 · 아나고(붕장어) 35 · 갯장어 40 · 도루묵 11 · 청어 20 · 미거지 40',
            by['mal-jwi-chi']['min_size_cm'] == 18 and by['mal-jwi-chi']['ban_start_mmdd'] == '05-01' and by['mal-jwi-chi']['ban_end_mmdd'] == '07-31'
            and by['min-eo']['min_size_cm'] == 33 and by['anago']['min_size_cm'] == 35 and by['gaetjang-eo']['min_size_cm'] == 40
            and by['dorumuk']['min_size_cm'] == 11 and by['cheong-eo']['min_size_cm'] == 20 and by['mi-geoji']['min_size_cm'] == 40)
    R.check('옥돔 7/21~8/20 · 참홍어(홍어) 체반폭 42·6/1~7/15 · 연어 10/1~11/30 · 명태 연중 금어기',
            by['ok-dom']['ban_start_mmdd'] == '07-21' and by['ok-dom']['ban_end_mmdd'] == '08-20'
            and by['hong-eo']['min_size_cm'] == 42 and by['hong-eo']['min_size_note'] == '체반폭'
            and by['hong-eo']['ban_start_mmdd'] == '06-01' and by['hong-eo']['ban_end_mmdd'] == '07-15'
            and by['yeon-eo']['ban_start_mmdd'] == '10-01' and by['yeon-eo']['ban_end_mmdd'] == '11-30'
            and by['myeongtae']['ban_start_mmdd'] == '01-01' and by['myeongtae']['ban_end_mmdd'] == '12-31')
    R.check('보호종(미호종개·부안종개·가는돌고기·어름치·꼬치동자개·열목어·꺽저기) — 포획 절대 금지 문구 + 금지체장 NULL',
            all('포획·채취 절대 금지' in by[sl]['banned_period'] and by[sl]['min_size_cm'] is None and '보호종' in by[sl]['description']
                for sl in ['miho-jonggae', 'buan-jonggae', 'ganeun-dol-gogi', 'eoreum-chi', 'kkochi-dongjagae', 'yeolmok-eo', 'kkeok-jeo-gi']))
    R.check('새 패류·갑각류 법령: 해삼 7/1~31 · 대하 5/1~6/30 · 키조개 18·7/1~8/31 · 전복 7·9/1~10/31 · 소라 각고 5',
            by['hae-sam']['ban_start_mmdd'] == '07-01' and by['hae-sam']['ban_end_mmdd'] == '07-31'
            and by['dae-ha']['ban_start_mmdd'] == '05-01' and by['dae-ha']['ban_end_mmdd'] == '06-30'
            and by['ki-jo-gae']['min_size_cm'] == 18 and by['ki-jo-gae']['ban_start_mmdd'] == '07-01' and by['ki-jo-gae']['ban_end_mmdd'] == '08-31'
            and by['jeon-bok']['min_size_cm'] == 7 and by['jeon-bok']['ban_start_mmdd'] == '09-01' and by['jeon-bok']['ban_end_mmdd'] == '10-31'
            and by['so-ra']['min_size_cm'] == 5)

    # filters
    r = s.get(f'{B}/api/species', params={'water': 'sea'})
    R.check(f'filter water=sea → {SEA_TOTAL}', len(r.json()['items']) == SEA_TOTAL)
    r = s.get(f'{B}/api/species', params={'water': 'fresh'})
    R.check(f'filter water=fresh → {FRESH_TOTAL}', len(r.json()['items']) == FRESH_TOTAL)
    r = s.get(f'{B}/api/species', params={'q': '광어'})
    names = [x['name_ko'] for x in r.json()['items']]
    R.check('search 광어', '광어' in names and len(names) == 1, str(names))
    r = s.get(f'{B}/api/species', params={'q': 'ㄱㅇ'})
    names = [x['name_ko'] for x in r.json()['items']]
    R.check('초성 search ㄱㅇ includes 광어/갑오징어/전갱이', {'광어', '갑오징어', '전갱이'} <= set(names), str(names))
    R.check('초성 search ㄱㅇ excludes 우럭/붕어', '우럭' not in names and '붕어' not in names, str(names))
    r = s.get(f'{B}/api/species', params={'q': 'ㅈㄱㅇ'})
    names = [x['name_ko'] for x in r.json()['items']]
    R.check('초성 search ㅈㄱㅇ → 전갱이', '전갱이' in names, str(names))
    r = s.get(f'{B}/api/species', params={'q': 'ㅅㅊ'})
    names = [x['name_ko'] for x in r.json()['items']]
    R.check('초성 search ㅅㅊ includes 삼치/산천어', {'삼치', '산천어'} <= set(names), str(names))
    r = s.get(f'{B}/api/species', params={'q': '광ㅇ'})
    names = [x['name_ko'] for x in r.json()['items']]
    R.check('mixed search 광ㅇ → 광어', '광어' in names, str(names))
    r = s.get(f'{B}/api/species', params={'q': '조피볼락'})
    R.check('alias search 조피볼락 → 우럭', [x['name_ko'] for x in r.json()['items']] == ['우럭'])
    r = s.get(f'{B}/api/species', params={'q': 'flounder'})
    R.check('english search flounder → 광어', '광어' in [x['name_ko'] for x in r.json()['items']])
    r = s.get(f'{B}/api/species', params={'q': '다금바리'})
    R.check('alias search 다금바리 → 자바리', [x['name_ko'] for x in r.json()['items']] == ['자바리'])
    r = s.get(f'{B}/api/species', params={'q': 'zzzz'})
    R.check('search no match → []', r.json()['items'] == [])
    r = s.get(f'{B}/api/species', params={'water': 'sea', 'category': '돔류'})
    dom = [x['name_ko'] for x in r.json()['items']]
    R.check('category 돔류 → 6종 (흑돔 추가)', set(dom) == {'참돔', '감성돔', '돌돔', '벵에돔', '자리돔', '흑돔'}, str(dom))
    r = s.get(f'{B}/api/species', params={'water': 'sea', 'category': '망둑어류'})
    R.check('category 망둑어류 → 문절망둑 등 4종', set(x['name_ko'] for x in r.json()['items']) == {'문절망둑', '풀망둑', '검정망둑', '점망둑'}, str([x['name_ko'] for x in r.json()['items']]))
    r = s.get(f'{B}/api/species', params={'water': 'fresh', 'category': '종개·미꾸리류'})
    R.check('category 종개·미꾸리류 → 16종 (기존 미꾸리·미꾸라지·기름종개 포함)',
            len(r.json()['items']) == 16 and {'미꾸리', '미꾸라지', '기름종개', '참종개', '쌀미꾸리'} <= {x['name_ko'] for x in r.json()['items']}, str(len(r.json()['items'])))
    r = s.get(f'{B}/api/species', params={'status': 'uncaught'})
    R.check(f'status=uncaught → {SPECIES_TOTAL}', len(r.json()['items']) == SPECIES_TOTAL)

    # detail
    r = s.get(f'{B}/api/species/gwang-eo')
    it = r.json()['item']
    R.check('species detail 200', r.status_code == 200 and it['name_ko'] == '광어' and it['history'] == [] and it['min_size_cm'] == 35)
    r = s.get(f'{B}/api/species/no-such-fish')
    R.check('species detail unknown → 404', r.status_code == 404)

    # ── 3. 사진 업로드/조회 (본인=D1 BLOB) ───────────────────────
    png_bytes = (FIXTURES / 'sample.png').read_bytes()
    r = s.post(f'{B}/api/photos', files={'file': ('catch.webp', png_bytes, 'image/png')})
    R.check('photo multipart upload → 201', r.status_code == 201 and r.json().get('ok') is True, r.text[:200])
    pk1 = r.json().get('key')
    R.check('photo key format', bool(pk1) and len(pk1) == 32 and pk1.isalnum(), str(pk1))
    R.check('photo storage d1', r.json().get('storage') == 'd1')
    r = s.get(f'{B}/api/photos/{pk1}')
    R.check('photo GET roundtrip', r.status_code == 200 and r.content == png_bytes and r.headers.get('content-type') == 'image/png')
    R.check('photo headers nosniff/cache', r.headers.get('x-content-type-options') == 'nosniff' and 'immutable' in r.headers.get('cache-control', ''))
    etag = r.headers.get('etag')
    r = s.get(f'{B}/api/photos/{pk1}', headers={'if-none-match': etag})
    R.check('photo conditional GET → 304', r.status_code == 304, str(r.status_code))
    r = anon.get(f'{B}/api/photos/{pk1}')
    R.check('photo GET no-auth → 401', r.status_code == 401)

    data_url = 'data:image/png;base64,' + base64.b64encode(png_bytes).decode()
    r = s.post(f'{B}/api/photos', json={'dataUrl': data_url})
    R.check('photo JSON dataUrl upload → 201', r.status_code == 201 and r.json().get('key'), r.text[:200])
    pk2 = r.json()['key']
    r = s.post(f'{B}/api/photos', data=png_bytes, headers={'content-type': 'image/png'})
    R.check('photo raw image/* upload → 201', r.status_code == 201 and r.json().get('key'))
    pk3 = r.json()['key']

    r = s.post(f'{B}/api/photos', data=b'hello', headers={'content-type': 'text/plain'})
    R.check('photo unsupported type → 415', r.status_code == 415, str(r.status_code))
    r = s.post(f'{B}/api/photos', json={'dataUrl': 'data:text/plain;base64,aGVsbG8='})
    R.check('photo invalid dataUrl → 400', r.status_code == 400)
    big = b'\x89PNG' + b'0' * (1_600_000)
    r = s.post(f'{B}/api/photos', data=big, headers={'content-type': 'image/png'})
    R.check('photo oversize → 413', r.status_code == 413, str(r.status_code))

    # ── 신규 회귀: 일반 JPEG · 삼성 모션포토 JPEG · 6.8MB 대형 JPEG · HEIC 오표기 ──
    jpeg_plain = (FIXTURES / 'catch_plain.jpg').read_bytes()
    r = s.post(f'{B}/api/photos', files={'file': ('catch_plain.jpg', jpeg_plain, 'image/jpeg')})
    pk_jpg = r.json().get('key') if r.status_code == 201 else None
    rr_jpg = s.get(f'{B}/api/photos/{pk_jpg}') if pk_jpg else None
    R.check('photo 회귀: 일반 JPEG multipart → 201 · GET 원본 바이트·image/jpeg',
            r.status_code == 201 and rr_jpg is not None and rr_jpg.content == jpeg_plain
            and rr_jpg.headers.get('content-type') == 'image/jpeg', r.text[:160])
    motion = jpeg_plain + b'\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom' + (b'\x00\x01\x02\x03' * 300000)
    r = s.post(f'{B}/api/photos', files={'file': ('PXL_20261220_motion.jpg', motion, 'image/jpeg')})
    pk_motion = r.json().get('key') if r.status_code == 201 else None
    R.check('photo 회귀: 삼성 모션포토(JPEG 뒤 MP4 더미 약 1.2MB) → 201 · 저장 바이트 무손상',
            r.status_code == 201 and pk_motion and s.get(f'{B}/api/photos/{pk_motion}').content == motion, r.text[:160])
    big68 = (FIXTURES / 'catch_large_6_8mb.jpg').read_bytes()
    R.check('photo 회귀: 6.8MB 12MP JPEG 픽스처 크기(6.7~6.9MB)', 6.7 <= len(big68) / 1048576 <= 6.9, f'{len(big68)/1048576:.2f}MB')
    r = s.post(f'{B}/api/photos', files={'file': ('samsung_68mb.jpg', big68, 'image/jpeg')})
    R.check('photo 회귀: 리사이즈 전 6.8MB 원본은 서버 상한(1.5MB) 413 — 축소본만 업로드',
            r.status_code == 413 and '1500KB' in r.text, f'{r.status_code} {r.text[:120]}')
    heic_bytes = (FIXTURES / 'catch_heic.heic').read_bytes()
    r = s.post(f'{B}/api/photos', files={'file': ('samsung_gallery.jpg', heic_bytes, 'image/jpeg')})
    pk_heic_mis = r.json().get('key') if r.status_code == 201 else None
    R.check('photo 회귀: HEIC 바이트를 image/jpeg 오표기로 올려도 서버는 opaque 저장(201) — 변환은 브라우저 매직바이트 담당',
            r.status_code == 201 and pk_heic_mis and s.get(f'{B}/api/photos/{pk_heic_mis}').content == heic_bytes, r.text[:120])
    r = s.get(f'{B}/api/photos/deadbeefdeadbeefdeadbeefdeadbeef')
    R.check('photo unknown key → 404', r.status_code == 404)
    r = s.get(f'{B}/api/photos/bad.key')
    R.check('photo invalid key → 400', r.status_code == 400)

    # 본인 업로드 사진 삭제 (연결 없을 때 200 / 조과 연결 시 409)
    r = s.post(f'{B}/api/photos', data=png_bytes, headers={'content-type': 'image/png'})
    pk_del = r.json()['key']
    r = s.delete(f'{B}/api/photos/{pk_del}')
    R.check('photo DELETE own unreferenced → 200', r.status_code == 200 and r.json().get('deleted') == pk_del, f'{r.status_code} {r.text[:120]}')
    R.check('deleted photo GET → 404', s.get(f'{B}/api/photos/{pk_del}').status_code == 404)
    R.check('photo DELETE unknown → 404', s.delete(f'{B}/api/photos/deadbeefdeadbeefdeadbeefdeadbeef').status_code == 404)
    R.check('photo DELETE invalid key → 400', s.delete(f'{B}/api/photos/bad.key').status_code == 400)

    # ── 4. 조과 CRUD + 판정 ──────────────────────────────────────
    base1 = {
        'species_id': 1,  # 광어
        'caught_at': '2026-12-20T06:45',
        'length_cm': 40,
        'weight_kg': 1.2,
        'bait': '생새우, 지그헤드',
        'spot_name': '시화방조제',
        'lat': 37.353472,
        'lng': 126.775056,
        'disposition': 'kept',
        'memo': '첫 광어. 물때 좋았음',
        'photo_key': pk1,
    }
    r = s.post(f'{B}/api/catches', json=base1)
    j = r.json()
    R.check('create catch #1 → 201', r.status_code == 201 and j.get('ok') is True, r.text[:300])
    c1 = j['item']
    res = j['result']
    R.check('first catch judged first_catch+new_pb', res['first_catch'] is True and res['new_pb'] is True and res['pb_delta'] is None and res['pb_cm'] == 40 and res['catch_count'] == 1, str(res))
    R.check('catch item fields', c1['species_name'] == '광어' and c1['water_type'] == 'sea' and c1['length_cm'] == 40 and c1['photo_url'] == f'/api/photos/{pk1}' and c1['is_pb'] is True)
    R.check('photo DELETE referenced by catch → 409', s.delete(f'{B}/api/photos/{pk1}').status_code == 409)

    r = s.post(f'{B}/api/catches', json={**base1, 'length_cm': 45.5, 'caught_at': '2026-12-21T07:10', 'photo_key': pk2, 'disposition': 'released', 'spot_name': '영흥도 진두항', 'bait': '생새우'})
    res = r.json()['result']
    c2 = r.json()['item']
    R.check('catch #2 new PB +5.5', res['first_catch'] is False and res['new_pb'] is True and res['pb_delta'] == 5.5 and res['previous_pb_cm'] == 40 and res['pb_cm'] == 45.5 and res['catch_count'] == 2, str(res))

    r = s.post(f'{B}/api/catches', json={**base1, 'length_cm': 42, 'caught_at': '2026-12-22T18:00', 'photo_key': None, 'spot_name': '시화방조제', 'bait': '지그헤드'})
    res = r.json()['result']
    c3 = r.json()['item']
    R.check('catch #3 not new PB', res['first_catch'] is False and res['new_pb'] is False and res['pb_cm'] == 45.5 and res['catch_count'] == 3, str(res))

    r = s.post(f'{B}/api/catches', json={'species_id': 41, 'caught_at': '2026-11-02', 'length_cm': None, 'bait': '옥수수, 지렁이', 'spot_name': '옥길천', 'disposition': 'released'})
    res = r.json()['result']
    c4 = r.json()['item']
    R.check('fresh catch without length → first_catch, not PB', r.status_code == 201 and res['first_catch'] is True and res['new_pb'] is False and res['pb_cm'] is None, str(res))

    r = s.post(f'{B}/api/catches', json={'species_id': 2, 'caught_at': '2026-12-24T20:00', 'length_cm': 18, 'weight_kg': 0.35, 'bait': '갯지렁이', 'spot_name': '시화방조제', 'disposition': 'released'})
    res = r.json()['result']
    c5 = r.json()['item']
    R.check('우럭 catch (below legal size recorded)', r.status_code == 201 and res['first_catch'] is True and res['new_pb'] is True)

    # validation errors
    bad_cases = [
        ('unknown species', {**base1, 'species_id': 9999}),
        ('missing species', {'caught_at': '2026-12-20'}),
        ('bad date', {**base1, 'caught_at': '2026-13-40'}),
        ('bad date format', {**base1, 'caught_at': 'yesterday'}),
        ('bad time', {**base1, 'caught_at': '2026-12-20T25:99'}),
        ('length zero', {**base1, 'length_cm': 0}),
        ('length 400', {**base1, 'length_cm': 400}),
        ('length text', {**base1, 'length_cm': 'big'}),
        ('weight 600', {**base1, 'weight_kg': 600}),
        ('lat only', {**base1, 'lat': 37.1, 'lng': None}),
        ('lat out of range', {**base1, 'lat': 100, 'lng': 126}),
        ('bad disposition', {**base1, 'disposition': 'eaten'}),
        ('memo too long', {**base1, 'memo': 'x' * 1001}),
        ('bait too long', {**base1, 'bait': 'y' * 101}),
        ('species_id text', {**base1, 'species_id': 'abc'}),
        ('unknown photo_key', {**base1, 'photo_key': 'ffffffffffffffffffffffffffffffff'}),
        ('malformed photo_key', {**base1, 'photo_key': '../../etc/passwd'}),
    ]
    all_failed_ok = True
    for label, payload in bad_cases:
        rr = s.post(f'{B}/api/catches', json=payload)
        if rr.status_code != 400:
            all_failed_ok = False
            print('    unexpected', label, rr.status_code, rr.text[:120])
    R.check(f'validation rejects {len(bad_cases)} bad payloads (400)', all_failed_ok)
    r = s.post(f'{B}/api/catches', data='{oops', headers={'content-type': 'application/json'})
    R.check('malformed JSON → 400', r.status_code == 400)
    r = s.post(f'{B}/api/catches', data='[]', headers={'content-type': 'application/json'})
    R.check('JSON array body → 400', r.status_code == 400)

    # list & filters
    r = s.get(f'{B}/api/catches')
    j = r.json()
    R.check('catches list total=5', r.status_code == 200 and j['total'] == 5 and len(j['items']) == 5, str(j.get('total')))
    dates = [x['caught_at'] for x in j['items']]
    R.check('catches sorted newest first', dates == sorted(dates, reverse=True), str(dates))
    R.check('spots distinct list', set(j['spots']) == {'시화방조제', '영흥도 진두항', '옥길천'}, str(j['spots']))
    r = s.get(f'{B}/api/catches', params={'water': 'sea'})
    R.check('filter water=sea → 4', r.json()['total'] == 4)
    r = s.get(f'{B}/api/catches', params={'water': 'fresh'})
    R.check('filter water=fresh → 1', r.json()['total'] == 1)
    r = s.get(f'{B}/api/catches', params={'disposition': 'released'})
    R.check('filter disposition=released → 3', r.json()['total'] == 3, str(r.json()['total']))
    r = s.get(f'{B}/api/catches', params={'spot': '시화방조제'})
    R.check('filter spot=시화방조제 → 3', r.json()['total'] == 3, str(r.json()['total']))
    r = s.get(f'{B}/api/catches', params={'species': 'gwang-eo'})
    j = r.json()
    R.check('filter species=gwang-eo → 3', j['total'] == 3)
    pbs = [x for x in j['items'] if x['is_pb']]
    R.check('only max-length catch flagged is_pb', len(pbs) == 1 and pbs[0]['length_cm'] == 45.5, str([(x['length_cm'], x['is_pb']) for x in j['items']]))
    R.check('pb_cm on every row is species max', all(x['pb_cm'] == 45.5 for x in j['items']))
    r = s.get(f'{B}/api/catches', params={'limit': 2, 'offset': 2})
    R.check('pagination limit/offset', len(r.json()['items']) == 2 and r.json()['total'] == 5)

    # species stats updated (per user)
    r = s.get(f'{B}/api/species', params={'water': 'sea'})
    sea_items = {x['slug']: x for x in r.json()['items']}
    R.check('species list reflects catches', sea_items['gwang-eo']['caught'] and sea_items['gwang-eo']['catch_count'] == 3 and sea_items['gwang-eo']['pb_cm'] == 45.5 and sea_items['gwang-eo']['photo_url'] == f'/api/photos/{pk2}')
    R.check('summary caught counts', r.json()['summary']['sea']['caught'] == 2 and r.json()['summary']['sea']['total'] == SEA_TOTAL)
    r = s.get(f'{B}/api/species', params={'water': 'sea', 'status': 'caught'})
    R.check('status=caught → 2 sea species', {x['name_ko'] for x in r.json()['items']} == {'광어', '우럭'})
    r = s.get(f'{B}/api/species', params={'water': 'sea', 'status': 'uncaught'})
    R.check(f'status=uncaught → {SEA_TOTAL - 2} sea species', len(r.json()['items']) == SEA_TOTAL - 2)

    # detail history
    r = s.get(f'{B}/api/species/gwang-eo')
    det = r.json()['item']
    R.check('species detail history 3, pb 45.5', det['catch_count'] == 3 and det['pb_cm'] == 45.5 and len(det['history']) == 3)
    R.check('detail history marks PB row', sum(1 for h in det['history'] if h['is_pb']) == 1)
    R.check('detail history newest first', det['history'][0]['caught_at'] == '2026-12-22T18:00')
    R.check('detail first/last caught', det['first_caught_at'] == '2026-12-20T06:45' and det['last_caught_at'] == '2026-12-22T18:00')

    # single get
    cid1 = c1['id']
    r = s.get(f'{B}/api/catches/{cid1}')
    R.check('catch GET by id', r.status_code == 200 and r.json()['item']['id'] == cid1)
    R.check('catch GET unknown → 404', s.get(f'{B}/api/catches/99999').status_code == 404)
    R.check('catch GET invalid id → 400', s.get(f'{B}/api/catches/abc').status_code == 400)

    # update: PB change, photo orphan cleanup
    upd = {
        **base1,
        'length_cm': 50.5,
        'photo_key': pk3,
        'bait': '생새우, 메탈지그',
        'spot_name': '시화방조제',
        'memo': '체장 재측정',
    }
    r = s.put(f'{B}/api/catches/{cid1}', json=upd)
    j = r.json()
    R.check('update catch #1 → new PB 50.5 (+5.0)', r.status_code == 200 and j['result']['new_pb'] is True and j['result']['pb_delta'] == 5.0 and j['result']['previous_pb_cm'] == 45.5 and j['result']['pb_cm'] == 50.5, str(j.get('result')))
    R.check('updated item fields', j['item']['length_cm'] == 50.5 and j['item']['photo_key'] == pk3 and j['item']['is_pb'] is True)
    R.check('old photo pk1 orphan-deleted after update', s.get(f'{B}/api/photos/{pk1}').status_code == 404)

    r = s.patch(f'{B}/api/catches/{cid1}', json={**upd, 'length_cm': 30})
    j = r.json()
    R.check('PATCH works & not PB when shorter', r.status_code == 200 and j['result']['new_pb'] is False and j['result']['pb_cm'] == 45.5 and j['item']['length_cm'] == 30)

    # change species via PUT → first_catch of new species
    r = s.put(f'{B}/api/catches/{cid1}', json={**upd, 'species_id': 3, 'length_cm': 17})  # 볼락 id 3
    j = r.json()
    R.check('species change → first_catch for 볼락', r.status_code == 200 and j['result']['first_catch'] is True and j['item']['species_name'] == '볼락' and j['item']['water_type'] == 'sea')

    # update validation
    r = s.put(f'{B}/api/catches/{cid1}', json={**upd, 'species_id': 9999})
    R.check('update unknown species → 400', r.status_code == 400)
    r = s.put(f'{B}/api/catches/99999', json=upd)
    R.check('update unknown catch → 404', r.status_code == 404)

    # delete
    r = s.delete(f'{B}/api/catches/{cid1}')
    R.check('delete catch → 200', r.status_code == 200 and r.json().get('deleted') == cid1)
    R.check('deleted catch GET → 404', s.get(f'{B}/api/catches/{cid1}').status_code == 404)
    R.check('deleted catch photo orphan-deleted (pk3)', s.get(f'{B}/api/photos/{pk3}').status_code == 404)
    R.check('reported: pk2 still exists (used by catch #2)', s.get(f'{B}/api/photos/{pk2}').status_code == 200)
    R.check('delete again → 404', s.delete(f'{B}/api/catches/{cid1}').status_code == 404)

    r = s.get(f'{B}/api/catches')
    R.check('catches total back to 4', r.json()['total'] == 4)

    # ── 5. 통계 (본인 기준) ──────────────────────────────────────
    r = s.get(f'{B}/api/stats')
    st = r.json()
    R.check('stats 200', r.status_code == 200 and st.get('ok') is True)
    R.check('stats total 4 / kept 1 / released 3',
            st['summary']['total_catches'] == 4 and st['summary']['kept'] == 1 and st['summary']['released'] == 3, str(st['summary']))
    R.check('stats max length 45.5', st['summary']['max_length_cm'] == 45.5)
    R.check(f'stats collection sea 2/{SEA_TOTAL} fresh 1/{FRESH_TOTAL} overall 3/{SPECIES_TOTAL}',
            st['collection']['sea'] == {'total': SEA_TOTAL, 'caught': 2} and st['collection']['fresh'] == {'total': FRESH_TOTAL, 'caught': 1}
            and st['collection']['overall'] == {'total': SPECIES_TOTAL, 'caught': 3}, str(st['collection']))
    R.check('stats by_water', st['by_water']['sea'] == {'total': 3, 'kept': 1, 'released': 2} and st['by_water']['fresh'] == {'total': 1, 'kept': 0, 'released': 1}, str(st['by_water']))
    R.check('stats pb_top order', [p['length_cm'] for p in st['pb_top']] == [45.5, 42, 18], str([p['length_cm'] for p in st['pb_top']]))
    R.check('stats pb_top species', [p['species_name'] for p in st['pb_top']] == ['광어', '광어', '우럭'])
    R.check('stats monthly 12 entries & current month 2026-12', len(st['monthly']) == 12 and st['monthly'][-1]['ym'] == '2026-12' and st['monthly'][0]['ym'] == '2026-01', str(st['monthly'][0]))
    mm = {m['ym']: m['count'] for m in st['monthly']}
    R.check('stats monthly counts', mm.get('2026-12') == 3 and mm.get('2026-11') == 1 and mm.get('2026-10') == 0, str(mm))
    R.check('stats top_spots', st['top_spots'][0] == {'name': '시화방조제', 'count': 2} and len(st['top_spots']) == 3, str(st['top_spots']))
    R.check('stats top_baits split', {b['name']: b['count'] for b in st['top_baits']}.get('생새우') == 1 and {b['name']: b['count'] for b in st['top_baits']}.get('지그헤드') == 1 and len(st['top_baits']) == 5, str(st['top_baits']))

    # add 3 more to test top 5 limit and release/keep counts
    extra = [
        {'species_id': 9, 'caught_at': '2026-12-25T05:00', 'length_cm': 28, 'bait': '생새우', 'spot_name': '영흥도 진두항', 'disposition': 'kept'},   # 참돔
        {'species_id': 42, 'caught_at': '2026-10-05T14:00', 'length_cm': 55, 'bait': '옥수수', 'spot_name': '옥길천', 'disposition': 'released'},   # 잉어
        {'species_id': 14, 'caught_at': '2026-12-26T16:00', 'length_cm': 24, 'bait': '메탈지그', 'spot_name': '시화방조제', 'disposition': 'kept'},  # 고등어
    ]
    ids = []
    for e in extra:
        rr = s.post(f'{B}/api/catches', json=e)
        if rr.status_code == 201:
            ids.append(rr.json()['item']['id'])
    R.check('3 extra catches created', len(ids) == 3)
    st = s.get(f'{B}/api/stats').json()
    R.check('stats total 7 after extras', st['summary']['total_catches'] == 7 and st['summary']['kept'] == 3 and st['summary']['released'] == 4, str(st['summary']))
    R.check('pb_top limited to 5 and ordered', len(st['pb_top']) == 5 and [p['length_cm'] for p in st['pb_top']] == [55, 45.5, 42, 28, 24], str([p['length_cm'] for p in st['pb_top']]))
    R.check(f'collection overall 6/{SPECIES_TOTAL}', st['collection']['overall'] == {'total': SPECIES_TOTAL, 'caught': 6}, str(st['collection']))
    R.check('top_spots 시화방조제 now 3', st['top_spots'][0] == {'name': '시화방조제', 'count': 3}, str(st['top_spots']))
    R.check('top_baits counts', st['top_baits'][0]['count'] >= 2 and len(st['top_baits']) <= 5, str(st['top_baits']))

    # illegal / edge date tests
    r = s.post(f'{B}/api/catches', json={'species_id': 4, 'caught_at': '2026-12-01', 'length_cm': 15})  # 쥐노래미 금어기 + 금지체장
    R.check('date-only caught_at accepted', r.status_code == 201 and r.json()['item']['caught_at'] == '2026-12-01')
    cid_quar = r.json()['item']['id']
    r = s.delete(f'{B}/api/catches/{cid_quar}')
    R.check('cleanup date-only catch', r.status_code == 200)

    # ── 6. 사용자 직접 추가 어종 (내 도감에만 노출) ──────────────
    r = anon.post(f'{B}/api/species', json={'name_ko': '이름없음', 'water_type': 'sea'})
    R.check('no-auth POST species → 401', r.status_code == 401, str(r.status_code))
    r = s.post(f'{B}/api/species', json={'name_ko': '출처불명', 'water_type': 'sea'}, headers={'origin': 'https://evil.example'})
    R.check('cross-origin POST species → 403', r.status_code == 403, str(r.status_code))
    R.check('POST species malformed JSON → 400', s.post(f'{B}/api/species', data='{oops', headers={'content-type': 'application/json'}).status_code == 400)

    bad_species = [
        ('missing name', {'water_type': 'sea'}),
        ('blank name', {'name_ko': '   ', 'water_type': 'sea'}),
        ('name too long', {'name_ko': '가' * 41, 'water_type': 'sea'}),
        ('bad water', {'name_ko': '테스트고기', 'water_type': 'lake'}),
        ('missing water', {'name_ko': '테스트고기'}),
        ('bad shape', {'name_ko': '테스트고기', 'water_type': 'sea', 'silhouette_key': 'dragon'}),
        ('category too long', {'name_ko': '테스트고기', 'water_type': 'sea', 'category': '가' * 31}),
        ('name_en too long', {'name_ko': '테스트고기', 'water_type': 'sea', 'name_en': 'x' * 81}),
        ('description too long', {'name_ko': '테스트고기', 'water_type': 'sea', 'description': 'x' * 501}),
        ('name wrong type', {'name_ko': 123, 'water_type': 'sea'}),
    ]
    bad_ok = True
    for label, payload in bad_species:
        rr = s.post(f'{B}/api/species', json=payload)
        if rr.status_code != 400:
            bad_ok = False
            print('    unexpected species reject', label, rr.status_code, rr.text[:120])
    R.check(f'POST species validation rejects {len(bad_species)} bad payloads (400)', bad_ok)

    r = s.post(f'{B}/api/species', json={'name_ko': '광어', 'water_type': 'sea'})
    R.check('duplicate existing name → 409', r.status_code == 409 and '광어' in r.json().get('error', ''), f'{r.status_code} {r.text[:120]}')
    r = s.post(f'{B}/api/species', json={'name_ko': '조피볼락', 'water_type': 'sea'})
    R.check('duplicate existing alias → 409 (우럭)', r.status_code == 409 and '우럭' in r.json().get('error', ''), f'{r.status_code} {r.text[:120]}')
    r = s.post(f'{B}/api/species', json={'name_ko': ' 광 어 ', 'water_type': 'sea'})
    R.check('duplicate with spaces → 409', r.status_code == 409, str(r.status_code))

    r = s.post(f'{B}/api/species', json={
        'name_ko': '보라돌돔', 'water_type': 'sea', 'category': '아열대·손님고기',
        'name_en': 'Violet rockfish', 'description': 'QA에서 등록한 희귀 손님고기', 'silhouette_key': 'rockfish',
    })
    j = r.json() if r.headers.get('content-type', '').startswith('application/json') else {}
    cus = j.get('item') or {}
    R.check('POST species valid → 201', r.status_code == 201 and j.get('ok') is True, r.text[:200])
    R.check(f'custom item fields/sort_order {CUSTOM_SORT_START}/is_custom',
            cus.get('name_ko') == '보라돌돔' and cus.get('is_custom') is True
            and cus.get('sort_order') == CUSTOM_SORT_START and str(cus.get('slug', '')).startswith('custom-')
            and cus.get('catch_count') == 0 and cus.get('caught') is False
            and cus.get('category') == '아열대·손님고기' and cus.get('silhouette_key') == 'rockfish' and cus.get('tier') in (1, 2, 3), str(cus)[:300])
    cus_id, cus_slug = cus.get('id'), cus.get('slug')
    r = s.post(f'{B}/api/species', json={'name_ko': '보라돌돔', 'water_type': 'fresh'})
    R.check('duplicate custom name → 409', r.status_code == 409, str(r.status_code))
    r = s.get(f'{B}/api/species', params={'water': 'sea'})
    d2 = r.json()
    R.check(f'list reflects custom (sea {SEA_TOTAL + 1} / total {SPECIES_TOTAL + 1})', len(d2['items']) == SEA_TOTAL + 1 and d2['summary']['sea']['total'] == SEA_TOTAL + 1 and d2['summary']['total']['total'] == SPECIES_TOTAL + 1, str(d2['summary']))
    r = s.get(f'{B}/api/species/{cus_slug}')
    R.check('custom detail 200 + is_custom', r.status_code == 200 and r.json()['item']['is_custom'] is True and r.json()['item']['name_ko'] == '보라돌돔')

    r = s.post(f'{B}/api/species', json={'name_ko': '괴물오징어', 'water_type': 'sea'})
    j2 = r.json() if r.status_code == 201 else {}
    cus2 = j2.get('item') or {}
    R.check(f'POST species defaults: category 기타·희귀종 + shape auto squid + sort_order {CUSTOM_SORT_START + 1}',
            r.status_code == 201 and cus2.get('category') == '기타·희귀종' and cus2.get('silhouette_key') == 'squid' and cus2.get('sort_order') == CUSTOM_SORT_START + 1, f'{r.status_code} {str(cus2)[:200]}')

    # 삭제 보호: 기본 어종 403 / 조과 있는 커스텀 409 / 빈 커스텀 200
    r = s.delete(f'{B}/api/species/gwang-eo')
    R.check('DELETE built-in species → 403', r.status_code == 403, f'{r.status_code} {r.text[:100]}')
    r = s.delete(f'{B}/api/species/{cus_slug}')
    R.check('DELETE custom with no catches → 200', r.status_code == 200 and r.json().get('deleted') == cus_slug, f'{r.status_code} {r.text[:100]}')
    R.check('deleted custom detail → 404', s.get(f'{B}/api/species/{cus_slug}').status_code == 404)
    r = s.post(f'{B}/api/catches', json={'species_id': cus2['id'], 'caught_at': '2026-12-27', 'length_cm': 30, 'disposition': 'released'})
    R.check('catch on custom species → 201', r.status_code == 201, r.text[:120])
    cus_catch_id = r.json()['item']['id'] if r.status_code == 201 else None
    r = s.delete(f'{B}/api/species/{cus2["slug"]}')
    R.check('DELETE custom with catch → 409', r.status_code == 409, f'{r.status_code} {r.text[:100]}')
    R.check('deleted with catch: custom still exists', s.get(f'{B}/api/species/{cus2["slug"]}').status_code == 200)
    s.delete(f'{B}/api/catches/{cus_catch_id}')
    r = s.delete(f'{B}/api/species/{cus2["slug"]}')
    R.check('DELETE custom after catch removed → 200', r.status_code == 200, f'{r.status_code} {r.text[:100]}')
    R.check('DELETE unknown species → 404', s.delete(f'{B}/api/species/no-such-fish').status_code == 404)
    st2 = s.get(f'{B}/api/species').json()
    R.check(f'after cleanup total back to {SPECIES_TOTAL}', st2['summary']['total']['total'] == SPECIES_TOTAL and st2['summary']['sea']['total'] == SEA_TOTAL and st2['summary']['fresh']['total'] == FRESH_TOTAL, str(st2['summary']))

    # ── 7. 랭킹: 사용자 A 단독 기준 (수집왕·대물왕·조과왕) ─────────
    # 현재 A: 총 7건 (광어 45.5·42, 우럭 18, 참돔 28, 고등어 24, 붕어 null, 잉어 55)
    #         6종(바다 4: 광어·우럭·참돔·고등어 / 민물 2: 붕어·잉어), 최고 55.0cm(잉어), 12월 5마리
    r = s.get(f'{B}/api/rankings')
    rk = r.json()
    R.check('rankings default type=collection 200', r.status_code == 200 and rk.get('ok') is True and rk.get('type') == 'collection' and rk.get('unit') == '종', str(rk)[:160])
    R.check('collection top: A rank1 6종 detail sea4/fresh2', len(rk['top']) == 1 and rk['top'][0]['rank'] == 1 and rk['top'][0]['value'] == 6
            and rk['top'][0]['display_name'] == '강태공' and rk['top'][0]['is_me'] is True
            and rk['top'][0]['detail'] == {'sea': 4, 'fresh': 2}, str(rk['top']))
    R.check('collection me: rank1 value6 in_ranking in_top total1 top_percent100',
            rk['me']['rank'] == 1 and rk['me']['value'] == 6 and rk['me']['in_ranking'] is True and rk['me']['in_top'] is True
            and rk['me']['total_participants'] == 1 and rk['me']['top_percent'] == 100 and rk['me']['show_in_ranking'] is True, str(rk['me']))
    R.check('ranking response has no sensitive fields', all(k not in json.dumps(rk) for k in ['password', 'username', 'spot_name', '시화방조제', 'lat', 'lng']), json.dumps(rk)[:200])

    r = s.get(f'{B}/api/rankings', params={'type': 'collection', 'water': 'sea'})
    R.check('collection water=sea → A 4종', r.json()['top'][0]['value'] == 4 and r.json()['me']['value'] == 4, str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'collection', 'water': 'fresh'})
    R.check('collection water=fresh → A 2종', r.json()['top'][0]['value'] == 2, str(r.json()['top']))

    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish'})
    bf = r.json()
    R.check('bigfish all → A 55.0 잉어', len(bf['top']) == 1 and bf['top'][0]['value'] == 55.0 and bf['top'][0]['unit'] == 'cm'
            and bf['top'][0]['detail']['species_name'] == '잉어' and bf['top'][0]['detail']['caught_at'] == '2026-10-05', str(bf['top']))
    R.check('bigfish all photo_url null (no photo on 잉어)', bf['top'][0]['detail']['photo_url'] is None, str(bf['top'][0]['detail']))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 1})
    bf1 = r.json()
    R.check('bigfish species=gwang-eo → A PB 45.5 + public photo_url + species info',
            bf1['species']['name_ko'] == '광어' and len(bf1['top']) == 1 and bf1['top'][0]['value'] == 45.5
            and bf1['top'][0]['detail']['photo_url'] == f'/api/photos/{pk2}' and bf1['top'][0]['detail']['caught_at'] == '2026-12-21', str(bf1['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 2})
    R.check('bigfish species=우럭 → A 18.0', r.json()['top'][0]['value'] == 18.0, str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 3})
    jb3 = r.json()
    R.check('bigfish species=볼락 (기록 없음) → top [] me.rank null value 0', jb3['top'] == [] and jb3['me']['rank'] is None and jb3['me']['value'] == 0 and jb3['total_participants'] == 0, str(jb3)[:200])
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 99999})
    R.check('bigfish unknown species → 400', r.status_code == 400, f'{r.status_code} {r.text[:100]}')
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'water': 'fresh'})
    R.check('bigfish water=fresh → 55.0 잉어', r.json()['top'][0]['value'] == 55.0 and r.json()['top'][0]['detail']['species_name'] == '잉어')
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'water': 'sea'})
    R.check('bigfish water=sea → 45.5 광어', r.json()['top'][0]['value'] == 45.5 and r.json()['top'][0]['detail']['species_name'] == '광어', str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 1, 'water': 'sea'})
    R.check('bigfish species=광어 + water=sea → AND 일치 45.5 광어', len(r.json()['top']) == 1 and r.json()['top'][0]['value'] == 45.5, str(r.json()['top'])[:160])
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 1, 'water': 'fresh'})
    R.check('bigfish species=광어(바다) + water=fresh → 불일치 0건 (어종 선택 시 수역 필터 무시 금지)', r.json()['top'] == [] and r.json()['me']['rank'] is None, str(r.json())[:160])

    r = s.get(f'{B}/api/rankings', params={'type': 'count'})
    R.check('count all → A 7마리', r.json()['top'][0]['value'] == 7 and r.json()['unit'] == '마리', str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'year'})
    R.check('count year → A 7마리', r.json()['top'][0]['value'] == 7 and r.json()['period'] == 'year', str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'month'})
    R.check('count month (2026-12) → A 5마리', r.json()['top'][0]['value'] == 5 and r.json()['period'] == 'month', str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'month', 'water': 'sea'})
    R.check('count month sea → A 5마리', r.json()['top'][0]['value'] == 5, str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'month', 'water': 'fresh'})
    R.check('count month fresh → no rows (top [] rank null)', r.json()['top'] == [] and r.json()['me']['rank'] is None, str(r.json())[:160])
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'all', 'water': 'fresh'})
    R.check('count all fresh → A 2마리', r.json()['top'][0]['value'] == 2, str(r.json()['top']))

    # 숨기기: show_in_ranking=false → 공개 랭킹에서 제외, me 에는 비공개 상태 표시
    s.patch(f'{B}/api/auth/me', json={'show_in_ranking': False})
    r = s.get(f'{B}/api/rankings')
    rk = r.json()
    R.check('show_in_ranking=0 → collection top [] total 0', rk['top'] == [] and rk['total_participants'] == 0, str(rk)[:200])
    R.check('me while hidden → in_ranking false, show_in_ranking false, rank null, value 6',
            rk['me']['in_ranking'] is False and rk['me']['show_in_ranking'] is False and rk['me']['rank'] is None and rk['me']['value'] == 6 and rk['me']['top_percent'] is None, str(rk['me']))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish'})
    R.check('show_in_ranking=0 → bigfish top []', r.json()['top'] == [] and r.json()['me']['rank'] is None, str(r.json())[:160])
    s.patch(f'{B}/api/auth/me', json={'show_in_ranking': True})
    R.check('restore public ranking → top back', len(s.get(f'{B}/api/rankings').json()['top']) == 1)

    # ── 8. 멀티유저 격리 & 3인 랭킹 ──────────────────────────────
    sb = requests.Session()
    r = register(sb, B, 'rival_b', 'secret123', '바다장인')
    user_b = (r.json().get('user') or {}) if r.status_code == 201 else {}
    R.check('register user B → 201 role user', r.status_code == 201 and user_b.get('role') == 'user' and user_b.get('display_name') == '바다장인', r.text[:200])
    sc_ = requests.Session()
    r = register(sc_, B, 'rival_c', 'secret123', '민물고수')
    user_c = (r.json().get('user') or {}) if r.status_code == 201 else {}
    R.check('register user C → 201', r.status_code == 201 and user_c.get('role') == 'user', r.text[:200])

    # B 는 A 의 데이터를 전혀 보지 못한다
    r = sb.get(f'{B}/api/catches')
    jb = r.json()
    R.check('B catches empty (A 7건 비노출)', r.status_code == 200 and jb['total'] == 0 and jb['items'] == [] and jb['spots'] == [], str(jb)[:160])
    r = sb.get(f'{B}/api/stats')
    stb = r.json()
    R.check('B stats zeros', stb['summary']['total_catches'] == 0 and stb['collection']['overall']['caught'] == 0, str(stb['summary']))
    r = sb.get(f'{B}/api/species/gwang-eo')
    detb = r.json()['item']
    R.check('B species detail gwang-eo: no catch_count/pb/history', detb['catch_count'] == 0 and detb['pb_cm'] is None and detb['history'] == [], str(detb)[:200])
    r = sb.get(f'{B}/api/species')
    R.check(f'B species summary caught=0, total {SPECIES_TOTAL}', r.json()['summary']['total']['total'] == SPECIES_TOTAL and r.json()['summary']['total']['caught'] == 0)

    # A 의 조과 ID 로 접근 차단
    aid = s.get(f'{B}/api/catches').json()['items'][0]['id']  # A 의 광어 45.5 기록
    R.check('B GET A catch → 404', sb.get(f'{B}/api/catches/{aid}').status_code == 404)
    R.check('B PUT A catch → 404', sb.put(f'{B}/api/catches/{aid}', json=base1).status_code == 404)
    R.check('B PATCH A catch → 404', sb.patch(f'{B}/api/catches/{aid}', json=base1).status_code == 404)
    R.check('B DELETE A catch → 404', sb.delete(f'{B}/api/catches/{aid}').status_code == 404)
    R.check('A catch still intact after B attempts', s.get(f'{B}/api/catches/{aid}').status_code == 200)

    # A 의 커스텀 어종 격리
    r = s.post(f'{B}/api/species', json={'name_ko': '비밀커스텀어', 'water_type': 'sea'})
    cus_a = r.json().get('item') or {}
    R.check('A custom species create → 201', r.status_code == 201 and cus_a.get('name_ko') == '비밀커스텀어', r.text[:160])
    r = s.get(f'{B}/api/species', params={'q': '비밀커스텀어'})
    R.check('A sees own custom species', len(r.json()['items']) == 1)
    r = sb.get(f'{B}/api/species')
    R.check(f'B species list {SPECIES_TOTAL} (A custom hidden)', len(r.json()['items']) == SPECIES_TOTAL and all(x['name_ko'] != '비밀커스텀어' for x in r.json()['items']))
    r = sb.get(f'{B}/api/species', params={'q': '비밀커스텀어'})
    R.check('B search A custom species → 0', r.json()['items'] == [])
    R.check('B GET A custom species detail → 404', sb.get(f'{B}/api/species/{cus_a["slug"]}').status_code == 404)
    R.check('B DELETE A custom species → 404', sb.delete(f'{B}/api/species/{cus_a["slug"]}').status_code == 404)
    r = sb.post(f'{B}/api/catches', json={'species_id': cus_a['id'], 'caught_at': '2026-12-27', 'length_cm': 30})
    R.check('B cannot register catch on A custom species → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')
    r = sb.post(f'{B}/api/species', json={'name_ko': '비밀커스텀어', 'water_type': 'sea'})
    cus_b = r.json().get('item') or {}
    R.check('B can use same custom name independently → 201 (own id)', r.status_code == 201 and cus_b.get('id') != cus_a.get('id'), f'{r.status_code} {r.text[:160]}')
    R.check(f'A list still {SPECIES_TOTAL + 1} (only own custom)', len(s.get(f'{B}/api/species').json()['items']) == SPECIES_TOTAL + 1)
    R.check('B DELETE own custom → 200', sb.delete(f'{B}/api/species/{cus_b["slug"]}').status_code == 200)
    R.check('A DELETE own custom → 200', s.delete(f'{B}/api/species/{cus_a["slug"]}').status_code == 200)

    # 사진 격리: A 비공개 사진 403 / A 공개 대표(PB) 사진 200 / 숨기면 403 / 타인 사진 연결 400
    png = (FIXTURES / 'sample.png').read_bytes()
    pkA_priv = s.post(f'{B}/api/photos', data=png, headers={'content-type': 'image/png'}).json()['key']
    pkA_pb = s.post(f'{B}/api/photos', data=png, headers={'content-type': 'image/png'}).json()['key']
    r = s.post(f'{B}/api/catches', json={'species_id': 1, 'caught_at': '2026-12-27T07:00', 'length_cm': 30, 'photo_key': pkA_priv, 'spot_name': '시화방조제', 'disposition': 'released'})
    R.check('A add 30cm 광어 (non-PB, private photo) → 201', r.status_code == 201 and r.json()['result']['new_pb'] is False, r.text[:160])
    r = s.post(f'{B}/api/catches', json={'species_id': 1, 'caught_at': '2026-12-27T08:00', 'length_cm': 60, 'photo_key': pkA_pb, 'spot_name': '시화방조제', 'disposition': 'released'})
    R.check('A add 60cm 광어 (new PB, public rep photo) → 201', r.status_code == 201 and r.json()['result']['new_pb'] is True and r.json()['result']['pb_delta'] == 14.5, r.text[:160])
    R.check('B GET A private (non-PB) photo → 403', sb.get(f'{B}/api/photos/{pkA_priv}').status_code == 403)
    R.check('B GET A public PB photo → 200', sb.get(f'{B}/api/photos/{pkA_pb}').status_code == 200)
    R.check('B DELETE A photo → 403', sb.delete(f'{B}/api/photos/{pkA_pb}').status_code == 403)
    r = sb.post(f'{B}/api/catches', json={'species_id': 1, 'caught_at': '2026-12-15', 'length_cm': 52, 'photo_key': pkA_priv})
    R.check('B cannot attach A photo to own catch → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')
    s.patch(f'{B}/api/auth/me', json={'show_in_ranking': False})
    R.check('A hidden → B GET A PB photo → 403', sb.get(f'{B}/api/photos/{pkA_pb}').status_code == 403)
    s.patch(f'{B}/api/auth/me', json={'show_in_ranking': True})
    R.check('A public again → B GET A PB photo → 200', sb.get(f'{B}/api/photos/{pkA_pb}').status_code == 200)

    pkB = sb.post(f'{B}/api/photos', data=png, headers={'content-type': 'image/png'}).json()['key']
    R.check('A GET B unattached photo → 403', s.get(f'{B}/api/photos/{pkB}').status_code == 403)

    # B · C 조과 구성 (랭킹 검증용)
    b_catches = [
        {'species_id': 1, 'caught_at': '2026-12-15T07:00', 'length_cm': 52, 'spot_name': 'B포인트', 'disposition': 'kept'},    # 광어
        {'species_id': 2, 'caught_at': '2026-12-16T07:00', 'length_cm': 31, 'spot_name': 'B포인트', 'disposition': 'kept'},    # 우럭
        {'species_id': 9, 'caught_at': '2026-12-17T07:00', 'length_cm': 40, 'spot_name': 'B포인트', 'disposition': 'kept'},    # 참돔
        {'species_id': 41, 'caught_at': '2026-11-20T09:00', 'length_cm': 20, 'spot_name': 'B저수지', 'disposition': 'released'},  # 붕어
    ]
    ok_b = all(sb.post(f'{B}/api/catches', json=x).status_code == 201 for x in b_catches)
    R.check('B creates 4 catches', ok_b)
    c_catches = [
        {'species_id': 1, 'caught_at': '2026-12-18T07:00', 'length_cm': 65, 'spot_name': 'C포인트', 'disposition': 'kept'},    # 광어
        {'species_id': 2, 'caught_at': '2026-12-19T07:00', 'length_cm': 25, 'spot_name': 'C포인트', 'disposition': 'kept'},    # 우럭
        {'species_id': 14, 'caught_at': '2026-12-20T07:00', 'length_cm': 30, 'spot_name': 'C포인트', 'disposition': 'kept'},   # 고등어
        {'species_id': 41, 'caught_at': '2026-11-21T09:00', 'length_cm': 35, 'spot_name': 'C저수지', 'disposition': 'released'},  # 붕어
        {'species_id': 42, 'caught_at': '2026-10-10T09:00', 'length_cm': 45, 'spot_name': 'C저수지', 'disposition': 'released'},  # 잉어
    ]
    ok_c = all(sc_.post(f'{B}/api/catches', json=x).status_code == 201 for x in c_catches)
    R.check('C creates 5 catches', ok_c)

    # 최종 데이터
    # A: 9건 (7 + 광어30 + 광어60), 6종(바다4·민물2), 최고 60.0(광어 광어), 12월 7건, 올해 9건
    # B: 4건, 4종(바다3·민물1), 최고 52.0(광어), 12월 3건, 올해 4건
    # C: 5건, 5종(바다3·민물2), 최고 65.0(광어), 12월 3건, 올해 5건
    r = s.get(f'{B}/api/rankings')
    rk = r.json()
    R.check('collection 3인: A1(6) C2(5) B3(4), total 3',
            [(e['rank'], e['display_name'], e['value']) for e in rk['top']] == [(1, '강태공', 6), (2, '민물고수', 5), (3, '바다장인', 4)]
            and rk['total_participants'] == 3 and rk['top'][0]['is_me'] is True and rk['top'][1]['is_me'] is False, str(rk['top']))
    R.check('collection detail per entry (C 바다3·민물2)', rk['top'][1]['detail'] == {'sea': 3, 'fresh': 2}, str(rk['top'][1]))
    R.check('me as A: rank1 value6 top_percent 34 (ceil 1/3) in_top', rk['me']['rank'] == 1 and rk['me']['value'] == 6 and rk['me']['top_percent'] == 34 and rk['me']['in_top'] is True, str(rk['me']))
    R.check('ranking JSON has no usernames/spots', 'rival_' not in json.dumps(rk) and 'B포인트' not in json.dumps(rk) and 'C포인트' not in json.dumps(rk) and 'password' not in json.dumps(rk))

    r = sb.get(f'{B}/api/rankings')
    rkb = r.json()
    R.check('B me: collection rank3 value4 top_percent 100 display_name 바다장인',
            rkb['me']['rank'] == 3 and rkb['me']['value'] == 4 and rkb['me']['top_percent'] == 100 and rkb['me']['display_name'] == '바다장인' and rkb['me']['in_top'] is True, str(rkb['me']))
    r = sc_.get(f'{B}/api/rankings')
    rkc = r.json()
    R.check('C me: collection rank2 value5 top_percent 67', rkc['me']['rank'] == 2 and rkc['me']['value'] == 5 and rkc['me']['top_percent'] == 67, str(rkc['me']))

    # 수역 필터 (동점 공동 순위 확인)
    r = s.get(f'{B}/api/rankings', params={'type': 'collection', 'water': 'sea'})
    top = r.json()['top']
    R.check('collection sea: A 4 rank1 / B·C 3 공동 2위',
            [(e['rank'], e['display_name'], e['value']) for e in top] == [(1, '강태공', 4), (2, '바다장인', 3), (2, '민물고수', 3)], str(top))
    r = s.get(f'{B}/api/rankings', params={'type': 'collection', 'water': 'fresh'})
    top = r.json()['top']
    R.check('collection fresh: A·C 2 공동 1위 / B 1 rank3',
            [(e['rank'], e['display_name'], e['value']) for e in top] == [(1, '강태공', 2), (1, '민물고수', 2), (3, '바다장인', 1)], str(top))

    # 대물왕
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish'})
    top = r.json()['top']
    R.check('bigfish all: C 65.0(광어) 1위 / A 60.0(광어) 2위 / B 52.0(광어) 3위',
            [(e['rank'], e['display_name'], e['value'], e['detail']['species_name']) for e in top]
            == [(1, '민물고수', 65.0, '광어'), (2, '강태공', 60.0, '광어'), (3, '바다장인', 52.0, '광어')], str(top))
    R.check('bigfish all A entry photo_url = public PB photo', top[1]['detail']['photo_url'] == f'/api/photos/{pkA_pb}', str(top[1]['detail']))
    R.check('bigfish detail has caught_at date only', all(len(e['detail']['caught_at']) == 10 for e in top), str([e['detail']['caught_at'] for e in top]))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 1})
    top = r.json()['top']
    R.check('bigfish 광어: C 65 / A 60 / B 52', [(e['rank'], e['value']) for e in top] == [(1, 65.0), (2, 60.0), (3, 52.0)], str(top))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'species_id': 2})
    top = r.json()['top']
    R.check('bigfish 우럭: B 31 1위 / C 25 2위 / A 18 3위',
            [(e['rank'], e['display_name'], e['value']) for e in top] == [(1, '바다장인', 31.0), (2, '민물고수', 25.0), (3, '강태공', 18.0)], str(top))
    R.check('bigfish 우럭 me as A → rank3 value18', r.json()['me']['rank'] == 3 and r.json()['me']['value'] == 18, str(r.json()['me']))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish', 'water': 'fresh'})
    top = r.json()['top']
    R.check('bigfish water=fresh: C 45(잉어) / A 55? → A 55(잉어) 1위, C 45 2위, B 20 3위',
            [(e['rank'], e['display_name'], e['value'], e['detail']['species_name']) for e in top]
            == [(1, '강태공', 55.0, '잉어'), (2, '민물고수', 45.0, '잉어'), (3, '바다장인', 20.0, '붕어')], str(top))

    # 조과왕
    r = s.get(f'{B}/api/rankings', params={'type': 'count'})
    top = r.json()['top']
    R.check('count all: A 9 / C 5 / B 4', [(e['rank'], e['display_name'], e['value']) for e in top] == [(1, '강태공', 9), (2, '민물고수', 5), (3, '바다장인', 4)], str(top))
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'year'})
    R.check('count year: A 9 / C 5 / B 4', [e['value'] for e in r.json()['top']] == [9, 5, 4], str(r.json()['top']))
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'month'})
    top = r.json()['top']
    R.check('count month (2026-12): A 7 1위 / B·C 3 공동 2위',
            [(e['rank'], e['display_name'], e['value']) for e in top] == [(1, '강태공', 7), (2, '바다장인', 3), (2, '민물고수', 3)], str(top))
    r = s.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'month', 'water': 'fresh'})
    R.check('count month fresh: no rows', r.json()['top'] == [] and r.json()['me']['value'] == 0 and r.json()['me']['rank'] is None, str(r.json())[:160])
    r = sb.get(f'{B}/api/rankings', params={'type': 'count', 'period': 'month'})
    R.check('B me count month → rank2 value3 top_percent 67', r.json()['me']['rank'] == 2 and r.json()['me']['value'] == 3 and r.json()['me']['top_percent'] == 67, str(r.json()['me']))

    # B 비공개 → 랭킹에서 제외, me 는 비공개 상태
    sb.patch(f'{B}/api/auth/me', json={'show_in_ranking': False})
    r = s.get(f'{B}/api/rankings')
    rk = r.json()
    R.check('B hidden → collection top 2명 (A1 C2) total 2', [(e['rank'], e['display_name']) for e in rk['top']] == [(1, '강태공'), (2, '민물고수')] and rk['total_participants'] == 2, str(rk['top']))
    R.check('B hidden → top JSON 에 바다장인 없음', '바다장인' not in json.dumps(rk))
    r = s.get(f'{B}/api/rankings', params={'type': 'bigfish'})
    R.check('B hidden → bigfish top 2명 (C 65, A 60)', [(e['display_name'], e['value']) for e in r.json()['top']] == [('민물고수', 65.0), ('강태공', 60.0)], str(r.json()['top']))
    r = sb.get(f'{B}/api/rankings')
    rkb = r.json()
    R.check('B hidden me: in_ranking false show_in_ranking false rank null value 4 total 2',
            rkb['me']['in_ranking'] is False and rkb['me']['show_in_ranking'] is False and rkb['me']['rank'] is None and rkb['me']['value'] == 4 and rkb['me']['total_participants'] == 2 and rkb['me']['top_percent'] is None, str(rkb['me']))
    sb.patch(f'{B}/api/auth/me', json={'show_in_ranking': True})
    R.check('B public again → collection top 3', len(s.get(f'{B}/api/rankings').json()['top']) == 3)

    # 랭킹 top 상한 30 / 알 수 없는 type 은 collection 폴백
    r = s.get(f'{B}/api/rankings', params={'type': 'nonsense'})
    R.check('unknown ranking type → collection fallback 200', r.status_code == 200 and r.json()['type'] == 'collection', str(r.status_code))
    R.check('ranking top_limit 30 metadata', r.json().get('top_limit') == 30 and len(r.json()['top']) <= 30)

    # ── 8.5 업적 뱃지 18종 — 자동 계산 · 소급 · 최초 획득 시각 보존 · newly_earned_badges · 격리 · 랭킹 badge_count ──
    R.check('badges: 미인증 GET /api/badges → 401', requests.get(f'{B}/api/badges').status_code == 401)
    EXPECTED_KEYS = ['first_catch', 'dex_5', 'dex_10', 'dex_25', 'dex_50', 'dex_75', 'dex_100', 'dex_135',
                     'sea_10', 'sea_30', 'sea_50', 'fresh_5', 'fresh_15', 'fresh_30', 'big_50', 'big_100', 'catch_20', 'photo_5']

    # (1) 신규 가입 직후 — 18종 전부 미획득
    sd = requests.Session()
    R.check('badges: 신규 사용자 가입 201', register(sd, B, 'badge_zero', 'badgepass1', '뱃지제로').status_code == 201)
    rb = sd.get(f'{B}/api/badges')
    bz = rb.json()
    R.check('badges: 200 · total_count 18 · earned_count 0 · badges 18개',
            rb.status_code == 200 and bz.get('ok') is True and bz['total_count'] == 18 and bz['earned_count'] == 0 and len(bz['badges']) == 18, str(bz)[:160])
    keys = [b['key'] for b in bz['badges']]
    R.check('badges: 18종 키 순서 (release_5 없음 · photo_5 포함)', keys == EXPECTED_KEYS and 'release_5' not in keys, str(keys))
    need_fields = {'key', 'title', 'description', 'group', 'tier', 'target', 'progress', 'earned', 'earned_at'}
    R.check('badges: 각 항목 필드 완비 · 티어 bronze/silver/gold/legend',
            all(need_fields <= set(b.keys()) for b in bz['badges']) and {b['tier'] for b in bz['badges']} == {'bronze', 'silver', 'gold', 'legend'})
    R.check('badges: 신규 사용자 전부 미획득 (progress 0 · earned_at null)',
            all(b['earned'] is False and b['progress'] == 0 and b['earned_at'] is None and b['reached'] is False for b in bz['badges']))
    R.check('badges: 목표 수치 (dex_135=135 · sea_50=50 · fresh_30=30 · big_100=100 · catch_20=20 · photo_5=5)',
            {b['key']: b['target'] for b in bz['badges']} == {
                'first_catch': 1, 'dex_5': 5, 'dex_10': 10, 'dex_25': 25, 'dex_50': 50, 'dex_75': 75, 'dex_100': 100, 'dex_135': 135,
                'sea_10': 10, 'sea_30': 30, 'sea_50': 50, 'fresh_5': 5, 'fresh_15': 15, 'fresh_30': 30,
                'big_50': 50, 'big_100': 100, 'catch_20': 20, 'photo_5': 5})

    # (2) 신규 조과 응답의 newly_earned_badges — 첫 조과(60cm + 사진) 한 번에 2종
    png_b64 = base64.b64encode((FIXTURES / 'sample.png').read_bytes()).decode()
    se = requests.Session()
    register(se, B, 'badge_new', 'badgepass1', '뱃지신규')
    ph = se.post(f'{B}/api/photos', json={'dataUrl': f'data:image/png;base64,{png_b64}'})
    assert ph.status_code == 201, ph.text[:200]
    ph_key = ph.json()['key']
    # disposition 미전송 → 기본 kept 로 저장(하위호환)
    r = se.post(f'{B}/api/catches', json={'species_id': 1, 'caught_at': '2026-12-01T08:00', 'length_cm': 60.0, 'photo_key': ph_key, 'spot_name': '뱃지 포인트'})
    rn = r.json()
    R.check('badges: disposition 없이 POST /api/catches → 201 · newly_earned_badges 배열',
            r.status_code == 201 and isinstance(rn.get('newly_earned_badges'), list), str(rn)[:140])
    R.check('badges: 첫 조과(60cm+사진) → newly_earned_badges = first_catch + big_50',
            sorted(b['key'] for b in rn.get('newly_earned_badges', [])) == ['big_50', 'first_catch']
            and all(b['earned'] is True and b['earned_at'] for b in rn['newly_earned_badges']), str(rn.get('newly_earned_badges')))
    r2 = se.post(f'{B}/api/catches', json={'species_id': 1, 'caught_at': '2026-12-02T08:00', 'length_cm': 25.0})
    R.check('badges: 두 번째 조과 → newly_earned_badges 빈 배열', r2.status_code == 201 and r2.json().get('newly_earned_badges') == [], str(r2.json().get('newly_earned_badges')))
    ba = se.get(f'{B}/api/badges').json()
    bmap = {b['key']: b for b in ba['badges']}
    R.check('badges: GET 반영 earned_count 2 · first_catch/big_50 earned_at 존재',
            ba['earned_count'] == 2 and bmap['first_catch']['earned'] is True and bmap['big_50']['earned'] is True
            and bmap['first_catch']['earned_at'] and bmap['big_50']['earned_at'] and bmap['dex_5']['progress'] == 1)
    ea1 = bmap['first_catch']['earned_at']
    time.sleep(0.05)
    ba2 = se.get(f'{B}/api/badges').json()
    R.check('badges: 반복 조회 — 중복 기록 없음 · earned_at 불변',
            ba2['earned_count'] == 2 and ba2['badges'][0]['earned_at'] == ea1 and [b['key'] for b in ba2['badges'] if b['earned']] == ['first_catch', 'big_50'])
    R.check('badges: photo_5 진행률 1 / 5 (사진 1건)', {b['key']: b for b in ba2['badges']}['photo_5']['progress'] == 1)

    # (3) 다른 사용자 격리 — badge_zero 는 여전히 0, badge_new 기록이 보이지 않음
    bz_again = sd.get(f'{B}/api/badges').json()
    R.check('badges: 타인 격리 — badge_zero 는 계속 0 / 18', bz_again['earned_count'] == 0 and all(b['progress'] == 0 for b in bz_again['badges']))

    # (4) 만능 사용자 — 기본 233종 전부 등록(100cm + 사진 5건) → 18종 전부 획득
    sh = requests.Session()
    register(sh, B, 'badge_all', 'badgepass1', '올컬렉터')
    ph_h = sh.post(f'{B}/api/photos', json={'dataUrl': f'data:image/png;base64,{png_b64}'})
    assert ph_h.status_code == 201, ph_h.text[:200]
    ph_h_key = ph_h.json()['key']
    sp_list = sh.get(f'{B}/api/species').json()['items']
    ids135 = sorted(x['id'] for x in sp_list if not x.get('is_custom'))
    R.check('badges: 기본 233종 시드 확인 (기존 id 1~135 + 0007 추가 id 1001~1075 + 0008 id 1076~1077 + 0009 id 1078~1098)', len(ids135) == SPECIES_TOTAL and ids135[0] == 1 and 135 in ids135 and 1001 in ids135 and 1076 in ids135 and 1078 in ids135 and ids135[-1] == 1098, str(len(ids135)))
    newly_all = []
    for idx, sp_id in enumerate(ids135):
        payload = {'species_id': sp_id, 'caught_at': '2026-11-01T09:00', 'length_cm': (100.0 if idx == 0 else 20.0)}
        if idx < 5:
            payload['photo_key'] = ph_h_key
        rr = sh.post(f'{B}/api/catches', json=payload)
        assert rr.status_code == 201, (sp_id, rr.status_code, rr.text[:200])
        newly_all += [b['key'] for b in rr.json().get('newly_earned_badges', [])]
    bh = sh.get(f'{B}/api/badges').json()
    earned_h = [b['key'] for b in bh['badges'] if b['earned']]
    R.check('badges: 233종 완주 → 18종 전부 획득 (earned_count 18)', bh['earned_count'] == 18 and earned_h == EXPECTED_KEYS, str(earned_h))
    R.check('badges: newly_earned_badges 누적도 정확히 18종 (중복 없음)', sorted(newly_all) == sorted(EXPECTED_KEYS) and len(newly_all) == 18, str(newly_all))
    R.check('badges: 획득 뱃지 progress == target · reached true · earned_at 존재', all(b['progress'] == b['target'] and b['earned_at'] and b['reached'] for b in bh['badges']))
    R.check('badges: big_100 진행률 100 / 100 · dex_135 135 / 135 · sea_50 50 / 50 · fresh_30 30 / 30',
            {b['key']: b for b in bh['badges']}['big_100']['progress'] == 100 and {b['key']: b for b in bh['badges']}['sea_50']['progress'] == 50)

    # (5) 랭킹 응답 각 row · me 에 badge_count
    r = requests.Session()
    login(r, B, 'badge_new', 'badgepass1')
    rk = r.get(f'{B}/api/rankings', params={'type': 'collection'}).json()
    by_name = {e['display_name']: e for e in rk['top']}
    R.check('rankings: 각 row 에 badge_count 정수 포함', all(isinstance(e.get('badge_count'), int) for e in rk['top']), str([(e['display_name'], e.get('badge_count')) for e in rk['top']]))
    R.check('rankings: badge_all 18 · badge_new 2 · badge_zero 0 (기록 없어 미포함)',
            by_name.get('올컬렉터', {}).get('badge_count') == 18 and by_name.get('뱃지신규', {}).get('badge_count') == 2 and '뱃지제로' not in by_name,
            str([(e['display_name'], e['badge_count']) for e in rk['top']]))
    R.check('rankings: me.badge_count == 2', rk['me'].get('badge_count') == 2, str(rk['me']))
    rkb = r.get(f'{B}/api/rankings', params={'type': 'bigfish'}).json()
    R.check('rankings: bigfish 보드도 badge_count 포함 (올컬렉터 18)',
            all(isinstance(e.get('badge_count'), int) for e in rkb['top']) and next(e for e in rkb['top'] if e['display_name'] == '올컬렉터')['badge_count'] == 18)

    # (6) 기록 삭제 후 — 뱃지 획득 이력은 영구 보존, 진행률만 현재 DB 기준으로 내려감
    items_new = r.get(f'{B}/api/catches').json()['items']
    big_one = next(c for c in items_new if c['length_cm'] == 60.0)
    del_r = r.delete(f'{B}/api/catches/{big_one["id"]}')
    bd = r.get(f'{B}/api/badges').json()
    bdmap = {b['key']: b for b in bd['badges']}
    R.check('badges: 60cm 기록 삭제 → 획득 이력은 2종 유지 (big_50 earned true)',
            del_r.status_code == 200 and bd['earned_count'] == 2 and bdmap['big_50']['earned'] is True and bdmap['big_50']['earned_at'], str(bdmap['big_50']))
    R.check('badges: 삭제 후 진행률은 현재 DB 기준 — big_50 25 / 50 · reached false · photo_5 0 / 5',
            bdmap['big_50']['progress'] == 25 and bdmap['big_50']['reached'] is False
            and bdmap['photo_5']['progress'] == 0 and bdmap['photo_5']['earned'] is False, str((bdmap['big_50'], bdmap['photo_5'])))
    R.check('badges: first_catch 획득·진행률 1 / 1 유지', bdmap['first_catch']['earned'] is True and bdmap['first_catch']['progress'] == 1)
    sh_del = sh.get(f'{B}/api/catches', params={'limit': 500}).json()
    R.check('badges: 올컬렉터 233건 유지 · 18종 유지', sh_del['total'] == SPECIES_TOTAL and sh.get(f'{B}/api/badges').json()['earned_count'] == 18)

    # ── 9. 로그아웃 & 브루트포스 잠금 ──────────────────────────────
    r = s.post(f'{B}/api/auth/logout')
    sc = r.headers.get('set-cookie', '')
    R.check('logout clears cookie', r.status_code == 200 and 'Max-Age=0' in sc, sc[:160])
    s.cookies.clear()
    R.check('after logout species → 401', s.get(f'{B}/api/species').status_code == 401)
    R.check('after logout me → authenticated=false', s.get(f'{B}/api/auth/me').json().get('authenticated') is False)
    R.check('after logout rankings → 401', s.get(f'{B}/api/rankings').status_code == 401)

    # rate limit (마지막): 성공 1회로 실패 카운터 초기화 후 8회 실패 → 9회째 429
    rl = requests.Session()
    R.check('reset failure counter via valid login', login(rl, B, 'angler_one', PW_A2).status_code == 200)
    codes = [login(rl, B, 'angler_one', 'wrongpassword').status_code for _ in range(8)]
    R.check('8 wrong logins → 401', codes == [401] * 8, str(codes))
    r = login(rl, B, 'angler_one', 'wrongpassword')
    R.check('9th attempt → 429 locked', r.status_code == 429 and '너무 많' in r.json().get('error', ''), f'{r.status_code} {r.text[:100]}')
    r = login(rl, B, 'angler_one', PW_A2)
    R.check('valid password during lock → 429', r.status_code == 429, str(r.status_code))
    r = login(rl, B, 'rival_b', 'secret123')
    R.check('lock is per-IP: other account also 429 during lock', r.status_code == 429, str(r.status_code))
    R.check('successful login before lock is unaffected (fresh session works)', sb.get(f'{B}/api/auth/me').json().get('authenticated') is True)

    # ── 10. 레이드(프라이빗 낚시 내기방) v1 ────────────────────────
    run_raid_checks(R, B)




def run_raid_checks(R, B):
    """레이드 생성·코드·참가·권한/격리·조과 자동 연계·3기준 리더보드·삭제 재계산·종료·강퇴/나가기."""
    import re as _re
    anon = requests.Session()

    # (0) 미인증 401
    R.check('raid: 미인증 GET /api/raids → 401', anon.get(f'{B}/api/raids').status_code == 401)
    R.check('raid: 미인증 POST /api/raids → 401', anon.post(f'{B}/api/raids', json={'title': 'x'}).status_code == 401)
    R.check('raid: 미인증 POST /api/raids/join → 401', anon.post(f'{B}/api/raids/join', json={'code': 'A1B2C3'}).status_code == 401)
    R.check('raid: 미인증 GET /api/raids/join?code= → 401', anon.get(f'{B}/api/raids/join', params={'code': 'A1B2C3'}).status_code == 401)
    R.check('raid: 미인증 GET /api/raids/999 → 401', anon.get(f'{B}/api/raids/999').status_code == 401)
    R.check('raid: 미인증 PATCH /api/raids/999 → 401', anon.patch(f'{B}/api/raids/999', json={'action': 'end'}).status_code == 401)
    R.check('raid: 미인증 POST /api/raids/999/catches → 401', anon.post(f'{B}/api/raids/999/catches', json={'catch_id': 1}).status_code == 401)
    R.check('raid: 미인증 DELETE 멤버 → 401', anon.delete(f'{B}/api/raids/999/members/1').status_code == 401)

    # 사용자: 방장 H · 멤버 M · 외부 O · 멤버2 N
    H = requests.Session(); M = requests.Session(); O = requests.Session(); N = requests.Session()
    ids = {}
    for sess, uname, disp in [(H, 'raid_host', '대장낚시'), (M, 'raid_mate', '메이트'), (O, 'raid_out', '외부인'), (N, 'raid_mate2', '세컨드')]:
        rr = register(sess, B, uname, 'raidpass1', disp)
        assert rr.status_code == 201, (uname, rr.status_code, rr.text[:160])
        ids[uname] = rr.json()['user']['id']
    HID, MID, NID = ids['raid_host'], ids['raid_mate'], ids['raid_mate2']
    sp_items = H.get(f'{B}/api/species').json()['items']
    base135 = [x for x in sp_items if not x.get('is_custom')]
    sea_sp = [x for x in base135 if x['water_type'] == 'sea']
    fresh_sp = [x for x in base135 if x['water_type'] == 'fresh']
    S1, S2, S3 = sea_sp[0], sea_sp[1], sea_sp[2]
    F1 = fresh_sp[0]

    # (1) 생성 검증
    r = H.post(f'{B}/api/raids', data='not-json', headers={'content-type': 'application/json'})
    R.check('raid: 생성 잘못된 JSON → 400', r.status_code == 400, str(r.status_code))
    base_payload = {'title': '주말 우럭 대전', 'spot_name': '시화방조제', 'water_type': 'all', 'metric': 'species',
                    'starts_at': '2026-12-01T00:00', 'ends_at': '2027-01-31T23:59'}
    bad_cases = [
        ('제목 누락', {**base_payload, 'title': ''}, 'title'),
        ('제목 41자', {**base_payload, 'title': '가' * 41}, 'title'),
        ('포인트명 41자', {**base_payload, 'spot_name': '나' * 41}, 'spot_name'),
        ('수역 잘못', {**base_payload, 'water_type': 'lake'}, 'water_type'),
        ('기준 잘못', {**base_payload, 'metric': 'weight'}, 'metric'),
        ('시작 누락', {**base_payload, 'starts_at': ''}, 'starts_at'),
        ('시작 형식', {**base_payload, 'starts_at': '2026/12/01'}, 'starts_at'),
        ('존재하지 않는 날짜', {**base_payload, 'starts_at': '2026-02-31T00:00'}, 'starts_at'),
        ('시간 범위', {**base_payload, 'starts_at': '2026-12-01T25:00'}, 'starts_at'),
        ('종료 누락', {**base_payload, 'ends_at': ''}, 'ends_at'),
        ('종료 <= 시작', {**base_payload, 'ends_at': '2026-12-01T00:00'}, 'ends_at'),
        ('종료 < 시작', {**base_payload, 'ends_at': '2026-11-30T23:59'}, 'ends_at'),
    ]
    for label, payload, field in bad_cases:
        r = H.post(f'{B}/api/raids', json=payload)
        j = r.json() if r.headers.get('content-type', '').startswith('application/json') else {}
        R.check(f'raid: 생성 검증 — {label} → 400 field={field}', r.status_code == 400 and j.get('ok') is False and j.get('field') == field, f'{r.status_code} {str(j)[:160]}')

    # (2) 생성 성공 + 6자리 코드 형식 + 날짜 전용 정규화
    r = H.post(f'{B}/api/raids', json={**base_payload, 'title': '  주말   우럭 대전  ', 'starts_at': '2026-12-01', 'ends_at': '2027-01-31'})
    j = r.json()
    raid = j.get('raid') or {}
    code = raid.get('code', '')
    RID = raid.get('id')
    R.check('raid: 생성 201 · 제목 공백 정리 · 날짜 전용 → 시작 00:00 / 종료 23:59',
            r.status_code == 201 and j.get('ok') is True and raid.get('title') == '주말 우럭 대전'
            and raid.get('starts_at') == '2026-12-01T00:00' and raid.get('ends_at') == '2027-01-31T23:59', str(j)[:240])
    R.check('raid: 6자리 초대 코드(영대문자+숫자, 최소 1글자·1숫자) UNIQUE 형식',
            bool(_re.fullmatch(r'[A-Z0-9]{6}', code)) and bool(_re.search('[A-Z]', code)) and bool(_re.search('[0-9]', code)), code)
    R.check('raid: 생성자 자동 host 참가 (is_host · member_count 1 · status active · accepting)',
            raid.get('is_host') is True and raid.get('member_count') == 1 and raid.get('status') == 'active'
            and raid.get('ended') is False and raid.get('accepting') is True and raid.get('my_role') == 'host', str(raid)[:240])

    # 코드 중복 방지 — 여러 방을 연달아 만들어도 모두 다른 유효 코드
    codes = [code]
    for i in range(10):
        rr = H.post(f'{B}/api/raids', json={**base_payload, 'title': f'중복검사 {i}'})
        assert rr.status_code == 201, rr.text[:160]
        codes.append(rr.json()['raid']['code'])
    R.check('raid: 레이드 11개 연속 생성 — 모든 코드 6자리 유효 + 중복 0건',
            len(set(codes)) == 11 and all(_re.fullmatch(r'[A-Z0-9]{6}', c) for c in codes), str(codes))

    # (3) 목록
    lst = H.get(f'{B}/api/raids').json()
    R.check('raid: 내 목록 — 방장 11개 · 진행 중 active_count 11 · 각 항목에 내 순위/마릿수/종수/멤버 수',
            lst.get('ok') is True and len(lst.get('items', [])) == 11 and lst.get('active_count') == 11
            and all(all(k in it for k in ['my_rank', 'my_value', 'my_unit', 'my_catches', 'my_species', 'my_biggest_cm', 'member_count', 'is_host']) for it in lst['items']),
            str(lst)[:240])
    R.check('raid: 다른 사용자 목록은 빈 배열', O.get(f'{B}/api/raids').json().get('items') == [])

    # (4) 초대 코드 미리보기 & 참가
    r = O.get(f'{B}/api/raids/join', params={'code': code.lower()})
    pj = r.json().get('raid') or {}
    R.check('raid: 미리보기 200 — 방 제목·방장 이름·멤버 수·already_member false (멤버 명단/피드 없음)',
            r.status_code == 200 and pj.get('title') == '주말 우럭 대전' and pj.get('host_name') == '대장낚시'
            and pj.get('member_count') == 1 and pj.get('already_member') is False and 'members' not in r.json() and 'feed' not in r.json(),
            str(r.json())[:240])
    R.check('raid: 미리보기 없는 코드 → 404', O.get(f'{B}/api/raids/join', params={'code': 'Z9Z9Z9'}).status_code == 404)
    R.check('raid: 미리보기 코드 누락 → 400', O.get(f'{B}/api/raids/join').status_code == 400)
    R.check('raid: 미리보기 잘못된 형식 → 400', O.get(f'{B}/api/raids/join', params={'code': 'ABC'}).status_code == 400)

    R.check('raid: 참가 잘못된 코드 형식 → 400', O.post(f'{B}/api/raids/join', json={'code': 'ABC'}).status_code == 400)
    r = O.post(f'{B}/api/raids/join', json={'code': 'Z9Z9Z9'})
    R.check('raid: 없는 코드(형식은 유효) 참가 → 404', r.status_code == 404 and r.json().get('ok') is False, f'{r.status_code} {r.text[:120]}')
    r = M.post(f'{B}/api/raids/join', json={'code': code.lower()})
    R.check('raid: 소문자 코드 참가 → 201 신규 멤버', r.status_code == 201 and r.json().get('already_member') is False and r.json().get('raid_id') == RID, f'{r.status_code} {r.text[:160]}')
    r = M.post(f'{B}/api/raids/join', json={'code': code})
    R.check('raid: 이미 멤버 재참가 → 200 idempotent (already_member true)', r.status_code == 200 and r.json().get('already_member') is True, f'{r.status_code} {r.text[:160]}')
    pj2 = M.get(f'{B}/api/raids/join', params={'code': code}).json().get('raid') or {}
    R.check('raid: 참가 후 미리보기 member_count 2 · already_member true', pj2.get('member_count') == 2 and pj2.get('already_member') is True, str(pj2)[:200])

    # (5) 비멤버 격리 (403) · 없는 레이드 404
    R.check('raid: 비멤버 GET 상세 → 403', O.get(f'{B}/api/raids/{RID}').status_code == 403)
    R.check('raid: 없는 레이드 GET → 404', O.get(f'{B}/api/raids/999999').status_code == 404)
    R.check('raid: 잘못된 레이드 번호 → 400', O.get(f'{B}/api/raids/abc').status_code == 400)
    R.check('raid: 비멤버 PATCH → 403', O.patch(f'{B}/api/raids/{RID}', json={'title': '해킹'}).status_code == 403)
    R.check('raid: 비멤버 DELETE 레이드 → 403', O.delete(f'{B}/api/raids/{RID}').status_code == 403)
    R.check('raid: 비멤버 POST 연결 → 403', O.post(f'{B}/api/raids/{RID}/catches', json={'catch_id': 1}).status_code == 403)
    R.check('raid: 비멤버 DELETE 멤버 → 403', O.delete(f'{B}/api/raids/{RID}/members/{HID}').status_code == 403)
    r = O.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T09:00', 'raid_id': RID})
    R.check('raid: 비멤버 POST /api/catches + raid_id → 403 (조과 미생성)', r.status_code == 403 and len(O.get(f'{B}/api/catches').json()['items']) == 0, f'{r.status_code} {r.text[:120]}')
    r = O.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T09:00', 'raid_id': 999999})
    R.check('raid: 없는 레이드로 POST /api/catches → 404 (조과 미생성)', r.status_code == 404 and len(O.get(f'{B}/api/catches').json()['items']) == 0, f'{r.status_code} {r.text[:120]}')
    r = M.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T09:00', 'raid_id': 'abc'})
    R.check('raid: 잘못된 raid_id → 400', r.status_code == 400 and r.json().get('field') == 'raid_id', f'{r.status_code} {r.text[:120]}')

    # (6) POST /api/catches + raid_id 자동 연계 + 좌표/포인트/메모 비노출
    r = H.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T10:00', 'length_cm': 20.0,
                                         'spot_name': '비밀포인트', 'lat': 37.123456, 'lng': 126.654321, 'memo': '비밀메모', 'raid_id': RID})
    hj = r.json()
    HC1 = hj['item']['id']
    R.check('raid: POST /api/catches + raid_id → 201 + 개인 도감 등록 + raid 연계 정보 반환',
            r.status_code == 201 and hj.get('raid', {}).get('id') == RID and hj['raid'].get('linked') is True
            and hj['raid'].get('code') == code and hj['item'].get('species_id') == S1['id'], str(hj.get('raid'))[:160])
    r = H.post(f'{B}/api/catches', json={'species_id': S2['id'], 'caught_at': '2026-12-28T11:00', 'length_cm': 45.0, 'raid_id': RID})
    HC2 = r.json()['item']['id']
    R.check('raid: 두 번째 자동 연계 201', r.status_code == 201 and r.json().get('raid', {}).get('linked') is True)
    R.check('raid: 자동 연계 조과가 개인 도감(기록 2건)에 그대로 등록', H.get(f'{B}/api/catches').json().get('total') == 2)

    r = H.get(f'{B}/api/raids/{RID}')
    d = r.json()
    d_text = r.text
    R.check('raid: 상세 200 · boards 3기준(species/bigfish/count) · members 2 · feed 2',
            r.status_code == 200 and set(d.get('boards', {}).keys()) == {'species', 'bigfish', 'count'}
            and len(d.get('members', [])) == 2 and len(d.get('feed', [])) == 2, str(list(d.keys())))
    R.check('raid: 피드에 좌표·포인트명·메모 비노출 (lat/lng/spot_name/bait/memo 없음 · 비밀포인트/비밀메모 문자열 0건)',
            all(not any(k in f for k in ['lat', 'lng', 'spot_name', 'memo', 'bait']) for f in d['feed'])
            and '비밀포인트' not in d_text and '비밀메모' not in d_text and '37.123456' not in d_text, str(d['feed'][:1])[:200])
    R.check('raid: 멤버 응답에 비밀번호 해시·좌표 없음 + 방장/멤버 역할·통계',
            all(not any(k in m for k in ['password_hash', 'lat', 'lng', 'spot_name']) for m in d['members'])
            and {m['display_name']: (m['role'], m['catches_count'], m['species_count'], m['biggest_cm']) for m in d['members']}
            == {'대장낚시': ('host', 2, 2, 45.0), '메이트': ('member', 0, 0, None)}, str(d['members']))

    # (7) 3기준 리더보드 계산 (M 은 아직 0 · H 만 2종/45cm/2마리)
    b = d['boards']
    R.check('raid: 리더보드 3기준 단위(종·cm·마리)와 H 기록(2종 · 45.0cm · 2마리)',
            b['species']['unit'] == '종' and b['bigfish']['unit'] == 'cm' and b['count']['unit'] == '마리'
            and b['species']['entries'][0]['value'] == 2 and b['bigfish']['entries'][0]['value'] == 45.0
            and b['count']['entries'][0]['value'] == 2, str({k: b[k]['entries'] for k in b})[:260])
    R.check('raid: 기록 없는 멤버는 보드에서 제외 + 각 보드 me(내 순위 1위·값)',
            len(b['species']['entries']) == 1 and b['species']['entries'][0]['display_name'] == '대장낚시'
            and b['species']['me'] == {'rank': 1, 'value': 2, 'unit': '종'}
            and b['bigfish']['me'] == {'rank': 1, 'value': 45.0, 'unit': 'cm'}
            and b['count']['me'] == {'rank': 1, 'value': 2, 'unit': '마리'}, str(b['species']['me']))
    rep = b['bigfish']['entries'][0]['detail']['rep']
    R.check('raid: 대물왕 대표 기록 = 우럭 45.0cm · 사진 없음 · 대표 레코드에 좌표 없음',
            rep['species_name'] == S2['name_ko'] and rep['length_cm'] == 45.0 and rep['photo_url'] is None and 'lat' not in rep, str(rep))

    # (8) M 조과 등록(자동 연계) → 동점 공동 순위 확인
    r = M.post(f'{B}/api/catches', json={'species_id': F1['id'], 'caught_at': '2026-12-28T12:00', 'length_cm': 52.0, 'raid_id': RID})
    MC1 = r.json()['item']['id']
    r = M.post(f'{B}/api/catches', json={'species_id': S2['id'], 'caught_at': '2026-12-28T12:30', 'length_cm': 10.0, 'raid_id': RID})
    MC2 = r.json()['item']['id']
    b = M.get(f'{B}/api/raids/{RID}').json()['boards']
    sp_entries = b['species']['entries']
    cnt_entries = b['count']['entries']
    bf_entries = b['bigfish']['entries']
    R.check('raid: 다종왕 동점(2종=2종) → 공동 1위 2명',
            [(e['rank'], e['value']) for e in sp_entries] == [(1, 2), (1, 2)], str([(e['rank'], e['display_name'], e['value']) for e in sp_entries]))
    R.check('raid: 조과왕 동점(2마리=2마리) → 공동 1위 2명',
            [(e['rank'], e['value']) for e in cnt_entries] == [(1, 2), (1, 2)], str([(e['rank'], e['display_name'], e['value']) for e in cnt_entries]))
    R.check('raid: 대물왕은 메이트 52.0cm 1위 · 대장낚시 45.0cm 2위',
            [(e['rank'], e['display_name'], e['value']) for e in bf_entries] == [(1, '메이트', 52.0), (2, '대장낚시', 45.0)], str([(e['rank'], e['display_name'], e['value']) for e in bf_entries]))
    R.check('raid: 내 순위(me) — 메이트 시점 species 1위 · bigfish 1위 · count 1위',
            b['species']['me']['rank'] == 1 and b['bigfish']['me']['rank'] == 1 and b['count']['me']['rank'] == 1, str(b['bigfish']['me']))
    R.check('raid: 동점 정렬 — 먼저 잡은 기록이 앞(대장낚시 → 메이트)',
            sp_entries[0]['display_name'] == '대장낚시' and sp_entries[1]['display_name'] == '메이트', str([e['display_name'] for e in sp_entries]))

    # (9) M 세 번째(새 어종) → 단독 1위 + 기존 조과 연결 + 중복 연결 idempotent
    r = M.post(f'{B}/api/catches', json={'species_id': S3['id'], 'caught_at': '2026-12-28T13:00', 'length_cm': 15.0})
    MC3 = r.json()['item']['id']
    R.check('raid: raid_id 없이 등록한 조과는 레이드에 들어가지 않는다', r.status_code == 201 and r.json().get('raid') is None)
    r = M.post(f'{B}/api/raids/{RID}/catches', json={'catch_id': HC1})
    R.check('raid: 남의 조과를 레이드에 연결 시도 → 404', r.status_code == 404, f'{r.status_code} {r.text[:120]}')
    r = M.post(f'{B}/api/raids/{RID}/catches', json={'catch_id': MC3})
    R.check('raid: 기존 조과 연결 → 201 linked true', r.status_code == 201 and r.json().get('linked') is True, f'{r.status_code} {r.text[:120]}')
    r = M.post(f'{B}/api/raids/{RID}/catches', json={'catch_id': MC3})
    R.check('raid: 같은 조과 중복 연결 → 200 already_linked', r.status_code == 200 and r.json().get('already_linked') is True)
    R.check('raid: 연결 없는 catch_id → 400', M.post(f'{B}/api/raids/{RID}/catches', json={}).status_code == 400)
    b = M.get(f'{B}/api/raids/{RID}').json()['boards']
    R.check('raid: 3번째 어종 연결 후 — 다종왕 메이트 3종 1위 · 조과왕 메이트 3마리 1위',
            [(e['rank'], e['display_name'], e['value']) for e in b['species']['entries']] == [(1, '메이트', 3), (2, '대장낚시', 2)]
            and [(e['rank'], e['display_name'], e['value']) for e in b['count']['entries']] == [(1, '메이트', 3), (2, '대장낚시', 2)]
            and b['species']['me']['rank'] == 1 and b['count']['me']['rank'] == 1, str([(e['rank'], e['display_name'], e['value']) for e in b['species']['entries']]))

    # (10) 조과 삭제 → ON DELETE CASCADE 로 레이드 피드·리더보드 즉시 재계산
    r = H.delete(f'{B}/api/catches/{HC2}')
    d = H.get(f'{B}/api/raids/{RID}').json()
    h_cnt = next(e for e in d['boards']['count']['entries'] if e['display_name'] == '대장낚시')
    h_bf = next(e for e in d['boards']['bigfish']['entries'] if e['display_name'] == '대장낚시')
    R.check('raid: 조과 삭제 200 → 레이드에서 즉시 제거 (피드 4건 · 대장낚시 1마리 · 대물 20.0cm)',
            r.status_code == 200 and len(d['feed']) == 4
            and next(m for m in d['members'] if m['display_name'] == '대장낚시')['catches_count'] == 1
            and h_cnt['value'] == 1 and h_bf['value'] == 20.0, str(d['boards']['bigfish']['entries'])[:200])
    R.check('raid: 삭제된 조과는 피드에 없음', all(f['catch_id'] != HC2 for f in d['feed']))
    R.check('raid: 대물왕 재계산 — 메이트 52.0 1위 · 대장낚시 20.0 2위',
            [(e['rank'], e['display_name'], e['value']) for e in d['boards']['bigfish']['entries']] == [(1, '메이트', 52.0), (2, '대장낚시', 20.0)])

    # (11) 수역 제한 레이드 (바다 전용)
    r = H.post(f'{B}/api/raids', json={**base_payload, 'title': '바다 전용 레이드', 'water_type': 'sea', 'metric': 'count'})
    SEA_RID = r.json()['raid']['id']
    r = H.post(f'{B}/api/catches', json={'species_id': F1['id'], 'caught_at': '2026-12-28T14:00', 'length_cm': 30.0, 'raid_id': SEA_RID})
    R.check('raid: 바다 전용 레이드에 민물 어종 등록 → 400 (조과 미생성)', r.status_code == 400 and r.json().get('field') == 'species_id' and len([c for c in H.get(f'{B}/api/catches').json()['items'] if c['caught_at'] == '2026-12-28T14:00']) == 0, f'{r.status_code} {r.text[:160]}')
    r = H.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T15:00', 'length_cm': 25.0, 'raid_id': SEA_RID})
    sea_catch = r.json().get('item', {}).get('id')
    R.check('raid: 바다 전용 레이드에 바다 어종 등록 → 201', r.status_code == 201 and r.json().get('raid', {}).get('linked') is True)
    fr_c = H.post(f'{B}/api/catches', json={'species_id': F1['id'], 'caught_at': '2026-12-28T16:00', 'length_cm': 22.0}).json()['item']['id']
    r = H.post(f'{B}/api/raids/{SEA_RID}/catches', json={'catch_id': fr_c})
    R.check('raid: 바다 전용 레이드에 민물 조과 연결 → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')
    d0 = H.get(f'{B}/api/raids/{SEA_RID}').json()
    R.check('raid: 바다 전용 레이드 다종왕 1종 · 조과왕 1마리', d0['boards']['species']['entries'][0]['value'] == 1 and d0['boards']['count']['entries'][0]['value'] == 1)
    r = H.put(f'{B}/api/catches/{sea_catch}', json={'species_id': F1['id'], 'caught_at': '2026-12-28T15:00', 'length_cm': 25.0})
    d1 = H.get(f'{B}/api/raids/{SEA_RID}').json()
    R.check('raid: 조과 수역이 바뀌면(바다→민물) 해당 레이드 연결 자동 해제 · 보드 비움',
            r.status_code == 200 and d1['boards']['species']['entries'] == [] and d1['feed'] == [], str(d1['feed'])[:120])

    # (12) 시작 전 · 기간 만료 레이드
    future = H.post(f'{B}/api/raids', json={**base_payload, 'title': '미래 레이드', 'starts_at': '2027-06-01T00:00', 'ends_at': '2027-06-07T23:59'}).json()['raid']
    R.check('raid: 시작 전 레이드 — started false · accepting false', future.get('started') is False and future.get('accepting') is False)
    r = H.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T17:00', 'raid_id': future['id']})
    R.check('raid: 시작 전 레이드에 조과 등록 → 409 (조과 미생성)', r.status_code == 409 and len([c for c in H.get(f'{B}/api/catches').json()['items'] if c['caught_at'] == '2026-12-28T17:00']) == 0, f'{r.status_code} {r.text[:120]}')
    R.check('raid: 시작 전 레이드도 미리 참가(join)는 가능', M.post(f'{B}/api/raids/join', json={'code': future['code']}).status_code == 201)
    past = H.post(f'{B}/api/raids', json={**base_payload, 'title': '지난 레이드', 'starts_at': '2026-01-01T00:00', 'ends_at': '2026-01-07T23:59'}).json()['raid']
    R.check('raid: 기간 만료 레이드 — ended true · accepting false', past.get('ended') is True and past.get('accepting') is False, str(past)[:200])
    r = H.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T18:00', 'raid_id': past['id']})
    R.check('raid: 기간 만료 레이드에 조과 등록 → 409', r.status_code == 409)
    R.check('raid: 기간 만료 레이드 신규 참가 → 409', N.post(f'{B}/api/raids/join', json={'code': past['code']}).status_code == 409)
    lst2 = H.get(f'{B}/api/raids').json()
    R.check('raid: 목록에서 진행 중이 종료됨보다 앞 · ended_count 정확',
            lst2['items'][0]['ended'] is False and lst2['items'][-1]['ended'] is True and lst2.get('ended_count') == 1, str((lst2.get('active_count'), lst2.get('ended_count'))))

    # (13) 방장 수정 권한 · 방장 관리 (강퇴 · 종료 · 삭제) / 멤버 나가기
    R.check('raid: 멤버(비방장) PATCH → 403', M.patch(f'{B}/api/raids/{RID}', json={'title': '내가 바꿈'}).status_code == 403)
    R.check('raid: 멤버(비방장) 종료 요청 → 403', M.patch(f'{B}/api/raids/{RID}', json={'action': 'end'}).status_code == 403)
    r = H.patch(f'{B}/api/raids/{RID}', json={'title': '주말 우럭 대전 (수정)', 'metric': 'bigfish'})
    R.check('raid: 방장 PATCH — 제목·기준 수정 200 · 상세 반환', r.status_code == 200 and r.json()['raid']['title'] == '주말 우럭 대전 (수정)' and r.json()['raid']['metric'] == 'bigfish', f'{r.status_code} {r.text[:160]}')
    R.check('raid: 방장 PATCH — 종료<=시작 → 400', H.patch(f'{B}/api/raids/{RID}', json={'ends_at': '2026-11-01T00:00'}).status_code == 400)
    R.check('raid: 방장 PATCH — 잘못된 동작 → 400', H.patch(f'{B}/api/raids/{RID}', json={'action': 'reopen'}).status_code == 400)
    R.check('raid: 방장 PATCH — 빈 본문 → 400', H.patch(f'{B}/api/raids/{RID}', json={}).status_code == 400)

    # 나가기: 멤버 N 이 새 방에 참가해 조과 등록 후 스스로 나가기
    quit_rid = H.post(f'{B}/api/raids', json={**base_payload, 'title': '나가기 테스트', 'metric': 'species'}).json()['raid']['id']
    qcode = H.get(f'{B}/api/raids/{quit_rid}').json()['raid']['code']
    R.check('raid: 멤버 N 참가 201', N.post(f'{B}/api/raids/join', json={'code': qcode}).status_code == 201)
    nc = N.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T19:00', 'length_cm': 31.0, 'raid_id': quit_rid}).json()['item']['id']
    R.check('raid: N 이 등록한 조과가 방 보드·피드에 반영', N.get(f'{B}/api/raids/{quit_rid}').json()['boards']['species']['entries'][0]['display_name'] == '세컨드')
    R.check('raid: 멤버가 다른 멤버 강퇴 시도 → 403', N.delete(f'{B}/api/raids/{quit_rid}/members/{HID}').status_code == 403)
    R.check('raid: 방장 본인 나가기 → 400 (종료/삭제 안내)', H.delete(f'{B}/api/raids/{quit_rid}/members/{HID}').status_code == 400)
    r = N.delete(f'{B}/api/raids/{quit_rid}/members/{NID}')
    R.check('raid: 멤버 본인 나가기 → 200 left true', r.status_code == 200 and r.json().get('left') is True, f'{r.status_code} {r.text[:120]}')
    R.check('raid: 나가면 방 접근 403 · 보드/피드에서 제거 · 개인 조과는 유지',
            N.get(f'{B}/api/raids/{quit_rid}').status_code == 403
            and H.get(f'{B}/api/raids/{quit_rid}').json()['feed'] == []
            and N.get(f'{B}/api/catches/{nc}').status_code == 200)

    # 강퇴: 방장 H 가 새 방에서 M 을 강퇴
    kick_rid = H.post(f'{B}/api/raids', json={**base_payload, 'title': '강퇴 테스트', 'metric': 'count'}).json()['raid']['id']
    kcode = H.get(f'{B}/api/raids/{kick_rid}').json()['raid']['code']
    M.post(f'{B}/api/raids/join', json={'code': kcode})
    M.post(f'{B}/api/catches', json={'species_id': S1['id'], 'caught_at': '2026-12-28T20:00', 'length_cm': 28.0, 'raid_id': kick_rid})
    R.check('raid: 방장이 없는 멤버 강퇴 → 404', H.delete(f'{B}/api/raids/{kick_rid}/members/999999').status_code == 404)
    r = H.delete(f'{B}/api/raids/{kick_rid}/members/{MID}')
    R.check('raid: 방장 강퇴 → 200 removed · 멤버 접근 403 · 보드/피드 제거 · 개인 조과 유지',
            r.status_code == 200 and r.json().get('removed') == MID and M.get(f'{B}/api/raids/{kick_rid}').status_code == 403
            and H.get(f'{B}/api/raids/{kick_rid}').json()['boards']['count']['entries'] == []
            and len(M.get(f'{B}/api/catches').json()['items']) >= 1, f'{r.status_code} {r.text[:120]}')

    # 종료: 방장 종료 → 상태 ended · ended_at · 추가 등록/연결/참가 차단
    r = H.patch(f'{B}/api/raids/{RID}', json={'action': 'end'})
    R.check('raid: 방장 종료 200 · status ended · ended true · ended_at 기록',
            r.status_code == 200 and r.json()['raid']['status'] == 'ended' and r.json()['raid']['ended'] is True and r.json()['raid']['ended_at'], f'{r.status_code} {r.text[:160]}')
    R.check('raid: 종료 idempotent (다시 종료 200)', H.patch(f'{B}/api/raids/{RID}', json={'action': 'end'}).status_code == 200)
    R.check('raid: 종료된 방에 신규 참가 → 409', N.post(f'{B}/api/raids/join', json={'code': code}).status_code == 409)
    r = M.post(f'{B}/api/raids/{RID}/catches', json={'catch_id': MC1})
    R.check('raid: 종료된 방에 기존 조과 연결 → 409', r.status_code == 409, f'{r.status_code} {r.text[:120]}')
    r = M.post(f'{B}/api/catches', json={'species_id': S3['id'], 'caught_at': '2026-12-28T21:00', 'raid_id': RID})
    R.check('raid: 종료된 방에 POST /api/catches + raid_id → 409 (조과 미생성)', r.status_code == 409 and len([c for c in M.get(f'{B}/api/catches').json()['items'] if c['caught_at'] == '2026-12-28T21:00']) == 0, f'{r.status_code} {r.text[:120]}')

    R.check('raid: 방장 DELETE 레이드 → 200', H.delete(f'{B}/api/raids/{RID}').status_code == 200)
    R.check('raid: 삭제된 레이드 GET → 404 · 목록에서 제거 · 개인 조과는 유지',
            H.get(f'{B}/api/raids/{RID}').status_code == 404
            and all(it['id'] != RID for it in H.get(f'{B}/api/raids').json()['items'])
            and H.get(f'{B}/api/catches/{HC1}').status_code == 200)

    # (14) 소스/정적 검증 — 레이드 UI · 커스텀 컨트롤 0건
    js = requests.get(f'{B}/app.js?v=20261229d').text
    css = requests.get(f'{B}/styles.css?v=20261229d').text
    html = requests.get(f'{B}/').text
    R.check('raid: 프런트 소스에 레이드 라우트·화면·결과 카드·API 연계 · 상/하단 레이드 단독 메뉴 포함',
            all(k in js for k in ['mountRaids', 'mountRaidDetail', 'mountRaidJoin', 'openRaidCreateModal', 'openRaidJoinModal',
                                  'buildRaidShareCardCanvas', 'downloadRaidShareCard', 'openRaidInviteModal', 'data-raid-invite',
                                  "api('/api/raids'", '/api/raids/join', '#/raids/join/',
                                  '#/add?raid=', 'updateAddSummary', 'raid-link-banner'])
            and all(k in css for k in ['.raid-card', '.raid-card-hit', '.raid-card-invite', '.raid-hero', '.raid-feed', '.add-summary',
                                       '.raid-share-modal', '.raid-invite-card', '.raid-create-modal'])
            and html.count('data-tab="raids"') == 2 and 'rankSubnav' not in js and '.rank-subnav' not in css)
    R.check('raid: 네이티브 컨트롤 0건 규칙 유지 (<select·datetime-local·date·time·datalist·alert/confirm/prompt)',
            all(p not in (html + '\n' + js) for p in ['<select', 'type="datetime-local"', 'type="date"', 'type="time"', '<datalist', 'alert(', 'confirm(', 'prompt(']))
    R.check('raid: index.html 캐시 버스팅 ?v=20261229d · 이전 g 잔존 0건',
            '/app.js?v=20261229d' in html and '/styles.css?v=20261229d' in html and '20261228g' not in html and '20261228h' not in html)


def run_identify_checks(R, port_a=8792, port_b=8793):
    """POST /api/identify + 화면 스킨 4종 · 등록 리디자인 정적 검증 (목업 Gemini 서버 사용)."""
    from _gemini_mock import GeminiMock

    jpg = (FIXTURES / 'catch_plain.jpg').read_bytes()
    png = (FIXTURES / 'sample.png').read_bytes()
    jpg_b64 = base64.b64encode(jpg).decode()
    png_b64 = base64.b64encode(png).decode()
    KEY = 'test-gemini-key-should-not-leak'

    # ── 서버 A: GEMINI_API_KEY 미설정 (.dev.vars 기본) ─────────────────
    with DevServer(port_a) as srv:
        B = srv.base
        h = requests.get(f'{B}/api/health').json()
        R.check('identify: /api/health ai_identify=false · ai_model=null (키 미설정)',
                h.get('ai_identify') is False and h.get('ai_model') is None, str(h))
        anon = requests.Session()
        r = anon.post(f'{B}/api/identify', files={'file': ('a.jpg', jpg, 'image/jpeg')})
        R.check('identify: 미인증 multipart → 401', r.status_code == 401 and r.json().get('ok') is False, f'{r.status_code} {r.text[:120]}')
        r = anon.post(f'{B}/api/identify', json={'imageBase64': jpg_b64, 'mimeType': 'image/jpeg'})
        R.check('identify: 미인증 JSON → 401', r.status_code == 401, str(r.status_code))
        ai0 = requests.Session()
        reg = register(ai0, B, 'ai_nokey', 'aipass12', 'AI노키')
        R.check('identify: 임시 사용자 가입 201', reg.status_code == 201, reg.text[:120])
        r = ai0.post(f'{B}/api/identify', files={'file': ('catch.jpg', jpg, 'image/jpeg')})
        j = r.json() if r.headers.get('content-type', '').startswith('application/json') else {}
        R.check('identify: 키 미설정 → 503 + 친절 안내(code AI_NOT_CONFIGURED)',
                r.status_code == 503 and j.get('code') == 'AI_NOT_CONFIGURED' and '준비' in j.get('error', '')
                and 'GEMINI' not in r.text and 'detail' not in j, str(j))
        gr = ai0.get(f'{B}/api/identify')
        R.check('identify: GET /api/identify — POST 전용 핸들러 없음 (405 또는 비-JSON 폴백 · 판별 결과 아님)',
                gr.status_code == 405 or (gr.status_code == 200 and 'application/json' not in (gr.headers.get('content-type') or '') and 'candidates' not in gr.text),
                f'{gr.status_code} {gr.headers.get("content-type")}')

        # 정적: 스킨 · AI 카드 · 2열 등록 · CSP 해시
        html = requests.get(f'{B}/').text
        css = requests.get(f'{B}/styles.css?v=20261229d').text
        js = requests.get(f'{B}/app.js?v=20261229d').text
        exif_js = requests.get(f'{B}/exif.js?v=20261229d').text
        csp = requests.get(f'{B}/').headers.get('content-security-policy', '')
        R.check('theme: HTML 에 인라인 스킨 초기화(fdx_theme) + 로그인 스킨 버튼 + ?v=20261229d',
                "localStorage.getItem('fdx_theme')" in html and 'id="login-theme-btn"' in html
                and '/styles.css?v=20261229d' in html and '/app.js?v=20261229d' in html and '20261228g' not in html and '20261228h' not in html)
        R.check('theme: CSP script-src 에 인라인 테마 스크립트 sha256 해시 포함',
                "script-src 'self' 'sha256-" in csp, csp[:160])
        R.check('theme: CSS 스킨 4종 토큰(light·ivory·dark·ocean 배경/포인트)',
                all(k in css for k in ['html[data-theme="ivory"]', 'html[data-theme="dark"]', 'html[data-theme="ocean"]',
                                       '--page: #FAF6EE', '--page: #0F1318', '--page: #0B1822',
                                       '--sea: #4DA8C9', '--fresh: #4FB084', '--sea: #38BDF8', '--fresh: #34D399',
                                       '--sea: #0D5C6E', '--fresh: #235D43']))
        R.check('theme: CSS 스킨 선택 UI(.theme-grid/.theme-swatch/.login-theme-btn) + 다크 대비 시맨틱 토큰',
                all(k in css for k in ['.theme-grid', '.theme-swatch', '.login-theme-btn', '--on-ink', '--primary-bg', '--podium-silver-bg']))
        R.check('add: CSS 단일 중앙 컬럼(.add-form max-width 680px · .add-layout/.add-card/.add-summary-card) + AI 카드(.ai-card/.ai-cand/.ai-skeleton) · 2열/sticky 잔존 0건',
                all(k in css for k in ['.add-layout', '.add-card', '.ai-card', '.ai-cand', '.ai-skeleton', '.add-summary-card',
                                       '.add-form { width: 100%; max-width: 680px; margin: 0 auto;', '.ai-card-wrap.is-tip-only'])
                and '0.94fr' not in css and 'add-col-media' not in css and 'add-col-fields' not in css)
        R.check('app: 스킨 적용/순환 · AI 판별 호출/후보 탭/새 어종 · HEIC EXIF 는 항상 exifBlob 에서',
                all(k in js for k in ['fdx_theme', 'applyTheme', 'cycleTheme', 'data-theme-opt', 'startAiIdentify',
                                      'renderAiIdentifyCard', 'data-ai-cand', "api('/api/identify'", 'defaultName',
                                      'await readExifFromFile(exifBlob)'])
                and 'if (!convertedFromHeic)' not in js)
        R.check('exif: exif.js HEIC 컨테이너(meta/iinf/infe Exif/iloc/idat) 파서 포함',
                all(k in exif_js for k in ['parseHeicExif', "'Exif'", "b.type === 'meta'", "b.type === 'iloc'", "b.type === 'idat'", 'isHeicHeader']))
        R.check('numeric: type="number" 0건 · 2필드(체장·무게) type=text+inputmode=decimal · 실시간 정제(input·paste·compositionend·beforeinput)·blur 정리',
                'type="number"' not in (html + '\n' + js)
                and all(f'id="{fid}" class="input num" type="text" inputmode="decimal" autocomplete="off"' in js
                        for fid in ['f-length', 'f-weight'])
                and all(k in js for k in ['function sanitizeDecimalInput', 'function parseDecimalInput', 'function attachDecimalInput',
                                          "addEventListener('beforeinput'", "addEventListener('compositionend'", "addEventListener('paste'",
                                          'function sanitizeRaidCode', 'allowNegative', 'maxDecimals'])
                and all(f'id="{fid}-error" class="field-error"' in js for fid in ['f-length', 'f-weight']))
        R.check('ai-toggle: 자동 판별 기본 OFF(localStorage fdx_ai_auto === \'1\' 일 때만 ON) · 수동 버튼 · 다시 판별 제외(exclude_ids/exclude_names · 제외 초기화)',
                all(k in js for k in ['fdx_ai_auto', 'isAiAutoEnabled', "localStorage.getItem(AI_AUTO_KEY) === '1'", 'id="ai-auto-toggle"', 'ai-auto-switch',
                                      "status: 'paused'", '자동 판별이 꺼져 있습니다', 'AI로 판별하기',
                                      'aiExcludedIds', 'aiExcludedNames', 'collectAiExcludedFromResult',
                                      "fd.append('exclude_ids'", "fd.append('exclude_names'", 'data-ai-action="reset-excluded"',
                                      '제외 초기화', '제외한 후보:'])
                and all(k in css for k in ['.ai-auto-switch', '.ai-excluded', '.ai-excluded-reset']))
        R.check('위치 판독 제거: 좌표 입력 UI(#f-lat·#f-lng·현재 위치·좌표 지우기) 0건 · geolocation 호출 0건 · EXIF GPS 자동 입력 제거 · 촬영일시 EXIF 유지',
                all(k not in js for k in ['id="f-lat"', 'id="f-lng"', 'geo-btn', 'geo-clear', 'geo-status', 'navigator.geolocation', 'requestGeolocation', 'exif.lat', 'exif.lng', '현재 위치'])
                and all(k not in css for k in ['.add-form .coords-block', '.add-form .coords-inputs', '.add-form .coords-row'])
                and all(k not in exif_js for k in ['GPS_LAT', 'TAG_GPS_POINTER', 'gpsMap'])
                and 'EXIF 촬영일시 자동 입력 · HEIC 자동 변환' in js
                and '촬영일시·위치' not in js
                and 'await readExifFromFile(exifBlob)' in js)

    # ── 서버 B: 목업 Gemini 연결 ───────────────────────────────────────
    mock = GeminiMock()
    try:
        bindings = {'GEMINI_API_KEY': KEY, 'GEMINI_API_BASE': mock.base, 'GEMINI_MODEL': 'mock-flash-1'}
        with DevServer(port_a, bindings=bindings) as srv:
            B = srv.base
            h = requests.get(f'{B}/api/health').json()
            R.check('identify: /api/health ai_identify=true · ai_model=mock-flash-1',
                    h.get('ai_identify') is True and h.get('ai_model') == 'mock-flash-1', str(h))
            ai = requests.Session()
            r = register(ai, B, 'ai_tester', 'aipass12', 'AI테스터')
            R.check('identify: 목업 서버용 임시 사용자 가입 201', r.status_code == 201, r.text[:120])
            sp_items = ai.get(f'{B}/api/species').json()['items']
            base135 = [x for x in sp_items if not x.get('is_custom')]
            by_name = {x['name_ko']: x for x in base135}
            R.check(f'identify: 도감 기본 {SPECIES_TOTAL}종 조회', len(base135) == SPECIES_TOTAL, str(len(base135)))

            def call_identify(mode, **kw):
                mock.mode = mode
                return ai.post(f'{B}/api/identify', **kw)

            # (1) multipart 정상 응답 + 프롬프트·요청 본문 검사
            mock.requests.clear(); mock.models_seen.clear()
            r = call_identify('ok', files={'file': ('catch.jpg', jpg, 'image/jpeg')}, data={'water': 'sea'})
            j = r.json()
            R.check('identify: multipart JPEG 200 · model= mock-flash-1 · detected_fish true',
                    r.status_code == 200 and j.get('ok') is True and j.get('model') == 'mock-flash-1' and j.get('detected_fish') is True,
                    f'{r.status_code} {str(j)[:200]}')
            cands = j.get('candidates') or []
            R.check('identify: 환각 species_id(9999) 제거 + confidence 내림차순 + 상위 3개 이하',
                    [c['species_id'] for c in cands] == [2, 1] and [c['confidence'] for c in cands] == [88, 41],
                    str(cands))
            R.check('identify: 후보 name_ko·water_type 은 DB 실제 값 · reason 유지 · not_in_dex_name null',
                    cands[0]['name_ko'] == by_name['우럭']['name_ko'] and cands[0]['water_type'] == by_name['우럭']['water_type']
                    and cands[0]['reason'] == '등지느러미 가시와 검은 체측 무늬' and j.get('not_in_dex_name') is None, str(cands[:1]))
            R.check('identify: 응답에 API 키·업스트림 원문 누출 0건', KEY not in r.text and 'SHOULD-NOT-LEAK' not in r.text)
            req = mock.requests[-1] if mock.requests else {}
            body = req.get('body') or {}
            prompt_text = ((body.get('contents') or [{}])[0].get('parts') or [{}])[0].get('text', '')
            import re as _re
            species_lines = _re.findall(r'(?m)^\d+: ', prompt_text)
            inline = ((body.get('contents') or [{}])[0].get('parts') or [{}, {}])[1].get('inlineData') or {}
            R.check('identify: 목업 호출 경로 /v1beta/models/mock-flash-1:generateContent · x-goog-api-key 헤더',
                    req.get('path', '').endswith('/v1beta/models/mock-flash-1:generateContent')
                    and req.get('headers', {}).get('x-goog-api-key') == KEY, str(req.get('path')))
            R.check(f'identify: 프롬프트에 {SPECIES_TOTAL}종 목록(id: 이름 · 수역 · 분류) 전부 + 바다 힌트 포함',
                    len(species_lines) == SPECIES_TOTAL and f'{SPECIES_TOTAL}종' in prompt_text and '광어' in prompt_text and '쏘가리' in prompt_text
                    and '문절망둑' in prompt_text and '바다(해수)' in prompt_text, f'lines={len(species_lines)}')
            R.check('identify: inlineData 에 업로드 원본 JPEG base64 · mimeType image/jpeg',
                    inline.get('mimeType') == 'image/jpeg' and inline.get('data') == jpg_b64, str(inline.get('mimeType')))
            gc = body.get('generationConfig') or {}
            R.check('identify: generationConfig responseMimeType=application/json + responseSchema(candidates/not_in_dex_name)',
                    gc.get('responseMimeType') == 'application/json'
                    and (gc.get('responseSchema') or {}).get('properties', {}).get('candidates', {}).get('type') == 'array'
                    and 'not_in_dex_name' in (gc.get('responseSchema') or {}).get('properties', {})
                    and 'detected_fish' in (gc.get('responseSchema') or {}).get('required', []), str(gc)[:160])

            # (1b) 다시 판별 제외 — exclude_ids/exclude_names 프롬프트 반영 + 서버 후처리 100% 필터
            mock.requests.clear()
            r = call_identify('exclude_retry', files={'file': ('catch.jpg', jpg, 'image/jpeg')},
                              data={'water': 'sea', 'exclude_ids': json.dumps([2, 1])})
            j = r.json() if r.status_code == 200 else {}
            req = mock.requests[-1] if mock.requests else {}
            body_x = req.get('body') or {}
            pt_x = ((body_x.get('contents') or [{}])[0].get('parts') or [{}])[0].get('text', '')
            R.check('identify: exclude_ids=[2,1] multipart → 프롬프트에 "이미 다음 후보들은 아니라고 확인했습니다: (우럭·광어)" + 재추천 금지 지시',
                    r.status_code == 200
                    and '9. 사용자가 이미 다음 후보들은 아니라고 확인했습니다: ' in pt_x
                    and '. 이 어종들은 절대 다시 추천하지 말고, 도감 내 다른 가능성이 높은 어종 최대 3개를 새로 추천해 주세요.' in pt_x
                    and set((_re.search(r'9\. 사용자가 이미 다음 후보들은 아니라고 확인했습니다: ([^.]+)\.', pt_x) or [None, ''])[1].split(', ')) == {'우럭', '광어'},
                    f'{r.status_code} {pt_x[:700]}')
            R.check('identify: Gemini 가 제외 후보(우럭 70 · 광어 55)를 섞어 보내도 서버 후처리로 100% 제거 → 새 후보 볼락(3)만 반환',
                    [c['species_id'] for c in (j.get('candidates') or [])] == [3]
                    and j['candidates'][0]['name_ko'] == '볼락' and j['candidates'][0]['confidence'] == 48,
                    str(j.get('candidates')))
            R.check('identify: 제외 응답에도 제외 id·환각 id·키 원문 누출 0건',
                    all(c['species_id'] not in (2, 1, 9999) for c in (j.get('candidates') or []))
                    and KEY not in r.text and 'SHOULD-NOT-LEAK' not in r.text, r.text[:160])

            # exclude_names 만으로도 제외(도감 이름 → id 변환) · JSON 본문 exclude_ids 배열
            mock.requests.clear()
            r = call_identify('exclude_retry', files={'file': ('a.jpg', jpg, 'image/jpeg')},
                              data={'exclude_names': json.dumps(['우럭', '광어'], ensure_ascii=False)})
            j = r.json() if r.status_code == 200 else {}
            req = mock.requests[-1] if mock.requests else {}
            pt_n = ((((req.get('body') or {}).get('contents') or [{}])[0].get('parts') or [{}])[0].get('text', ''))
            R.check('identify: exclude_names(["우럭","광어"]) 만으로도 프롬프트 반영 + 후보 필터 → 볼락만',
                    r.status_code == 200 and '우럭, 광어' in pt_n and [c['species_id'] for c in (j.get('candidates') or [])] == [3],
                    f'{r.status_code} {j.get("candidates")}')
            mock.requests.clear()
            r = call_identify('exclude_retry', json={'imageBase64': jpg_b64, 'mimeType': 'image/jpeg', 'exclude_ids': [2, 1]})
            j = r.json() if r.status_code == 200 else {}
            R.check('identify: JSON 본문 exclude_ids 배열 → 동일하게 볼락만 반환',
                    r.status_code == 200 and [c['species_id'] for c in (j.get('candidates') or [])] == [3], str(j)[:160])

            # 전부 제외되면 후보 0 · not_in_dex null (제외 id 를 되살리지 않음)
            r = call_identify('exclude_all', files={'file': ('a.jpg', jpg, 'image/jpeg')}, data={'exclude_ids': '[2,1]'})
            j = r.json() if r.status_code == 200 else {}
            R.check('identify: 응답 후보 전부가 제외 대상이면 candidates [] · not_in_dex_name null',
                    r.status_code == 200 and j.get('candidates') == [] and j.get('not_in_dex_name') is None, str(j)[:200])

            # 잘못된 exclude_ids 값은 무시(500 아님 · 기존 동작 유지) · 도감 밖 id/0/음수 혼입 무시
            r = call_identify('ok', files={'file': ('a.jpg', jpg, 'image/jpeg')},
                              data={'exclude_ids': 'abc, -3', 'exclude_names': ''})
            j = r.json() if r.status_code == 200 else {}
            R.check('identify: 잘못된 exclude_ids("abc,-3") 는 무시 — 200 · 기존 후보 [2,1] 유지',
                    r.status_code == 200 and [c['species_id'] for c in (j.get('candidates') or [])] == [2, 1],
                    f'{r.status_code} {j.get("candidates")}')
            r = call_identify('ok', files={'file': ('a.jpg', jpg, 'image/jpeg')}, data={'exclude_ids': '[2, 9999, 0, -1]'})
            j = r.json() if r.status_code == 200 else {}
            R.check('identify: exclude_ids=[2,9999,0,-1] → 우럭만 제거 · 광어 유지',
                    r.status_code == 200 and [c['species_id'] for c in (j.get('candidates') or [])] == [1],
                    str(j.get('candidates')))

            # (2) JSON imageBase64 + water=fresh + png
            mock.requests.clear()
            r = call_identify('ok', json={'imageBase64': png_b64, 'mimeType': 'image/png', 'water': 'fresh'})
            req = mock.requests[-1] if mock.requests else {}
            b2 = req.get('body') or {}
            pt2 = ((b2.get('contents') or [{}])[0].get('parts') or [{}])[0].get('text', '')
            in2 = ((b2.get('contents') or [{}])[0].get('parts') or [{}, {}])[1].get('inlineData') or {}
            R.check('identify: JSON imageBase64 PNG 200 · 민물 힌트 · inlineData image/png',
                    r.status_code == 200 and '민물(담수)' in pt2 and in2.get('mimeType') == 'image/png' and in2.get('data') == png_b64,
                    f'{r.status_code} {in2.get("mimeType")}')

            # (2b) data URL 접두어 허용
            r = call_identify('ok', json={'imageBase64': f'data:image/jpeg;base64,{jpg_b64}', 'mimeType': 'image/jpeg'})
            R.check('identify: data URL 접두어(imageBase64) 도 200', r.status_code == 200, f'{r.status_code} {r.text[:120]}')

            # (3) 코드 펜스 JSON · 잘못된 JSON
            r = call_identify('fenced_json', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            R.check('identify: ```json 코드 펜스 응답도 정상 파싱', r.status_code == 200 and len(r.json().get('candidates', [])) == 2, str(r.status_code))
            r = call_identify('bad_json', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            R.check('identify: JSON 아님 → 502 AI_BAD_RESPONSE (원문·키 미노출)',
                    r.status_code == 502 and r.json().get('code') == 'AI_BAD_RESPONSE' and '이건 JSON' not in r.text, f'{r.status_code} {r.text[:120]}')

            # (4) 이름 기반 id 교정 · confidence clamp · reason 절단 · water_type DB 값 · 도감 내 이름 not_in_dex 제거
            mock.name_fix_id = 777
            r = call_identify('name_fix', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json() if r.status_code == 200 else {}
            cs = j.get('candidates') or []
            gm_id = by_name['고등어']['id']
            R.check('identify: 환각 id(777)+이름 고등어 → DB 실제 id 로 교정 · 정렬은 confidence 내림차순',
                    r.status_code == 200 and len(cs) == 2 and cs[0]['name_ko'] == '광어' and cs[1]['species_id'] == gm_id
                    and cs[1]['name_ko'] == '고등어', str(cs))
            R.check('identify: confidence 250→100 clamp · reason 300자→120자 절단 · water_type 오표기(fresh)→DB(sea) 교정',
                    cs[1]['confidence'] == 77 and len(cs[0]['reason']) == 120 and cs[0]['confidence'] == 100
                    and cs[0]['water_type'] == by_name['광어']['water_type'] == 'sea', str(cs[0]))
            R.check('identify: not_in_dex_name 이 후보와 같은 이름이면 null', j.get('not_in_dex_name') is None, str(j.get('not_in_dex_name')))

            # (5) 물고기 없음 / 도감 밖 어종 / 둘 다
            r = call_identify('not_fish', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json()
            R.check('identify: 물고기 아님 → 200 detected_fish false · 후보 [] · not_in_dex null',
                    r.status_code == 200 and j.get('detected_fish') is False and j.get('candidates') == [] and j.get('not_in_dex_name') is None, str(j))
            r = call_identify('not_in_dex', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json()
            R.check('identify: 도감 밖 어종 → 200 후보 [] · not_in_dex_name "개복치"',
                    r.status_code == 200 and j.get('candidates') == [] and j.get('not_in_dex_name') == '개복치', str(j))
            r = call_identify('ok_with_extra', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json()
            R.check('identify: 후보 + not_in_dex_name 동시 → 둘 다 내려줌',
                    r.status_code == 200 and len(j.get('candidates', [])) == 1 and j.get('not_in_dex_name') == '개복치', str(j))
            r = call_identify('blocked', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json()
            R.check('identify: 안전 차단(빈 후보) → 200 detected_fish false 로 담백 처리',
                    r.status_code == 200 and j.get('detected_fish') is False and j.get('candidates') == [], str(j))

            # (6) 업스트림 오류 매핑 — 키·원문 미노출
            r = call_identify('quota', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json()
            R.check('identify: 업스트림 429 → 429 · 무료 한도 안내 문구 · code AI_QUOTA · 원문 미노출',
                    r.status_code == 429 and j.get('code') == 'AI_QUOTA' and j.get('error') == '오늘 무료 AI 판별 한도를 잠시 초과했습니다. 잠시 후 다시 시도하거나 직접 선택해 주세요.'
                    and 'SHOULD-NOT-LEAK' not in r.text and KEY not in r.text, str(j))
            mock.models_seen.clear()
            r = call_identify('busy', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json()
            R.check('identify: 업스트림 503 → 503 AI_BUSY · GEMINI_MODEL 명시 시 폴백 없이 1회만 시도',
                    r.status_code == 503 and j.get('code') == 'AI_BUSY' and len(mock.models_seen) == 1 and mock.models_seen[0] == 'mock-flash-1',
                    f'{r.status_code} {j} {mock.models_seen}')
            for mode in ('error', 'auth_error'):
                r = call_identify(mode, files={'file': ('a.jpg', jpg, 'image/jpeg')})
                j = r.json()
                R.check(f'identify: 업스트림 오류({mode}) → 502 AI_UPSTREAM · 401/400 으로 오인 안 함 · 키·원문 미노출',
                        r.status_code == 502 and j.get('code') == 'AI_UPSTREAM' and 'SHOULD-NOT-LEAK' not in r.text and KEY not in r.text
                        and 'detail' not in j, f'{r.status_code} {j}')

            # (7) 입력 검증
            mock.mode = 'ok'
            r = ai.post(f'{B}/api/identify', files={'other': ('a.jpg', jpg, 'image/jpeg')})
            R.check('identify: file 필드 없음 → 400', r.status_code == 400 and r.json().get('ok') is False, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', files={'file': ('a.txt', b'hello world, not an image', 'text/plain')})
            R.check('identify: 이미지가 아닌 파일(text/plain) → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', files={'file': ('a.png', b'\x89PNG\r\n\x1a\n' + b'\x00' * 40, 'image/gif')})
            R.check('identify: 매직이 PNG 인데 선언 image/gif → 실제 바이트 우선 200', r.status_code == 200, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', files={'file': ('a.heic', b'\x00\x00\x00\x18ftypheic' + b'\x00' * 40, 'image/heic')})
            R.check('identify: HEIC/기타 image/* 는 415 (JPG·PNG·WebP 만)',
                    r.status_code == 415 and 'JPG' in r.json().get('error', ''), f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', files={'file': ('empty.jpg', b'', 'image/jpeg')})
            R.check('identify: 빈 파일 → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')
            big = (FIXTURES / 'catch_large.jpg').read_bytes()
            r = ai.post(f'{B}/api/identify', files={'file': ('big.jpg', big, 'image/jpeg')})
            R.check('identify: 1.5MB 초과(5.4MB) → 413', r.status_code == 413, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', json={'mimeType': 'image/jpeg'})
            R.check('identify: JSON imageBase64 누락 → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', json={'imageBase64': '!!!not-base64!!!', 'mimeType': 'image/jpeg'})
            R.check('identify: JSON 잘못된 base64 → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', json={'imageBase64': 'A' * 2_200_000, 'mimeType': 'image/jpeg'})
            R.check('identify: JSON base64 2.2MB → 413 (디코드 전 선검사)', r.status_code == 413, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', data='hello', headers={'content-type': 'text/plain'})
            R.check('identify: 지원하지 않는 content-type → 415', r.status_code == 415, f'{r.status_code} {r.text[:120]}')
            r = ai.post(f'{B}/api/identify', data='{bad json', headers={'content-type': 'application/json'})
            R.check('identify: 깨진 JSON 본문 → 400', r.status_code == 400, f'{r.status_code} {r.text[:120]}')

        # ── 서버 C: GEMINI_MODEL 미설정 → 기본 모델 + 503 폴백 ────────────
        mock.mode = 'busy_once'
        mock.busy_count = 0
        mock.models_seen.clear()
        with DevServer(port_b, bindings={'GEMINI_API_KEY': KEY, 'GEMINI_API_BASE': mock.base}) as srv:
            B3 = srv.base
            h3 = requests.get(f'{B3}/api/health').json()
            R.check('identify: 기본 모델 = gemini-3.5-flash-lite (GEMINI_MODEL 미설정 시)',
                    h3.get('ai_identify') is True and h3.get('ai_model') == 'gemini-3.5-flash-lite', str(h3))
            ai3 = requests.Session()
            reg = register(ai3, B3, 'ai_default', 'aipass12', 'AI기본')
            assert reg.status_code == 201, reg.text[:120]
            r = ai3.post(f'{B3}/api/identify', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            j = r.json()
            R.check('identify: 기본 모델 503(UNAVAILABLE) → gemini-3.1-flash-lite 폴백으로 200',
                    r.status_code == 200 and j.get('model') == 'gemini-3.1-flash-lite' and len(j.get('candidates', [])) == 2,
                    f'{r.status_code} {str(j)[:160]}')
            R.check('identify: 폴백 호출 순서 = gemini-3.5-flash-lite → gemini-3.1-flash-lite',
                    mock.models_seen == ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'], str(mock.models_seen))
            mock.mode = 'quota'
            r = ai3.post(f'{B3}/api/identify', files={'file': ('a.jpg', jpg, 'image/jpeg')})
            R.check('identify: 429 는 폴백하지 않음', r.status_code == 429, str(r.status_code))
    finally:
        mock.close()



if __name__ == '__main__':
    main()
