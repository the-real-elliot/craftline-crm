import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ensureBrowser } = require('@remotion/renderer');
const puppeteer = require('puppeteer-core');

const OUT_DIR = path.resolve(process.cwd(), '..', 'out');
const CAPTURES_DIR = path.resolve(process.cwd(), 'public', 'captures');
fs.mkdirSync(CAPTURES_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(OUT_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath) && fs.existsSync(filePath + '.html')) {
        filePath += '.html';
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function main() {
  const { server, port } = await startStaticServer();
  const browserInfo = await ensureBrowser();
  const executablePath = browserInfo.path;
  console.log('Using browser:', executablePath);

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 1800));

    // Scroll to #showcase and capture WorkspaceShowcase (Pipeline)
    await page.evaluate(() => {
      document.querySelector('#showcase')?.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise((r) => setTimeout(r, 700));

    const showcaseFrame = await page.$('#showcase .rounded-\\[var\\(--cl-radius-xl\\)\\], #showcase [data-hero="showcase"]');
    if (showcaseFrame) {
      await showcaseFrame.screenshot({ path: path.join(CAPTURES_DIR, 'showcase-pipeline.png') });
      console.log('Captured showcase-pipeline.png');

      // Click Contacts tab inside showcase
      const clickedContacts = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('#showcase button'));
        const target = btns.find((b) => b.textContent?.trim() === 'Contacts');
        if (target) { target.click(); return true; }
        return false;
      });
      if (clickedContacts) {
        await new Promise((r) => setTimeout(r, 450));
        await showcaseFrame.screenshot({ path: path.join(CAPTURES_DIR, 'showcase-contacts.png') });
        console.log('Captured showcase-contacts.png');
      }

      // Click Modules tab inside showcase
      const clickedModules = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('#showcase button'));
        const target = btns.find((b) => b.textContent?.trim() === 'Modules');
        if (target) { target.click(); return true; }
        return false;
      });
      if (clickedModules) {
        await new Promise((r) => setTimeout(r, 450));
        await showcaseFrame.screenshot({ path: path.join(CAPTURES_DIR, 'showcase-modules.png') });
        console.log('Captured showcase-modules.png');
      }
    }

    // Capture #modules (ModuleEcosystem)
    const modulesEl = await page.$('#modules');
    if (modulesEl) {
      await page.evaluate(() => {
        document.querySelector('#modules')?.scrollIntoView({ behavior: 'instant', block: 'center' });
      });
      await new Promise((r) => setTimeout(r, 700));
      await modulesEl.screenshot({ path: path.join(CAPTURES_DIR, 'modules-ecosystem.png') });
      console.log('Captured modules-ecosystem.png');
    }

    // Capture #permissions (PermissionsShowcase)
    const permEl = await page.$('#permissions');
    if (permEl) {
      await page.evaluate(() => {
        document.querySelector('#permissions')?.scrollIntoView({ behavior: 'instant', block: 'center' });
      });
      await new Promise((r) => setTimeout(r, 700));
      await permEl.screenshot({ path: path.join(CAPTURES_DIR, 'permissions-matrix.png') });
      console.log('Captured permissions-matrix.png');
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
