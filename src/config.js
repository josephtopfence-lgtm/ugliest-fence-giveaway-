import path from 'node:path';

export function loadConfig(env = process.env, overrides = {}) {
  const adminPassword = String(overrides.adminPassword ?? env.ADMIN_PASSWORD ?? '').trim();
  const dataDir = path.resolve(overrides.dataDir || env.DATA_DIR || path.join(process.cwd(), 'data'));
  const portValue = Number(overrides.port ?? env.PORT ?? 3000);
  const publicBaseUrl = firstUrl(overrides.publicBaseUrl, env.PUBLIC_BASE_URL, env.RENDER_EXTERNAL_URL);
  const trustValue = overrides.trustProxy ?? env.TRUST_PROXY;
  return {
    port: Number.isFinite(portValue) && portValue > 0 ? portValue : 3000,
    dataDir,
    adminPassword,
    publicBaseUrl,
    trustProxy: trustValue === '1' || trustValue === true,
    maxUploadBytes: overrides.maxUploadBytes || 8 * 1024 * 1024,
    maxPhotos: overrides.maxPhotos || 4,
    now: overrides.now || (() => new Date()),
    entryRateLimit: overrides.entryRateLimit ?? 20,
    voteRateLimit: overrides.voteRateLimit ?? 100,
    rateWindowMs: overrides.rateWindowMs ?? 60 * 60 * 1000,
  };
}

function firstUrl(...values) {
  for (const value of values) {
    const trimmed = String(value ?? '').trim().replace(/\/$/, '');
    if (trimmed) return trimmed;
  }
  return '';
}

export function requestBase(req, config) {
  if (config.publicBaseUrl) return config.publicBaseUrl;
  return `${req.protocol}://${req.get('host')}`;
}
