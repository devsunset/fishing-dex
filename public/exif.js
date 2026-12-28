// 최소 EXIF 파서 — JPEG(APP1)에서 촬영일시(DateTimeOriginal)와 GPS 좌표만 읽는다.
// 외부 라이브러리 없이 순수 JS로 동작.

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
    if (absOff + 2 > viewEnd) return;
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
    if (start < 0 || start >= end) return null;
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
      if (o + 8 > viewEnd) break;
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

export function parseExifBuffer(arrayBuffer) {
  const buf = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const len = buf.length;
  if (len < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return { found: false, dateTime: null, lat: null, lng: null };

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
        if (res) return { found: true, ...res };
      }
    }
    off += 2 + segLen;
  }
  return { found: false, dateTime: null, lat: null, lng: null };
}

export async function readExifFromFile(file) {
  try {
    const slice = file.slice(0, Math.min(file.size || 0, 512 * 1024));
    const ab = await slice.arrayBuffer();
    return parseExifBuffer(ab);
  } catch {
    return { found: false, dateTime: null, lat: null, lng: null };
  }
}
