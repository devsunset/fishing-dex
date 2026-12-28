#!/usr/bin/env python3
"""테스트용 사진 픽스처 생성 (EXIF 촬영일시 + GPS 포함 JPEG, 일반 JPEG, PNG, 대형 4000×3000 JPEG, 삼성 12MP 6.8MB JPEG).

catch_heic.heic 은 libheif 예제 샘플(https://github.com/strukturag/libheif/blob/master/examples/example.heic)로,
안드로이드·아이폰 HEIC 의 'ftyp + mif1' 매직 바이트와 실제 HEIC 디코딩을 검증하는 데 쓴다.

실행: python3 tests/make_fixtures.py
"""
import struct
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent / 'fixtures'
OUT.mkdir(parents=True, exist_ok=True)


def make_scene(w=1600, h=1200):
    img = Image.new('RGB', (w, h), (29, 78, 107))
    px = img.load()
    # 물속 그라데이션
    for y in range(h):
        t = y / h
        r = int(24 + 34 * t)
        g = int(74 + 62 * t)
        b = int(104 + 52 * t)
        for x in range(w):
            px[x, y] = (r, g, b)
    d = ImageDraw.Draw(img, 'RGBA')
    # 빛줄기
    for i, x0 in enumerate([160, 480, 820, 1180, 1420]):
        d.polygon([(x0, 0), (x0 + 120, 0), (x0 + 420, h), (x0 + 200, h)], fill=(255, 244, 210, 26 + (i % 2) * 14))
    # 모래 바닥
    pts = [(0, h)]
    for x in range(0, w + 1, 40):
        pts.append((x, int(h * 0.82 + 26 * __import__('math').sin(x / 160.0))))
    pts.append((w, h))
    d.polygon(pts, fill=(196, 176, 132, 255))
    d.polygon([(0, h * 0.86), (w, h * 0.84), (w, h), (0, h)], fill=(168, 146, 104, 255))

    # 물고기 (광어 느낌의 평체)
    cx, cy = int(w * 0.52), int(h * 0.50)
    body = [(cx - 430, cy), (cx - 250, cy - 130), (cx + 40, cy - 175), (cx + 300, cy - 110),
            (cx + 430, cy), (cx + 300, cy + 110), (cx + 40, cy + 175), (cx - 250, cy + 130)]
    d.polygon(body, fill=(176, 146, 94, 255), outline=(84, 64, 36, 255))
    # 등·배 지느러미
    d.polygon([(cx - 200, cy - 128), (cx - 60, cy - 205), (cx + 180, cy - 160), (cx + 260, cy - 108)], fill=(152, 124, 78, 255))
    d.polygon([(cx - 190, cy + 124), (cx - 40, cy + 200), (cx + 190, cy + 150), (cx + 260, cy + 104)], fill=(152, 124, 78, 255))
    # 꼬리
    d.polygon([(cx + 400, cy), (cx + 560, cy - 95), (cx + 535, cy), (cx + 560, cy + 95)], fill=(140, 112, 68, 255))
    # 무늬 반점
    for (ox, oy, rr) in [(-120, -30, 22), (40, -64, 18), (150, -12, 20), (-10, 40, 16), (120, 58, 15), (-190, 36, 14), (250, -48, 12)]:
        d.ellipse((cx + ox - rr, cy + oy - rr, cx + ox + rr, cy + oy + rr), fill=(112, 86, 52, 255))
    # 눈 + 아가미
    d.ellipse((cx - 360, cy - 66, cx - 322, cy - 28), fill=(248, 246, 238, 255))
    d.ellipse((cx - 348, cy - 54, cx - 332, cy - 38), fill=(20, 24, 28, 255))
    d.arc((cx - 300, cy - 80, cx - 200, cy + 80), 300, 60, fill=(84, 64, 36, 255), width=6)
    d.line([(cx - 430, cy), (cx - 380, cy + 6)], fill=(60, 44, 26, 255), width=5)

    # 기포
    for (bx, by, br) in [(200, 300, 14), (260, 220, 9), (1300, 260, 16), (1370, 360, 10), (340, 420, 7), (1180, 180, 8)]:
        d.ellipse((bx - br, by - br, bx + br, by + br), outline=(235, 246, 252, 200), width=3)

    return img.filter(ImageFilter.GaussianBlur(0.6))


# ── HEIC(ISO BMFF) Exif 아이템 픽스처 — exif.js HEIC 파서 검증용 ──
# 실제 HEIC 디코딩은 libheif 예제(catch_heic.heic)로 검증하고, 이 파일들은 컨테이너 구조만 갖춘
# 합성 HEIC 로 Exif 아이템(iinf/infe + iloc + idat/mdat) 탐색을 검증한다.

def _box(typ, payload):
    return struct.pack('>I', 8 + len(payload)) + typ + payload


def _tiff_exif_bytes(dt='2026:12:21 05:30:12', lat=(33.0, 29.0, 57.6), lon=(126.0, 31.0, 52.2)):
    exif = Image.Exif()
    exif[0x010F] = 'FishCam'
    exif[0x0110] = 'FD-1'
    exif[0x0132] = dt
    exif[0x8769] = {0x9003: dt, 0x9004: dt}
    exif[0x8825] = {1: 'N', 2: lat, 3: 'E', 4: lon}
    raw = exif.tobytes()
    return raw[6:] if raw.startswith(b'Exif\x00\x00') else raw


def _heic_container(exif_item, method=0):
    ftyp = _box(b'ftyp', b'heic' + struct.pack('>I', 0) + b'mif1heic')
    infe = _box(b'infe', b'\x02\x00\x00\x00' + struct.pack('>HH', 1, 0) + b'Exif' + b'\x00')
    iinf = _box(b'iinf', b'\x00\x00\x00\x00' + struct.pack('>H', 1) + infe)

    def make_meta(extent_offset):
        iloc_payload = b'\x01\x00\x00\x00' + bytes([0x44, 0x00]) + struct.pack('>H', 1)
        iloc_payload += struct.pack('>HHH', 1, method, 0) + struct.pack('>H', 1)
        iloc_payload += struct.pack('>II', extent_offset, len(exif_item))
        children = iinf + _box(b'iloc', iloc_payload)
        if method == 1:
            children += _box(b'idat', exif_item)
        return _box(b'meta', b'\x00\x00\x00\x00' + children)

    if method == 1:
        return ftyp + make_meta(0)
    meta0 = make_meta(0)
    data_off = len(ftyp) + len(meta0) + 8  # mdat 헤더 8바이트 뒤
    return ftyp + make_meta(data_off) + _box(b'mdat', exif_item)


def make_heic_exif_fixtures(out=None):
    out = out or OUT
    tiff = _tiff_exif_bytes()
    item = struct.pack('>I', 0) + tiff  # exif_tiff_header_offset(4) + TIFF
    (out / 'catch_heic_exif.heic').write_bytes(_heic_container(item, method=0))
    (out / 'catch_heic_exif_idat.heic').write_bytes(_heic_container(item, method=1))
    (out / 'catch_heic_broken.heic').write_bytes(
        _box(b'ftyp', b'heic' + struct.pack('>I', 0) + b'mif1heic')
        + _box(b'meta', b'\x00\x00\x00\x00' + _box(b'iinf', b'\x00\x00\x00\x00\x00\x00'))
    )


def main():
    img = make_scene()
    exif = Image.Exif()
    exif[0x010F] = 'FishCam'
    exif[0x0110] = 'FD-1'
    exif[0x0132] = '2026:12:20 06:45:30'
    exif[0x8769] = {0x9003: '2026:12:20 06:45:30', 0x9004: '2026:12:20 06:45:30'}
    exif[0x8825] = {
        1: 'N', 2: (37.0, 21.0, 12.5),
        3: 'E', 4: (126.0, 46.0, 30.2),
    }
    img.save(OUT / 'catch_exif.jpg', quality=86, exif=exif)
    img.resize((800, 600)).save(OUT / 'catch_plain.jpg', quality=82)
    Image.new('RGB', (64, 48), (29, 78, 107)).save(OUT / 'sample.png')

    # 4000×3000 대형 사진(약 5MB) — 안드로이드 12MP·고화소 사진과 유사한 축소 디코딩 경로 검증
    base = Image.effect_noise((4000, 3000), 36).convert('RGB')
    r, g, b = base.split()
    b = b.point(lambda v: min(255, v + 40))
    Image.merge('RGB', (r, g, b)).save(OUT / 'catch_large.jpg', quality=78)

    # 삼성 갤럭시 12MP(4032×3024) 6.8MB JPEG — 실기기 제보 크기(6.8MB) 재현용
    big = Image.effect_noise((4032, 3024), 36).convert('RGB')
    r2, g2, b2 = big.split()
    b2 = b2.point(lambda v: min(255, v + 40))
    Image.merge('RGB', (r2, g2, b2)).save(OUT / 'catch_large_6_8mb.jpg', quality=89)
    make_heic_exif_fixtures(OUT)
    print('fixtures written to', OUT)


if __name__ == '__main__':
    main()
