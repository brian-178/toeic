// 在同一個 Wi-Fi 內用手機試用：node tools/serve.mjs [連接埠]
// 只提供網頁需要的檔案（唯讀），並支援 iPhone 播放音檔需要的 Range 請求。
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv[2]) || 8930;
const DIRS = new Set(['audio', 'css', 'data', 'icons', 'images', 'js']);
const FILES = new Set(['index.html', 'manifest.webmanifest', 'sw.js']);
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

createServer((req, res) => {
  const end = (code, head = {}) => { res.writeHead(code, head); res.end(); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return end(405);
  let p;
  try { p = normalize(decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); } catch { return end(400); }
  const top = p.split(sep);
  if (p.includes('\0') || top.includes('..') || !(top.length === 1 ? FILES.has(p) : DIRS.has(top[0]))) return end(404);
  const file = join(ROOT, p);
  let st;
  try { st = statSync(file); } catch { return end(404); }
  if (!st.isFile()) return end(404);
  const head = { 'Content-Type': TYPE[extname(p)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  let a = 0, b = st.size - 1, code = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(+m[2], b); } else a = Math.max(0, st.size - +m[2]);
    if (a > b) return end(416, { 'Content-Range': `bytes */${st.size}` });
    code = 206; head['Content-Range'] = `bytes ${a}-${b}/${st.size}`;
  }
  head['Content-Length'] = b - a + 1;
  res.writeHead(code, head);
  if (req.method === 'HEAD') return res.end();
  createReadStream(file, { start: a, end: b }).on('error', () => res.destroy()).pipe(res);
}).listen(PORT, '0.0.0.0', () => {
  for (const [name, list] of Object.entries(networkInterfaces())) for (const i of list) if (i.family === 'IPv4' && !i.internal) console.log(`${name}: http://${i.address}:${PORT}/`);
});
