const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../build/site');
function files(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const built = files(root);
for (const file of built) {
  if (
    !/\.(html|css|js|svg|png|txt|woff2?)$/.test(file) ||
    /(?:login|registration|verify|password-reset|google-signin)\.(?:js|html)$/.test(file)
  )
    throw Error(`Unexpected published file: ${path.relative(root, file)}`);
  if (/\.(html|js|css)$/.test(file)) {
    const text = fs.readFileSync(file, 'utf8');
    if (
      /accounts\.google\.com|\/api\/v1\/auth|createObjectURL|\.download\s*=|VITE_API_URL|localhost:|127\.0\.0\.1:/.test(
        text,
      )
    )
      throw Error(`Unsafe feature in built output: ${path.relative(root, file)}`);
    if (
      file.endsWith('.html') &&
      /type=["']file["']|<a\b[^>]*\sdownload(?:[\s=>])|href=["']\/(?:login|registration|verify)(?:["'?/])|<script[^>]+src=["']https?:/i.test(
        text,
      )
    )
      throw Error(`Unexpected control in ${file}`);
  }
}
console.log(
  `Verified ${built.length} static files; no authentication, file transfers, or backend configuration published.`,
);
