const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn, execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { createPreviewServer } = require('./preview-static.cjs');
const { browserRuntime } = require('./qa/browser-runtime.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const server = createPreviewServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const candidates =
    process.platform === 'win32'
      ? [
          'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
          'C:/Program Files/Google/Chrome/Application/chrome.exe',
          'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
        ]
      : ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'];
  const browser = candidates.find((p) =>
    process.platform === 'win32'
      ? fs.existsSync(p)
      : (() => {
          try {
            execFileSync('which', [p], { stdio: 'ignore' });
            return true;
          } catch {
            return false;
          }
        })(),
  );
  if (!browser) throw Error('Chrome or Edge is required for browser checks.');
  const scratch = path.resolve(__dirname, '../build/qa');
  fs.mkdirSync(scratch, { recursive: true });
  const profile = fs.mkdtempSync(path.join(scratch, 'finapp-demo-browser-'));
  const child = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--disable-background-networking',
      '--disable-default-apps',
      ...(process.platform !== 'win32' && process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true },
  );
  let ws, call;
  try {
    let port;
    for (let i = 0; i < 100; i++) {
      try {
        port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
        break;
      } catch {}
      await sleep(100);
    }
    if (!port) throw Error('Headless browser did not start.');
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let sequence = 0;
    const pending = new Map(),
      errors = [],
      requests = [],
      downloads = [];
    call = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id) {
        const p = pending.get(m.id);
        if (p) {
          pending.delete(m.id);
          m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result);
        }
      } else if (m.method === 'Runtime.exceptionThrown')
        errors.push(
          m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text,
        );
      else if (m.method === 'Network.requestWillBeSent') requests.push(m.params);
      else if (m.method === 'Browser.downloadWillBegin') downloads.push(m.params);
    });
    await call('Page.enable');
    await call('Runtime.enable');
    await call('Network.enable');
    await call('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__demoNetwork=[];window.__demoViolations=[];document.addEventListener('securitypolicyviolation',e=>window.__demoViolations.push(e.violatedDirective+':'+e.blockedURI));for(const key of ['fetch','WebSocket','EventSource']){window[key]=function(){window.__demoNetwork.push(key);throw Error('Unexpected network operation: '+key);};}const open=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(){window.__demoNetwork.push('XHR');throw Error('Unexpected XHR');};navigator.sendBeacon=function(){window.__demoNetwork.push('beacon');return false;};`,
    });
    const runtime = browserRuntime(call);
    const evaluate = (expression) => runtime.evaluate(expression);
    async function until(expression, timeout = 12000) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await runtime.test(expression)) return;
        await sleep(80);
      }
      throw Error(
        'Timed out: ' +
          expression +
          '\n' +
          (await evaluate('document.body.innerText.slice(-3500)')),
      );
    }
    async function navigate(route) {
      await call('Page.navigate', { url: base + route });
      await until('document.readyState === "complete"');
    }
    async function click(text, selector = 'button') {
      await runtime.invoke(
        (label, tag) => {
          const button = [...document.querySelectorAll(tag)].find(
            (b) =>
              b.getAttribute('aria-label') === label ||
              b.textContent.trim() === label ||
              b.textContent.trim().endsWith(label),
          );
          if (!button) throw Error('Missing control: ' + label);
          button.click();
        },
        text,
        selector,
      );
    }
    async function checkSafe() {
      assert.equal(
        await evaluate(
          'document.querySelectorAll(\'input[type="file"],a[download],input[type="password"]\').length',
        ),
        0,
      );
      assert.deepEqual(await evaluate('window.__demoNetwork'), []);
      assert.deepEqual(await evaluate('window.__demoViolations'), []);
      assert.equal(
        await evaluate(
          '[...document.querySelectorAll("a")].some(a=>/\\/(login|registration|verify)(\\b|\\/)/.test(a.pathname))',
        ),
        false,
      );
    }
    // Render a PNG social preview once from the local vector source.
    if (process.argv.includes('--capture-preview')) {
      await call('Emulation.setDeviceMetricsOverride', {
        width: 1200,
        height: 630,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await navigate('/static/social-preview.svg');
      const shot = await call('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
      });
      fs.writeFileSync(
        path.resolve(__dirname, '../static/social-preview.png'),
        Buffer.from(shot.data, 'base64'),
      );
      console.log('Created 1200×630 local social-preview.png');
      return;
    }
    await call('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const route of ['/', '/features', '/how-it-works', '/scenarios', '/faq']) {
      await navigate(route);
      await until('document.querySelector("main")');
      await checkSafe();
    }
    for (const route of ['/login', '/registration', '/verify', '/api/v1/auth/session'])
      assert.equal((await fetch(base + route)).status, 404);
    await navigate('/dashboard/?demo=false&profile=2');
    await until(
      'document.body.innerText.includes("Mid-Career Family") && document.body.innerText.includes("Financial overview")',
    );
    await checkSafe();
    for (const tab of [
      'Node Graph',
      'Cash flow',
      'Budgeting',
      'Investments',
      'Scenario guide',
      'Simulation History',
    ]) {
      await click(tab);
      await sleep(500);
      await checkSafe();
      assert.ok(
        !(await evaluate('document.body.innerText')).includes('Unable to load financial data'),
      );
      if (tab === 'Investments')
        await until(
          'document.querySelector(".trading-chart") || document.querySelectorAll("svg").length > 5',
        );
      if (tab === 'Scenario guide') {
        await click('Compare scenarios');
        await until('document.body.innerText.includes("Baseline")');
        await checkSafe();
      }
      console.log('Verified tab: ' + tab);
    }
    await click('Overview');
    for (const id of ['1', '2', '3']) {
      await runtime.invoke((value) => {
        const select = document.getElementById('profile');
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }, id);
      await sleep(400);
      await checkSafe();
      assert.ok(!(await evaluate('document.body.innerText.includes("Retry loading")')));
    }
    await runtime.invoke(() => {
      const select = document.getElementById('profile');
      select.value = '1';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await sleep(300);
    await click('Node Graph');
    await until('document.querySelector(\'[aria-label="Select all nodes"]\')');
    await click('Add node');
    await until('document.querySelector(\'[aria-label="Close node editor"]\')');
    await runtime.invoke(() => {
      const input = document.querySelector('aside form input[maxlength="100"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
        input,
        'Portfolio demo node',
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(100);
    await click('Apply to scenario');
    await until('document.body.innerText.includes("Portfolio demo node")');
    await checkSafe();
    await click('Select all nodes');
    // Bottom selection controls offer each of the three supported models.
    for (const label of ['Monte Carlo', 'Markov regimes', 'Debt payoff']) {
      await runtime.invoke((label) => {
        const b = [...document.querySelectorAll('button')].find(
          (b) => b.textContent.includes(label) && b.textContent.includes('↗'),
        );
        if (!b) throw Error('Missing simulation ' + label);
        if (b.disabled) throw Error('Disabled simulation ' + label);
        b.click();
      }, label);
      await until('document.querySelector(\'[role="dialog"]\')');
      await until(
        'document.querySelector(\'[role="dialog"] [aria-label="Save simulation run"] button\') && !document.querySelector(\'[role="dialog"] [aria-label="Save simulation run"] button\').disabled',
      );
      await checkSafe();
      await click('Save simulation');
      await until(
        'document.querySelector(\'[role="dialog"]\').innerText.includes("Saved. Find this forecast")',
      );
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
      await until('!document.querySelector(\'[role="dialog"]\')');
      console.log('Verified simulation: ' + label);
    }
    await click('Simulation History');
    await until(
      'document.body.innerText.includes("Monte Carlo") && document.body.innerText.includes("Debt payoff")',
    );
    await checkSafe();
    await click('Reset demo');
    await until('document.body.innerText.includes("Financial overview")');
    await checkSafe();
    await call('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await sleep(150);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth+2'));
    const out = path.resolve(__dirname, '../build/qa');
    fs.mkdirSync(out, { recursive: true });
    const shot = await call('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    });
    fs.writeFileSync(path.join(out, 'demo-mobile.png'), Buffer.from(shot.data, 'base64'));
    assert.deepEqual(errors, []);
    assert.deepEqual(downloads, []);
    const forbidden = requests.filter(
      (r) => !r.request.url.startsWith(base) && !r.request.url.startsWith('data:'),
    );
    assert.deepEqual(forbidden, []);
    assert.ok(!requests.some((r) => /\/api\/|\/demo\//.test(r.request.url)));
    console.log(
      `Browser checks passed: landing pages, tabs, profiles, forecasts, reset and mobile layout; ${requests.length} static requests, zero data requests or downloads.`,
    );
  } finally {
    if (call) await call('Browser.close').catch(() => {});
    ws?.close();
    child.kill();
    server.close();
    if (
      path.dirname(profile) === scratch &&
      path.basename(profile).startsWith('finapp-demo-browser-')
    ) {
      await sleep(400);
      try {
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        console.warn(
          'Browser scratch folder is still locked; it is outside the publish directory.',
        );
      }
    }
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
