const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { browserLaunchArgs, waitForBrowserPort } = require('../../scripts/browser-launch.cjs');

test('the non-root Linux Actions browser supports runner sandbox and shared-memory restrictions', () => {
  const args = browserLaunchArgs('/tmp/demo-profile', {
    platform: 'linux',
    githubActions: true,
    uid: 1001,
  });
  assert.ok(args.includes('--no-sandbox'));
  assert.ok(args.includes('--disable-dev-shm-usage'));
  assert.equal(args.at(-1), 'about:blank');
});

test('normal non-root development browsers keep their sandbox', () => {
  for (const platform of ['linux', 'darwin', 'win32']) {
    assert.ok(
      !browserLaunchArgs('demo-profile', {
        platform,
        githubActions: false,
        uid: 1001,
      }).includes('--no-sandbox'),
    );
  }
});

test('an early browser crash reports its exit status and stderr', async () => {
  const child = new EventEmitter();
  child.stderr = new PassThrough();
  const startup = waitForBrowserPort(child, __dirname, { timeoutMs: 2000 });
  child.stderr.write('No usable sandbox!');
  child.emit('exit', 1, null);
  await assert.rejects(startup, /code 1[\s\S]*No usable sandbox!/);
  child.stderr.end();
});

test('a missing browser executable reports the spawn error without waiting for a timeout', async () => {
  const child = new EventEmitter();
  const startup = waitForBrowserPort(child, __dirname, { timeoutMs: 2000 });
  child.emit('error', new Error('spawn chrome ENOENT'));
  await assert.rejects(startup, /Could not launch headless browser: spawn chrome ENOENT/);
});

test('a successful launcher handoff still waits for the browser debugging port', async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'finapp-port-test-'));
  const portFile = path.join(profile, 'DevToolsActivePort');
  try {
    const child = new EventEmitter();
    const startup = waitForBrowserPort(child, profile, { timeoutMs: 2000 });
    child.emit('exit', 0, null);
    fs.writeFileSync(portFile, '9222\n/devtools/browser/example\n');
    assert.equal(await startup, '9222');
  } finally {
    fs.rmSync(portFile, { force: true });
    fs.rmdirSync(profile);
  }
});
