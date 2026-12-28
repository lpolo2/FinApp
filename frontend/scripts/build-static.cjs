const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const build = path.join(root, 'build');
const site = path.join(build, 'site');
// Clean only the known build directory, never source files or a caller path.
if (path.dirname(build) !== root || path.basename(build) !== 'build')
  throw Error('Invalid build path.');
fs.rmSync(build, { recursive: true, force: true });
for (const app of ['landing', 'dashboard']) {
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, 'run', 'build', '--prefix', app],
    { cwd: root, stdio: 'inherit' },
  );
  if (result.status !== 0) process.exit(result.status || 1);
}
fs.mkdirSync(site, { recursive: true });
fs.cpSync(path.join(build, 'landing'), site, { recursive: true });
fs.cpSync(path.join(build, 'dashboard'), path.join(site, 'dashboard'), { recursive: true });
const { socialMetadata } = require('./social-metadata.cjs');
for (const filename of fs.readdirSync(site).filter((name) => name.endsWith('.html'))) {
  const file = path.join(site, filename);
  fs.writeFileSync(
    file,
    socialMetadata(fs.readFileSync(file, 'utf8'), process.env.RENDER_EXTERNAL_URL, filename),
  );
}
fs.mkdirSync(path.join(site, 'static'));
// Publish assets explicitly so source, CSVs and local configuration cannot leak.
for (const asset of ['finapp-circle.svg', 'social-preview.svg', 'social-preview.png'])
  fs.copyFileSync(path.join(root, 'static', asset), path.join(site, 'static', asset));
fs.writeFileSync(path.join(site, 'robots.txt'), 'User-agent: *\nAllow: /\n');
require('./verify-static.cjs');
