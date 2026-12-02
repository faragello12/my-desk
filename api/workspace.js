
import { configured, hasSession, json, methodNotAllowed, protect, redis, sameOrigin } from '../lib/server.js';

const workspaceKey = 'workdesk:workspace:v1';
const maxBytes = 1024 * 1024;
const sections = ['clients', 'projects', 'tasks', 'campaigns', 'templates'];
const textFields = {
  clients: ['company', 'email', 'phone', 'status', 'notes'],
  projects: ['clientId', 'templateId', 'status', 'stage', 'due', 'notes'],
  tasks: ['projectId', 'status', 'priority', 'due', 'notes'],
  campaigns: ['clientId', 'projectId', 'channel', 'status', 'start', 'end', 'notes'],
  templates: ['type', 'duration', 'notes']
};
const numberFields = {
  clients: [], projects: ['progress', 'budget'], tasks: [],
  campaigns: ['budget', 'spend', 'revenue'], templates: ['price']
};
const saveIfCurrent = `
  local current = tonumber(redis.call('HGET', KEYS[1], 'version') or '0')
  if current ~= tonumber(ARGV[1]) then return -1 end
  local nextVersion = current + 1
  redis.call('HSET', KEYS[1], 'version', nextVersion, 'records', ARGV[2])
  return nextVersion
`;

function validRecords(records) {
  return records && typeof records === 'object' && !Array.isArray(records) &&
    Object.keys(records).length === sections.length &&
    sections.every(section => {
      const rows = records[section];
      if (!Array.isArray(rows) || rows.length > 5000) return false;
      const ids = new Set();
      return rows.every(row => {
        if (!row || typeof row.id !== 'string' || !row.id || row.id.length > 100 ||
            ids.has(row.id) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 140) return false;
        ids.add(row.id);
        return textFields[section].every(field => typeof row[field] === 'string' && row[field].length <= 8000) &&
          numberFields[section].every(field => Number.isFinite(row[field]) && row[field] >= 0 &&
            row[field] <= (field === 'progress' ? 100 : 1000000000)) &&
          (row.example === undefined || typeof row.example === 'boolean');
      });
    });
}

export default async function handler(req, res) {
  protect(res);
  if (req.method !== 'GET' && req.method !== 'PUT') return methodNotAllowed(res, 'GET, PUT');
  if (!configured()) return json(res, 503, { error: 'إعدادات الموقع لسه ناقصة في Vercel.' });
  if (!hasSession(req)) return json(res, 401, { error: 'سجّل الدخول من جديد.' });
  if (req.method === 'PUT' && !sameOrigin(req)) return json(res, 403, { error: 'الطلب مرفوض.' });

  try {
    if (req.method === 'GET') {
      const [version, data] = await redis('HMGET', workspaceKey, 'version', 'records');
      return json(res, 200, { version: Number(version || 0), records: data === null ? null : JSON.parse(data) });
    }
    const { version, records } = req.body || {};
    if (!Number.isSafeInteger(version) || version < 0 || !validRecords(records)) {
      return json(res, 400, { error: 'فيه بيانات غير صالحة. راجع المدخلات وحاول تاني.' });
    }
    const data = JSON.stringify(records);
    if (Buffer.byteLength(data) > maxBytes) {
      return json(res, 413, { error: 'حجم البيانات تعدّى الحد المسموح للوحة.' });
    }
    const nextVersion = await redis('EVAL', saveIfCurrent, '1', workspaceKey, String(version), data);
    if (nextVersion === -1) {
      return json(res, 409, { error: 'البيانات اتحدّثت من جهاز تاني. انسخ تعديلك، حدّث الصفحة، وحاول تاني.' });
    }
    return json(res, 200, { version: nextVersion });
  } catch {
    return json(res, 503, { error: 'الاتصال بقاعدة البيانات متعذّر. جرّب تاني بعد شوية.' });
  }
}
