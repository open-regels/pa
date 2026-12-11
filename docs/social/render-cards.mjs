// Export the PA social cards from "Social cards PA.html" as PNG at exactly 1200×630.
//
// Usage, from the repository root (uses the repository's own Playwright and its Chromium):
//   node docs/social/render-cards.mjs [output-folder]
//
// Writes og-image-stable.png and og-image-acc.png. The default output folder is public/.
// Fonts: the page loads Fira Sans and JetBrains Mono from Google Fonts, so the render needs
// network access. The script fails when a card is not 1200×630 or a font did not load.
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HERE, 'Social cards PA.html');
const OUT = resolve(process.argv[2] ?? join(HERE, '..', '..', 'public'));
const CARDS = { 'card-stable': 'og-image-stable.png', 'card-acc': 'og-image-acc.png' };

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1300, height: 800 },
    deviceScaleFactor: 1,
  });
  await page.goto(pathToFileURL(SOURCE).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  for (const font of ['700 58px "Fira Sans"', '500 20px "JetBrains Mono"']) {
    if (!(await page.evaluate((f) => document.fonts.check(f), font))) {
      throw new Error(`Font not loaded: ${font}`);
    }
  }
  for (const [id, naam] of Object.entries(CARDS)) {
    const kaart = page.locator(`#${id}`);
    const box = await kaart.boundingBox();
    if (!box || Math.round(box.width) !== 1200 || Math.round(box.height) !== 630) {
      throw new Error(`#${id} is not 1200×630: ${JSON.stringify(box)}`);
    }
    await kaart.screenshot({ path: join(OUT, naam) });
    console.log(`wrote ${join(OUT, naam)}`);
  }
} finally {
  await browser.close();
}
