import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The server that hands P.AI 3 to the app's window, on 127.0.0.1 only.
 *
 * Why HTTP and not a custom protocol: the app keeps everything in IndexedDB, the
 * local AI keeps its models in the Cache API and runs on WebGPU, and all of that
 * wants a secure origin. http://127.0.0.1:<port> is one, and it is how the web
 * version already runs. The port is fixed on purpose: storage is per origin, and a
 * new port means an empty app.
 *
 * Only the app's window gets in: every request needs the `X-Pai3-Token` header,
 * which Electron adds by itself to the window's requests (`session.webRequest`) and
 * which changes on every launch. Anyone opening http://127.0.0.1:<port> in a
 * browser gets 403. The `Host` is checked too (DNS rebinding).
 *
 * It serves only the built app (`dist/`), never the project folder.
 */

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

/** The file a URL path points to inside `root`, or null when it must not be served. */
export function publicFile(root, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(String(urlPath).split('?')[0].split('#')[0]);
  } catch {
    return null;
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.includes('\0') || rel.includes('\\')) return null;
  const parts = rel.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  // no "..", no "." and no hidden files (.git, .env and the like)
  if (parts.some((p) => p === '..' || p === '.' || p.startsWith('.') || p.includes(':'))) return null;
  const abs = path.join(root, ...parts);
  if (!abs.startsWith(root + path.sep)) return null;
  return abs;
}

export function createStaticServer({ root, port, token }) {
  const rootAbs = path.resolve(root);
  const rightHost = `127.0.0.1:${port}`;
  const expected = Buffer.from(String(token));

  function refuse(res, code, text) {
    res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(text);
  }

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(res, 405, 'Método não permitido');
    if ((req.headers.host || '').toLowerCase() !== rightHost) return refuse(res, 403, 'Host recusado');
    const got = Buffer.from(String(req.headers['x-pai3-token'] || ''));
    if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) {
      return refuse(res, 403, 'Só a janela do app entra aqui.');
    }
    const file = publicFile(rootAbs, req.url || '/');
    if (!file) return refuse(res, 404, 'Não achei');
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return refuse(res, 404, 'Não achei');
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st.size,
        // No cache: the installed app changes version and the window must get the new files.
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  });

  return {
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => {
          server.off('error', reject);
          resolve();
        });
      });
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
