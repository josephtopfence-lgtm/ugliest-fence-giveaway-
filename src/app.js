import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import {
  adminLockReason,
  clearCookieHeader,
  clearLoginFailures,
  cookieHeader,
  createSession,
  csrfOk,
  loginAllowed,
  passwordsMatch,
  recordLoginFailure,
  sessionFromRequest,
} from './auth.js';
import { requestBase } from './config.js';
import { toCsv } from './csv.js';
import {
  attachRanks,
  castVote,
  deleteEntry,
  getAdminEntry,
  getPublicEntry,
  hitRateLimit,
  insertEntry,
  isEntryId,
  listAdminEntries,
  listPublicEntries,
  listVotes,
  openDatabase,
  photoFile,
  setEntryHidden,
  sortEntries,
} from './db.js';
import { processPhoto, removePhoto, writePhoto } from './images.js';
import { ERRORS } from './messages.js';
import {
  renderDashboard,
  renderDeleteConfirm,
  renderEntry,
  renderHome,
  renderLocked,
  renderLogin,
  renderMessage,
  renderNotFound,
} from './pages.js';
import { formatTimestamp, isClosed } from './time.js';
import { formatPhone, normalizeEmail, normalizePhone, validateName, validateNeighborhood, validateNote } from './validate.js';

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

export function createApp(config) {
  const settings = {
    entryRateLimit: 20,
    voteRateLimit: 100,
    rateWindowMs: 60 * 60 * 1000,
    maxUploadBytes: 8 * 1024 * 1024,
    trustProxy: false,
    publicBaseUrl: '',
    adminPassword: '',
    now: () => new Date(),
    ...config,
  };
  const dataDir = path.resolve(settings.dataDir);
  const db = openDatabase(dataDir);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', settings.trustProxy ? 1 : false);
  app.locals.close = () => db.close();
  app.locals.db = db;

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      "img-src 'self' data:",
      "style-src 'self'",
      "script-src 'self'",
      "form-action 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
    ].join('; '));
    next();
  });

  app.use(express.static(publicDir, {
    dotfiles: 'deny',
    index: false,
    maxAge: '1h',
  }));
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: settings.maxUploadBytes,
      files: 1,
      fields: 12,
      fieldSize: 16 * 1024,
    },
  });

  app.get('/healthz', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, closed: isClosed(settings.now()) });
  });

  app.get('/', (req, res) => {
    const closed = isClosed(settings.now());
    const entries = sortEntries(attachRanks(listPublicEntries(db)), sortParam(req));
    sendHtml(res, 200, renderHome({
      ...viewBase(req),
      closed,
      entries,
      sort: sortParam(req),
      values: emptyValues(),
      error: '',
      photoAgain: false,
    }));
  });

  app.post('/entries', receiveEntry, async (req, res, next) => {
    try {
      const fail = (status, code) => sendHtml(res, status, renderHome({
        ...viewBase(req),
        closed: isClosed(settings.now()),
        entries: sortEntries(attachRanks(listPublicEntries(db)), 'top'),
        sort: 'top',
        values: valuesFrom(req.body || {}),
        error: code,
        photoAgain: true,
      }));

      if (isClosed(settings.now())) return fail(403, 'closed');
      if (!sameOrigin(req)) return fail(403, 'origin');
      if (String(req.body?.company_website || '').trim()) return fail(400, 'honeypot');
      if (!hitRateLimit(db, `entry:${clientIp(req)}`, settings.entryRateLimit, settings.rateWindowMs, settings.now().getTime())) {
        return fail(429, 'rate');
      }
      if (req.photoError) return fail(400, req.photoError);

      const fullName = validateName(req.body?.full_name);
      if (!fullName) return fail(400, 'name');
      const email = normalizeEmail(req.body?.email);
      if (!email) return fail(400, 'email');
      const phone = normalizePhone(req.body?.phone);
      if (!phone) return fail(400, 'phone');
      const neighborhood = validateNeighborhood(req.body?.neighborhood);
      if (!neighborhood) return fail(400, 'neighborhood');
      const note = validateNote(req.body?.note);
      if (note.error) return fail(400, note.error);
      if (req.body?.agree !== 'yes') return fail(400, 'rules');
      if (!req.file?.buffer?.length) return fail(400, 'photo_missing');

      let jpeg;
      try {
        jpeg = await processPhoto(req.file.buffer);
      } catch (error) {
        return fail(400, ERRORS[error.code] ? error.code : 'photo_invalid');
      }

      const id = createId();
      const filePath = photoFile(dataDir, id);
      await writePhoto(filePath, jpeg);
      try {
        insertEntry(db, {
          id,
          full_name: fullName,
          email,
          phone,
          neighborhood,
          note: note.value,
          created_at: settings.now().toISOString(),
        });
      } catch (error) {
        await removePhoto(filePath);
        throw error;
      }
      res.redirect(303, `/e/${id}?submitted=1`);
    } catch (error) {
      next(error);
    }
  });

  app.get('/e/:id', (req, res) => {
    const entry = publicEntry(req.params.id);
    if (!entry) return sendHtml(res, 404, renderNotFound(viewBase(req)));
    sendHtml(res, 200, renderEntry({
      ...viewBase(req),
      entry,
      closed: isClosed(settings.now()),
      error: '',
      values: { email: '', phone: '' },
      voted: req.query.voted === '1',
      submitted: req.query.submitted === '1',
    }));
  });

  app.post('/e/:id/vote', (req, res, next) => {
    try {
      const id = req.params.id;
      const json = wantsJson(req);
      const fail = (status, code) => {
        if (json) {
          res.status(status).json({ ok: false, error: code, message: ERRORS[code] || ERRORS.server });
          return;
        }
        const entry = publicEntry(id);
        if (!entry) return sendHtml(res, 404, renderNotFound(viewBase(req)));
        sendHtml(res, status, renderEntry({
          ...viewBase(req),
          entry,
          closed: isClosed(settings.now()),
          error: code,
          values: {
            email: String(req.body?.email || '').slice(0, 254),
            phone: String(req.body?.phone || '').slice(0, 32),
          },
          voted: false,
          submitted: false,
        }));
      };

      if (!isEntryId(id)) return fail(404, 'missing');
      if (isClosed(settings.now())) return fail(403, 'closed');
      if (!sameOrigin(req)) return fail(403, 'origin');
      if (String(req.body?.company_website || '').trim()) return fail(400, 'honeypot');
      if (!hitRateLimit(db, `vote:${clientIp(req)}`, settings.voteRateLimit, settings.rateWindowMs, settings.now().getTime())) {
        return fail(429, 'rate');
      }
      const email = normalizeEmail(req.body?.email);
      if (!email) return fail(400, 'email');
      const phone = normalizePhone(req.body?.phone);
      if (!phone) return fail(400, 'phone');

      const result = castVote(db, {
        id: createId(),
        entry_id: id,
        email,
        phone,
        created_at: settings.now().toISOString(),
      });
      if (!result.ok) return fail(result.error === 'duplicate' ? 409 : 404, result.error);
      if (json) {
        const board = attachRanks(listPublicEntries(db));
        res.json({
          ok: true,
          message: 'Vote counted. Thanks for voting.',
          entries: board.map((entry) => ({ id: entry.id, votes: entry.vote_count, rank: entry.rank })),
        });
        return;
      }
      res.redirect(303, `/e/${id}?voted=1`);
    } catch (error) {
      next(error);
    }
  });

  app.get('/media/:id', (req, res) => {
    if (!getPublicEntry(db, req.params.id)) return res.status(404).end();
    sendPhoto(res, req.params.id, 'public, max-age=86400');
  });

  app.get('/admin', (req, res) => {
    const reason = adminLockReason(settings);
    if (reason) return sendAdmin(res, 403, renderLocked({ ...viewBase(req), reason }));
    const session = currentSession(req);
    if (!session) return sendAdmin(res, 200, renderLogin({ ...viewBase(req), error: '' }));
    sendAdmin(res, 200, renderDashboard({
      ...viewBase(req),
      csrf: session.csrf,
      entries: listAdminEntries(db),
      votes: listVotes(db),
      notice: knownNotice(req.query.notice),
    }));
  });

  app.post('/admin/login', (req, res) => {
    const reason = adminLockReason(settings);
    if (reason) return sendAdmin(res, 403, renderLocked({ ...viewBase(req), reason }));
    if (!sameOrigin(req)) return sendAdmin(res, 403, renderLogin({ ...viewBase(req), error: 'origin' }));
    const ip = clientIp(req);
    const nowMs = settings.now().getTime();
    if (!loginAllowed(ip, nowMs)) return sendAdmin(res, 429, renderLogin({ ...viewBase(req), error: 'locked_out' }));
    if (!passwordsMatch(req.body?.password, settings.adminPassword)) {
      recordLoginFailure(ip, nowMs);
      return sendAdmin(res, 401, renderLogin({ ...viewBase(req), error: 'bad_password' }));
    }
    clearLoginFailures(ip);
    const session = createSession(settings.adminPassword, nowMs);
    res.setHeader('Set-Cookie', cookieHeader(session.token, req));
    res.redirect(303, '/admin');
  });

  app.post('/admin/logout', (req, res) => {
    const session = requireAdmin(req, res);
    if (!session) return;
    if (!csrfOk(req.body?.csrf, session.csrf)) return rejectCsrf(req, res);
    res.setHeader('Set-Cookie', clearCookieHeader());
    res.redirect(303, '/admin');
  });

  app.get('/admin/entrants.csv', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const base = requestBase(req, settings);
    const rows = listAdminEntries(db).map((entry) => ({
      id: entry.id,
      full_name: entry.full_name,
      email: entry.email,
      phone: formatPhone(entry.phone),
      neighborhood: entry.neighborhood,
      note: entry.note,
      vote_count: entry.vote_count,
      status: entry.hidden ? 'hidden' : 'live',
      created_at_et: formatTimestamp(entry.created_at),
      created_at_utc: entry.created_at,
      entry_url: `${base}/e/${entry.id}`,
    }));
    sendCsv(res, 'top-fence-entrants.csv', [
      'id', 'full_name', 'email', 'phone', 'neighborhood', 'note', 'vote_count', 'status', 'created_at_et', 'created_at_utc', 'entry_url',
    ], rows);
  });

  app.get('/admin/voters.csv', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const rows = listVotes(db).map((vote) => ({
      id: vote.id,
      email: vote.email,
      phone: formatPhone(vote.phone),
      entry_id: vote.entry_id,
      entry_name: vote.entry_name,
      entry_neighborhood: vote.entry_neighborhood,
      created_at_et: formatTimestamp(vote.created_at),
      created_at_utc: vote.created_at,
    }));
    sendCsv(res, 'top-fence-voters.csv', [
      'id', 'email', 'phone', 'entry_id', 'entry_name', 'entry_neighborhood', 'created_at_et', 'created_at_utc',
    ], rows);
  });

  app.get('/admin/media/:id', (req, res) => {
    if (!requireAdmin(req, res)) return;
    if (!getAdminEntry(db, req.params.id)) return res.status(404).end();
    sendPhoto(res, req.params.id, 'private, no-store');
  });

  app.post('/admin/entries/:id/hide', (req, res) => {
    const session = requireAdmin(req, res);
    if (!session) return;
    if (!csrfOk(req.body?.csrf, session.csrf)) return rejectCsrf(req, res);
    if (!setEntryHidden(db, req.params.id, true)) return sendAdmin(res, 404, renderNotFound(viewBase(req)));
    res.redirect(303, '/admin?notice=hidden');
  });

  app.post('/admin/entries/:id/unhide', (req, res) => {
    const session = requireAdmin(req, res);
    if (!session) return;
    if (!csrfOk(req.body?.csrf, session.csrf)) return rejectCsrf(req, res);
    if (!setEntryHidden(db, req.params.id, false)) return sendAdmin(res, 404, renderNotFound(viewBase(req)));
    res.redirect(303, '/admin?notice=restored');
  });

  app.post('/admin/entries/:id/delete', async (req, res, next) => {
    try {
      const session = requireAdmin(req, res);
      if (!session) return;
      if (!csrfOk(req.body?.csrf, session.csrf)) return rejectCsrf(req, res);
      const entry = getAdminEntry(db, req.params.id);
      if (!entry) return sendAdmin(res, 404, renderNotFound(viewBase(req)));
      if (req.body?.confirm !== 'yes') {
        return sendAdmin(res, 200, renderDeleteConfirm({ ...viewBase(req), entry, csrf: session.csrf }));
      }
      deleteEntry(db, entry.id);
      await removePhoto(photoFile(dataDir, entry.id));
      res.redirect(303, '/admin?notice=removed');
    } catch (error) {
      next(error);
    }
  });

  app.use((req, res) => {
    sendHtml(res, 404, renderNotFound(viewBase(req)));
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error(error?.stack || error?.message || error);
    sendHtml(res, 500, renderMessage({
      ...viewBase(req),
      title: 'Something went wrong',
      message: ERRORS.server,
    }));
  });

  return app;

  function receiveEntry(req, res, next) {
    upload.single('photo')(req, res, (error) => {
      if (error?.code === 'LIMIT_FILE_SIZE') {
        req.photoError = 'photo_large';
        return next();
      }
      if (error) {
        req.photoError = 'photo_invalid';
        return next();
      }
      next();
    });
  }

  function viewBase(req) {
    return { base: requestBase(req, settings), now: settings.now() };
  }

  function publicEntry(id) {
    const board = attachRanks(listPublicEntries(db));
    return board.find((entry) => entry.id === id) || null;
  }

  function currentSession(req) {
    return sessionFromRequest(req, settings.adminPassword, settings.now().getTime());
  }

  function requireAdmin(req, res) {
    const reason = adminLockReason(settings);
    if (reason) {
      sendAdmin(res, 403, renderLocked({ ...viewBase(req), reason }));
      return null;
    }
    const session = currentSession(req);
    if (!session) {
      if (req.method === 'GET') sendAdmin(res, 200, renderLogin({ ...viewBase(req), error: '' }));
      else res.redirect(303, '/admin');
      return null;
    }
    return session;
  }

  function rejectCsrf(req, res) {
    res.setHeader('Set-Cookie', clearCookieHeader());
    sendAdmin(res, 403, renderLogin({ ...viewBase(req), error: 'csrf' }));
  }

  function sendPhoto(res, id, cacheControl) {
    const filePath = photoFile(dataDir, id);
    if (!filePath || !fs.existsSync(filePath)) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  }
}

function sendHtml(res, status, html) {
  res.status(status);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(html);
}

function sendAdmin(res, status, html) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  sendHtml(res, status, html);
}

function sendCsv(res, filename, headers, rows) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.send(toCsv(headers, rows));
}

function sortParam(req) {
  return req.query.sort === 'new' ? 'new' : 'top';
}

function emptyValues() {
  return { full_name: '', email: '', phone: '', neighborhood: '', note: '', agree: false };
}

function valuesFrom(body) {
  return {
    full_name: String(body.full_name || '').slice(0, 80),
    email: String(body.email || '').slice(0, 254),
    phone: String(body.phone || '').slice(0, 32),
    neighborhood: String(body.neighborhood || '').slice(0, 80),
    note: String(body.note || '').slice(0, 400),
    agree: body.agree === 'yes',
  };
}

function wantsJson(req) {
  const accept = req.get('accept') || '';
  return req.get('x-requested-with') === 'fetch' || accept.includes('application/json');
}

function sameOrigin(req) {
  const host = req.get('host');
  const origin = req.get('origin');
  if (origin) {
    if (origin === 'null') return false;
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const referer = req.get('referer');
  if (!referer) return true;
  try {
    return new URL(referer).host === host;
  } catch {
    return false;
  }
}

function clientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

function createId() {
  return crypto.randomBytes(9).toString('base64url');
}

function knownNotice(value) {
  const code = Array.isArray(value) ? value[0] : value;
  return code === 'removed' || code === 'hidden' || code === 'restored' ? code : '';
}
