const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../build/site');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain',
  '.woff2': 'font/woff2',
};
// Mirror the Blueprint headers during local verification.
const config = fs.readFileSync(path.resolve(__dirname, '../../render.yaml'), 'utf8');
const headers = Object.fromEntries(
  [...config.matchAll(/name: ([\w-]+)\r?\n\s+value: (.+)/g)].map(([, name, value]) => [
    name,
    value.replace(/^"|"$/g, ''),
  ]),
);
const pages = new Set(['features', 'how-it-works', 'scenarios', 'faq']);
function createPreviewServer() {
  return http.createServer((request, response) => {
    for (const [key, value] of Object.entries(headers)) response.setHeader(key, value);
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405);
      response.end();
      return;
    }
    let name;
    try {
      name = decodeURIComponent(new URL(request.url, 'http://preview.invalid').pathname);
    } catch {
      response.writeHead(400);
      response.end();
      return;
    }
    if (name === '/dashboard') {
      response.writeHead(301, { Location: '/dashboard/' });
      response.end();
      return;
    }
    if (name === '/') name = '/index.html';
    else if (pages.has(name.slice(1))) name += '.html';
    else if (name.startsWith('/dashboard/') && !path.extname(name)) name = '/dashboard/index.html';
    let file = path.resolve(root, '.' + name);
    if (!file.startsWith(root + path.sep)) {
      response.writeHead(403);
      response.end();
      return;
    }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.statusCode = 404;
      file = path.join(root, '404.html');
    }
    response.setHeader('Content-Type', mime[path.extname(file)] ?? 'application/octet-stream');
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    fs.createReadStream(file).pipe(response);
  });
}
module.exports = { createPreviewServer };
if (require.main === module) {
  const port = Number(process.env.PORT) || 8080;
  createPreviewServer().listen(port, '127.0.0.1', () =>
    console.log(`FinApp static demo: http://127.0.0.1:${port}`),
  );
}
