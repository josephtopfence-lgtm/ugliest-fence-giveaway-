import { DEADLINE_LABEL, deadlineInstant, remainingParts } from './time.js';
import { errorMessage } from './messages.js';
import { firstName, ordinal } from './validate.js';

export const ASSET_V = '6';

const DEFAULT_DESCRIPTION = 'Enter Jacksonville\'s Ugliest Fence Giveaway from Top Fence LLC. The most votes win a brand-new fence replacement in 2027. Open to residential customers only. Entries close January 30, 2027 at 11:59 PM ET.';

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function shareLinks(url, text) {
  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(text);
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    x: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
    sms: `sms:?&body=${encodeURIComponent(`${text} ${url}`)}`,
  };
}

export function contestShareText() {
  return 'Jacksonville\'s Ugliest Fence Giveaway is live. The most votes win a brand-new fence from Top Fence LLC. Open to residential customers only.';
}

export function entryShareText(name) {
  return `Vote for ${name}'s fence in Jacksonville's Ugliest Fence Giveaway. Most votes wins a brand-new fence from Top Fence LLC. Open to residential customers only.`;
}

export function layout({
  title,
  description = DEFAULT_DESCRIPTION,
  canonical,
  image,
  robots = 'index,follow',
  main,
  bodyClass = '',
  mobile = '',
  extraScript = '',
}) {
  const imageTag = image
    ? `<meta property="og:image" content="${escapeHtml(image)}">
    <meta name="twitter:image" content="${escapeHtml(image)}">`
    : '';
  const canonicalTag = canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">` : '';
  const ogUrl = canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}">` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0a1a2f">
  <meta name="format-detection" content="telephone=no">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="${escapeHtml(robots)}">
  ${canonicalTag}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Top Fence LLC">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  ${ogUrl}
  ${imageTag}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <link rel="icon" href="/logo.png?v=${ASSET_V}" type="image/png">
  <link rel="apple-touch-icon" href="/logo.png?v=${ASSET_V}">
  <link rel="preload" href="/logo.png?v=${ASSET_V}" as="image">
  <link rel="stylesheet" href="/css/styles.css?v=${ASSET_V}">
</head>
<body class="${escapeHtml(bodyClass)}">
  <a class="skip" href="#content">Skip to content</a>
  ${siteHeader()}
  <div class="tape" aria-hidden="true"></div>
  <main id="content">${main}</main>
  ${siteFooter()}
  ${mobile}
  <div id="toast" role="status" aria-live="polite"></div>
  <script src="/js/main.js?v=${ASSET_V}" defer></script>
  ${extraScript ? `<script src="${escapeHtml(extraScript)}" defer></script>` : ''}
</body>
</html>`;
}

function siteHeader() {
  return `<header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">
        <img class="brand-logo" src="/logo.png?v=${ASSET_V}" alt="Top Fence LLC" width="512" height="512">
        <span class="brand-text">
          <span class="brand-name">Top Fence <span>LLC</span></span>
          <span class="brand-slogan">No need to pay top dollar for Top Fence.</span>
        </span>
      </a>
      <a class="header-phone" href="tel:9049999779">
        <span class="phone-label">Call</span>
        <span class="phone-number">904-999-9779</span>
      </a>
    </div>
  </header>`;
}

function siteFooter() {
  return `<footer class="site-footer">
    <div class="tape" aria-hidden="true"></div>
    <div class="wrap footer-inner">
      <a class="footer-brand" href="/">
        <img src="/logo.png?v=${ASSET_V}" alt="Top Fence LLC" width="512" height="512">
      </a>
      <div class="footer-copy">
        <p class="footer-slogan">No need to pay top dollar for Top Fence.</p>
        <a class="footer-phone" href="tel:9049999779">904-999-9779</a>
        <p>Top Fence LLC · Jacksonville's Ugliest Fence Giveaway</p>
      </div>
      <nav class="footer-nav" aria-label="Page">
        <a href="/#how">How it works</a>
        <a href="/#leaderboard">Leaderboard</a>
        <a href="/#enter">Enter</a>
        <a href="/#rules">Rules</a>
      </nav>
    </div>
  </footer>`;
}

export function homeMobileBar(closed) {
  if (closed) {
    return `<div class="mobile-bar">
      <a class="btn btn-gold" href="#leaderboard">Leaderboard</a>
      <a class="btn btn-navy" href="#rules">Rules</a>
    </div>`;
  }
  return `<div class="mobile-bar">
    <a class="btn btn-gold" href="#enter">Enter</a>
    <a class="btn btn-navy" href="#leaderboard">Leaderboard</a>
  </div>`;
}

export function entryMobileBar(closed) {
  if (closed) {
    return `<div class="mobile-bar">
      <a class="btn btn-gold" href="/#leaderboard">Leaderboard</a>
      <a class="btn btn-navy" href="/#rules">Rules</a>
    </div>`;
  }
  return `<div class="mobile-bar">
    <a class="btn btn-gold" href="#vote">Vote</a>
    <a class="btn btn-navy" href="/#leaderboard">All fences</a>
  </div>`;
}

export function countdownBlock(now, closed) {
  if (closed) {
    return `<div class="closed-panel">
      <p class="closed-kicker">Contest closed</p>
      <p>Entries and voting ended ${escapeHtml(DEADLINE_LABEL)}.</p>
    </div>`;
  }
  const parts = remainingParts(now);
  const deadline = deadlineInstant().getTime();
  return `<div class="countdown" data-countdown data-deadline="${deadline}" data-server-now="${now.getTime()}" role="timer" aria-label="Time left until entries and voting close">
    ${tick('Days', parts.days, false, 'days')}
    ${tick('Hours', parts.hours, true, 'hours')}
    ${tick('Minutes', parts.minutes, true, 'minutes')}
    ${tick('Seconds', parts.seconds, true, 'seconds')}
  </div>
  <p class="deadline">Closes ${escapeHtml(DEADLINE_LABEL)}</p>
  <noscript><p class="hint">Refresh the page for an updated countdown.</p></noscript>`;
}

function tick(label, value, padded, unit) {
  const text = padded ? String(value).padStart(2, '0') : String(value);
  return `<div class="tick"><span class="tick-num" data-unit="${unit}">${text}</span><span class="tick-label">${label}</span></div>`;
}

export function shareBlock({ url, text, label = 'Share' }) {
  const links = shareLinks(url, text);
  return `<details class="share">
    <summary>${escapeHtml(label)}</summary>
    <div class="share-panel">
      <label class="share-url">Link
        <input type="text" readonly value="${escapeHtml(url)}" data-share-input>
      </label>
      <button type="button" class="btn btn-navy" data-copy="${escapeHtml(url)}">Copy link</button>
      <a class="btn btn-ghost" href="${escapeHtml(links.facebook)}" target="_blank" rel="noopener noreferrer">Facebook</a>
      <a class="btn btn-ghost" href="${escapeHtml(links.x)}" target="_blank" rel="noopener noreferrer">X</a>
      <a class="btn btn-ghost" href="${escapeHtml(links.sms)}">Text message</a>
      <button type="button" class="btn btn-ghost" hidden data-native-share data-title="${escapeHtml(text)}" data-text="${escapeHtml(text)}" data-url="${escapeHtml(url)}">Share…</button>
    </div>
  </details>`;
}

export function entryCard(entry, { closed, base }) {
  const name = firstName(entry.full_name);
  const rankClass = entry.rank <= 3 ? `rank-${entry.rank}` : 'rank-n';
  const leader = entry.rank === 1 ? ' is-leader' : '';
  const pageUrl = `${base}/e/${entry.id}`;
  const note = entry.note
    ? `<p class="note">${escapeHtml(entry.note)}</p>`
    : '';
  const voteControl = closed
    ? '<span class="btn btn-ghost is-disabled">Voting closed</span>'
    : `<a class="btn btn-gold" href="/e/${escapeHtml(entry.id)}#vote" data-open-vote data-entry-name="${escapeHtml(name)}">Vote</a>`;
  const label = entry.vote_count === 1 ? 'vote' : 'votes';
  const photoCount = Number(entry.photo_count) || 1;
  const photoBadge = photoCount > 1
    ? `<span class="photo-count">${photoCount} photos</span>`
    : '';
  return `<article class="card${leader}" id="entry-${escapeHtml(entry.id)}" data-entry-id="${escapeHtml(entry.id)}">
    <a class="card-photo" href="/e/${escapeHtml(entry.id)}">
      <img src="/media/${escapeHtml(entry.id)}" alt="Fence entered by ${escapeHtml(name)} in ${escapeHtml(entry.neighborhood)}" width="900" height="675" loading="lazy" decoding="async">
      <span class="rank ${rankClass}" data-rank>${escapeHtml(ordinal(entry.rank))}</span>
      ${photoBadge}
    </a>
    <div class="card-body">
      <div class="card-top">
        <h3>${escapeHtml(name)}</h3>
        <p class="place">${escapeHtml(entry.neighborhood)}</p>
      </div>
      ${note}
      <p class="votes"><span class="vote-num" data-vote-count>${entry.vote_count}</span> <span data-vote-label>${label}</span></p>
      <div class="card-actions">
        ${voteControl}
        ${shareBlock({ url: pageUrl, text: entryShareText(name), label: 'Share' })}
      </div>
    </div>
  </article>`;
}

export function followCallout() {
  return `<aside class="follow-callout" role="note">
    <div class="wrap">
      <p class="follow-callout-kicker">Required to enter or vote</p>
      <p class="follow-callout-text">You <strong>must follow Top Fence</strong>: <strong>@topfence.llc</strong> on Instagram or <strong>Top Fence</strong> on Facebook to <strong>enter</strong> or <strong>vote</strong>.</p>
    </div>
  </aside>`;
}

export function followNotice(action) {
  const verb = action === 'vote' ? 'vote' : 'enter';
  return `<p class="follow-notice">To ${verb}, you must be following Top Fence: <strong>@topfence.llc</strong> on Instagram or <strong>Top Fence</strong> on Facebook.</p>`;
}

export function followCheckbox({ id, checked = false, error = '' }) {
  return `<div class="check check-follow${error ? ' has-error' : ''}">
    <label for="${escapeHtml(id)}">
      <input id="${escapeHtml(id)}" name="follow" type="checkbox" value="yes" ${checked ? 'checked' : ''} required>
      <span>I follow Top Fence: @topfence.llc on Instagram or Top Fence on Facebook.</span>
    </label>
    ${error ? `<p class="field-error">${escapeHtml(error)}</p>` : ''}
  </div>`;
}

export function voteDialog() {
  return `<dialog id="vote-dialog" aria-labelledby="vote-title">
    <form id="vote-form" method="post" action="">
      <h2 id="vote-title">Vote for <span id="vote-for-name">this fence</span></h2>
      ${followNotice('vote')}
      <p>One vote per person. Your email and phone stay off the public page.</p>
      <div class="hp" aria-hidden="true">
        <label>Company website <input name="company_website" tabindex="-1" autocomplete="off"></label>
      </div>
      <div class="field">
        <label for="vote-email">Email <span class="req">Required</span></label>
        <input id="vote-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="254" required>
      </div>
      <div class="field">
        <label for="vote-phone">Phone <span class="req">Required</span></label>
        <input id="vote-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="32" required>
      </div>
      ${followCheckbox({ id: 'vote-follow' })}
      <p id="vote-error" class="field-error" hidden></p>
      <div class="form-actions">
        <button class="btn btn-gold" type="submit">Cast my vote</button>
        <button class="btn btn-ghost" type="button" data-close-dialog>Cancel</button>
      </div>
    </form>
  </dialog>`;
}

export function banner(kind, message) {
  if (!message) return '';
  return `<div class="banner banner-${escapeHtml(kind)}" role="${kind === 'error' ? 'alert' : 'status'}">${escapeHtml(message)}</div>`;
}

export function fieldError(code, field) {
  if (!code) return '';
  const owner = {
    name: 'full_name',
    email: 'email',
    phone: 'phone',
    neighborhood: 'neighborhood',
    note: 'note',
    photo_missing: 'photo',
    photo_too_many: 'photo',
    photo_type: 'photo',
    photo_small: 'photo',
    photo_large: 'photo',
    photo_invalid: 'photo',
    rules: 'agree',
    follow: 'follow',
    vote_follow: 'follow',
  }[code];
  return owner === field ? errorMessage(code) : '';
}

export { errorMessage, firstName, ordinal, DEADLINE_LABEL };
