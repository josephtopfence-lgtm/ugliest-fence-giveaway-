(function () {
  const countdown = document.querySelector('[data-countdown]');
  if (countdown) startCountdown(countdown);

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', () => copyText(button.dataset.copy || '', button));
  });

  if (navigator.share) {
    document.querySelectorAll('[data-native-share]').forEach((button) => {
      button.hidden = false;
      button.addEventListener('click', () => {
        navigator.share({
          title: button.dataset.title || 'Jacksonville\'s Ugliest Fence Giveaway',
          text: button.dataset.text || '',
          url: button.dataset.url || window.location.href,
        }).catch(() => {});
      });
    });
  }

  const photo = document.querySelector('#photo');
  const preview = document.querySelector('#photo-preview');
  const photoCountHint = document.querySelector('#photo-count-hint');
  const selectedPhotos = [];
  const previewUrls = [];
  const maxPhotos = 4;
  const maxBytes = 8 * 1024 * 1024;

  function photoKey(file) {
    return `${file.name}:${file.size}:${file.lastModified}`;
  }

  function syncPhotoInput() {
    if (!photo || typeof DataTransfer !== 'function') return;
    const transfer = new DataTransfer();
    selectedPhotos.forEach((file) => transfer.items.add(file));
    photo.files = transfer.files;
  }

  function renderPhotoPreviews() {
    if (!preview) return;
    previewUrls.splice(0).forEach((url) => URL.revokeObjectURL(url));
    preview.replaceChildren();
    if (selectedPhotos.length === 0) {
      preview.hidden = true;
      if (photoCountHint) photoCountHint.hidden = true;
      return;
    }
    selectedPhotos.forEach((file, index) => {
      const url = URL.createObjectURL(file);
      previewUrls.push(url);
      const item = document.createElement('div');
      item.className = 'photo-preview-item';
      const image = document.createElement('img');
      image.src = url;
      image.alt = `Selected fence photo ${index + 1}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'photo-remove';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove photo ${index + 1}`);
      remove.addEventListener('click', () => {
        selectedPhotos.splice(index, 1);
        syncPhotoInput();
        renderPhotoPreviews();
      });
      item.append(image, remove);
      preview.append(item);
    });
    preview.hidden = false;
    if (photoCountHint) {
      photoCountHint.hidden = false;
      photoCountHint.textContent = selectedPhotos.length === 1
        ? '1 photo selected. You can add up to 3 more.'
        : `${selectedPhotos.length} photos selected.`;
    }
  }

  if (photo && preview) {
    photo.addEventListener('change', () => {
      const incoming = [...(photo.files || [])];
      for (const file of incoming) {
        if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)) continue;
        if (selectedPhotos.some((existing) => photoKey(existing) === photoKey(file))) continue;
        if (selectedPhotos.length >= maxPhotos) {
          window.alert('You can add up to 4 photos per entry.');
          break;
        }
        if (file.size > maxBytes) {
          window.alert('Each photo must be 8 MB or smaller. Choose a smaller one.');
          continue;
        }
        selectedPhotos.push(file);
      }
      syncPhotoInput();
      renderPhotoPreviews();
    });
  }

  const gallery = document.querySelector('[data-gallery]');
  if (gallery) {
    const main = gallery.querySelector('[data-gallery-main]');
    gallery.querySelectorAll('[data-gallery-thumb]').forEach((button) => {
      button.addEventListener('click', () => {
        if (!main) return;
        main.src = button.dataset.src || main.src;
        gallery.querySelectorAll('[data-gallery-thumb]').forEach((thumb) => {
          thumb.classList.toggle('is-active', thumb === button);
        });
      });
    });
  }

  const note = document.querySelector('#note');
  const noteCount = document.querySelector('#note-count');
  if (note && noteCount) {
    const update = () => {
      noteCount.textContent = `${note.value.length}/400`;
    };
    note.addEventListener('input', update);
    update();
  }

  const entryForm = document.querySelector('#entry-form');
  if (entryForm) {
    entryForm.addEventListener('submit', (event) => {
      const files = selectedPhotos.length ? selectedPhotos : [...((photo && photo.files) || [])];
      if (files.length < 1) {
        event.preventDefault();
        window.alert('Add 1 to 4 photos of your fence.');
        return;
      }
      if (files.length > maxPhotos) {
        event.preventDefault();
        window.alert('You can add up to 4 photos per entry.');
        return;
      }
      if (files.some((file) => file.size > maxBytes)) {
        event.preventDefault();
        window.alert('Each photo must be 8 MB or smaller. Choose a smaller one.');
        return;
      }
      const button = entryForm.querySelector('[type="submit"]');
      window.setTimeout(() => {
        button.disabled = true;
        button.textContent = 'Sending…';
      }, 0);
    });
  }

  const dialog = document.querySelector('#vote-dialog');
  const voteForm = dialog ? dialog.querySelector('form') : null;
  if (dialog && voteForm && typeof dialog.showModal === 'function') {
    const voteName = document.querySelector('#vote-for-name');
    const voteError = document.querySelector('#vote-error');
    document.querySelectorAll('[data-open-vote]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        const card = button.closest('[data-entry-id]');
        const id = card ? card.dataset.entryId : '';
        voteForm.action = `/e/${id}/vote`;
        if (voteName) voteName.textContent = button.dataset.entryName || 'this fence';
        if (voteError) {
          voteError.hidden = true;
          voteError.textContent = '';
        }
        voteForm.reset();
        dialog.showModal();
        const email = voteForm.querySelector('input[name="email"]');
        if (email) email.focus();
      });
    });
    dialog.querySelectorAll('[data-close-dialog]').forEach((button) => {
      button.addEventListener('click', () => dialog.close());
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    voteForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = voteForm.querySelector('[type="submit"]');
      button.disabled = true;
      button.textContent = 'Sending…';
      if (voteError) voteError.hidden = true;
      try {
        const response = await fetch(voteForm.action, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
            'X-Requested-With': 'fetch',
          },
          body: new URLSearchParams(new FormData(voteForm)),
        });
        const data = await response.json();
        if (!data.ok) {
          if (voteError) {
            voteError.hidden = false;
            voteError.textContent = data.message || 'That vote could not be counted.';
          }
          return;
        }
        applyBoard(data.entries || []);
        dialog.close();
        toast(data.message || 'Vote counted. Thanks for voting.');
      } catch {
        voteForm.submit();
      } finally {
        button.disabled = false;
        button.textContent = 'Cast my vote';
      }
    });
  }
})();

function startCountdown(root) {
  const deadline = Number(root.dataset.deadline);
  const serverNow = Number(root.dataset.serverNow);
  const skew = serverNow - Date.now();
  const units = {
    days: root.querySelector('[data-unit="days"]'),
    hours: root.querySelector('[data-unit="hours"]'),
    minutes: root.querySelector('[data-unit="minutes"]'),
    seconds: root.querySelector('[data-unit="seconds"]'),
  };
  let reloaded = false;
  const tick = () => {
    let remaining = deadline - (Date.now() + skew);
    if (remaining <= 0) {
      remaining = 0;
      if (!reloaded) {
        reloaded = true;
        window.location.reload();
      }
    }
    const total = Math.floor(remaining / 1000);
    if (units.days) units.days.textContent = String(Math.floor(total / 86400));
    if (units.hours) units.hours.textContent = String(Math.floor((total % 86400) / 3600)).padStart(2, '0');
    if (units.minutes) units.minutes.textContent = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    if (units.seconds) units.seconds.textContent = String(total % 60).padStart(2, '0');
  };
  tick();
  window.setInterval(tick, 1000);
}

function applyBoard(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  document.querySelectorAll('[data-entry-id]').forEach((card) => {
    const data = byId.get(card.dataset.entryId);
    if (!data) return;
    const count = card.querySelector('[data-vote-count]');
    const label = card.querySelector('[data-vote-label]');
    if (count) count.textContent = String(data.votes);
    if (label) label.textContent = data.votes === 1 ? 'vote' : 'votes';
    const badge = card.querySelector('[data-rank]');
    if (badge) {
      badge.textContent = ordinal(data.rank);
      badge.className = `rank ${data.rank <= 3 ? `rank-${data.rank}` : 'rank-n'}`;
    }
    const rankText = card.querySelector('[data-rank-text]');
    if (rankText) rankText.textContent = ordinal(data.rank);
    card.classList.toggle('is-leader', data.rank === 1);
  });
  const total = document.querySelector('[data-total-votes]');
  if (total) {
    total.textContent = String(entries.reduce((sum, entry) => sum + Number(entry.votes || 0), 0));
  }
  const grid = document.querySelector('[data-grid]');
  if (grid && grid.dataset.sort !== 'new') {
    const order = new Map(entries.map((entry, index) => [entry.id, index]));
    const cards = [...grid.querySelectorAll('[data-entry-id]')];
    cards.sort((a, b) => (order.get(a.dataset.entryId) ?? 0) - (order.get(b.dataset.entryId) ?? 0));
    cards.forEach((card) => grid.append(card));
  }
}

function ordinal(n) {
  const value = Number(n);
  const tens = value % 100;
  const ones = value % 10;
  if (ones === 1 && tens !== 11) return `${value}st`;
  if (ones === 2 && tens !== 12) return `${value}nd`;
  if (ones === 3 && tens !== 13) return `${value}rd`;
  return `${value}th`;
}

async function copyText(text, button) {
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    const input = button.parentElement && button.parentElement.querySelector('[data-share-input]');
    if (input) {
      input.focus();
      input.select();
    }
    button.textContent = 'Select the link';
  }
  window.setTimeout(() => {
    button.textContent = original;
  }, 1800);
}

function toast(message) {
  const el = document.querySelector('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-on');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => el.classList.remove('is-on'), 4200);
}
