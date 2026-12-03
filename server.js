const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 5173;
const ROOT = __dirname;
const PHOTO_DIR = path.join(ROOT, 'photos');
const MANIFEST_PATH = path.join(PHOTO_DIR, 'manifest.json');

if (!fs.existsSync(PHOTO_DIR)) fs.mkdirSync(PHOTO_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
};

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']);
const EXT_BY_TYPE = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/bmp': '.bmp',
};
const MAX_UPLOAD = 25 * 1024 * 1024;

function sendJSON(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readManifest() {
  try {
    const data = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    return Array.isArray(data.photos) ? data.photos : [];
  } catch {
    return [];
  }
}

function manifestKey(item) {
  if (item.file) return item.file;
  try {
    return decodeURIComponent(String(item.url || '').split('/').pop());
  } catch {
    return String(item.url || '');
  }
}

function listPhotos() {
  const blessings = new Map(readManifest().map((item) => [manifestKey(item), item.blessing || '']));
  return fs.readdirSync(PHOTO_DIR)
    .filter((name) => IMAGE_EXT.has(path.extname(name).toLowerCase()))
    .sort()
    .map((name) => ({
      name: name.replace(/\.[^.]+$/, ''),
      file: name,
      url: '/photos/' + encodeURIComponent(name),
      blessing: blessings.get(name) || '',
    }));
}

function writeManifest() {
  const photos = listPhotos().map((item) => ({
    name: item.name,
    url: 'photos/' + item.file,
    blessing: item.blessing || '',
  }));
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify({ photos }, null, 2) + '\n');
}

function photoPathFromURL(value) {
  if (typeof value !== 'string' || !value.startsWith('/photos/')) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const filePath = path.resolve(ROOT, '.' + decoded);
  if (path.dirname(filePath) !== PHOTO_DIR) return null;
  return filePath;
}

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    urlPath = req.url || '/';
  }
  if (urlPath === '/') urlPath = '/index.html';

  // 目录里的照片列表
  if (urlPath === '/api/photos' && req.method === 'GET') {
    sendJSON(res, 200, { photos: listPhotos() });
    return;
  }

  // 上传：请求体直接是图片二进制，服务端命名后写入 photos/
  if (urlPath === '/api/upload' && req.method === 'POST') {
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = EXT_BY_TYPE[type] || '.png';
    const name = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`;
    const chunks = [];
    let size = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_UPLOAD) {
        aborted = true;
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', () => {
      if (!res.headersSent) sendJSON(res, 500, { error: 'upload failed' });
    });
    req.on('end', () => {
      if (aborted) return;
      fs.writeFile(path.join(PHOTO_DIR, name), Buffer.concat(chunks), (err) => {
        if (err) {
          sendJSON(res, 500, { error: 'save failed' });
          return;
        }
        writeManifest();
        sendJSON(res, 200, { name: name.replace(/\.[^.]+$/, ''), url: '/photos/' + name });
      });
    });
    return;
  }

  // 保存照片的明信片祝福语（同步写入 manifest.json）
  if (urlPath === '/api/photo/blessing' && req.method === 'POST') {
    const params = new URL(req.url || '/', 'http://localhost').searchParams;
    const filePath = photoPathFromURL(params.get('url'));
    if (!filePath) {
      sendJSON(res, 403, { error: 'invalid path' });
      return;
    }
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('error', () => sendJSON(res, 500, { error: 'read failed' }));
    req.on('end', () => {
      const blessing = Buffer.concat(chunks).toString('utf8').slice(0, 200);
      const manifest = readManifest();
      const file = path.basename(filePath);
      let entry = manifest.find((item) => manifestKey(item) === file);
      if (!entry) {
        entry = { name: file.replace(/\.[^.]+$/, ''), url: 'photos/' + file };
        manifest.push(entry);
      }
      entry.blessing = blessing;
      manifest.sort((a, b) => manifestKey(a).localeCompare(manifestKey(b)));
      fs.writeFileSync(MANIFEST_PATH, JSON.stringify({ photos: manifest }, null, 2) + '\n');
      sendJSON(res, 200, { ok: true, blessing });
    });
    return;
  }

  // 删除：同步删除 photos/ 里的文件
  if (urlPath === '/api/photo' && req.method === 'DELETE') {
    const params = new URL(req.url || '/', 'http://localhost').searchParams;
    const filePath = photoPathFromURL(params.get('url'));
    if (!filePath) {
      sendJSON(res, 403, { error: 'invalid path' });
      return;
    }
    fs.unlink(filePath, (err) => {
      if (err && err.code !== 'ENOENT') {
        sendJSON(res, 500, { error: 'delete failed' });
        return;
      }
      writeManifest();
      sendJSON(res, 200, { ok: true });
    });
    return;
  }

  const filePath = path.resolve(ROOT, '.' + urlPath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

writeManifest();

server.listen(PORT, () => {
  console.log(`Christmas Tree MAX running at http://localhost:${PORT}`);
  console.log(`photos/ 目录已有 ${listPhotos().length} 张图片`);
});
