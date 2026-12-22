import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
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
    assert.match(html, /residential customers only/i);
    assert.doesNotMatch(html, new RegExp(['dollar', 'cap'].join(' '), 'i'));
    assert.match(html, /\/logo\.png/);
    assert.match(html, /Add 1 to 4 photos/);
    assert.match(html, /up to 8 MB each/);
    assert.match(html, /name="photos"/);
    assert.match(html, /multiple/);
    assert.match(html, /accept="image\/\*"/);
    assert.match(html, /must follow Top Fence/);
    assert.match(html, /@topfence\.llc/);
    assert.match(html, /Required to enter or vote/);
    assert.match(html, /styles\.css\?v=6/);
    assert.match(html, /Following Top Fence \(@topfence\.llc on Instagram or Top Fence on Facebook\) is required for both entering and voting/);
    assert.match(html, /Entry checklist/);
    assert.match(html, /name="follow"/);
    assert.match(html, /id="follow"/);
    assert.match(html, /I follow Top Fence: @topfence\.llc on Instagram or Top Fence on Facebook/);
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
    assert.match(entryHtml, /Required to enter or vote/);
    assert.match(entryHtml, /To vote, you must be following Top Fence/);
    assert.match(entryHtml, /id="voter-follow"/);
    assert.match(entryHtml, /name="follow"/);
    assert.match(entryHtml, /I follow Top Fence: @topfence\.llc on Instagram or Top Fence on Facebook/);
    assert.match(entryHtml, /residential customers only/i);
    assert.doesNotMatch(entryHtml, new RegExp(['dollar', 'cap'].join(' '), 'i'));
    assert.doesNotMatch(entryHtml, FORBIDDEN);

    const media = await fetch(`${base}/media/${id}`);
    const mediaBytes = Buffer.from(await media.arrayBuffer());
    assert.equal(media.status, 200);
    assert.match(media.headers.get('content-type'), /image\/jpeg/);
    const meta = await sharp(mediaBytes).metadata();
    assert.equal(meta.format, 'jpeg');
    assert.equal(meta.exif, undefined);
    assert.equal(mediaBytes.includes(Buffer.from('SECRET_EXIF_TOKEN')), false);
    const coverAlias = await fetch(`${base}/media/${id}/0`);
    assert.equal(coverAlias.status, 200);
    assert.equal((await fetch(`${base}/media/${id}/1`)).status, 404);

    const board = await fetch(`${base}/?sort=top`);
    const boardHtml = await board.text();
    assert.match(boardHtml, /Alex/);
    assert.match(boardHtml, new RegExp(`data-entry-id="${id}"`));
    assert.match(boardHtml, /id="vote-follow"/);
    assert.match(boardHtml, /To vote, you must be following Top Fence/);
    assert.doesNotMatch(boardHtml, /Zzylphon/);
    assert.doesNotMatch(boardHtml, FORBIDDEN);

    const vote = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
        'x-requested-with': 'fetch',
      },
      body: voteFormBody({ email: 'Voter.One@Example.com', phone: '904-555-0199' }),
    });
    const voteBody = await vote.json();
    assert.equal(vote.status, 200);
    assert.equal(voteBody.ok, true);
    assert.equal(voteBody.entries.find((entry) => entry.id === id).votes, 1);
    assert.equal(voteBody.entries.find((entry) => entry.id === id).rank, 1);

    const duplicateEmail = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: voteFormBody({ email: 'voter.one@example.com', phone: '904-555-0177' }),
    });
    assert.equal(duplicateEmail.status, 409);
    assert.match((await duplicateEmail.json()).message, /already voted/i);

    const duplicatePhone = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: voteFormBody({ email: 'other.voter@example.com', phone: '+1 904 555 0199' }),
    });
    assert.equal(duplicatePhone.status, 409);

    const second = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: voteFormBody({ email: 'neighbor@example.com', phone: '(904) 555-0160' }),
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
      body: voteFormBody({ email: 'third@example.com', phone: '904-555-0111' }),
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
    assert.equal((await fetch(`${base}/media/${id}/0`)).status, 404);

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

test('accepts 1 to 4 photos, serves each one, and removes every photo with the entry', async () => {
  await withServer({}, async (base, dir) => {
    const one = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Alex Zzylphon',
        email: 'alex.one@example.com',
        phone: '904-555-0134',
        neighborhood: 'Riverside',
        note: 'One photo',
        photos: [await photo(640, 480, { r: 92, g: 64, b: 38 })],
      }),
      redirect: 'manual',
    });
    assert.equal(one.status, 303);
    const oneId = one.headers.get('location').split('/')[2].split('?')[0];
    const onePage = await fetch(`${base}/e/${oneId}`);
    const oneHtml = await onePage.text();
    assert.equal(onePage.status, 200);
    assert.match(oneHtml, new RegExp(`/media/${oneId}`));
    assert.doesNotMatch(oneHtml, /data-gallery-thumb/);
    const oneBoard = await (await fetch(`${base}/`)).text();
    assert.doesNotMatch(oneBoard, /1 photos/);
    assert.equal((await fetch(`${base}/media/${oneId}`)).status, 200);
    assert.equal(existsSync(path.join(dir, 'uploads', `${oneId}.jpg`)), true);

    const fourPhotos = await Promise.all([
      photo(700, 520, { r: 40, g: 40, b: 40 }),
      photo(710, 530, { r: 80, g: 50, b: 30 }),
      photo(720, 540, { r: 30, g: 70, b: 40 }),
      photo(730, 550, { r: 50, g: 40, b: 80 }),
    ]);
    const four = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Riley Builder',
        email: 'riley.four@example.com',
        phone: '904-555-0144',
        neighborhood: 'San Marco',
        note: 'Four photos',
        photos: fourPhotos,
      }),
      redirect: 'manual',
    });
    assert.equal(four.status, 303);
    const fourId = four.headers.get('location').split('/')[2].split('?')[0];
    const fourPage = await fetch(`${base}/e/${fourId}`);
    const fourHtml = await fourPage.text();
    assert.equal(fourPage.status, 200);
    assert.match(fourHtml, /data-gallery-thumb/);
    assert.match(fourHtml, new RegExp(`/media/${fourId}/1`));
    assert.match(fourHtml, new RegExp(`/media/${fourId}/2`));
    assert.match(fourHtml, new RegExp(`/media/${fourId}/3`));
    assert.match(fourHtml, /https:\/\/giveaway\.example\/media\//);

    const board = await (await fetch(`${base}/`)).text();
    assert.match(board, /4 photos/);
    assert.match(board, new RegExp(`data-entry-id="${fourId}"`));

    const cover = Buffer.from(await (await fetch(`${base}/media/${fourId}`)).arrayBuffer());
    const first = Buffer.from(await (await fetch(`${base}/media/${fourId}/0`)).arrayBuffer());
    assert.equal(Buffer.compare(cover, first), 0);
    for (let index = 0; index < 4; index += 1) {
      const media = await fetch(`${base}/media/${fourId}/${index}`);
      const bytes = Buffer.from(await media.arrayBuffer());
      assert.equal(media.status, 200);
      assert.match(media.headers.get('content-type'), /image\/jpeg/);
      const meta = await sharp(bytes).metadata();
      assert.equal(meta.format, 'jpeg');
      assert.equal(meta.exif, undefined);
      assert.equal(bytes.includes(Buffer.from('SECRET_EXIF_TOKEN')), false);
      const filename = index === 0 ? `${fourId}.jpg` : `${fourId}-${index}.jpg`;
      assert.equal(existsSync(path.join(dir, 'uploads', filename)), true);
    }
    assert.equal((await fetch(`${base}/media/${fourId}/4`)).status, 404);

    const missing = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam.none@example.com',
        phone: '904-555-0101',
        neighborhood: '32205',
        note: '',
        photos: [],
      }),
    });
    assert.equal(missing.status, 400);
    assert.match(await missing.text(), /Add 1 to 4 photos/);

    const tooMany = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam.five@example.com',
        phone: '904-555-0108',
        neighborhood: '32205',
        note: '',
        photos: [...fourPhotos, await photo(640, 480)],
      }),
    });
    assert.equal(tooMany.status, 400);
    assert.match(await tooMany.text(), /up to 4 photos/);

    const login = await fetch(`${base}/admin/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password: PASSWORD }),
    });
    const cookie = sessionCookie(login);
    const dashboard = await fetch(`${base}/admin`, { headers: { cookie } });
    const dashHtml = await dashboard.text();
    assert.match(dashHtml, new RegExp(`/admin/media/${fourId}`));
    assert.match(dashHtml, new RegExp(`/admin/media/${fourId}/1`));
    assert.match(dashHtml, new RegExp(`/admin/media/${fourId}/2`));
    assert.match(dashHtml, new RegExp(`/admin/media/${fourId}/3`));
    for (let index = 0; index < 4; index += 1) {
      const adminMedia = await fetch(`${base}/admin/media/${fourId}/${index}`, { headers: { cookie } });
      assert.equal(adminMedia.status, 200);
    }
    const csrf = dashHtml.match(/name="csrf" value="([^"]+)"/)[1];
    const removed = await fetch(`${base}/admin/entries/${fourId}/delete`, {
      method: 'POST',
      redirect: 'manual',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf, confirm: 'yes' }),
    });
    assert.equal(removed.status, 303);
    assert.equal((await fetch(`${base}/e/${fourId}`)).status, 404);
    assert.equal((await fetch(`${base}/media/${fourId}`)).status, 404);
    for (let index = 0; index < 4; index += 1) {
      assert.equal((await fetch(`${base}/media/${fourId}/${index}`)).status, 404);
      const filename = index === 0 ? `${fourId}.jpg` : `${fourId}-${index}.jpg`;
      assert.equal(existsSync(path.join(dir, 'uploads', filename)), false);
    }
    assert.equal(existsSync(path.join(dir, 'uploads', `${oneId}.jpg`)), true);
  });
});

test('rejects votes that omit the Top Fence follow confirmation', async () => {
  await withServer({}, async (base) => {
    const created = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Alex Zzylphon',
        email: 'alex.vote.follow@example.com',
        phone: '904-555-0134',
        neighborhood: 'Riverside',
        note: '',
        photo: await photo(400, 320),
      }),
      redirect: 'manual',
    });
    assert.equal(created.status, 303);
    const id = created.headers.get('location').split('/')[2].split('?')[0];

    const missingFollow = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: voteFormBody({ email: 'voter.nofollow@example.com', phone: '904-555-0199', follow: false }),
    });
    assert.equal(missingFollow.status, 400);
    const missingBody = await missingFollow.json();
    assert.equal(missingBody.ok, false);
    assert.equal(missingBody.error, 'vote_follow');
    assert.match(missingBody.message, /Confirm that you follow @topfence\.llc on Instagram or Top Fence on Facebook to vote/);

    const htmlVote = await fetch(`${base}/e/${id}/vote`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: voteFormBody({ email: 'voter.nofollow@example.com', phone: '904-555-0199', follow: false }),
    });
    assert.equal(htmlVote.status, 400);
    const html = await htmlVote.text();
    assert.match(html, /Confirm that you follow @topfence\.llc on Instagram or Top Fence on Facebook to vote/);
    assert.match(html, /id="voter-follow"/);
    assert.doesNotMatch(html, /id="voter-follow"[^>]*checked/);
    assert.doesNotMatch(html, FORBIDDEN);

    const board = await (await fetch(`${base}/`)).text();
    assert.match(board, /data-vote-count>0</);
  });
});

test('rejects entries that omit the Top Fence follow confirmation', async () => {
  await withServer({}, async (base) => {
    const response = await fetch(`${base}/entries`, {
      method: 'POST',
      body: entryForm({
        full_name: 'Sam Builder',
        email: 'sam.follow@example.com',
        phone: '904-555-0101',
        neighborhood: '32205',
        note: '',
        photo: await photo(400, 320),
        follow: false,
      }),
    });
    assert.equal(response.status, 400);
    const html = await response.text();
    assert.match(html, /Confirm that you follow @topfence\.llc on Instagram or Top Fence on Facebook to enter/);
    assert.match(html, /id="follow"/);
    assert.doesNotMatch(html, /id="follow"[^>]*checked/);
    assert.doesNotMatch(html, FORBIDDEN);

    const board = await (await fetch(`${base}/`)).text();
    assert.match(board, /Be the first to enter Jacksonville's ugliest fence!/);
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
    await fn(`http://127.0.0.1:${port}`, dir);
  } finally {
    resetLoginAttempts();
    await new Promise((resolve) => server.close(resolve));
    app.locals.close();
    await rm(dir, { recursive: true, force: true });
  }
}

async function photo(width, height, background = { r: 92, g: 64, b: 38 }) {
  return sharp({
    create: { width, height, channels: 3, background },
  }).jpeg().withMetadata({
    exif: { IFD0: { ImageDescription: 'SECRET_EXIF_TOKEN' } },
  }).toBuffer();
}

function entryForm({ full_name, email, phone, neighborhood, note, photo: file, photos, filename = 'fence.jpg', follow = true, agree = true }) {
  const form = new FormData();
  form.set('full_name', full_name);
  form.set('email', email);
  form.set('phone', phone);
  form.set('neighborhood', neighborhood);
  form.set('note', note);
  if (follow) form.set('follow', 'yes');
  if (agree) form.set('agree', 'yes');
  form.set('company_website', '');
  const files = photos || (file ? [file] : []);
  files.forEach((item, index) => {
    const blob = item instanceof Blob ? item : new Blob([item], { type: 'image/jpeg' });
    form.append(photos ? 'photos' : 'photo', blob, photos ? `fence-${index + 1}.jpg` : filename);
  });
  return form;
}

function voteFormBody({ email, phone, follow = true }) {
  const body = { email, phone };
  if (follow) body.follow = 'yes';
  return new URLSearchParams(body);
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
