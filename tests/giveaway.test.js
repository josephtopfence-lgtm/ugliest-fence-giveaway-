import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { resetLoginAttempts } from '../src/auth.js';
import { loadConfig } from '../src/config.js';
import { csvEscape } from '../src/csv.js';
import { deadlineInstant, isClosed, zonedToUtc } from '../src/time.js';
import { normalizeEmail, normalizePhone, validateName } from '../src/validate.js';

const PASSWORD = 'correct-horse-battery';
const FORBIDDEN = /discount|consolation|runner-?up|perk|coupon|non-winner|everyone wins|grok|cursor/i;

test('deadline is 11:59:59.999 PM Eastern on January 30, 2027', () => {
  assert.equal(deadlineInstant().toISOString(), '2027-01-31T04:59:59.999Z');
  assert.equal(isClosed(new Date('2027-01-31T04:59:59.999Z')), false);
  assert.equal(isClosed(new Date('2027-01-31T05:00:00.000Z')), true);
  assert.equal(isClosed(new Date('2027-01-16T05:00:00.000Z')), false);
  assert.equal(zonedToUtc(2026, 7, 15, 12, 0, 0, 0).toISOString(), '2026-07-15T16:00:00.000Z');
});

test('falls back to the Render external URL for share links', () => {
  assert.equal(
    loadConfig({ RENDER_EXTERNAL_URL: 'https://ugliest-fence-giveaway.onrender.com/' }).publicBaseUrl,
    'https://ugliest-fence-giveaway.onrender.com',
  );
  assert.equal(
    loadConfig({
      PUBLIC_BASE_URL: 'https://giveaway.example/',
      RENDER_EXTERNAL_URL: 'https://ugliest-fence-giveaway.onrender.com',
    }).publicBaseUrl,
    'https://giveaway.example',
  );
  assert.equal(loadConfig({ PUBLIC_BASE_URL: '   ', RENDER_EXTERNAL_URL: 'https://ugliest-fence-giveaway.onrender.com' }).publicBaseUrl, 'https://ugliest-fence-giveaway.onrender.com');
});

test('normalizes email and phone and requires a full name', () => {
  assert.equal(normalizeEmail('  Alex.Zzylphon@Example.com '), 'alex.zzylphon@example.com');
  assert.equal(normalizeEmail('not-an-email'), null);
  assert.equal(normalizePhone('+1 (904) 555-0134'), '9045550134');
  assert.equal(normalizePhone('904-555-0134'), '9045550134');
  assert.equal(normalizePhone('0000000000'), null);
  assert.equal(normalizePhone('123'), null);
  assert.equal(validateName('Alex Zzylphon'), 'Alex Zzylphon');
  assert.equal(validateName('Alex'), null);
  assert.equal(validateName('Alex <script>'), null);
});

test('csv cells neutralize spreadsheet formulas', () => {
  assert.equal(csvEscape('=1+1'), "'=1+1");
  assert.equal(csvEscape('hello, "there"'), '"hello, ""there"""');
});

test('empty board, branding, and private admin lock', async () => {
  await withServer({}, async (base) => {
    const home = await fetch(`${base}/`);
    const html = await home.text();
    assert.equal(home.status, 200);
    assert.match(html, /Be the first to enter Jacksonville's ugliest fence!/);
    assert.match(html, /No need to pay top dollar for Top Fence\./);
    assert.match(html, /href="tel:9049999779"/);
    assert.match(html, /904-999-9779/);
    assert.match(html, /January 30, 2027 at 11:59 PM ET/);
    assert.match(html, /No dollar cap/);
    assert.match(html, /\/logo\.png/);
    assert.doesNotMatch(html, FORBIDDEN);
  });

  await withServer({ adminPassword: '' }, async (base) => {
    const locked = await fetch(`${base}/admin`);
    const html = await locked.text();
    assert.equal(locked.status, 403);
    assert.match(html, /ADMIN_PASSWORD/);
    assert.match(html, /Admin is locked/);
  });

  await withServer({ adminPassword: 'too-short' }, async (base) => {
    const locked = await fetch(`${base}/admin`);
    assert.equal(locked.status, 403);
    assert.match(await locked.text(), /12 characters/);
  });
});

test('entry, voting, privacy, share links, and admin export', async () => {
  await withServer({}, async (base) => {
    const jpeg = await photo(800, 600);
    const created = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Alex Zzylphon',
        email: 'Alex.Zzylphon@Example.com',
        phone: '(904) 555-0134',
        neighborhood: 'Riverside',
        note: '=1+1\n<img src=x onerror=alert(1)>',
        photo: jpeg,
      }),
      redirect: 'manual',
    });
    assert.equal(created.status, 303);
    const location = created.headers.get('location');
    assert.match(location, /^\/e\/[A-Za-z0-9_-]{12}\?submitted=1$/);
    const id = location.split('/')[2].split('?')[0];

    const entryPage = await fetch(`${base}${location}`);
    const entryHtml = await entryPage.text();
    assert.equal(entryPage.status, 200);
    assert.match(entryHtml, /You are in/);
    assert.match(entryHtml, /Alex/);
    assert.match(entryHtml, /Riverside/);
    assert.match(entryHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(entryHtml, /<img src=x/);
    assert.doesNotMatch(entryHtml, /Zzylphon/);
    assert.doesNotMatch(entryHtml, /alex\.zzylphon@example\.com/);
    assert.doesNotMatch(entryHtml, /9045550134/);
    assert.match(entryHtml, /https:\/\/giveaway\.example\/e\//);
    assert.match(entryHtml, /facebook\.com\/sharer/);
    assert.match(entryHtml, /twitter\.com\/intent\/tweet/);
    assert.match(entryHtml, /sms:\?/);
    assert.doesNotMatch(entryHtml, FORBIDDEN);

    const media = await fetch(`${base}/media/${id}`);
    const mediaBytes = Buffer.from(await media.arrayBuffer());
    assert.equal(media.status, 200);
    assert.match(media.headers.get('content-type'), /image\/jpeg/);
    const meta = await sharp(mediaBytes).metadata();
    assert.equal(meta.format, 'jpeg');
    assert.equal(meta.exif, undefined);
    assert.equal(mediaBytes.includes(Buffer.from('SECRET_EXIF_TOKEN')), false);

    const board = await fetch(`${base}/?sort=top`);
    const boardHtml = await board.text();
    assert.match(boardHtml, /Alex/);
    assert.match(boardHtml, new RegExp(`data-entry-id="${id}"`));
    assert.doesNotMatch(boardHtml, /Zzylphon/);
    assert.doesNotMatch(boardHtml, FORBIDDEN);

    const vote = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
        'x-requested-with': 'fetch',
      },
      body: new URLSearchParams({ email: 'Voter.One@Example.com', phone: '904-555-0199' }),
    });
    const voteBody = await vote.json();
    assert.equal(vote.status, 200);
    assert.equal(voteBody.ok, true);
    assert.equal(voteBody.entries.find((entry) => entry.id === id).votes, 1);
    assert.equal(voteBody.entries.find((entry) => entry.id === id).rank, 1);

    const duplicateEmail = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: new URLSearchParams({ email: 'voter.one@example.com', phone: '904-555-0177' }),
    });
    assert.equal(duplicateEmail.status, 409);
    assert.match((await duplicateEmail.json()).message, /already voted/i);

    const duplicatePhone = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: new URLSearchParams({ email: 'other.voter@example.com', phone: '+1 904 555 0199' }),
    });
    assert.equal(duplicatePhone.status, 409);

    const second = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'neighbor@example.com', phone: '(904) 555-0160' }),
    });
    assert.equal(second.status, 303);
    assert.match(second.headers.get('location'), /voted=1/);
    const after = await fetch(`${base}/e/${id}?voted=1`);
    const afterHtml = await after.text();
    assert.match(afterHtml, /data-vote-count>2</);
    assert.doesNotMatch(afterHtml, /voter\.one@example\.com/);
    assert.doesNotMatch(afterHtml, /9045550199/);
    assert.doesNotMatch(afterHtml, /neighbor@example\.com/);

    const evil = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: { ...jsonHeaders(), origin: 'https://evil.example' },
      body: new URLSearchParams({ email: 'third@example.com', phone: '904-555-0111' }),
    });
    assert.equal(evil.status, 403);

    const lockedAdmin = await fetch(`${base}/admin/entrants.csv`);
    const lockedHtml = await lockedAdmin.text();
    assert.doesNotMatch(lockedHtml, /Alex Zzylphon/);
    assert.doesNotMatch(lockedAdmin.headers.get('content-type') || '', /text\/csv/);

    const badLogin = await fetch(`${base}/admin/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password: 'wrong-password-here' }),
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.headers.get('set-cookie'), null);

    const login = await fetch(`${base}/admin/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password: PASSWORD }),
    });
    assert.equal(login.status, 303);
    const cookie = sessionCookie(login);
    assert.match(cookie, /^tf_admin=/);

    const dashboard = await fetch(`${base}/admin`, { headers: { cookie } });
    const dashHtml = await dashboard.text();
    assert.equal(dashboard.status, 200);
    assert.match(dashHtml, /Alex Zzylphon/);
    assert.match(dashHtml, /alex\.zzylphon@example\.com/);
    assert.match(dashHtml, /\(904\) 555-0134/);
    assert.match(dashHtml, /voter\.one@example\.com/);
    assert.match(dashHtml, /neighbor@example\.com/);
    const csrf = dashHtml.match(/name="csrf" value="([^"]+)"/)[1];

    const entrants = await fetch(`${base}/admin/entrants.csv`, { headers: { cookie } });
    const entrantCsv = await entrants.text();
    assert.match(entrants.headers.get('content-type'), /text\/csv/);
    assert.match(entrants.headers.get('content-disposition'), /top-fence-entrants\.csv/);
    assert.match(entrantCsv, /Alex Zzylphon/);
    assert.match(entrantCsv, /alex\.zzylphon@example\.com/);
    assert.match(entrantCsv, /'=1\+1/);
    assert.match(entrantCsv, /<img src=x onerror=alert\(1\)>/);
    assert.match(entrantCsv, /https:\/\/giveaway\.example\/e\//);

    const voters = await fetch(`${base}/admin/voters.csv`, { headers: { cookie } });
    const voterCsv = await voters.text();
    assert.match(voterCsv, /voter\.one@example\.com/);
    assert.match(voterCsv, /neighbor@example\.com/);
    assert.match(voterCsv, /Alex Zzylphon/);

    const hidden = await fetch(`${base}/admin/entries/${id}/hide`, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf }),
    });
    assert.equal(hidden.status, 303);
    const publicAfterHide = await fetch(`${base}/`);
    const hiddenHtml = await publicAfterHide.text();
    assert.match(hiddenHtml, /Be the first to enter Jacksonville's ugliest fence!/);
    assert.doesNotMatch(hiddenHtml, new RegExp(`data-entry-id="${id}"`));
    assert.equal((await fetch(`${base}/e/${id}`)).status, 404);
    assert.equal((await fetch(`${base}/media/${id}`)).status, 404);

    const restored = await fetch(`${base}/admin/entries/${id}/unhide`, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf }),
    });
    assert.equal(restored.status, 303);
    assert.equal((await fetch(`${base}/e/${id}`)).status, 200);

    const confirm = await fetch(`${base}/admin/entries/${id}/delete`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf }),
    });
    assert.match(await confirm.text(), /Remove this entry/);
    const removed = await fetch(`${base}/admin/entries/${id}/delete`, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf, confirm: 'yes' }),
    });
    assert.equal(removed.status, 303);
    assert.equal((await fetch(`${base}/e/${id}`)).status, 404);
    const finalCsv = await fetch(`${base}/admin/entrants.csv`, { headers: { cookie } });
    assert.doesNotMatch(await finalCsv.text(), /Alex Zzylphon/);
  });
});

test('rejects bad photos, closed contests, and extra entries over the rate limit', async () => {
  await withServer({ maxUploadBytes: 600 }, async (base) => {
    const big = await photo(900, 700);
    const response = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam@example.com',
        phone: '904-555-0101',
        neighborhood: '32205',
        note: '',
        photo: big,
      }),
    });
    assert.equal(response.status, 400);
    assert.match(await response.text(), /larger than 8 MB|smaller one/);
  });

  await withServer({}, async (base) => {
    const textPhoto = new Blob(['not a photo'], { type: 'image/jpeg' });
    const response = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam@example.com',
        phone: '904-555-0101',
        neighborhood: '32205',
        note: '',
        photo: textPhoto,
        filename: 'fence.jpg',
      }),
    });
    assert.equal(response.status, 400);
    assert.match(await response.text(), /could not read that photo|JPG or PNG/i);

    const tiny = await photo(20, 20);
    const small = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam@example.com',
        phone: '904-555-0101',
        neighborhood: '32205',
        note: '',
        photo: tiny,
      }),
    });
    assert.equal(small.status, 400);
    assert.match(await small.text(), /too small/i);
  });

  await withServer({ now: () => new Date('2027-01-31T05:00:00.000Z') }, async (base) => {
    const response = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam@example.com',
        phone: '904-555-0101',
        neighborhood: '32205',
        note: '',
        photo: await photo(400, 400),
      }),
    });
    assert.equal(response.status, 403);
    const html = await response.text();
    assert.match(html, /Entries are closed|contest is closed|deadline/i);
    assert.match(html, /January 30, 2027 at 11:59 PM ET/);
    assert.doesNotMatch(html, FORBIDDEN);

    const vote = await fetch(`${base}/e/abcdefghijkl/vote`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({ email: 'voter@example.com', phone: '904-555-0102' }),
    });
    assert.equal(vote.status, 403);
    const voteBody = await vote.json();
    assert.equal(voteBody.error, 'closed');
    assert.match(voteBody.message, /January 30, 2027 at 11:59 PM ET/);
  });

  await withServer({ entryRateLimit: 1 }, async (base) => {
    const first = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam@example.com',
        phone: '904-555-0101',
        neighborhood: '32205',
        note: '=1+1',
        photo: await photo(400, 320),
      }),
      redirect: 'manual',
    });
    assert.equal(first.status, 303);
    const second = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Riley Builder',
        email: 'riley@example.com',
        phone: '904-555-0102',
        neighborhood: '32207',
        note: '',
        photo: await photo(400, 320),
      }),
    });
    assert.equal(second.status, 429);
    assert.match(await second.text(), /Too many tries/);
  });
});

async function withServer(overrides, fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fence-'));
  const app = createApp({
    dataDir: dir,
    adminPassword: PASSWORD,
    now: () => new Date('2026-12-18T20:00:00.000Z'),
    publicBaseUrl: 'https://giveaway.example',
    ...overrides,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    resetLoginAttempts();
    await new Promise((resolve) => server.close(resolve));
    app.locals.close();
    await rm(dir, { recursive: true, force: true });
  }
}

async function photo(width, height) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 92, g: 64, b: 38 } },
  }).jpeg().withMetadata({
    exif: { IFD0: { ImageDescription: 'SECRET_EXIF_TOKEN' } },
  }).toBuffer();
}

function entryForm({ full_name, email, phone, neighborhood, note, photo: file, filename = 'fence.jpg' }) {
  const form = new FormData();
  form.set('full_name', full_name);
  form.set('email', email);
  form.set('phone', phone);
  form.set('neighborhood', neighborhood);
  form.set('note', note);
  form.set('agree', 'yes');
  form.set('company_website', '');
  const blob = file instanceof Blob ? file : new Blob([file], { type: 'image/jpeg' });
  form.set('photo', blob, filename);
  return form;
}

function jsonHeaders() {
  return {
    'content-type': 'application/x-www-form-urlencoded',
    accept: 'application/json',
    'x-requested-with': 'fetch',
  };
}

function sessionCookie(response) {
  const cookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  return (cookies.find(Boolean) || '').split(';')[0];
}

test('logo file is present for the header and footer', async () => {
  const logo = await readFile(new URL('../public/logo.png', import.meta.url));
  assert.ok(logo.length > 1000);
});
