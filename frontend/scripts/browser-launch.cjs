const fs = require('node:fs');
const path = require('node:path');

function browserLaunchArgs(
  profile,
  {
    platform = process.platform,
    githubActions = process.env.GITHUB_ACTIONS === 'true',
    uid = process.getuid?.(),
  } = {},
) {
  return [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--disable-background-networking',
    '--disable-default-apps',
    // The disposable Linux CI browser visits only our loopback preview. Ubuntu's
    // runner can restrict Chromium user namespaces even for a non-root account.
    ...(platform === 'linux' && (githubActions || uid === 0) ? ['--no-sandbox'] : []),
    ...(platform === 'linux' ? ['--disable-dev-shm-usage'] : []),
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ];
}

async function waitForBrowserPort(child, profile, { timeoutMs = 30000 } = {}) {
  let stderr = '';
  let failure;
  let exitStatus = '';
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk) => {
    stderr = (stderr + chunk).slice(-8000);
  });
  child.once('error', (error) => {
    failure = `Could not launch headless browser: ${error.message}`;
  });
  child.once('exit', (code, signal) => {
    exitStatus = `Browser launcher exited (code ${code}, signal ${signal}).`;
    // Windows browser launchers can hand off to the browser and exit successfully
    // before DevToolsActivePort is written. Keep waiting for that process.
    if (code !== 0 || signal) failure = exitStatus;
  });
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (failure) throw new Error(`${failure}\n${stderr.trim()}`.trim());
    try {
      const port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      if (/^\d+$/.test(port) && Number(port) > 0 && Number(port) <= 65535) return port;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(
    `Headless browser did not start within ${timeoutMs} ms. ${exitStatus}\n${stderr.trim()}`.trim(),
  );
}

module.exports = { browserLaunchArgs, waitForBrowserPort };
