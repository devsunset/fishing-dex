// Multi-user auth: PBKDF2-SHA256 password hashing + HMAC-SHA256 signed HttpOnly cookie session.
import { getCookie, sessionCookie, clearedSessionCookie } from './http.js';

export const SESSION_COOKIE = 'fdx_session';
// 브라우저 쿠키 Max-Age 공식 상한(400일) — 로그아웃하기 전까지 사실상 영구 유지.
export const SESSION_TTL_SECONDS = 400 * 24 * 60 * 60; // 400 days (34,560,000s)
// 남은 유효기간이 350일 미만이면 /api/auth/me 에서 슬라이딩 갱신한다(접속마다 재발급 방지).
export const SESSION_REFRESH_THRESHOLD_SECONDS = 350 * 24 * 60 * 60; // 350 days
export const PBKDF2_ITERATIONS = 100000; // ≥ 50,000 (Cloudflare Workers Web Crypto 상한 100,000)
const SALT_BYTES = 16;
const HASH_BYTES = 32;

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64urlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return new Uint8Array(sig);
}

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

// Constant-time comparison over fixed-length digests.
export async function safeEqual(a, b) {
  const da = await sha256(String(a));
  const db = await sha256(String(b));
  let diff = 0;
  for (let i = 0; i < da.length; i++) diff |= da[i] ^ db[i];
  return diff === 0;
}

function timingSafeEqualBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function getSecret(env) {
  return (env && env.SESSION_SECRET) || '';
}

/* ───────────────────────── 비밀번호 (PBKDF2-SHA256) ───────────────────────── */

async function deriveBits(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, HASH_BYTES * 8
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await deriveBits(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64urlEncode(salt)}$${b64urlEncode(hash)}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 50000 || iterations > 100000) return false;
  let salt;
  let expected;
  try {
    salt = b64urlDecode(parts[2]);
    expected = b64urlDecode(parts[3]);
  } catch {
    return false;
  }
  if (!salt.length || expected.length !== HASH_BYTES) return false;
  const actual = await deriveBits(password, salt, iterations);
  return timingSafeEqualBytes(actual, expected);
}

/* ───────────────────────── 세션 토큰 (HMAC-SHA256) ───────────────────────── */

export function shouldRefreshSession(payload) {
  if (!payload || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return false;
  const now = Math.floor(Date.now() / 1000);
  return payload.exp - now < SESSION_REFRESH_THRESHOLD_SECONDS;
}

export async function createSessionToken(env, user) {
  const secret = getSecret(env);
  if (!secret) throw new Error('SESSION_SECRET_MISSING');
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    uid: Number(user.id),
    username: String(user.username),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)));
  const sig = b64urlEncode(await hmac(secret, body));
  return `${body}.${sig}`;
}

export async function verifySessionToken(env, token) {
  const secret = getSecret(env);
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  try {
    const expected = b64urlEncode(await hmac(secret, body));
    if (expected.length !== sig.length) return null;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
    if (diff !== 0) return null;
    const payload = JSON.parse(dec.decode(b64urlDecode(body)));
    if (!payload || !Number.isInteger(payload.uid) || payload.uid <= 0) return null;
    if (typeof payload.username !== 'string' || !payload.username) return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function verifySession(env, request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  return verifySessionToken(env, token);
}

export function buildSessionCookie(request, token) {
  return sessionCookie(request, token, SESSION_TTL_SECONDS);
}

export function buildClearedCookie(request) {
  return clearedSessionCookie(request);
}
