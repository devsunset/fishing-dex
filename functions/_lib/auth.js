// Single-user password/PIN auth with HMAC-SHA256 signed HttpOnly cookie session.
import { getCookie, sessionCookie, clearedSessionCookie } from './http.js';

export const SESSION_COOKIE = 'fdx_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64urlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlDecode(str) {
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

export function getPassword(env) {
  return (env && (env.ADMIN_PASSWORD || env.APP_PASSWORD)) || '';
}

export function getSecret(env) {
  return (env && env.SESSION_SECRET) || '';
}

export async function verifyPassword(env, input) {
  const expected = getPassword(env);
  if (!expected) return { ok: false, unconfigured: true };
  if (typeof input !== 'string' || input.length === 0) return { ok: false };
  return { ok: await safeEqual(expected, input) };
}

export async function createSessionToken(env) {
  const secret = getSecret(env);
  if (!secret) throw new Error('SESSION_SECRET_MISSING');
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: 'owner', iat: now, exp: now + SESSION_TTL_SECONDS };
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
    // signatures are fixed-length base64url strings; compare in constant time
    if (expected.length !== sig.length) return null;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
    if (diff !== 0) return null;
    const payload = JSON.parse(dec.decode(b64urlDecode(body)));
    if (!payload || payload.sub !== 'owner') return null;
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
