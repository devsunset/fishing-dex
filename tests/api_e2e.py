#!/usr/bin/env python3
"""fishing-dex 백엔드 API 실제 호출 E2E 테스트.

로컬 wrangler pages dev(D1 + Functions)를 띄워 모든 엔드포인트를 실제 HTTP 로 검증한다.
실행: python3 tests/api_e2e.py [--port 8788] [--no-reset]
"""
import argparse
import base64
import json
import sys
import urllib.parse
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _server import ROOT, DevServer, reset_db, ensure_migrated  # noqa: E402

FIXTURES = ROOT / 'tests' / 'fixtures'


def dev_password():
    p = ROOT / '.dev.vars'
    if p.exists():
        for line in p.read_text(encoding='utf-8').splitlines():
            if line.startswith('ADMIN_PASSWORD='):
                return line.split('=', 1)[1].strip()
    return '1234'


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

    print('\n────────────────────────────────────────')
    print(f'API E2E 결과: {R.passed} PASS / {len(R.failed)} FAIL')
    if R.failed:
        for name, detail in R.failed:
            print('  -', name, detail)
        sys.exit(1)


def run_all(R, B):
    pw = dev_password()
    anon = requests.Session()

    # ── 0. health & 정적 파일 ────────────────────────────────
    r = anon.get(f'{B}/api/health')
    j = r.json()
    R.check('health 200', r.status_code == 200 and j.get('ok') is True, str(j))
    R.check('health species=135', j.get('species') == 135, str(j))
    R.check('health photo_storage=d1', j.get('photo_storage') == 'd1', str(j))
    r = anon.get(f'{B}/')
    R.check('index.html 200', r.status_code == 200 and '낚시도감' in r.text)
    r = anon.get(f'{B}/styles.css')
    R.check('styles.css 200', r.status_code == 200 and '--sea' in r.text)
    r = anon.get(f'{B}/app.js')
    R.check('app.js 200', r.status_code == 200 and 'renderSilhouette' in r.text)
    r = anon.get(f'{B}/exif.js')
    R.check('exif.js 200', r.status_code == 200 and 'parseExifBuffer' in r.text)
    r = anon.get(f'{B}/silhouettes.js')
    R.check('silhouettes.js 200', r.status_code == 200 and 'linearGradient' in r.text and 'PALETTES' in r.text)
    r = anon.get(f'{B}/favicon.svg')
    R.check('favicon.svg 200', r.status_code == 200 and '<svg' in r.text)
    r = anon.get(f'{B}/fonts/PretendardVariable.woff2')
    R.check('Pretendard font 200', r.status_code == 200 and len(r.content) > 100000)

    # ── 1. 인증 ─────────────────────────────────────────────
    r = anon.get(f'{B}/api/species')
    R.check('no-auth species → 401', r.status_code == 401 and r.json().get('ok') is False, str(r.json()))
    r = anon.get(f'{B}/api/auth/me')
    R.check('no-auth me → 200 authenticated=false', r.status_code == 200 and r.json().get('authenticated') is False, str(r.text[:120]))
    r = anon.get(f'{B}/api/catches')
    R.check('no-auth catches → 401', r.status_code == 401)
    r = anon.get(f'{B}/api/stats')
    R.check('no-auth stats → 401', r.status_code == 401)

    r = anon.post(f'{B}/api/auth/login', data='not-json', headers={'content-type': 'application/json'})
    R.check('login invalid JSON → 400', r.status_code == 400, str(r.status_code))
    r = anon.post(f'{B}/api/auth/login', json={})
    R.check('login missing password → 401', r.status_code == 401, f'{r.status_code} {r.text[:120]}')
    r = anon.post(f'{B}/api/auth/login', json={'password': pw + 'x'})
    R.check('login wrong password → 401', r.status_code == 401 and '비밀번호' in r.json().get('error', ''), str(r.json()))
    R.check('wrong login sets no session cookie', not anon.cookies.get('fdx_session'))

    s = requests.Session()
    r = s.post(f'{B}/api/auth/login', json={'password': pw})
    R.check('login correct → 200', r.status_code == 200 and r.json().get('ok') is True, str(r.text[:200]))
    sc = r.headers.get('set-cookie', '')
    R.check('session cookie HttpOnly/SameSite/Lax/Path',
            'fdx_session=' in sc and 'HttpOnly' in sc and 'SameSite=Lax' in sc and 'Path=/' in sc and 'Max-Age=2592000' in sc, sc[:200])
    token = s.cookies.get('fdx_session')
    R.check('session token has 2 parts', bool(token) and token.count('.') == 1)

    r = s.get(f'{B}/api/auth/me')
    R.check('me with cookie → 200', r.status_code == 200 and r.json().get('authenticated') is True, str(r.text[:200]))

    # tampered cookie
    bad = requests.Session()
    bad.cookies.set('fdx_session', token.split('.')[0] + '.AAAA' + token.split('.')[1][4:])
    r = bad.get(f'{B}/api/auth/me')
    R.check('tampered cookie → me authenticated=false', r.status_code == 200 and r.json().get('authenticated') is False, str(r.text[:120]))
    bad.cookies.set('fdx_session', 'garbage.token')
    R.check('garbage cookie → species 401', bad.get(f'{B}/api/species').status_code == 401)

    # CSRF origin guard
    r = s.post(f'{B}/api/catches', json={}, headers={'origin': 'https://evil.example'})
    R.check('cross-origin POST → 403', r.status_code == 403, f'{r.status_code} {r.text[:120]}')

    # ── 2. 어종 목록/검색 ────────────────────────────────────
    r = s.get(f'{B}/api/species')
    d = r.json()
    items = d['items']
    R.check('species list 200 & 135종', r.status_code == 200 and len(items) == 135, str(len(items)))
    sea = [x for x in items if x['water_type'] == 'sea']
    fresh = [x for x in items if x['water_type'] == 'fresh']
    R.check('sea 90 / fresh 45', len(sea) == 90 and len(fresh) == 45, f'{len(sea)}/{len(fresh)}')
    R.check('summary totals 90/45/135', d['summary']['sea']['total'] == 90 and d['summary']['fresh']['total'] == 45 and d['summary']['total']['total'] == 135)
    R.check('all uncaught initially', d['summary']['total']['caught'] == 0 and all(not x['caught'] for x in items))
    R.check('all built-in species is_custom=false', all(x.get('is_custom') is False for x in items))
    R.check('categories sea/fresh non-empty', len(d['categories']['sea']) >= 8 and len(d['categories']['fresh']) >= 6,
            f"{len(d['categories']['sea'])}/{len(d['categories']['fresh'])}")
    need = {'id', 'slug', 'name_ko', 'name_en', 'water_type', 'category', 'season_text', 'banned_period',
            'min_size_cm', 'typical_bait', 'description', 'silhouette_key', 'aliases', 'catch_count', 'pb_cm', 'caught', 'is_custom'}
    R.check('species item fields complete', all(need <= set(x.keys()) for x in items))
    R.check('all silhouette keys known',
            set(x['silhouette_key'] for x in items) <= {'bream', 'flat', 'fusiform', 'rockfish', 'elongate', 'small', 'cephalopod', 'octopus', 'crab', 'catfish'},
            str(set(x['silhouette_key'] for x in items)))
    R.check('slugs unique', len({x['slug'] for x in items}) == 135)
    R.check('names unique', len({x['name_ko'] for x in items}) == 135)
    R.check('sort_order 1..135 global (sea 1~90, fresh 91~135)',
            sorted(x['sort_order'] for x in sea) == list(range(1, 91)) and sorted(x['sort_order'] for x in fresh) == list(range(91, 136)))

    # 법정 데이터 스팟 체크 (수산자원관리법 시행령 별표 기준)
    by = {x['slug']: x for x in items}
    R.check('광어 min 35 / no ban', by['gwang-eo']['min_size_cm'] == 35 and by['gwang-eo']['banned_period'] == '')
    R.check('우럭(조피볼락) min 23', by['u-reok']['min_size_cm'] == 23)
    R.check('쥐노래미 min 20 / 금어기 11-01~12-31',
            by['jwi-noraemi']['min_size_cm'] == 20 and by['jwi-noraemi']['ban_start_mmdd'] == '11-01' and by['jwi-noraemi']['ban_end_mmdd'] == '12-31')
    R.check('도다리 금어기 12-01~01-31 / min 20',
            by['dodari']['ban_start_mmdd'] == '12-01' and by['dodari']['ban_end_mmdd'] == '01-31' and by['dodari']['min_size_cm'] == 20)
    R.check('고등어 min 21 / ban text but no fixed months',
            by['godeung-eo']['min_size_cm'] == 21 and by['godeung-eo']['banned_period'] and by['godeung-eo']['ban_start_mmdd'] is None)
    R.check('꽃게 min 6.4 / ban text but no fixed months',
            by['kkotge']['min_size_cm'] == 6.4 and by['kkotge']['banned_period'] and by['kkotge']['ban_start_mmdd'] is None)
    R.check('참돔 24 / 감성돔 25(5월 금어기) / 돌돔 24',
            by['cham-dom']['min_size_cm'] == 24 and by['gamseong-dom']['min_size_cm'] == 25 and by['gamseong-dom']['ban_start_mmdd'] == '05-01' and by['dol-dom']['min_size_cm'] == 24)
    R.check('농어 30 / 대구 35(1-16~2-15) / 방어 30',
            by['nong-eo']['min_size_cm'] == 30 and by['daegu']['min_size_cm'] == 35 and by['daegu']['ban_start_mmdd'] == '01-16' and by['bang-eo']['min_size_cm'] == 30)
    R.check('민물 45종은 금지체장/금어기 NULL',
            all(x['min_size_cm'] is None and not x['banned_period'] and x['ban_start_mmdd'] is None for x in fresh))
    R.check('확장 대표종 포함 (혹돔·자바리·참다랑어·만새기·무늬오징어·쏙)',
            {'혹돔', '자바리', '참다랑어', '만새기', '무늬오징어', '쏙'} <= {x['name_ko'] for x in sea})
    R.check('확장 민물 대표종 포함 (떡붕어·끄리·쉬리·철갑상어·줄납자루)',
            {'떡붕어', '끄리', '쉬리', '철갑상어', '줄납자루'} <= {x['name_ko'] for x in fresh})
    R.check('다금바리 alias → 자바리', [x['name_ko'] for x in items if x['name_ko'] == '자바리' and '다금바리' in x['aliases']] == ['자바리'])

    # filters
    r = s.get(f'{B}/api/species', params={'water': 'sea'})
    R.check('filter water=sea → 90', len(r.json()['items']) == 90)
    r = s.get(f'{B}/api/species', params={'water': 'fresh'})
    R.check('filter water=fresh → 45', len(r.json()['items']) == 45)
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
    R.check('category 돔류 → 5종', set(dom) == {'참돔', '감성돔', '돌돔', '벵에돔', '자리돔'}, str(dom))
    r = s.get(f'{B}/api/species', params={'status': 'uncaught'})
    R.check('status=uncaught → 135', len(r.json()['items']) == 135)

    # detail
    r = s.get(f'{B}/api/species/gwang-eo')
    it = r.json()['item']
    R.check('species detail 200', r.status_code == 200 and it['name_ko'] == '광어' and it['history'] == [] and it['min_size_cm'] == 35)
    r = s.get(f'{B}/api/species/no-such-fish')
    R.check('species detail unknown → 404', r.status_code == 404)

    # ── 3. 사진 업로드/조회 ──────────────────────────────────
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
    r = s.get(f'{B}/api/photos/deadbeefdeadbeefdeadbeefdeadbeef')
    R.check('photo unknown key → 404', r.status_code == 404)
    r = s.get(f'{B}/api/photos/bad.key')
    R.check('photo invalid key → 400', r.status_code == 400)

    # ── 4. 조과 CRUD + 판정 ──────────────────────────────────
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

    r = s.post(f'{B}/api/catches', json={**base1, 'catch_no_photo': True, 'length_cm': 45.5, 'caught_at': '2026-12-21T07:10', 'photo_key': pk2, 'disposition': 'released', 'spot_name': '영흥도 진두항', 'bait': '생새우'})
    res = r.json()['result']
    c2 = r.json()['item']
    R.check('catch #2 new PB +5.5', res['first_catch'] is False and res['new_pb'] is True and res['pb_delta'] == 5.5 and res['previous_pb_cm'] == 40 and res['pb_cm'] == 45.5 and res['catch_count'] == 2, str(res))
    R.check('photo key 검증에 걸리지 않음', r.status_code == 201)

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

    # species stats updated
    r = s.get(f'{B}/api/species', params={'water': 'sea'})
    sea_items = {x['slug']: x for x in r.json()['items']}
    R.check('species list reflects catches', sea_items['gwang-eo']['caught'] and sea_items['gwang-eo']['catch_count'] == 3 and sea_items['gwang-eo']['pb_cm'] == 45.5 and sea_items['gwang-eo']['photo_url'] == f'/api/photos/{pk2}')
    R.check('summary caught counts', r.json()['summary']['sea']['caught'] == 2 and r.json()['summary']['sea']['total'] == 90)
    r = s.get(f'{B}/api/species', params={'water': 'sea', 'status': 'caught'})
    R.check('status=caught → 2 sea species', {x['name_ko'] for x in r.json()['items']} == {'광어', '우럭'})
    r = s.get(f'{B}/api/species', params={'water': 'sea', 'status': 'uncaught'})
    R.check('status=uncaught → 88 sea species', len(r.json()['items']) == 88)

    # detail history
    r = s.get(f'{B}/api/species/gwang-eo')
    det = r.json()['item']
    R.check('species detail history 3, pb 45.5', det['catch_count'] == 3 and det['pb_cm'] == 45.5 and len(det['history']) == 3)
    R.check('detail history marks PB row', [h['is_pb'] for h in det['history']] == [False, True, False] or sum(1 for h in det['history'] if h['is_pb']) == 1)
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

    # ── 5. 통계 ─────────────────────────────────────────────
    # 현재 상태: c2(광어 45.5, sea, released, 영흥도 진두항, 생새우, 12-21), c3(광어 42, sea, kept, 시화방조제, 지그헤드, 12-22),
    #          c4(붕어 null, fresh, released, 옥길천, 옥수수·지렁이, 11-02), c5(우럭 18, sea, released, 시화방조제, 갯지렁이, 12-24)
    r = s.get(f'{B}/api/stats')
    st = r.json()
    R.check('stats 200', r.status_code == 200 and st.get('ok') is True)
    R.check('stats total 4 / kept 1 / released 3',
            st['summary']['total_catches'] == 4 and st['summary']['kept'] == 1 and st['summary']['released'] == 3, str(st['summary']))
    R.check('stats max length 45.5', st['summary']['max_length_cm'] == 45.5)
    R.check('stats collection sea 2/90 fresh 1/45',
            st['collection']['sea'] == {'total': 90, 'caught': 2} and st['collection']['fresh'] == {'total': 45, 'caught': 1}
            and st['collection']['overall'] == {'total': 135, 'caught': 3}, str(st['collection']))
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
    R.check('collection overall 6/135', st['collection']['overall'] == {'total': 135, 'caught': 6}, str(st['collection']))
    R.check('top_spots 시화방조제 now 3', st['top_spots'][0] == {'name': '시화방조제', 'count': 3}, str(st['top_spots']))
    R.check('top_baits counts', st['top_baits'][0]['count'] >= 2 and len(st['top_baits']) <= 5, str(st['top_baits']))

    # illegal / edge date tests
    r = s.post(f'{B}/api/catches', json={'species_id': 4, 'caught_at': '2026-12-01', 'length_cm': 15})  # 쥐노래미 금어기 + 금지체장
    R.check('date-only caught_at accepted', r.status_code == 201 and r.json()['item']['caught_at'] == '2026-12-01')
    cid_quar = r.json()['item']['id']
    r = s.delete(f'{B}/api/catches/{cid_quar}')
    R.check('cleanup date-only catch', r.status_code == 200)

    # ── 6. 사용자 직접 추가 어종 (POST /api/species · DELETE 보호) ──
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
    R.check('custom item fields/number 136/is_custom', cus.get('name_ko') == '보라돌돔' and cus.get('is_custom') is True
            and cus.get('sort_order') == 136 and str(cus.get('slug', '')).startswith('custom-')
            and cus.get('catch_count') == 0 and cus.get('caught') is False
            and cus.get('category') == '아열대·손님고기' and cus.get('silhouette_key') == 'rockfish', str(cus)[:300])
    cus_id, cus_slug = cus.get('id'), cus.get('slug')
    r = s.post(f'{B}/api/species', json={'name_ko': '보라돌돔', 'water_type': 'fresh'})
    R.check('duplicate custom name → 409', r.status_code == 409, str(r.status_code))
    r = s.get(f'{B}/api/species', params={'water': 'sea'})
    d2 = r.json()
    R.check('list reflects custom (sea 91 / total 136)', len(d2['items']) == 91 and d2['summary']['sea']['total'] == 91 and d2['summary']['total']['total'] == 136, str(d2['summary']))
    r = s.get(f'{B}/api/species/{cus_slug}')
    R.check('custom detail 200 + is_custom', r.status_code == 200 and r.json()['item']['is_custom'] is True and r.json()['item']['name_ko'] == '보라돌돔')

    r = s.post(f'{B}/api/species', json={'name_ko': '괴물오징어', 'water_type': 'sea'})
    j2 = r.json() if r.status_code == 201 else {}
    cus2 = j2.get('item') or {}
    R.check('POST species defaults: category 기타·희귀종 + shape auto cephalopod + sort_order 137',
            r.status_code == 201 and cus2.get('category') == '기타·희귀종' and cus2.get('silhouette_key') == 'cephalopod' and cus2.get('sort_order') == 137, f'{r.status_code} {str(cus2)[:200]}')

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
    R.check('after cleanup total back to 135', st2['summary']['total']['total'] == 135 and st2['summary']['sea']['total'] == 90 and st2['summary']['fresh']['total'] == 45, str(st2['summary']))

    # ── 7. 로그아웃 & 브루트포스 ─────────────────────────────
    r = s.post(f'{B}/api/auth/logout')
    sc = r.headers.get('set-cookie', '')
    R.check('logout clears cookie', r.status_code == 200 and 'Max-Age=0' in sc, sc[:160])
    s.cookies.clear()
    R.check('after logout species → 401', s.get(f'{B}/api/species').status_code == 401)
    R.check('after logout me → authenticated=false', s.get(f'{B}/api/auth/me').json().get('authenticated') is False)

    # rate limit (마지막): 성공 1회로 실패 카운터 초기화 후 8회 실패 → 9회째 429
    rl = requests.Session()
    R.check('reset failure counter via valid login', rl.post(f'{B}/api/auth/login', json={'password': pw}).status_code == 200)
    codes = [rl.post(f'{B}/api/auth/login', json={'password': 'wrong'}).status_code for _ in range(8)]
    R.check('8 wrong logins → 401', codes == [401] * 8, str(codes))
    r = rl.post(f'{B}/api/auth/login', json={'password': 'wrong'})
    R.check('9th attempt → 429 locked', r.status_code == 429 and '너무 많' in r.json().get('error', ''), f'{r.status_code} {r.text[:100]}')
    r = rl.post(f'{B}/api/auth/login', json={'password': pw})
    R.check('valid password during lock → 429', r.status_code == 429, str(r.status_code))


if __name__ == '__main__':
    main()
