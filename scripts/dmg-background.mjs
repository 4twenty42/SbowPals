// Draws the picture behind the Mac disk image's window (build/background.png and @2x): an arrow from the app to
// Applications, and how to get past the first-time warning. Run it after changing the words: `node scripts/dmg-background.mjs`.
// The two icons are placed by electron-builder.yml (dmg: contents), at (140, 170) and (400, 170).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = createRequire('/')('playwright'); }

const PAGE = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:540px;height:380px;overflow:hidden;background:#e8eef6;color:#1b2a47;font:15px -apple-system,system-ui,'Segoe UI',sans-serif;text-align:center}
h1{position:absolute;top:34px;left:0;right:0;margin:0;font-size:20px}
svg{position:absolute;left:215px;top:152px}
p{position:absolute;left:30px;right:30px;margin:0}
#first{top:276px;font-weight:600}
#then{top:300px}
</style>
<h1>Drag Snow Pals into Applications</h1>
<svg width="110" height="36" viewBox="0 0 110 36" fill="none" stroke="#1b2a47" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18h94M82 4l20 14-20 14"/></svg>
<p id="first">First time: System Settings &gt; Privacy &amp; Security &gt; Open Anyway</p>
<p id="then">Open Snow Pals once, press Done on the warning, then do that.</p>`;

const browser = await playwright.chromium.launch();
for (const [scale, suffix] of [[1, ''], [2, '@2x']]) {
  const page = await browser.newPage({ viewport: { width: 540, height: 380 }, deviceScaleFactor: scale });
  await page.setContent(PAGE);
  fs.writeFileSync(path.join(ROOT, 'build', `background${suffix}.png`), await page.screenshot());
  await page.close();
}
await browser.close();
