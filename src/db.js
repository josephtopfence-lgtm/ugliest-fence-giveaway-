import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ID_RE = /^[A-Za-z0-9_-]{12}$/;
export const MAX_PHOTOS = 4;

export function isEntryId(value) {
  return ID_RE.test(String(value || ''));
}

export function isPhotoIndex(value) {
  return /^[0-3]$/.test(String(value ?? ''));
}

export function openDatabase(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'giveaway.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      hidden INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS votes (
      id TEXT PRIMARY KEY,
      entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_votes_entry ON votes(entry_id);
    CREATE INDEX IF NOT EXISTS idx_entries_created ON entries(created_at);
    CREATE TABLE IF NOT EXISTS photos (
      entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
      photo_index INTEGER NOT NULL,
      filename TEXT NOT NULL,
      PRIMARY KEY (entry_id, photo_index)
    );
    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    );
  `);
  backfillPhotoRows(db, dataDir);
  return db;
}

export function photoFilename(id, index = 0) {
  const n = Number(index);
  if (!isEntryId(id) || !Number.isInteger(n) || n < 0 || n >= MAX_PHOTOS) return null;
  return n === 0 ? `${id}.jpg` : `${id}-${n}.jpg`;
}

export function photoFile(dataDir, id, index = 0) {
  const filename = photoFilename(id, index);
  if (!filename) return null;
  return path.join(dataDir, 'uploads', filename);
}

function backfillPhotoRows(db, dataDir) {
  const missing = db.prepare(`
    SELECT e.id FROM entries e
    WHERE NOT EXISTS (SELECT 1 FROM photos p WHERE p.entry_id = e.id)
  `).all();
  const insert = db.prepare(`
    INSERT INTO photos (entry_id, photo_index, filename) VALUES (?, 0, ?)
  `);
  for (const entry of missing) {
    const filePath = photoFile(dataDir, entry.id, 0);
    if (filePath && fs.existsSync(filePath)) insert.run(entry.id, photoFilename(entry.id, 0));
  }
}

const PHOTO_COUNT_SQL = `
  CASE
    WHEN (SELECT COUNT(*) FROM photos p WHERE p.entry_id = e.id) > 0
    THEN (SELECT COUNT(*) FROM photos p WHERE p.entry_id = e.id)
    ELSE 1
  END AS photo_count
`;

function withTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // The transaction may already be closed.
    }
    throw error;
  }
}

export function hitRateLimit(db, bucket, limit, windowMs, nowMs) {
  return withTransaction(db, () => {
    const row = db.prepare('SELECT count, reset_at FROM rate_limits WHERE bucket = ?').get(bucket);
    if (!row || nowMs >= row.reset_at) {
      db.prepare(`
        INSERT INTO rate_limits (bucket, count, reset_at) VALUES (?, 1, ?)
        ON CONFLICT(bucket) DO UPDATE SET count = 1, reset_at = excluded.reset_at
      `).run(bucket, nowMs + windowMs);
      return true;
    }
    if (row.count >= limit) return false;
    db.prepare('UPDATE rate_limits SET count = count + 1 WHERE bucket = ?').run(bucket);
    return true;
  });
}

export function insertEntry(db, entry) {
  const photoCount = Math.max(1, Math.min(MAX_PHOTOS, Number(entry.photo_count) || 1));
  withTransaction(db, () => {
    db.prepare(`
      INSERT INTO entries (id, full_name, email, phone, neighborhood, note, created_at, hidden)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      entry.id,
      entry.full_name,
      entry.email,
      entry.phone,
      entry.neighborhood,
      entry.note,
      entry.created_at,
    );
    const insertPhoto = db.prepare(`
      INSERT INTO photos (entry_id, photo_index, filename) VALUES (?, ?, ?)
    `);
    for (let index = 0; index < photoCount; index += 1) {
      insertPhoto.run(entry.id, index, photoFilename(entry.id, index));
    }
  });
}

export function listPhotoIndexes(db, id) {
  if (!isEntryId(id)) return [];
  const rows = db.prepare(`
    SELECT photo_index FROM photos WHERE entry_id = ? ORDER BY photo_index ASC
  `).all(id);
  if (rows.length === 0) return [0];
  return rows.map((row) => Number(row.photo_index));
}

export function entryHasPhoto(db, id, index) {
  if (!isEntryId(id) || !isPhotoIndex(index)) return false;
  return listPhotoIndexes(db, id).includes(Number(index));
}

export function listPublicEntries(db) {
  return db.prepare(`
    SELECT e.id, e.full_name, e.neighborhood, e.note, e.created_at,
           COUNT(v.id) AS vote_count, ${PHOTO_COUNT_SQL}
    FROM entries e
    LEFT JOIN votes v ON v.entry_id = e.id
    WHERE e.hidden = 0
    GROUP BY e.id
  `).all().map(normalizeCount);
}

export function getPublicEntry(db, id) {
  if (!isEntryId(id)) return null;
  const row = db.prepare(`
    SELECT e.id, e.full_name, e.neighborhood, e.note, e.created_at,
           COUNT(v.id) AS vote_count, ${PHOTO_COUNT_SQL}
    FROM entries e
    LEFT JOIN votes v ON v.entry_id = e.id
    WHERE e.id = ? AND e.hidden = 0
    GROUP BY e.id
  `).get(id);
  return row ? normalizeCount(row) : null;
}

export function listAdminEntries(db) {
  return db.prepare(`
    SELECT e.id, e.full_name, e.email, e.phone, e.neighborhood, e.note,
           e.created_at, e.hidden, COUNT(v.id) AS vote_count, ${PHOTO_COUNT_SQL}
    FROM entries e
    LEFT JOIN votes v ON v.entry_id = e.id
    GROUP BY e.id
    ORDER BY e.created_at DESC
  `).all().map(normalizeCount);
}

export function getAdminEntry(db, id) {
  if (!isEntryId(id)) return null;
  const row = db.prepare(`
    SELECT e.id, e.full_name, e.email, e.phone, e.neighborhood, e.note,
           e.created_at, e.hidden, COUNT(v.id) AS vote_count, ${PHOTO_COUNT_SQL}
    FROM entries e
    LEFT JOIN votes v ON v.entry_id = e.id
    WHERE e.id = ?
    GROUP BY e.id
  `).get(id);
  return row ? normalizeCount(row) : null;
}

export function listVotes(db) {
  return db.prepare(`
    SELECT v.id, v.email, v.phone, v.created_at, v.entry_id,
           e.full_name AS entry_name, e.neighborhood AS entry_neighborhood
    FROM votes v
    JOIN entries e ON e.id = v.entry_id
    ORDER BY v.created_at DESC
  `).all();
}

export function castVote(db, vote) {
  try {
    return withTransaction(db, () => {
      const entry = db.prepare('SELECT id, hidden FROM entries WHERE id = ?').get(vote.entry_id);
      if (!entry || Number(entry.hidden) === 1) return { ok: false, error: 'missing' };
      const existing = db.prepare('SELECT id FROM votes WHERE email = ? OR phone = ?').get(vote.email, vote.phone);
      if (existing) return { ok: false, error: 'duplicate' };
      db.prepare(`
        INSERT INTO votes (id, entry_id, email, phone, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(vote.id, vote.entry_id, vote.email, vote.phone, vote.created_at);
      return { ok: true };
    });
  } catch (error) {
    if (error.errcode === 2067 || /UNIQUE constraint failed/i.test(error.message || '')) {
      return { ok: false, error: 'duplicate' };
    }
    throw error;
  }
}

export function setEntryHidden(db, id, hidden) {
  if (!isEntryId(id)) return false;
  const result = db.prepare('UPDATE entries SET hidden = ? WHERE id = ?').run(hidden ? 1 : 0, id);
  return result.changes > 0;
}

export function deleteEntry(db, id) {
  if (!isEntryId(id)) return false;
  const result = db.prepare('DELETE FROM entries WHERE id = ?').run(id);
  return result.changes > 0;
}

export function attachRanks(entries) {
  const ordered = [...entries].sort((a, b) => {
    if (b.vote_count !== a.vote_count) return b.vote_count - a.vote_count;
    if (a.created_at < b.created_at) return -1;
    if (a.created_at > b.created_at) return 1;
    return 0;
  });
  const ranks = new Map(ordered.map((entry, index) => [entry.id, index + 1]));
  return entries.map((entry) => ({ ...entry, rank: ranks.get(entry.id) }));
}

export function sortEntries(entries, sort) {
  const copy = [...entries];
  if (sort === 'new') {
    copy.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
    return copy;
  }
  copy.sort((a, b) => {
    if (b.vote_count !== a.vote_count) return b.vote_count - a.vote_count;
    if (a.created_at < b.created_at) return -1;
    if (a.created_at > b.created_at) return 1;
    return 0;
  });
  return copy;
}

function normalizeCount(row) {
  return {
    ...row,
    vote_count: Number(row.vote_count) || 0,
    hidden: Number(row.hidden) || 0,
    photo_count: Math.max(1, Number(row.photo_count) || 1),
  };
}
