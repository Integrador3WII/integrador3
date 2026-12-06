const { stat } = require('node:fs/promises');
const path = require('node:path');
const { chromium, firefox } = require('playwright');

async function launchBrowser() {
  const channel = process.env.QA_BROWSER || 'msedge';
  const options = { headless: true };
  return channel === 'firefox' ? firefox.launch(options) : chromium.launch({ ...options, channel });
}

async function serveBuiltPortal(context, url, portal) {
  if (!process.env.QA_PORTALS_STATIC) return;
  const root = path.resolve(process.env.QA_PORTALS_STATIC, portal);
  const origin = new URL(url).origin;
  await context.route(`${origin}/**`, async route => {
    let { pathname } = new URL(route.request().url());
    if (pathname === '/') pathname = '/index.html';
    const file = path.resolve(root, `.${decodeURIComponent(pathname)}`);
    if (!file.startsWith(root + path.sep) || !(await stat(file).catch(() => null))?.isFile()) {
      await route.fulfill({ status: 404, body: 'Fixture asset unavailable' });
      return;
    }
    await route.fulfill({ path: file });
  });
}

module.exports = { launchBrowser, serveBuiltPortal };
