import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from './router.js';

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function sendError(response, status, code, message) {
  sendJson(response, status, { error: { code, message } });
}

async function readJson(request) {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (!chunks.length) return;
  try {
    request.body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Request body must contain valid JSON');
    error.code = 'BAD_JSON';
    throw error;
  }
}

function safePublicPath(publicDir, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const resolved = path.resolve(publicDir, relative);
  const relativeToPublic = path.relative(publicDir, resolved);
  if (relativeToPublic.startsWith('..') || path.isAbsolute(relativeToPublic)) return null;
  return resolved;
}

export function createApp({ publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public') } = {}) {
  const router = new Router();
  router.get('/health', (_request, response) => sendJson(response, 200, { status: 'ok' }));

  return async function app(request, response) {
    try {
      await readJson(request);
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (await router.handle(request, response)) return;

      if (pathname.startsWith('/api/')) {
        sendError(response, 404, 'NOT_FOUND', 'Route not found');
        return;
      }

      const filePath = safePublicPath(path.resolve(publicDir), decodeURIComponent(pathname));
      if (!filePath) {
        sendError(response, 404, 'NOT_FOUND', 'File not found');
        return;
      }
      try {
        const fileStats = await stat(filePath);
        if (!fileStats.isFile()) throw new Error('Not a file');
        const content = await readFile(filePath);
        response.writeHead(200, { 'content-type': MIME_TYPES[path.extname(filePath)] ?? 'application/octet-stream' });
        response.end(content);
      } catch {
        sendError(response, 404, 'NOT_FOUND', 'File not found');
      }
    } catch (error) {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      if (error.code === 'BAD_JSON') {
        sendError(response, 400, error.code, error.message);
        return;
      }
      sendError(response, 500, 'INTERNAL_ERROR', 'Internal server error');
    }
  };
}
