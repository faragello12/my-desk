
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const cookieName = '__Host-workdesk';
const sessionAge = 7 * 24 * 60 * 60;
const securityHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
};

export function protect(res) {
  for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value);
}

export function json(res, status, data) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.statusCode = status;
  return res.end(JSON.stringify(data));
}

export function methodNotAllowed(res, allow) {
  res.setHeader('Allow', allow);
  return json(res, 405, { error: 'طريقة الطلب غير مدعومة.' });
}

export function configured() {
  const env = process.env;
  return env.WORKDESK_PASSWORD?.length >= 12 &&
    env.WORKDESK_SESSION_SECRET?.length >= 32 &&
    env.UPSTASH_REDIS_REST_URL?.startsWith('https://') &&
    Boolean(env.UPSTASH_REDIS_REST_TOKEN);
}

export function sameOrigin(req) {
  const host = req.headers.host;
  return Boolean(host && req.headers.origin === 'https://' + host);
}

export function sameSecret(left, right) {
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function sign(payload) {
  return createHmac('sha256', process.env.WORKDESK_SESSION_SECRET)
    .update('workdesk-session\0')
    .update(process.env.WORKDESK_PASSWORD)
    .update('\0')
    .update(payload)
    .digest('base64url');
}

export function hasSession(req) {
  if (!configured()) return false;
  const cookie = req.headers.cookie?.split(';').map(value => value.trim())
    .find(value => value.startsWith(cookieName + '='));
  const token = cookie?.slice(cookieName.length + 1);
  if (!token || !/^\d{10}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const [expiry, nonce, signature] = token.split('.');
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  return sameSecret(signature, sign(expiry + '.' + nonce));
}

export function setSession(res, active) {
  const value = active ? [Math.floor(Date.now() / 1000) + sessionAge, randomBytes(16).toString('base64url')].join('.') : '';
  const token = active ? value + '.' + sign(value) : '';
  res.setHeader('Set-Cookie', cookieName + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + (active ? sessionAge : 0));
}

export async function redis(...command) {
  const response = await fetch(process.env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, ''), {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.UPSTASH_REDIS_REST_TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('Redis request failed');
  const body = await response.json();
  if (body.error || !Object.hasOwn(body, 'result')) throw new Error('Redis command failed');
  return body.result;
}
