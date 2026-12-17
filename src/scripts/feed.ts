// ADHD-friendly controls, all in the browser and saved in localStorage:
// Top 10/15/25, topic filter, read state with progress, and focus mode.

const COUNTS = [10, 15, 25];
const COUNT_KEY = 'adhn:count';
const READ_KEY = 'adhn:read';
const READ_TTL = 7 * 24 * 3600_000;

type ReadMap = Record<string, number>;

function loadRead(): ReadMap {
  try {
    const map: ReadMap = JSON.parse(localStorage.getItem(READ_KEY) ?? '{}');
    const now = Date.now();
    for (const [id, at] of Object.entries(map)) if (now - at > READ_TTL) delete map[id];
    return map;
  } catch {
    return {};
  }
}

export function initFeed() {
  const list = document.querySelector<HTMLOListElement>('.stories');
  const stringsEl = document.getElementById('adhn-strings');
  if (!list || !stringsEl) return;

  const strings: Record<string, string> = JSON.parse(stringsEl.textContent ?? '{}');
  const fmt = (key: string, vars: Record<string, string | number>) =>
    (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

  const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
  const cards = [...list.querySelectorAll<HTMLLIElement>('.card')];
  const countButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-count]')];
  const chips = [...document.querySelectorAll<HTMLButtonElement>('.chip')];
  const progressText = $<HTMLElement>('.progress-text');
  const progressBar = $<HTMLElement>('.progress-bar > span');
  const doneText = $<HTMLElement>('.done-text');
  const filterEmpty = $<HTMLElement>('.filter-empty');
  const focusBar = $<HTMLElement>('.focus-bar');
  const focusCount = $<HTMLElement>('.focus-count');
  const focusPrev = $<HTMLButtonElement>('.focus-prev');

  let count = Number(localStorage.getItem(COUNT_KEY));
  if (!COUNTS.includes(count)) count = COUNTS[0];
  let topic = '';
  let read = loadRead();

  const isRead = (card: HTMLElement) => !!read[card.dataset.id!];
  const inTopN = () => cards.slice(0, count);
  const visibleCards = () => inTopN().filter((c) => !topic || c.dataset.topic === topic);

  function setRead(card: HTMLElement, value: boolean) {
    if (value) read[card.dataset.id!] = Date.now();
    else delete read[card.dataset.id!];
    localStorage.setItem(READ_KEY, JSON.stringify(read));
  }

  function render() {
    // A topic filter only makes sense if that topic is in the current top N.
    if (topic && !inTopN().some((c) => c.dataset.topic === topic)) topic = '';

    const visible = new Set(visibleCards());
    for (const card of cards) {
      card.hidden = !visible.has(card);
      const done = isRead(card);
      card.classList.toggle('is-read', done);
      const toggle = card.querySelector<HTMLButtonElement>('.read-toggle')!;
      toggle.setAttribute('aria-pressed', String(done));
      toggle.ariaLabel = toggle.title = strings[done ? 'markUnread' : 'markRead'];
    }

    for (const b of countButtons) b.setAttribute('aria-pressed', String(Number(b.dataset.count) === count));
    for (const chip of chips) {
      const t = chip.dataset.topic!;
      chip.hidden = !!t && !inTopN().some((c) => c.dataset.topic === t);
      chip.setAttribute('aria-pressed', String(t === topic));
    }

    const total = visible.size;
    const readCount = [...visible].filter(isRead).length;
    progressText.textContent = fmt('progress', { read: readCount, total });
    progressBar.style.width = total ? `${(readCount / total) * 100}%` : '0';
    document.body.classList.toggle('all-read', total > 0 && readCount === total);

    filterEmpty.hidden = total > 0;
    filterEmpty.textContent = fmt('filter.empty', { n: count });
    doneText.textContent = fmt('done.text', { n: count });
  }

  // Count switcher
  for (const button of countButtons) {
    button.addEventListener('click', () => {
      count = Number(button.dataset.count);
      localStorage.setItem(COUNT_KEY, String(count));
      render();
    });
  }

  // Topic filter (one topic at a time; click again to show all)
  for (const chip of chips) {
    chip.addEventListener('click', () => {
      topic = chip.dataset.topic === topic ? '' : chip.dataset.topic!;
      render();
    });
  }

  // Read state: the check button toggles, opening a link marks as read.
  list.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const card = target.closest<HTMLLIElement>('.card');
    if (!card) return;
    if (target.closest('.read-toggle')) {
      setRead(card, !isRead(card));
      render();
      if (document.body.classList.contains('focus') && isRead(card)) setTimeout(next, 250);
    } else if (target.closest('[data-marks-read]')) {
      setRead(card, true);
      render();
    }
  });

  // Another tab may have changed the read state.
  window.addEventListener('storage', (event) => {
    if (event.key === READ_KEY) {
      read = loadRead();
      render();
    }
  });

  // Focus mode: one post at a time.
  let focusList: HTMLLIElement[] = [];
  let focusIndex = 0;

  function showFocus() {
    for (const card of cards) card.classList.remove('current');
    const finished = focusIndex >= focusList.length;
    document.body.classList.toggle('focus-done', finished);
    if (!finished) {
      const card = focusList[focusIndex];
      card.classList.add('current');
      card.querySelector('details')?.setAttribute('open', '');
    }
    focusCount.textContent = `${Math.min(focusIndex + 1, focusList.length)} / ${focusList.length}`;
    focusPrev.disabled = focusIndex === 0;
    window.scrollTo({ top: 0 });
  }

  function openFocus() {
    focusList = visibleCards();
    if (!focusList.length) return;
    const firstUnread = focusList.findIndex((c) => !isRead(c));
    focusIndex = firstUnread === -1 ? 0 : firstUnread;
    document.body.classList.add('focus');
    focusBar.hidden = false;
    showFocus();
    $<HTMLButtonElement>('.focus-next').focus();
  }

  function closeFocus() {
    document.body.classList.remove('focus', 'focus-done');
    for (const card of cards) card.classList.remove('current');
    focusBar.hidden = true;
    render();
    $<HTMLButtonElement>('.focus-start').focus();
  }

  function next() {
    if (focusIndex < focusList.length) {
      focusIndex++;
      showFocus();
    }
  }

  function prev() {
    if (focusIndex > 0) {
      focusIndex--;
      showFocus();
    }
  }

  $('.focus-start').addEventListener('click', openFocus);
  $('.focus-close').addEventListener('click', closeFocus);
  $('.focus-next').addEventListener('click', next);
  focusPrev.addEventListener('click', prev);

  document.addEventListener('keydown', (event) => {
    if (!document.body.classList.contains('focus') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowRight' || event.key === 'j') next();
    else if (event.key === 'ArrowLeft' || event.key === 'k') prev();
    else if (event.key === 'Escape') closeFocus();
  });

  let touchX = 0;
  let touchY = 0;
  document.addEventListener(
    'touchstart',
    (event) => {
      touchX = event.touches[0].clientX;
      touchY = event.touches[0].clientY;
    },
    { passive: true },
  );
  document.addEventListener('touchend', (event) => {
    if (!document.body.classList.contains('focus')) return;
    const dx = event.changedTouches[0].clientX - touchX;
    const dy = event.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) next();
      else prev();
    }
  });

  render();
}
