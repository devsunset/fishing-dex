// 최소 EXIF 파서 — JPEG(APP1)와 HEIC/HEIF(ISO BMFF 의 Exif 아이템)에서
// 촬영일시(DateTimeOriginal)와 GPS 좌표만 읽는다. 외부 라이브러리 없이 순수 JS 로 동작.
// 어떤 예외가 나도 조용히 빈 결과({found:false,...})를 돌려준다.

const TAG_EXIF_POINTER = 0x8769;
const TAG_GPS_POINTER = 0x8825;
const TAG_DATETIME = 0x0132;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_DATETIME_DIGITIZED = 0x9004;

const GPS_LAT_REF = 0x0001;
const GPS_LAT = 0x0002;
const GPS_LON_REF = 0x0003;
const GPS_LON = 0x0004;

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

const EMPTY_EXIF = () => ({ found: false, dateTime: null, lat: null, lng: null });

function readTiff(view, buf, tiffStart, viewEnd) {
  if (tiffStart + 8 > viewEnd) return null;
  const bo = view.getUint16(tiffStart, false);
  let little;
  if (bo === 0x4949) little = true;       // "II"
  else if (bo === 0x4d4d) little = false; // "MM"
  else return null;
  if (view.getUint16(tiffStart + 2, little) !== 0x002a) return null;
  const ifd0Off = view.getUint32(tiffStart + 4, little);
  const map = new Map();

  const readIfd = (absOff, into) => {
    if (absOff < tiffStart || absOff + 2 > viewEnd) return;
    const count = view.getUint16(absOff, little);
    if (count > 512) return;
    for (let i = 0; i < count; i++) {
      const e = absOff + 2 + i * 12;
      if (e + 12 > viewEnd) break;
      const tag = view.getUint16(e, little);
      const type = view.getUint16(e + 2, little);
      const n = view.getUint32(e + 4, little);
      into.set(tag, { entry: e, type, count: n });
    }
  };

  readIfd(tiffStart + ifd0Off, map);

  const ascii = (info) => {
    if (!info) return null;
    const size = (TYPE_SIZE[info.type] || 1) * info.count;
    let start;
    if (size <= 4) start = info.entry + 8;
    else start = tiffStart + view.getUint32(info.entry + 8, little);
    const end = Math.min(start + info.count, viewEnd);
    if (start < tiffStart || start >= end) return null;
    let s = '';
    for (let i = start; i < end; i++) {
      const c = buf[i];
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s.trim();
  };

  const longs = (info) => {
    if (!info) return null;
    if (info.type === 4 && info.count >= 1) {
      return view.getUint32(info.entry + 8, little);
    }
    return null;
  };

  const rationals = (info) => {
    if (!info || info.type !== 5 || info.count < 1) return null;
    const total = info.count * 8;
    const start = total <= 4 ? info.entry + 8 : tiffStart + view.getUint32(info.entry + 8, little);
    const out = [];
    for (let i = 0; i < info.count; i++) {
      const o = start + i * 8;
      if (o + 8 > viewEnd || o < tiffStart) break;
      const num = view.getUint32(o, little);
      const den = view.getUint32(o + 4, little);
      out.push(den ? num / den : 0);
    }
    return out.length ? out : null;
  };

  const result = { dateTime: null, lat: null, lng: null };

  const parseDateTime = (s) => {
    if (!s) return null;
    const m = /^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2})/.exec(s);
    if (!m) return null;
    const year = Number(m[1]);
    if (year < 1990 || year > 2100) return null;
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  };

  // Exif sub-IFD
  const exifOff = longs(map.get(TAG_EXIF_POINTER));
  if (exifOff != null) {
    const exifMap = new Map();
    readIfd(tiffStart + exifOff, exifMap);
    result.dateTime =
      parseDateTime(ascii(exifMap.get(TAG_DATETIME_ORIGINAL))) ||
      parseDateTime(ascii(exifMap.get(TAG_DATETIME_DIGITIZED)));
  }
  if (!result.dateTime) result.dateTime = parseDateTime(ascii(map.get(TAG_DATETIME)));

  // GPS sub-IFD
  const gpsOff = longs(map.get(TAG_GPS_POINTER));
  if (gpsOff != null) {
    const gpsMap = new Map();
    readIfd(tiffStart + gpsOff, gpsMap);
    const latRef = (ascii(gpsMap.get(GPS_LAT_REF)) || 'N').toUpperCase();
    const lonRef = (ascii(gpsMap.get(GPS_LON_REF)) || 'E').toUpperCase();
    const latR = rationals(gpsMap.get(GPS_LAT));
    const lonR = rationals(gpsMap.get(GPS_LON));
    if (latR && latR.length >= 3 && lonR && lonR.length >= 3) {
      let lat = latR[0] + latR[1] / 60 + latR[2] / 3600;
      let lng = lonR[0] + lonR[1] / 60 + lonR[2] / 3600;
      if (latRef === 'S') lat = -lat;
      if (lonRef === 'W') lng = -lng;
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)) {
        result.lat = Math.round(lat * 1e6) / 1e6;
        result.lng = Math.round(lng * 1e6) / 1e6;
      }
    }
  }

  return result;
}

/* ───────────────────────── HEIC (ISO BMFF) ───────────────────────── */

function fourcc(view, off) {
  return String.fromCharCode(
    view.getUint8(off), view.getUint8(off + 1), view.getUint8(off + 2), view.getUint8(off + 3)
  );
}

// [start, end) 범위의 박스들을 안전하게 나열한다. 크기가 깨져 있으면 그 지점에서 멈춘다.
function readBoxes(view, start, end) {
  const boxes = [];
  let off = start;
  let guard = 0;
  while (off + 8 <= end && guard < 4096) {
    guard += 1;
    let size = view.getUint32(off, false);
    const type = fourcc(view, off + 4);
    let header = 8;
    if (size === 1) {
      if (off + 16 > end) break;
      size = view.getUint32(off + 8, false) * 4294967296 + view.getUint32(off + 12, false);
      header = 16;
    } else if (size === 0) {
      size = end - off;
    }
    if (size < header || off + size > end) break;
    boxes.push({ type, start: off, dataStart: off + header, end: off + size, size });
    off += size;
  }
  return boxes;
}

function findExifItemId(view, iinfBox) {
  let p = iinfBox.dataStart;
  if (p + 8 > iinfBox.end) return null;
  const version = view.getUint8(p);
  p += 4; // version + flags
  if (version === 0) {
    if (p + 2 > iinfBox.end) return null;
    p += 2; // entry_count (2)
  } else {
    if (p + 4 > iinfBox.end) return null;
    p += 4; // entry_count (4)
  }
  for (const box of readBoxes(view, p, iinfBox.end)) {
    if (box.type !== 'infe') continue;
    let q = box.dataStart;
    if (q + 8 > box.end) continue;
    const v = view.getUint8(q);
    q += 4;
    let id;
    let itemType;
    if (v === 2) {
      if (q + 8 > box.end) continue;
      id = view.getUint16(q, false);
      q += 2 + 2; // item_ID + protection index
      itemType = fourcc(view, q);
    } else if (v === 3) {
      if (q + 10 > box.end) continue;
      id = view.getUint32(q, false);
      q += 4 + 2;
      itemType = fourcc(view, q);
    } else {
      continue; // version 0/1 은 item_type 이 없다
    }
    if (itemType === 'Exif') return id;
  }
  return null;
}

function findItemLocation(view, ilocBox, wantId) {
  let p = ilocBox.dataStart;
  if (p + 8 > ilocBox.end) return null;
  const version = view.getUint8(p);
  p += 4; // version + flags
  const sizes1 = view.getUint8(p); p += 1;
  const offsetSize = (sizes1 >> 4) & 0x0f;
  const lengthSize = sizes1 & 0x0f;
  const sizes2 = view.getUint8(p); p += 1;
  const baseOffsetSize = (sizes2 >> 4) & 0x0f;
  const indexSize = (version === 1 || version === 2) ? (sizes2 & 0x0f) : 0;
  let itemCount;
  if (version < 2) {
    if (p + 2 > ilocBox.end) return null;
    itemCount = view.getUint16(p, false); p += 2;
  } else {
    if (p + 4 > ilocBox.end) return null;
    itemCount = view.getUint32(p, false); p += 4;
  }
  const readUint = (size) => {
    let v = 0;
    for (let i = 0; i < size; i += 1) {
      if (p >= ilocBox.end) return null;
      v = v * 256 + view.getUint8(p);
      p += 1;
    }
    return v;
  };
  for (let i = 0; i < itemCount && p < ilocBox.end; i += 1) {
    let id;
    if (version < 2) {
      if (p + 2 > ilocBox.end) return null;
      id = view.getUint16(p, false); p += 2;
    } else {
      if (p + 4 > ilocBox.end) return null;
      id = view.getUint32(p, false); p += 4;
    }
    let method = 0;
    if (version === 1 || version === 2) {
      if (p + 2 > ilocBox.end) return null;
      method = view.getUint16(p, false) & 0x0f; p += 2;
    }
    if (p + 2 > ilocBox.end) return null;
    p += 2; // data_reference_index
    const base = readUint(baseOffsetSize);
    if (base == null || p + 2 > ilocBox.end) return null;
    const extentCount = view.getUint16(p, false); p += 2;
    const extents = [];
    for (let e = 0; e < extentCount; e += 1) {
      if ((version === 1 || version === 2) && indexSize > 0) {
        if (readUint(indexSize) == null) return null;
      }
      const offset = readUint(offsetSize);
      const length = readUint(lengthSize);
      if (offset == null || length == null) return null;
      extents.push({ offset, length });
    }
    if (id === wantId) return { method, base, extents };
  }
  return null;
}

function parseHeicExif(arrayBuffer) {
  const buf = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const len = buf.length;
  const top = readBoxes(view, 0, len);
  const meta = top.find((b) => b.type === 'meta');
  if (!meta || meta.end - meta.dataStart < 8) return null;

  // meta 는 FullBox (version/flags 4바이트) → 그 뒤부터 자식 박스
  const metaChildren = readBoxes(view, meta.dataStart + 4, meta.end);
  const iinf = metaChildren.find((b) => b.type === 'iinf');
  const iloc = metaChildren.find((b) => b.type === 'iloc');
  const idat = metaChildren.find((b) => b.type === 'idat');
  if (!iinf || !iloc) return null;

  const exifId = findExifItemId(view, iinf);
  if (exifId == null) return null;
  const loc = findItemLocation(view, iloc, exifId);
  if (!loc || !Array.isArray(loc.extents) || !loc.extents.length) return null;

  const ranges = [];
  if (loc.method === 0) {
    for (const e of loc.extents) ranges.push([loc.base + e.offset, e.length]);
  } else if (loc.method === 1 && idat) {
    for (const e of loc.extents) ranges.push([idat.dataStart + loc.base + e.offset, e.length]);
  } else {
    return null; // construction_method 2(item offset) 등은 지원하지 않는다
  }

  let total = 0;
  for (const [s, l] of ranges) {
    if (!Number.isFinite(s) || s < 0 || s >= len) return null;
    total += Math.min(l, len - s);
  }
  if (total < 8 || total > 1024 * 1024) return null;

  const item = new Uint8Array(total);
  let p = 0;
  for (const [s, l] of ranges) {
    const n = Math.min(l, len - s);
    if (n <= 0) continue;
    item.set(buf.subarray(s, s + n), p);
    p += n;
  }
  if (p < 8) return null;

  const itemView = new DataView(item.buffer);
  // Exif 아이템 맨 앞 4바이트는 TIFF 헤더까지의 오프셋(exif_tiff_header_offset)
  const declared = itemView.getUint32(0, false);
  const isTiffMagic = (off) => off >= 0 && off + 8 <= p &&
    ((item[off] === 0x49 && item[off + 1] === 0x49 && item[off + 2] === 0x2a && item[off + 3] === 0x00) ||
     (item[off] === 0x4d && item[off + 1] === 0x4d && item[off + 2] === 0x00 && item[off + 3] === 0x2a));
  let tiffStart = isTiffMagic(declared) ? declared : -1;
  if (tiffStart < 0) {
    const scanEnd = Math.min(p, 32);
    for (let i = 0; i + 4 <= scanEnd; i += 1) {
      if (isTiffMagic(i)) { tiffStart = i; break; }
    }
  }
  if (tiffStart < 0) return null;
  return readTiff(itemView, item, tiffStart, p);
}

function isHeicHeader(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[4] !== 0x66 || buf[5] !== 0x74 || buf[6] !== 0x79 || buf[7] !== 0x70) return false; // 'ftyp'
  const brand = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]).toLowerCase();
  return HEIC_BRANDS.has(brand);
}

/* ───────────────────────── 공개 API ───────────────────────── */

function parseJpegExif(arrayBuffer) {
  const buf = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const len = buf.length;
  if (len < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;

  let off = 2;
  while (off + 4 <= len) {
    if (buf[off] !== 0xff) break;
    let marker = buf[off + 1];
    while (marker === 0xff && off + 2 < len) { off += 1; marker = buf[off + 1]; }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
    if (marker === 0xda || marker === 0xd9) break; // sos / eoi
    if (off + 4 > len) break;
    const segLen = view.getUint16(off + 2, false);
    if (segLen < 2 || off + 2 + segLen > len) break;
    if (marker === 0xe1 && segLen >= 8) {
      const s = off + 4;
      const isExif = buf[s] === 0x45 && buf[s + 1] === 0x78 && buf[s + 2] === 0x69 && buf[s + 3] === 0x66 && buf[s + 4] === 0 && buf[s + 5] === 0;
      if (isExif) {
        const res = readTiff(view, buf, s + 6, off + 2 + segLen);
        if (res) return res;
      }
    }
    off += 2 + segLen;
  }
  return null;
}

export function parseExifBuffer(arrayBuffer) {
  try {
    if (!arrayBuffer || arrayBuffer.byteLength < 4) return EMPTY_EXIF();
    const buf = new Uint8Array(arrayBuffer);
    if (isHeicHeader(buf)) {
      const res = parseHeicExif(arrayBuffer);
      return res ? { found: true, ...res } : EMPTY_EXIF();
    }
    const res = parseJpegExif(arrayBuffer);
    return res ? { found: true, ...res } : EMPTY_EXIF();
  } catch {
    return EMPTY_EXIF();
  }
}

export async function readExifFromFile(file) {
  try {
    if (!file || typeof file.slice !== 'function') return EMPTY_EXIF();
    const size = Number(file.size) || 0;
    if (!size) return EMPTY_EXIF();
    // HEIC 는 Exif 아이템이 mdat 안쪽(수백 KB 뒤)에 있을 수 있어 앞 4MB 까지 본다. JPEG 는 앞 512KB 면 충분.
    let isHeic = false;
    try {
      const head = new Uint8Array(await file.slice(0, Math.min(size, 12)).arrayBuffer());
      isHeic = isHeicHeader(head);
    } catch { /* ignore */ }
    const cap = isHeic ? 4 * 1024 * 1024 : 512 * 1024;
    const slice = file.slice(0, Math.min(size, cap));
    const ab = await slice.arrayBuffer();
    return parseExifBuffer(ab);
  } catch {
    return EMPTY_EXIF();
  }
}
