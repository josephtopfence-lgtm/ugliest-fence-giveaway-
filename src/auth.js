import crypto from 'node:crypto';

const COOKIE = 'tf_admin';
const SESSION_MS = 12 * 60 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const ATTEMPT_LIMIT = 8;

const attempts = new Map();

export function adminLockReason(config) {
  if (!config.adminPassword) return 'unset';
  if (config.adminPassword.length < 12) return 'short';
  return null;
}

export function passwordsMatch(input, expected) {
  if (!expected || expected.length < 12) return false;
  const given = String(input || '');
  if (!given || given.length > 200) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function loginAllowed(ip, nowMs) {
  const row = attempts.get(ip);
  if (!row || nowMs >= row.reset) return true;
  return row.count < ATTEMPT_LIMIT;
}

export function recordLoginFailure(ip, nowMs) {
  const row = attempts.get(ip);
  if (!row || nowMs >= row.reset) {
    attempts.set(ip, { count: 1, reset: nowMs + ATTEMPT_WINDOW_MS });
    return;
  }
  row.count += 1;
}

export function clearLoginFailures(ip) {
  attempts.delete(ip);
}

export function resetLoginAttempts() {
  attempts.clear();
}

export function createSession(secret, nowMs = Date.now()) {
  const payload = {
    exp: nowMs + SESSION_MS,
    csrf: crypto.randomBytes(24).toString('base64url'),
  };
  return { token: sign(payload, secret), csrf: payload.csrf, exp: payload.exp };
}

export function readSession(token, secret, nowMs = Date.now()) {
  if (!secret || secret.length < 12 || !token) return null;
  const parts = String(token).split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!data || typeof data.csrf !== 'string' || typeof data.exp !== 'number') return null;
    if (data.exp <= nowMs) return null;
    return data;
  } catch {
    return null;
  }
}

export function sessionFromRequest(req, secret, nowMs = Date.now()) {
  return readSession(readCookie(req, COOKIE), secret, nowMs);
}

export function cookieHeader(token, req) {
  const secure = req.secure ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_MS / 1000)}${secure}`;
}

export function clearCookieHeader() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function csrfOk(sent, expected) {
  if (!sent || !expected || typeof sent !== 'string' || typeof expected !== 'string') return false;
  const left = Buffer.from(sent);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function sign(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return '';
}
