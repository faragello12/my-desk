
import { createHmac } from 'node:crypto';
import { configured, json, methodNotAllowed, protect, redis, sameOrigin, sameSecret, setSession } from '../lib/server.js';

const limitAttempts = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('EXPIRE', KEYS[1], 900) end
  return count
`;

export default async function handler(req, res) {
  protect(res);
  if (req.method !== 'POST' && req.method !== 'DELETE') return methodNotAllowed(res, 'POST, DELETE');
  if (!sameOrigin(req)) return json(res, 403, { error: 'الطلب مرفوض.' });
  if (req.method === 'DELETE') {
    setSession(res, false);
    return json(res, 200, { ok: true });
  }
  if (!configured()) return json(res, 503, { error: 'إعدادات الموقع لسه ناقصة في Vercel.' });

  const password = req.body?.password;
  if (typeof password !== 'string' || !password.length || password.length > 512) {
    return json(res, 400, { error: 'اكتب كلمة المرور.' });
  }
  const ip = req.headers['x-vercel-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
  const key = 'workdesk:login:' + createHmac('sha256', process.env.WORKDESK_SESSION_SECRET).update(ip).digest('hex');
  try {
    const attempts = Number(await redis('EVAL', limitAttempts, '1', key));
    if (attempts > 8) return json(res, 429, { error: 'محاولات كتير. جرّب تاني بعد ١٥ دقيقة.' });
    if (!sameSecret(password, process.env.WORKDESK_PASSWORD)) {
      return json(res, 401, { error: 'كلمة المرور غلط.' });
    }
    await redis('DEL', key);
    setSession(res, true);
    return json(res, 200, { ok: true });
  } catch {
    return json(res, 503, { error: 'الاتصال بقاعدة البيانات متعذّر. جرّب تاني بعد شوية.' });
  }
}
