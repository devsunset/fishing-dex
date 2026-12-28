// User payload validation + DB helpers shared by auth routes.
import { verifyPassword } from './auth.js';

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;
export const DISPLAY_NAME_MAX = 20;

export function normalizeUsername(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function cleanDisplayName(raw) {
  if (raw == null) return '';
  if (typeof raw !== 'string') return null;
  return raw.trim().replace(/\s+/g, ' ');
}

/** users 행 → API 응답용 (비밀번호 해시 절대 포함 금지) */
export function userToClient(row) {
  return {
    id: Number(row.id),
    username: row.username,
    display_name: row.display_name,
    role: row.role === 'admin' ? 'admin' : 'user',
    show_in_ranking: Number(row.show_in_ranking) === 1,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

export const USER_PUBLIC_COLUMNS = 'id, username, display_name, role, show_in_ranking, created_at, updated_at';

export async function getUserById(env, id) {
  const row = await env.DB.prepare(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ?`
  ).bind(id).first();
  return row || null;
}

export async function getPasswordHashById(env, id) {
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(id).first();
  return row ? row.password_hash : null;
}

/** @returns {{ok:true, value:{username,display_name,password}} | {ok:false, error:string, field:string}} */
export function parseRegisterPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: '요청 형식이 올바르지 않습니다.', field: 'body' };
  }
  const username = normalizeUsername(body.username);
  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      field: 'username',
      error: '아이디는 영문 소문자·숫자·밑줄(_) 3~20자로 입력해 주세요.',
    };
  }
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < PASSWORD_MIN) {
    return { ok: false, field: 'password', error: `비밀번호는 ${PASSWORD_MIN}자 이상 입력해 주세요.` };
  }
  if (password.length > PASSWORD_MAX) {
    return { ok: false, field: 'password', error: `비밀번호는 ${PASSWORD_MAX}자 이내로 입력해 주세요.` };
  }
  const cleaned = cleanDisplayName(body.display_name);
  if (cleaned === null) {
    return { ok: false, field: 'display_name', error: '닉네임은 문자열로 입력해 주세요.' };
  }
  if (cleaned.length > DISPLAY_NAME_MAX) {
    return { ok: false, field: 'display_name', error: `닉네임은 ${DISPLAY_NAME_MAX}자 이내로 입력해 주세요.` };
  }
  return {
    ok: true,
    value: {
      username,
      password,
      display_name: cleaned || username,
    },
  };
}

/** @returns {{ok:true, value:{display_name?:string, show_in_ranking?:boolean}} | {ok:false, error:string, field:string}} */
export function parseProfilePatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: '요청 형식이 올바르지 않습니다.', field: 'body' };
  }
  const value = {};
  if (body.display_name !== undefined) {
    const cleaned = cleanDisplayName(body.display_name);
    if (cleaned === null) return { ok: false, field: 'display_name', error: '닉네임은 문자열로 입력해 주세요.' };
    if (!cleaned) return { ok: false, field: 'display_name', error: '닉네임을 입력해 주세요.' };
    if (cleaned.length > DISPLAY_NAME_MAX) {
      return { ok: false, field: 'display_name', error: `닉네임은 ${DISPLAY_NAME_MAX}자 이내로 입력해 주세요.` };
    }
    value.display_name = cleaned;
  }
  if (body.show_in_ranking !== undefined) {
    const v = body.show_in_ranking;
    if (v === true || v === 1 || v === '1' || v === 'true') value.show_in_ranking = true;
    else if (v === false || v === 0 || v === '0' || v === 'false') value.show_in_ranking = false;
    else return { ok: false, field: 'show_in_ranking', error: 'show_in_ranking 값이 올바르지 않습니다.' };
  }
  if (Object.keys(value).length === 0) {
    return { ok: false, error: '변경할 내용이 없습니다.', field: 'body' };
  }
  return { ok: true, value };
}

/** @returns {{ok:true, value:{current_password, new_password}} | {ok:false, error:string, field:string}} */
export function parsePasswordChange(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: '요청 형식이 올바르지 않습니다.', field: 'body' };
  }
  const current = typeof body.current_password === 'string' ? body.current_password : '';
  const next = typeof body.new_password === 'string' ? body.new_password : '';
  if (!current) return { ok: false, field: 'current_password', error: '현재 비밀번호를 입력해 주세요.' };
  if (next.length < PASSWORD_MIN) {
    return { ok: false, field: 'new_password', error: `새 비밀번호는 ${PASSWORD_MIN}자 이상 입력해 주세요.` };
  }
  if (next.length > PASSWORD_MAX) {
    return { ok: false, field: 'new_password', error: `새 비밀번호는 ${PASSWORD_MAX}자 이내로 입력해 주세요.` };
  }
  return { ok: true, value: { current_password: current, new_password: next } };
}

export async function checkCurrentPassword(env, userId, password) {
  const hash = await getPasswordHashById(env, userId);
  if (!hash) return false;
  return verifyPassword(password, hash);
}
