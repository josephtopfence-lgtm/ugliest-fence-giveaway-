import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ALLOWED = new Set(['jpeg', 'png', 'webp', 'gif', 'heif', 'tiff']);

function coded(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

export async function processPhoto(buffer) {
  const options = {
    limitInputPixels: 36_000_000,
    animated: false,
    pages: 1,
    failOn: 'error',
  };
  let meta;
  try {
    meta = await sharp(buffer, options).metadata();
  } catch {
    throw coded('photo_invalid');
  }
  if (!meta.format || !ALLOWED.has(meta.format)) throw coded('photo_type');
  const longest = Math.max(meta.width || 0, meta.height || 0);
  if (!meta.width || !meta.height || longest < 320) throw coded('photo_small');

  try {
    return await sharp(buffer, options)
      .rotate()
      .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
  } catch {
    throw coded('photo_invalid');
  }
}

export async function writePhoto(filePath, buffer) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  try {
    await fs.writeFile(temporary, buffer);
    await fs.rename(temporary, filePath);
  } catch (error) {
    await fs.rm(temporary, { force: true });
    throw error;
  }
}

export async function removePhoto(filePath) {
  if (!filePath) return;
  await fs.rm(filePath, { force: true });
}
