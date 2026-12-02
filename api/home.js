import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { configured, hasSession, methodNotAllowed, protect } from '../lib/server.js';

export default async function handler(req, res) {
  protect(res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, 'GET, HEAD');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.statusCode = configured() ? 200 : 503;
  if (req.method === 'HEAD') return res.end();
  const filename = hasSession(req) ? 'workdesk.html' : 'login.html';
  return res.end(await readFile(join(process.cwd(), 'private', filename), 'utf8'));
}
