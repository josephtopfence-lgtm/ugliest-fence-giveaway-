import { ERRORS, NOTICES, errorMessage } from './messages.js';
import { firstName, formatPhone, ordinal } from './validate.js';
import { formatTimestamp } from './time.js';
import {
  ASSET_V,
  banner,
  contestShareText,
  countdownBlock,
  entryCard,
  entryMobileBar,
  entryShareText,
  escapeHtml,
  fieldError,
  followCallout,
  followCheckbox,
  followNotice,
  homeMobileBar,
  layout,
  shareBlock,
  voteDialog,
} from './html.js';

const PAGE_TITLE = 'Jacksonville\'s Ugliest Fence Giveaway — Top Fence LLC';

export function renderHome(view) {
  const sort = view.sort === 'new' ? 'new' : 'top';
  const entries = view.entries || [];
  const totalVotes = entries.reduce((sum, entry) => sum + entry.vote_count, 0);
  const error = view.error ? errorMessage(view.error) : '';
  const photoNote = view.photoAgain ? ' Choose your fence photos again before resubmitting.' : '';
  const contestUrl = `${view.base}/`;
  return layout({
    title: PAGE_TITLE,
    canonical: contestUrl,
    image: `${view.base}/og.jpg`,
    mobile: homeMobileBar(view.closed),
    main: `
      ${followCallout()}
      <section class="hero">
        <div class="wrap hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">Jacksonville · St. Johns · Top Fence LLC</p>
            <h1><span class="h1-kicker">Jacksonville's</span><span class="h1-main">Ugliest</span><span class="h1-main">Fence</span><span class="h1-sub">Giveaway</span></h1>
            <p class="lede">The fence with the most votes wins a brand-new replacement in 2027. No judges. Open to residential customers only.</p>
            <p class="hero-follow"><strong>Must follow Top Fence</strong> (@topfence.llc on Instagram or Top Fence on Facebook) to enter or vote.</p>
            <p class="seal">Residential customers only</p>
            <div class="hero-actions">
              ${view.closed ? '<a class="btn btn-gold" href="#leaderboard">See the final leaderboard</a>' : '<a class="btn btn-gold" href="#enter">Enter your fence</a>'}
              <a class="btn btn-navy" href="#leaderboard">See the fences</a>
            </div>
            <p class="hero-slogan">No need to pay top dollar for Top Fence.</p>
          </div>
          <div class="hero-panel">
            ${countdownBlock(view.now, view.closed)}
            <dl class="stats">
              <div><dt>Fences entered</dt><dd data-total-entries>${entries.length}</dd></div>
              <div><dt>Votes cast</dt><dd data-total-votes>${totalVotes}</dd></div>
            </dl>
            ${shareBlock({ url: contestUrl, text: contestShareText(), label: 'Share the giveaway' })}
          </div>
        </div>
      </section>
      <section id="how" class="section">
        <div class="wrap">
          <div class="section-head">
            <p class="eyebrow">Three steps</p>
            <h2>How the giveaway works</h2>
          </div>
          <ol class="steps">
            <li>
              <span>1</span>
              <h3>Show the fence</h3>
              <p><strong>Follow Top Fence</strong> (@topfence.llc on Instagram or Top Fence on Facebook), then add 1 to 4 photos of the fence you have been meaning to replace. Add your neighborhood or ZIP.</p>
            </li>
            <li>
              <span>2</span>
              <h3>Rally the neighborhood</h3>
              <p>Share your link with friends, family, and neighbors. Each person must follow Top Fence (@topfence.llc on Instagram or Top Fence on Facebook) and gets one vote.</p>
            </li>
            <li>
              <span>3</span>
              <h3>Most votes win</h3>
              <p>When the clock hits zero, the top fence wins a brand-new replacement in 2027. Open to residential customers only.</p>
            </li>
          </ol>
        </div>
      </section>
      <section id="leaderboard" class="section section-alt">
        <div class="wrap">
          <div class="section-head section-row">
            <div>
              <p class="eyebrow">Most votes wins</p>
              <h2>Live leaderboard</h2>
              <p><strong>To vote, you must be following Top Fence</strong> (@topfence.llc on Instagram or Top Fence on Facebook). One vote per person. Email and phone are required to vote and are never shown here.</p>
              ${view.closed ? '' : followNotice('vote')}
            </div>
            <div class="sort" role="group" aria-label="Sort fences">
              <a href="/?sort=top#leaderboard" class="${sort === 'top' ? 'is-active' : ''}" ${sort === 'top' ? 'aria-current="true"' : ''}>Most votes</a>
              <a href="/?sort=new#leaderboard" class="${sort === 'new' ? 'is-active' : ''}" ${sort === 'new' ? 'aria-current="true"' : ''}>Newest</a>
            </div>
          </div>
          ${entries.length === 0 ? emptyState(view.closed) : `<div class="grid" data-grid data-sort="${sort}">${entries.map((entry) => entryCard(entry, { closed: view.closed, base: view.base })).join('')}</div>`}
          ${view.closed || entries.length === 0 ? '' : voteDialog()}
        </div>
      </section>
      <section id="enter" class="section">
        <div class="wrap narrow">
          ${view.closed ? '' : entryChecklist()}
          ${view.closed ? closedEntry() : entryForm(view, error, photoNote)}
        </div>
      </section>
      <section id="rules" class="section section-alt">
        <div class="wrap narrow">${rulesHtml()}</div>
      </section>`,
  });
}

function emptyState(closed) {
  if (closed) {
    return `<div class="empty">
      <img src="/logo.png?v=${ASSET_V}" alt="" width="96" height="96">
      <h3>No fences were entered.</h3>
      <p>Entries and voting are closed.</p>
    </div>`;
  }
  return `<div class="empty">
    <img src="/logo.png?v=${ASSET_V}" alt="" width="96" height="96">
    <h3>Be the first to enter Jacksonville's ugliest fence!</h3>
    <p>Snap the fence, share your link, and take the top spot.</p>
    <a class="btn btn-gold" href="#enter">Enter your fence</a>
  </div>`;
}

function entryChecklist() {
  return `<div class="entry-checklist">
    <p class="eyebrow">Entry checklist</p>
    <h2>Before you enter</h2>
    <ol>
      <li><strong>You must follow Top Fence</strong> to enter: <strong>@topfence.llc</strong> on Instagram or <strong>Top Fence</strong> on Facebook.</li>
      <li>Add 1 to 4 photos of the fence, up to 8 MB each.</li>
      <li>Share your Jacksonville or St. Johns neighborhood or ZIP.</li>
      <li><strong>Confirm you follow Top Fence</strong> and agree to the giveaway rules.</li>
    </ol>
  </div>`;
}

function closedEntry() {
  return `<div class="form-card">
    <div class="form-banner">Entries are closed</div>
    <div class="form-body">
      <h2>The contest is closed</h2>
      <p>The deadline was January 30, 2027 at 11:59 PM ET. New entries and votes are no longer accepted. The leaderboard shows the final tally, and Top Fence LLC will contact the winner.</p>
      <a class="btn btn-gold" href="#leaderboard">View the leaderboard</a>
    </div>
  </div>`;
}

function entryForm(view, error, photoNote) {
  const values = view.values || {};
  return `<form id="entry-form" class="form-card" method="post" action="/entries" enctype="multipart/form-data">
    <div class="form-banner">Submit your ugly fence</div>
    <div class="form-body">
      <h2>Get your voting link</h2>
      <p>Your first name, neighborhood, note, and photos go on the public board. Your email, phone, and last name stay private.</p>
      ${followNotice('enter')}
      ${banner('error', error ? `${error}${photoNote}` : '')}
      <div class="hp" aria-hidden="true">
        <label>Company website <input name="company_website" tabindex="-1" autocomplete="off"></label>
      </div>
      ${textField({
        id: 'full_name',
        name: 'full_name',
        label: 'Homeowner full name',
        value: values.full_name,
        error: fieldError(view.error, 'full_name'),
        autocomplete: 'name',
        maxlength: 80,
        required: true,
      })}
      ${textField({
        id: 'email',
        name: 'email',
        label: 'Email',
        type: 'email',
        value: values.email,
        error: fieldError(view.error, 'email'),
        autocomplete: 'email',
        inputmode: 'email',
        maxlength: 254,
        required: true,
      })}
      ${textField({
        id: 'phone',
        name: 'phone',
        label: 'Phone',
        type: 'tel',
        value: values.phone,
        error: fieldError(view.error, 'phone'),
        autocomplete: 'tel',
        inputmode: 'tel',
        maxlength: 32,
        required: true,
      })}
      ${textField({
        id: 'neighborhood',
        name: 'neighborhood',
        label: 'Jacksonville / St. Johns neighborhood or ZIP code',
        value: values.neighborhood,
        error: fieldError(view.error, 'neighborhood'),
        maxlength: 80,
        required: true,
        hint: 'Examples: Riverside, San Marco, Nocatee, 32205',
      })}
      <div class="field${fieldError(view.error, 'note') ? ' has-error' : ''}">
        <label for="note">Short note <span class="opt">Optional</span></label>
        <textarea id="note" name="note" rows="4" maxlength="400" aria-describedby="note-hint">${escapeHtml(values.note || '')}</textarea>
        <p class="hint" id="note-hint"><span id="note-count">0/400</span> · Tell the story. The uglier, the better.</p>
        ${fieldError(view.error, 'note') ? `<p class="field-error">${escapeHtml(fieldError(view.error, 'note'))}</p>` : ''}
      </div>
      <div class="field${fieldError(view.error, 'photo') ? ' has-error' : ''}">
        <label for="photo">Add 1 to 4 photos <span class="req">Required</span></label>
        <input id="photo" name="photos" type="file" accept="image/*" multiple required aria-describedby="photo-hint${fieldError(view.error, 'photo') ? ' photo-error' : ''}" ${fieldError(view.error, 'photo') ? 'aria-invalid="true"' : ''}>
        <p class="hint" id="photo-hint">Add 1 to 4 photos, up to 8 MB each. You can add them one at a time or all at once, and remove any photo before you submit. Photos are converted to JPG and location data is removed before anything goes public.</p>
        <p class="hint" id="photo-count-hint" hidden></p>
        ${fieldError(view.error, 'photo') ? `<p class="field-error" id="photo-error">${escapeHtml(fieldError(view.error, 'photo'))}</p>` : ''}
        <div id="photo-preview" class="photo-preview" hidden></div>
      </div>
      ${followCheckbox({
        id: 'follow',
        checked: Boolean(values.follow),
        error: fieldError(view.error, 'follow'),
      })}
      <div class="check${fieldError(view.error, 'agree') ? ' has-error' : ''}">
        <label for="agree">
          <input id="agree" name="agree" type="checkbox" value="yes" ${values.agree ? 'checked' : ''} required>
          <span>I agree to the <a href="#rules">giveaway rules</a>. I have the right to share these photos.</span>
        </label>
        ${fieldError(view.error, 'agree') ? `<p class="field-error">${escapeHtml(fieldError(view.error, 'agree'))}</p>` : ''}
      </div>
      <button class="btn btn-gold btn-block" type="submit">Enter my fence</button>
    </div>
  </form>`;
}

function textField({ id, name, label, value = '', error = '', type = 'text', autocomplete, inputmode, maxlength, required, hint }) {
  const described = [];
  if (hint) described.push(`${id}-hint`);
  if (error) described.push(`${id}-error`);
  return `<div class="field${error ? ' has-error' : ''}">
    <label for="${id}">${escapeHtml(label)} ${required ? '<span class="req">Required</span>' : ''}</label>
    <input id="${id}" name="${escapeHtml(name)}" type="${type}" value="${escapeHtml(value)}" maxlength="${maxlength}" ${required ? 'required' : ''} ${autocomplete ? `autocomplete="${escapeHtml(autocomplete)}"` : ''} ${inputmode ? `inputmode="${escapeHtml(inputmode)}"` : ''} ${described.length ? `aria-describedby="${described.join(' ')}"` : ''} ${error ? 'aria-invalid="true"' : ''}>
    ${hint ? `<p class="hint" id="${id}-hint">${escapeHtml(hint)}</p>` : ''}
    ${error ? `<p class="field-error" id="${id}-error">${escapeHtml(error)}</p>` : ''}
  </div>`;
}

export function renderEntry(view) {
  const entry = view.entry;
  const name = firstName(entry.full_name);
  const pageUrl = `${view.base}/e/${entry.id}`;
  const description = (entry.note
    ? `${name} in ${entry.neighborhood}: ${entry.note}`
    : `Vote for ${name}'s fence in ${entry.neighborhood}. Most votes wins a brand-new fence from Top Fence LLC in 2027. Open to residential customers only.`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  const notices = [
    view.submitted ? banner('ok', 'You are in. This page is your voting link. Send it to friends, family, and neighbors.') : '',
    view.voted ? banner('ok', 'Vote counted. Thanks for voting.') : '',
    view.error ? banner('error', errorMessage(view.error)) : '',
  ].join('');
  const rankClass = entry.rank <= 3 ? `rank-${entry.rank}` : 'rank-n';
  return layout({
    title: `${name}'s fence in ${entry.neighborhood} — Ugliest Fence Giveaway`,
    description,
    canonical: pageUrl,
    image: `${view.base}/media/${entry.id}`,
    mobile: entryMobileBar(view.closed),
    main: `
      ${followCallout()}
      <article class="entry-page wrap" data-entry-id="${escapeHtml(entry.id)}">
        <p class="back-link"><a href="/#leaderboard">All fences</a></p>
        ${notices}
        <div class="entry-layout">
          ${entryGallery(entry, name, rankClass)}
          <div class="entry-copy">
            <p class="eyebrow">Rank <span data-rank-text>${escapeHtml(ordinal(entry.rank))}</span></p>
            <h1>${escapeHtml(name)}</h1>
            <p class="place">${escapeHtml(entry.neighborhood)}</p>
            ${entry.note ? `<p class="note note-lg">${escapeHtml(entry.note)}</p>` : ''}
            <p class="votes votes-lg"><span class="vote-num" data-vote-count>${entry.vote_count}</span> <span data-vote-label>${entry.vote_count === 1 ? 'vote' : 'votes'}</span></p>
            ${shareBlock({ url: pageUrl, text: entryShareText(name), label: 'Share this fence' })}
            <div id="vote" class="vote-box">
              ${view.closed ? '<h2>Voting is closed</h2><p>Votes stopped January 30, 2027 at 11:59 PM ET.</p>' : voteForm(view, pageUrl)}
            </div>
          </div>
        </div>
      </article>`,
  });
}

function entryGallery(entry, name, rankClass) {
  const indexes = entry.photo_indexes?.length ? entry.photo_indexes : [0];
  const alt = `Fence entered by ${escapeHtml(name)} in ${escapeHtml(entry.neighborhood)}`;
  const thumbs = indexes.length > 1
    ? `<div class="entry-thumbs" role="list">${indexes.map((index, position) => {
      const src = index === 0 ? `/media/${escapeHtml(entry.id)}` : `/media/${escapeHtml(entry.id)}/${index}`;
      return `<button type="button" class="entry-thumb${position === 0 ? ' is-active' : ''}" data-gallery-thumb data-src="${src}" aria-label="Show photo ${position + 1} of ${indexes.length}">
        <img src="${src}" alt="" width="160" height="120" loading="lazy" decoding="async">
      </button>`;
    }).join('')}</div>`
    : '';
  return `<div class="entry-gallery" data-gallery>
          <div class="entry-photo">
            <img data-gallery-main src="/media/${escapeHtml(entry.id)}" alt="${alt}" width="1200" height="900">
            <span class="rank ${rankClass}" data-rank>${escapeHtml(ordinal(entry.rank))}</span>
          </div>
          ${thumbs}
        </div>`;
}

function adminPhotoThumbs(entry, className = 'thumb') {
  const indexes = entry.photo_indexes?.length ? entry.photo_indexes : [0];
  return `<div class="admin-photos">${indexes.map((index) => {
    const src = index === 0 ? `/admin/media/${escapeHtml(entry.id)}` : `/admin/media/${escapeHtml(entry.id)}/${index}`;
    return `<a href="${src}" target="_blank" rel="noopener noreferrer"><img class="${className}" src="${src}" alt="Photo ${index + 1} of ${indexes.length}"></a>`;
  }).join('')}</div>`;
}

function voteForm(view, pageUrl) {
  const values = view.values || {};
  return `<h2>Cast your vote</h2>
    ${followNotice('vote')}
    <p>One vote per person. Your email and phone are required so nobody votes twice, and they are never shown next to a fence.</p>
    <form id="entry-vote-form" method="post" action="${escapeHtml(pageUrl)}/vote">
      <div class="hp" aria-hidden="true">
        <label>Company website <input name="company_website" tabindex="-1" autocomplete="off"></label>
      </div>
      ${textField({
        id: 'voter-email',
        name: 'email',
        label: 'Email',
        type: 'email',
        value: values.email,
        error: fieldError(view.error, 'email'),
        autocomplete: 'email',
        inputmode: 'email',
        maxlength: 254,
        required: true,
      })}
      ${textField({
        id: 'voter-phone',
        name: 'phone',
        label: 'Phone',
        type: 'tel',
        value: values.phone,
        error: fieldError(view.error, 'phone'),
        autocomplete: 'tel',
        inputmode: 'tel',
        maxlength: 32,
        required: true,
      })}
      ${followCheckbox({
        id: 'voter-follow',
        checked: Boolean(values.follow),
        error: fieldError(view.error, 'follow'),
      })}
      <button class="btn btn-gold btn-block" type="submit">Cast my vote</button>
    </form>`;
}

function rulesHtml() {
  return `<div class="rules">
    <p class="eyebrow">Official rules</p>
    <h2>Giveaway rules</h2>
    <dl>
      <div><dt>Sponsor</dt><dd>Top Fence LLC, Jacksonville. Call <a href="tel:9049999779">904-999-9779</a>.</dd></div>
      <div><dt>Prize</dt><dd>One winner receives a free brand-new fence replacement in 2027. The giveaway is for residential customers only.</dd></div>
      <div><dt>How to enter</dt><dd>Following Top Fence (@topfence.llc on Instagram or Top Fence on Facebook) is required for both entering and voting. To enter, submit the form with your full name, email, phone, Jacksonville or St. Johns neighborhood or ZIP code, and 1 to 4 photos of the fence. No purchase necessary.</dd></div>
      <div><dt>Follow Top Fence</dt><dd>Following Top Fence (@topfence.llc on Instagram or Top Fence on Facebook) is required for both entering and voting.</dd></div>
      <div><dt>Who wins</dt><dd>The entry with the most votes when the contest closes wins. If two entries tie, the one submitted earlier wins.</dd></div>
      <div><dt>Voting</dt><dd>Following Top Fence (@topfence.llc on Instagram or Top Fence on Facebook) is required for both entering and voting. One vote per person. A repeated email address or phone number cannot vote again. Votes are checked on the server.</dd></div>
      <div><dt>Deadline</dt><dd>Entries and voting close January 30, 2027 at 11:59 PM Eastern Time. Anything submitted after that is not counted.</dd></div>
      <div><dt>Winner notification</dt><dd>Top Fence LLC will contact the winner using the email and phone submitted with the entry to schedule the 2027 replacement.</dd></div>
      <div><dt>Photos</dt><dd>Your first name, neighborhood or ZIP, note, and photos may be shown publicly. Your email, phone, and last name are not. You must have the right to share the photos. Location data is removed from each file before it is shown.</dd></div>
      <div><dt>Removal</dt><dd>Top Fence LLC may hide or remove entries that are spam, off-topic, or inappropriate.</dd></div>
    </dl>
  </div>`;
}

export function renderNotFound(view) {
  return layout({
    title: 'Fence not found — Top Fence LLC',
    robots: 'noindex',
    canonical: `${view.base}/`,
    mobile: homeMobileBar(false),
    main: `<section class="section"><div class="wrap narrow">
      <div class="empty">
        <img src="/logo.png?v=${ASSET_V}" alt="" width="96" height="96">
        <h1>That fence is not on the board</h1>
        <p>The link may be wrong, or the entry was removed.</p>
        <a class="btn btn-gold" href="/">Back to the giveaway</a>
      </div>
    </div></section>`,
  });
}

export function renderMessage(view) {
  return layout({
    title: `${view.title} — Top Fence LLC`,
    robots: 'noindex',
    mobile: '',
    bodyClass: 'is-admin',
    main: `<section class="section"><div class="wrap narrow">
      <div class="empty"><h1>${escapeHtml(view.title)}</h1><p>${escapeHtml(view.message)}</p><a class="btn btn-gold" href="/">Back to the giveaway</a></div>
    </div></section>`,
  });
}

export function renderLocked(view) {
  const message = view.reason === 'short'
    ? 'Admin is locked because ADMIN_PASSWORD is shorter than 12 characters. Set a longer password in the environment and restart the app.'
    : 'Admin is locked. Set the ADMIN_PASSWORD environment variable to a password of at least 12 characters, then restart the app.';
  return layout({
    title: 'Admin locked — Top Fence LLC',
    robots: 'noindex, nofollow',
    bodyClass: 'is-admin',
    main: `<section class="section"><div class="wrap narrow">
      <div class="form-card">
        <div class="form-banner">Admin</div>
        <div class="form-body">
          <h1>Admin is locked</h1>
          <p>${escapeHtml(message)}</p>
        </div>
      </div>
    </div></section>`,
  });
}

export function renderLogin(view) {
  const message = view.error ? errorMessage(view.error) : '';
  return layout({
    title: 'Admin sign in — Top Fence LLC',
    robots: 'noindex, nofollow',
    bodyClass: 'is-admin',
    main: `<section class="section"><div class="wrap narrow">
      <form class="form-card" method="post" action="/admin/login">
        <div class="form-banner">Admin</div>
        <div class="form-body">
          <h1>Lead desk</h1>
          <p>Sign in to see entrant and voter leads, export CSV files, and hide or remove entries.</p>
          ${banner('error', message)}
          <label class="sr-only" for="admin-user">Username</label>
          <input class="sr-only" id="admin-user" name="username" value="admin" autocomplete="username" readonly>
          <div class="field">
            <label for="password">Password</label>
            <input id="password" name="password" type="password" autocomplete="current-password" required minlength="12" maxlength="200">
          </div>
          <button class="btn btn-gold btn-block" type="submit">Sign in</button>
        </div>
      </form>
    </div></section>`,
  });
}

export function renderDashboard(view) {
  const entries = view.entries || [];
  const votes = view.votes || [];
  const notice = view.notice ? NOTICES[view.notice] : '';
  return layout({
    title: 'Admin — Top Fence LLC',
    robots: 'noindex, nofollow',
    bodyClass: 'is-admin',
    extraScript: `/js/admin.js?v=${ASSET_V}`,
    main: `
      <section class="section">
        <div class="wrap">
          <div class="admin-bar">
            <div>
              <p class="eyebrow">Top Fence LLC</p>
              <h1>Lead desk</h1>
            </div>
            <form method="post" action="/admin/logout">
              <input type="hidden" name="csrf" value="${escapeHtml(view.csrf)}">
              <button class="btn btn-ghost" type="submit">Sign out</button>
            </form>
          </div>
          ${banner('ok', notice)}
          <div class="admin-stats">
            <div><span>${entries.length}</span>Entrants</div>
            <div><span>${entries.filter((entry) => entry.hidden).length}</span>Hidden</div>
            <div><span>${votes.length}</span>Voters</div>
          </div>
          <label class="filter-label" for="lead-filter">Filter leads</label>
          <input id="lead-filter" type="search" placeholder="Filter by name, email, phone, or neighborhood" autocomplete="off">
          <div class="admin-block">
            <div class="section-row">
              <h2>Entrants</h2>
              <a class="btn btn-gold" href="/admin/entrants.csv">Download entrants CSV</a>
            </div>
            ${entries.length === 0 ? '<p class="hint">No entries yet.</p>' : entrantTable(entries, view.csrf, view.base)}
          </div>
          <div class="admin-block">
            <div class="section-row">
              <h2>Voters</h2>
              <a class="btn btn-gold" href="/admin/voters.csv">Download voters CSV</a>
            </div>
            ${votes.length === 0 ? '<p class="hint">No votes yet.</p>' : voterTable(votes)}
          </div>
        </div>
      </section>`,
  });
}

function entrantTable(entries, csrf, base) {
  const rows = entries.map((entry) => {
    const status = entry.hidden ? 'Hidden' : 'Live';
    const toggle = entry.hidden
      ? adminPost(`/admin/entries/${entry.id}/unhide`, csrf, 'Unhide', 'btn-navy')
      : adminPost(`/admin/entries/${entry.id}/hide`, csrf, 'Hide', 'btn-ghost');
    return `<tr data-filter-row>
      <td data-label="Photos">${adminPhotoThumbs(entry)}</td>
      <td data-label="Name">${escapeHtml(entry.full_name)}</td>
      <td data-label="Email"><a href="mailto:${escapeHtml(entry.email)}">${escapeHtml(entry.email)}</a></td>
      <td data-label="Phone"><a href="tel:${escapeHtml(entry.phone)}">${escapeHtml(formatPhone(entry.phone))}</a></td>
      <td data-label="Neighborhood">${escapeHtml(entry.neighborhood)}</td>
      <td data-label="Note">${escapeHtml(entry.note)}</td>
      <td data-label="Votes">${entry.vote_count}</td>
      <td data-label="Entered">${escapeHtml(formatTimestamp(entry.created_at))}</td>
      <td data-label="Status"><span class="pill ${entry.hidden ? 'pill-off' : 'pill-on'}">${status}</span></td>
      <td data-label="Actions" class="action-cell">
        <div class="action-cell-inner">
          <a href="${escapeHtml(base)}/e/${escapeHtml(entry.id)}">Public link</a>
          ${toggle}
          ${adminPost(`/admin/entries/${entry.id}/delete`, csrf, 'Remove', 'btn-danger')}
        </div>
      </td>
    </tr>`;
  }).join('');
  return `<div class="table-wrap"><table>
    <thead><tr>
      <th>Photos</th><th>Name</th><th>Email</th><th>Phone</th><th>Neighborhood</th><th>Note</th><th>Votes</th><th>Entered</th><th>Status</th><th>Actions</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function voterTable(votes) {
  const rows = votes.map((vote) => `<tr data-filter-row>
    <td data-label="Email">${escapeHtml(vote.email)}</td>
    <td data-label="Phone"><a href="tel:${escapeHtml(vote.phone)}">${escapeHtml(formatPhone(vote.phone))}</a></td>
    <td data-label="Voted for">${escapeHtml(vote.entry_name)}</td>
    <td data-label="Neighborhood">${escapeHtml(vote.entry_neighborhood)}</td>
    <td data-label="When">${escapeHtml(formatTimestamp(vote.created_at))}</td>
  </tr>`).join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>Email</th><th>Phone</th><th>Voted for</th><th>Neighborhood</th><th>When</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function adminPost(action, csrf, label, style) {
  return `<form method="post" action="${escapeHtml(action)}">
    <input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
    <button class="btn ${style}" type="submit">${escapeHtml(label)}</button>
  </form>`;
}

export function renderDeleteConfirm(view) {
  const entry = view.entry;
  return layout({
    title: 'Remove entry — Top Fence LLC',
    robots: 'noindex, nofollow',
    bodyClass: 'is-admin',
    main: `<section class="section"><div class="wrap narrow">
      <form class="form-card" method="post" action="/admin/entries/${escapeHtml(entry.id)}/delete">
        <div class="form-banner">Remove entry</div>
        <div class="form-body">
          <h1>Remove this entry?</h1>
          <p>This deletes <strong>${escapeHtml(entry.full_name)}</strong> in ${escapeHtml(entry.neighborhood)}, every photo, and every vote for this fence. This cannot be undone.</p>
          <div class="confirm-photos">${adminPhotoThumbs(entry, 'confirm-photo')}</div>
          <input type="hidden" name="csrf" value="${escapeHtml(view.csrf)}">
          <input type="hidden" name="confirm" value="yes">
          <div class="form-actions">
            <button class="btn btn-danger" type="submit">Remove entry</button>
            <a class="btn btn-ghost" href="/admin">Cancel</a>
          </div>
        </div>
      </form>
    </div></section>`,
  });
}

export { ERRORS };
