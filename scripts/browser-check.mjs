import fs from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const password = process.env.ADMIN_PASSWORD || '';
const outDir = process.env.SHOT_DIR || '/tmp/fence-shots';
await fs.mkdir(outDir, { recursive: true });

const fencePath = path.join(outDir, 'ugly-fence.jpg');
const fenceSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
  <rect width="1200" height="900" fill="#9aa7b5"/>
  <rect y="640" width="1200" height="260" fill="#6d5842"/>
  <rect y="620" width="1200" height="28" fill="#7d8a4a"/>
  <g fill="#6a5138" stroke="#3d2c1e" stroke-width="4">
    <rect x="80" y="250" width="46" height="420" transform="rotate(-6 103 460)"/>
    <rect x="150" y="220" width="42" height="450"/>
    <rect x="220" y="260" width="40" height="300" transform="rotate(8 240 410)"/>
    <rect x="300" y="240" width="44" height="430"/>
    <rect x="390" y="280" width="36" height="180" transform="rotate(18 408 370)"/>
    <rect x="470" y="230" width="48" height="440"/>
    <rect x="560" y="255" width="40" height="410" transform="rotate(-4 580 460)"/>
    <rect x="700" y="240" width="46" height="430"/>
    <rect x="790" y="270" width="42" height="390" transform="rotate(7 811 465)"/>
    <rect x="880" y="235" width="44" height="440"/>
    <rect x="980" y="300" width="40" height="220" transform="rotate(-14 1000 410)"/>
    <rect x="70" y="430" width="980" height="22"/>
  </g>
  <rect x="600" y="360" width="90" height="280" fill="#4e3b2a" transform="rotate(12 645 500)"/>
  <text x="70" y="80" fill="#243044" font-family="Noto Sans, sans-serif" font-size="42">The back fence, still waiting</text>
</svg>`;
await sharp(Buffer.from(fenceSvg)).jpeg({ quality: 86 }).toFile(fencePath);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const notes = [];
function note(message) {
  notes.push(message);
  console.log(message);
}

try {
  const page = await browser.newPage();
  await shot(page, 'desktop', '01-empty-desktop');
  await shot(page, 'mobile', '02-empty-mobile');

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.goto(`${base}/#enter`, { waitUntil: 'networkidle0' });
  await page.type('#full_name', 'Alex Zzylphon');
  await page.type('#email', 'alex.zzylphon@example.com');
  await page.type('#phone', '904-555-0134');
  await page.type('#neighborhood', 'Riverside');
  await page.type('#note', 'The gate has been hanging on one hinge since 2019.');
  const fileInput = await page.$('#photo');
  await fileInput.uploadFile(fencePath);
  await page.click('#follow');
  await page.click('#agree');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0' }),
    page.click('#entry-form button[type="submit"]'),
  ]);
  const entryUrl = page.url();
  if (!/\/e\/[A-Za-z0-9_-]{12}\?submitted=1/.test(entryUrl)) {
    throw new Error(`Entry confirmation URL was ${entryUrl}`);
  }
  const entryText = await page.evaluate(() => document.body.innerText);
  if (!entryText.includes('You are in')) throw new Error('Missing confirmation');
  if (entryText.includes('Zzylphon')) throw new Error('Last name leaked on the public entry');
  if (entryText.includes('alex.zzylphon@example.com')) throw new Error('Email leaked');
  if (entryText.includes('9045550134') || entryText.includes('555-0134')) throw new Error('Phone leaked');
  await page.screenshot({ path: path.join(outDir, '03-entry-mobile.png'), fullPage: true });
  note(`Entry created at ${entryUrl}`);

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
  await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
  await page.click('[data-open-vote]');
  await page.waitForSelector('#vote-dialog[open]');
  await page.type('#vote-email', 'neighbor@example.com');
  await page.type('#vote-phone', '904-555-0199');
  await page.click('#vote-follow');
  await page.click('#vote-dialog button[type="submit"]');
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent?.includes('Vote counted'));
  const votes = await page.$eval('[data-vote-count]', (el) => el.textContent.trim());
  if (votes !== '1') throw new Error(`Expected 1 vote, saw ${votes}`);
  note('First vote counted on the leaderboard');
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.screenshot({ path: path.join(outDir, '04-board-desktop.png'), fullPage: true });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
  await page.screenshot({ path: path.join(outDir, '05-board-mobile.png'), fullPage: true });
  await page.screenshot({ path: path.join(outDir, '05b-mobile-hero.png'), fullPage: false });

  await page.click('[data-open-vote]');
  await page.waitForSelector('#vote-dialog[open]');
  await page.type('#vote-email', 'neighbor@example.com');
  await page.type('#vote-phone', '904-555-0188');
  await page.click('#vote-follow');
  await page.click('#vote-dialog button[type="submit"]');
  await page.waitForSelector('#vote-error:not([hidden])');
  const duplicate = await page.$eval('#vote-error', (el) => el.textContent);
  if (!/already voted/i.test(duplicate)) throw new Error(duplicate);
  note('Duplicate email blocked');
  await page.click('[data-close-dialog]');

  await page.goto(entryUrl.split('?')[0], { waitUntil: 'networkidle0' });
  await page.type('#voter-email', 'other.neighbor@example.com');
  await page.type('#voter-phone', '904-555-0199');
  await page.click('#voter-follow');
  await page.click('#entry-vote-form button[type="submit"]');
  await page.waitForSelector('.banner-error');
  const phoneDup = await page.$eval('.banner-error', (el) => el.textContent);
  if (!/already voted/i.test(phoneDup)) throw new Error(phoneDup);
  note('Duplicate phone blocked');

  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.goto(`${base}/admin`, { waitUntil: 'networkidle0' });
  const locked = await page.evaluate(() => document.body.innerText);
  if (!locked.includes('Password')) throw new Error('Admin login was not shown');
  await page.type('#password', 'definitely-wrong-password');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0' }),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForSelector('.banner-error');
  note('Wrong admin password rejected');

  await page.$eval('#password', (el) => { el.value = ''; });
  await page.type('#password', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0' }),
    page.click('button[type="submit"]'),
  ]);
  const adminText = await page.evaluate(() => document.body.innerText);
  if (!adminText.includes('Alex Zzylphon')) throw new Error('Entrant missing from admin');
  if (!adminText.includes('neighbor@example.com')) throw new Error('Voter missing from admin');
  await page.screenshot({ path: path.join(outDir, '06-admin-desktop.png'), fullPage: true });

  const entrants = await page.evaluate(async () => {
    const response = await fetch('/admin/entrants.csv');
    return { status: response.status, type: response.headers.get('content-type'), body: await response.text() };
  });
  if (entrants.status !== 200 || !/text\/csv/.test(entrants.type || '')) throw new Error('Entrant CSV failed');
  if (!entrants.body.includes('Alex Zzylphon') || !entrants.body.includes('alex.zzylphon@example.com')) {
    throw new Error('Entrant CSV missing lead fields');
  }
  const voters = await page.evaluate(async () => {
    const response = await fetch('/admin/voters.csv');
    return await response.text();
  });
  if (!voters.includes('neighbor@example.com') || !voters.includes('(904) 555-0199')) {
    throw new Error('Voter CSV missing lead fields');
  }
  note('CSV exports include entrant and voter leads');

  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0' }),
    page.$eval('form[action$="/delete"] button', (button) => button.click()),
  ]);
  const confirmText = await page.evaluate(() => document.body.innerText);
  if (!/remove this entry/i.test(confirmText)) {
    throw new Error(`Delete confirmation missing. Page said: ${confirmText.slice(0, 400)}`);
  }
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0' }),
    page.$eval('button.btn-danger', (button) => button.click()),
  ]);
  await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
  const cleared = await page.evaluate(() => document.body.innerText);
  if (!cleared.includes("Be the first to enter Jacksonville's ugliest fence!")) {
    throw new Error('Gallery was not empty after removal');
  }
  await shot(page, 'desktop', '07-cleared-desktop');
  await shot(page, 'mobile', '08-cleared-mobile');
  note('Test entry removed. Public gallery is empty.');
  await fs.writeFile(path.join(outDir, 'notes.txt'), `${notes.join('\n')}\n`);
} finally {
  await browser.close();
}

async function shot(page, mode, name) {
  if (mode === 'mobile') await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  else await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
}
