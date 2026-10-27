import {
  toISODate, parseISODate, greetingLines, sanitizeOwnerName, MAX_OWNER_NAME, dailyIndex, dailyOrder, sanitizeName, dishKey, safeUrl, linkHost,
  groupDishes, sortDishes, filterDishes, entriesByDate, monthGrid, newId, cleanEntry, cleanDishMeta, buildBackup,
  validateBackup, pickLang, tr, cookedLabel, formatDate, isISODate, MAX_PHOTOS_PER_ENTRY, MAX_PHOTOS_PER_DISH,
  MAX_LINKS_PER_DISH, weekDays, daysAgoLabel,
} from './logic.js';
import * as db from './db.js';
import { processImage, readClipboardImage, blobToDataURL, dataURLToBlob } from './photos.js';

const PANELS = ['home', 'calendar', 'book'];
const MAX_BACKUP_BYTES = 200 * 1024 * 1024;

// In the Android app, vendor/capacitor.js exposes the bridge to the native plugins.
const cap = window.capacitorExports;
const native = !!(cap && cap.Capacitor.isNativePlatform());
const Native = native
  ? {
      App: cap.registerPlugin('App'),
      Filesystem: cap.registerPlugin('Filesystem'),
      Share: cap.registerPlugin('Share'),
      ClipboardImage: cap.registerPlugin('ClipboardImage'), // android/.../ClipboardImagePlugin.java
      SystemBarsTheme: cap.registerPlugin('SystemBarsTheme'), // android/.../SystemBarsThemePlugin.java
    }
  : null;

const state = {
  entries: [],
  metas: [],
  langPref: 'auto',
  lang: 'it',
  name: '',
  shuffle: 0,
  panel: 0,
  calYear: 0,
  calMonth: 0,
  calSel: '',
  calView: 'month',
  sort: 'count',
  query: '',
  // New photos picked in the add or edit sheet, before saving: { id, blob, url }.
  pending: [],
  pendingLimit: MAX_PHOTOS_PER_ENTRY,
  pendingBox: null,
  note: 'camera',
  addPreset: null,
};

const photoUrls = new Map();
const $ = (id) => document.getElementById(id);
const t = (key, vars) => tr(state.lang, key, vars);
const today = () => toISODate(new Date());
// "20 ottobre · 7 giorni fa"
const dateAgo = (iso, style) => `${formatDate(iso, state.lang, style)} · ${daysAgoLabel(state.lang, iso, today())}`;

// Grouping is recomputed only when state.entries or state.metas is replaced (never mutated in place).
let dishCache = { entries: null, metas: null, list: [] };
function allDishes() {
  if (dishCache.entries !== state.entries || dishCache.metas !== state.metas) {
    dishCache = { entries: state.entries, metas: state.metas, list: groupDishes(state.entries, state.metas) };
  }
  return dishCache.list;
}

// ---------- Tiny DOM helpers (no innerHTML: user text always goes in as text) ----------

function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  calendar: 'M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 10h18M8 3v4M16 3v4',
  book: 'M5 18V6a3 3 0 0 1 3-3h11v15H8a3 3 0 0 0-3 3 3 3 0 0 0 3 3h11v-3',
  plus: 'M12 5v14M5 12h14',
  shuffle: 'M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
  close: 'M6 6l12 12M18 6 6 18',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  gallery: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M15 9h.01',
  paste: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 13h6M9 17h4',
  check: 'm5 12 5 5 9-10',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
};

const theme = window.mestoloTheme;

function themeButton() {
  const dark = theme.current() === 'dark';
  return h('button', {
    type: 'button',
    class: 'icon-btn',
    'aria-label': t(dark ? 'toLight' : 'toDark'),
    onclick: (ev) => {
      const r = ev.currentTarget.getBoundingClientRect();
      theme.set(dark ? 'light' : 'dark', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    },
  }, icon(dark ? 'sun' : 'moon', 20));
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function icon(name, size = 22, stroke = 2) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', stroke);
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}

function plate(cls = 'plate', steam = true) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('class', cls);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', steam ? '1.6' : '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    s.append(e);
  };
  add('circle', { cx: 24, cy: 26, r: 15 });
  add('circle', { cx: 24, cy: 26, r: 10 });
  if (steam) add('path', { d: 'M14 10c2 2 0 4 2 6M22 8c2 2 0 4 2 6M30 10c2 2 0 4 2 6' });
  return s;
}

function logo() {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 100 100');
  s.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    s.append(e);
  };
  add('rect', { width: 100, height: 100, rx: 30, fill: '#3A2D29' });
  add('path', { d: 'M56 58 74 18', stroke: '#FFDBD0', 'stroke-width': 8, 'stroke-linecap': 'round' });
  add('path', { d: 'M22 58H62A20 20 0 0 1 22 58Z', fill: '#FFB59E' });
  return s;
}

const toneClass = (key) => 'tone-' + dailyIndex(key, 4);

async function photoUrl(id) {
  if (photoUrls.has(id)) return photoUrls.get(id);
  const blob = await db.getPhoto(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  photoUrls.set(id, url);
  return url;
}

// A tonal placeholder that swaps in the dish photo once it is loaded.
function thumb(dish, cls, big) {
  const box = h('div', { class: `thumb ${toneClass(dish.key)} ${cls || ''}` });
  if (big) box.append(h('div', { class: 'glow' }));
  box.append(plate(big ? 'plate' : '', big));
  const id = dish.photoIds && dish.photoIds[0];
  if (id) {
    photoUrl(id).then((url) => {
      if (!url) return;
      const img = h('img', { src: url, alt: '' });
      const keep = box.querySelector('.badge');
      box.replaceChildren(img);
      if (keep) box.append(keep);
    });
  }
  return box;
}

let toastTimer = 0;
// action: optional { label, run } shown as a button (e.g. Undo); the toast then stays longer.
function toast(msg, action) {
  const el = $('toast');
  el.replaceChildren(h('span', { text: msg }));
  el.classList.toggle('has-action', !!action);
  if (action) {
    el.append(h('button', { type: 'button', class: 'toast-action', onclick: () => {
      el.classList.remove('show');
      action.run();
    } }, action.label));
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 5000 : 2600);
}

// Drag a sheet down to close it: from the handle or header, or from the content when it is
// already scrolled to the top. A short drag springs back.
function enableSwipeToClose(dlg) {
  let startY = null;
  let startT = 0;
  let dy = 0;
  let dragging = false;
  dlg.addEventListener('touchstart', (ev) => {
    startY = null;
    if (ev.touches.length !== 1 || dlg.classList.contains('closing')) return;
    const scroller = ev.target.closest('.sheet-scroll');
    const onHandle = !!ev.target.closest('.grab, .sheet-head');
    if (!onHandle && scroller && scroller.scrollTop > 0) return;
    startY = ev.touches[0].clientY;
    startT = performance.now();
    dy = 0;
    dragging = false;
  }, { passive: true });
  dlg.addEventListener('touchmove', (ev) => {
    if (startY === null) return;
    const d = ev.touches[0].clientY - startY;
    if (!dragging) {
      if (d < -6) { startY = null; return; } // scrolling up: leave it to the content
      if (d < 8) return;
      dragging = true;
      dlg.style.transition = 'none';
    }
    ev.preventDefault();
    dy = Math.max(0, d);
    dlg.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = () => {
    if (!dragging) { startY = null; return; }
    dragging = false;
    startY = null;
    const speed = dy / Math.max(1, performance.now() - startT);
    dlg.style.transition = 'transform .2s ease-in';
    if ((dy > 120 || speed > 0.6) && (!dlg.beforeDismiss || dlg.beforeDismiss())) {
      dlg.style.transform = 'translateY(100%)';
      dlg.classList.add('swipe-closing');
      setTimeout(() => {
        dlg.close();
        dlg.classList.remove('swipe-closing');
        dlg.style.transform = '';
        dlg.style.transition = '';
      }, 200);
    } else {
      dlg.style.transform = '';
      setTimeout(() => { dlg.style.transition = ''; }, 200);
    }
  };
  dlg.addEventListener('touchend', end);
  dlg.addEventListener('touchcancel', end);
}

// Press and hold (about half a second) runs fn instead of the normal tap.
function onLongPress(el, fn) {
  let timer = 0;
  let start = null;
  let fired = false;
  const cancel = () => { clearTimeout(timer); start = null; };
  el.addEventListener('pointerdown', (ev) => {
    fired = false;
    start = { x: ev.clientX, y: ev.clientY };
    timer = setTimeout(() => {
      fired = true;
      start = null;
      if (navigator.vibrate) navigator.vibrate(15);
      fn();
    }, 550);
  });
  el.addEventListener('pointermove', (ev) => {
    if (start && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 10) cancel();
  });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  // Swallow the click that follows a long press.
  el.addEventListener('click', (ev) => {
    if (fired) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      fired = false;
    }
  }, true);
  return el;
}

// ---------- Navigation and swipe ----------

// While a nav-button scroll is animating, the pager passes over the panels in between:
// scroll events are ignored until it lands, so the nav and dots don't flicker.
let navTarget = null;
let navTimer = 0;

function goTo(i, smooth = true) {
  const pager = $('pager');
  navTarget = smooth ? i : null;
  clearTimeout(navTimer);
  if (smooth) navTimer = setTimeout(() => { navTarget = null; }, 1000);
  setPanel(i);
  pager.scrollTo({ left: i * pager.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Closes a sheet with the opening animation played in reverse.
function closeSheet(dlg) {
  if (!dlg.open || dlg.classList.contains('closing')) return;
  if (reduceMotion.matches) {
    dlg.close();
    return;
  }
  dlg.classList.add('closing');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    dlg.classList.remove('closing');
    dlg.close();
  };
  dlg.addEventListener('animationend', finish, { once: true });
  setTimeout(finish, 400);
}

// Closing by the user (back button, swipe, tap outside, Escape): a sheet can intercept it,
// e.g. the add sheet saves what was written.
function dismissSheet(dlg) {
  if (dlg.beforeDismiss && !dlg.beforeDismiss()) return;
  closeSheet(dlg);
}

function setPanel(i) {
  state.panel = i;
  [...$('nav').children].forEach((b, j) => (j === i ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  [...$('dots').children].forEach((d, j) => d.classList.toggle('on', j === i));
  PANELS.forEach((p, j) => {
    const el = $('panel-' + p);
    el.inert = j !== i;
  });
}

function renderNav() {
  const items = [
    ['home', 'navHome'],
    ['calendar', 'navCalendar'],
    ['book', 'navBook'],
  ];
  $('nav').setAttribute('aria-label', t('navSections'));
  $('nav').replaceChildren(
    ...items.map(([ic, key], i) =>
      h('button', { type: 'button', 'aria-label': t(key), onclick: () => goTo(i) }, icon(ic, 20), h('span', { class: 'label', text: t(key) })),
    ),
  );
  const fab = $('fab');
  fab.setAttribute('aria-label', t('add'));
  fab.replaceChildren(icon('plus', 30, 2.4));
  setPanel(state.panel);
}

// ---------- Home ----------

function renderHome() {
  const now = new Date();
  const iso = today();
  const dishes = allDishes();
  const panel = $('panel-home');

  const top = h('div', { class: 'wrap' },
    h('div', { class: 'brand-row' },
      h('div', { class: 'brand' }, logo(), h('span', { text: t('appName') })),
      h('div', { class: 'top-actions' },
        themeButton(),
        h('button', { type: 'button', class: 'privacy-chip', onclick: openSettings, 'aria-label': t('settings') }, icon('lock', 14), t('private')),
      ),
    ),
    h('div', { class: 'hello' },
      h('p', { class: 'eyebrow', text: formatDate(iso, state.lang, 'weekday') }),
      h('h1', { class: 'h1', id: 'greeting' }, ...greetingLines(state.lang, now.getHours(), state.name).flatMap((line, i) => (i ? [h('br'), line] : [line]))),
    ),
  );

  const tipBox = h('div', { class: 'wrap-tight' });
  if (dishes.length) {
    const order = dailyOrder(dishes, iso);
    const d = order[state.shuffle % order.length];
    const pic = thumb(d, '', true);
    pic.append(h('div', { class: 'badge', text: t('lastTime', { date: dateAgo(d.last) }) }));
    tipBox.append(
      h('div', { class: 'tip-head' },
        h('h2', { class: 'section-label', text: t('todayTip') }),
        dishes.length > 1
          ? h('button', { type: 'button', class: 'tonal-btn', 'aria-label': t('anotherAria'), onclick: () => { state.shuffle += 1; renderHome(); } }, icon('shuffle', 18), t('another'))
          : null,
      ),
      h('button', { type: 'button', class: `tip ${toneClass(d.key)}`, onclick: () => openDish(d.key) },
        pic,
        h('div', { class: 'body' },
          h('div', {}, h('div', { class: 'name', text: d.name }), h('div', { class: 'sub', text: cookedLabel(state.lang, d.count) })),
          h('div', { class: 'go' }, icon('arrow', 22, 2.2)),
        ),
      ),
    );
  } else {
    tipBox.append(
      h('div', { class: 'tip-head' }, h('h2', { class: 'section-label', text: t('todayTip') })),
      h('div', { class: 'empty-card' }, h('h3', { text: t('emptyTipTitle') }), h('p', { text: t('emptyTipText') })),
    );
  }

  const recent = [...state.entries].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1)).slice(0, 4);
  const recentBox = recent.length
    ? h('div', { class: 'recent' },
        h('h3', { text: t('recentDishes') }),
        h('div', { class: 'chip-row' },
          recent.map((e) => h('button', { type: 'button', class: 'chip', onclick: () => openDish(dishKey(e.name)) }, h('span', { text: `${e.name} · ${formatDate(e.date, state.lang, 'short')}` }))),
        ),
      )
    : null;

  panel.replaceChildren(top, tipBox, recentBox || '');
}

// ---------- Calendar ----------

// One cooked time as a card. The thumbnail falls back to the dish's photos, so a photo added
// later from the edit screen also shows here.
function entryCard(e) {
  const key = dishKey(e.name);
  const dish = allDishes().find((x) => x.key === key);
  const d = { key, photoIds: e.photoIds.length ? e.photoIds : dish ? dish.photoIds : [] };
  const meta = [e.link ? linkHost(e.link) : null, e.photoIds.length ? t('photoCount', { n: e.photoIds.length }) : null].filter(Boolean).join(' · ');
  // Press and hold removes this time from the calendar (after confirming).
  return onLongPress(h('button', { type: 'button', class: 'row-card', onclick: () => openDish(key) },
    thumb(d), h('div', { class: 'txt' }, h('div', { class: 'title', text: e.name }), meta ? h('div', { class: 'meta', text: meta }) : null),
    icon('right', 22)), () => removeEntry(e));
}

function setCalSel(iso) {
  state.calSel = iso;
  const d = parseISODate(iso);
  state.calYear = d.getFullYear();
  state.calMonth = d.getMonth();
}

function renderCalendar() {
  const panel = $('panel-calendar');
  const byDate = entriesByDate(state.entries);
  const iso = today();
  const week = state.calView === 'week';
  const monthIso = toISODate(new Date(state.calYear, state.calMonth, 1));
  const days = weekDays(state.calSel);
  const shift = (n) => {
    if (week) {
      const s = parseISODate(state.calSel);
      setCalSel(toISODate(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * n)));
    } else {
      const d = new Date(state.calYear, state.calMonth + n, 1);
      setCalSel(iso.startsWith(toISODate(d).slice(0, 8)) ? iso : toISODate(d));
    }
    renderCalendar();
  };
  const setView = (v) => {
    state.calView = v;
    db.setSetting('calView', v).catch(() => {});
    renderCalendar();
  };
  const title = week
    ? `${formatDate(days[0], state.lang, 'dayShort')} – ${formatDate(days[6], state.lang, 'dayShort')}`
    : formatDate(monthIso, state.lang, 'month');

  const head = h('div', { class: 'wrap' },
    h('p', { class: 'eyebrow', text: t('whatCooked') }),
    h('div', { class: 'cal-head' },
      h('h1', { class: 'h2', id: 'cal-title', text: title }),
      h('div', { class: 'arrows' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': t(week ? 'prevWeek' : 'prevMonth'), onclick: () => shift(-1) }, icon('left', 20, 2.2)),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': t(week ? 'nextWeek' : 'nextMonth'), onclick: () => shift(1) }, icon('right', 20, 2.2)),
      ),
    ),
    h('div', { class: 'chip-row view-row', role: 'group', 'aria-label': t('calView') },
      [['month', 'viewMonth'], ['week', 'viewWeek']].map(([v, key]) =>
        h('button', { type: 'button', class: 'chip', 'aria-pressed': state.calView === v ? 'true' : 'false', onclick: () => setView(v) }, h('span', { text: t(key) })))),
  );

  if (week) {
    // Week agenda: every day of the week with what was cooked, empty days as a short line.
    panel.replaceChildren(head,
      h('div', { class: 'wrap week-list' },
        days.map((c) => {
          const list = byDate.get(c) || [];
          return h('div', { class: `week-day${c === iso ? ' today' : ''}` },
            h('div', { class: 'week-day-head' },
              h('h2', { class: 'section-label', text: formatDate(c, state.lang, 'weekday') }),
              h('button', { type: 'button', class: 'icon-btn plain', 'aria-label': `${t('addThisDay')}: ${formatDate(c, state.lang)}`, onclick: () => openAdd({ date: c }) }, icon('plus', 20))),
            list.length ? list.map(entryCard) : h('div', { class: 'week-empty', text: '—' }));
        }),
      ),
    );
    return;
  }

  const cells = monthGrid(state.calYear, state.calMonth);
  const grid = h('div', { class: 'cal-grid' },
    cells.map((c) => {
      if (!c) return h('span', { class: 'day blank', 'aria-hidden': 'true' });
      const list = byDate.get(c) || [];
      const label = formatDate(c, state.lang) + (list.length ? ', ' + list.map((e) => e.name).join(', ') : '');
      return h('button', {
        type: 'button',
        class: `day${list.length ? ' has' : ''}${c === iso ? ' today' : ''}`,
        'aria-pressed': c === state.calSel ? 'true' : 'false',
        'aria-label': label,
        onclick: () => { state.calSel = c; renderCalendar(); },
      }, h('span', { text: String(Number(c.slice(8))) }), h('span', { class: 'dot' }));
    }),
  );

  const sel = state.calSel;
  const dayEntries = byDate.get(sel) || [];
  const dayList = h('div', { class: 'day-list' },
    h('h2', { class: 'section-label', text: formatDate(sel, state.lang, 'weekday') }),
    dayEntries.length ? dayEntries.map(entryCard) : h('div', { class: 'dashed', text: t('nothingThatDay') }),
    h('div', {}, h('button', { type: 'button', class: 'chip', onclick: () => openAdd({ date: sel }) }, icon('plus', 16), h('span', { text: t('addThisDay') }))),
  );

  panel.replaceChildren(
    head,
    h('div', { class: 'wrap-tight' },
      h('div', { class: 'cal' }, h('div', { class: 'cal-week', 'aria-hidden': 'true' }, t('weekdaysShort').map((d) => h('span', { text: d }))), grid),
    ),
    h('div', { class: 'wrap' }, dayList),
  );
}

// ---------- Recipe book ----------

function renderBook() {
  const panel = $('panel-book');
  const dishes = allDishes();
  const times = state.entries.length;
  const summary = dishes.length === 1 ? t('bookSummaryOne', { times }) : t('bookSummary', { dishes: dishes.length, times });
  const list = h('div', { class: 'book-list', id: 'book-list' });

  const sorts = [['count', 'sortCount'], ['recent', 'sortRecent'], ['az', 'sortAz']];
  const sortRow = h('div', { class: 'chip-row sort-row', role: 'group', 'aria-label': t('sortBy') },
    sorts.map(([m, key]) =>
      h('button', { type: 'button', class: 'chip', 'aria-pressed': state.sort === m ? 'true' : 'false', onclick: () => { state.sort = m; renderBook(); } }, h('span', { text: t(key) }))),
  );

  const input = h('input', { id: 'book-search', type: 'search', placeholder: t('search'), autocomplete: 'off', enterkeyhint: 'search', value: state.query });
  input.addEventListener('input', () => { state.query = input.value; renderBookList(); });

  panel.replaceChildren(
    h('div', { class: 'wrap' },
      h('p', { class: 'eyebrow', text: dishes.length ? summary : '' }),
      h('h1', { class: 'h2', id: 'book-title', text: t('navBook') }),
    ),
    h('div', { class: 'wrap-tight' },
      h('div', { class: 'search' }, h('label', { class: 'sr-only', for: 'book-search', text: t('search') }), icon('search', 20), input),
      sortRow,
      list,
    ),
  );
  renderBookList();
}

function renderBookList() {
  const list = $('book-list');
  if (!list) return;
  const all = allDishes();
  if (!all.length) {
    list.replaceChildren(h('div', { class: 'dashed', text: t('bookEmpty') }));
    return;
  }
  const dishes = sortDishes(filterDishes(all, state.query), state.sort, state.lang);
  if (!dishes.length) {
    list.replaceChildren(h('div', { class: 'dashed', text: t('noResults') }));
    return;
  }
  list.replaceChildren(
    ...dishes.map((d) => {
      const meta = [t('last', { date: dateAgo(d.last) }), d.link ? t('withLink') : null].filter(Boolean).join(' · ');
      const undoable = lastPlainEntry(d);
      // Sibling buttons: the row opens the dish, the counter logs it as cooked today, − takes one back.
      return h('div', { class: 'row-card book-row' },
        onLongPress(h('button', { type: 'button', class: 'row-main', onclick: () => openDish(d.key) },
          thumb(d),
          h('div', { class: 'txt' }, h('div', { class: 'title', text: d.name }), h('div', { class: 'meta', text: meta }))),
        () => deleteDish(d)),
        undoable
          ? h('button', { type: 'button', class: 'minus', 'aria-label': t('minusOneAria', { name: d.name }), onclick: () => removeOne(undoable) }, '−')
          : null,
        h('button', { type: 'button', class: 'count', 'aria-label': t('addTodayAria', { name: d.name }), onclick: () => cookedToday(d) },
          `${d.count}×`));
    }),
    h('p', { class: 'hint', text: t('holdToDelete') }),
  );
}

// "1×" counter: logs the dish as cooked today, with Undo in the message.
async function cookedToday(d) {
  const entry = cleanEntry({ id: newId(), name: d.name, date: today(), link: null, photoIds: [], createdAt: Date.now() });
  await db.addEntry(entry, []);
  state.entries = [...state.entries, entry];
  renderAll();
  toast(t('addedToday', { name: d.name }), {
    label: t('undo'),
    run: async () => {
      await db.deleteEntry(entry);
      state.entries = state.entries.filter((x) => x.id !== entry.id);
      renderAll();
    },
  });
}

// The entry "−" takes back: the most recently added time without photos, never the dish's only one.
function lastPlainEntry(d) {
  if (d.count < 2) return null;
  const plain = d.entries.filter((e) => !e.photoIds.length);
  return plain.length ? plain.reduce((a, b) => (b.createdAt > a.createdAt ? b : a)) : null;
}

async function removeOne(entry) {
  await db.deleteEntry(entry);
  state.entries = state.entries.filter((x) => x.id !== entry.id);
  renderAll();
  toast(t('removedOne', { name: entry.name }), {
    label: t('undo'),
    run: async () => {
      await db.addEntry(entry, []);
      state.entries = [...state.entries, entry];
      renderAll();
    },
  });
}

// Deletes a dish with every time it was cooked, its links and its photos (after confirming).
async function deleteDish(d) {
  const msg = d.count === 1 ? t('deleteDishConfirmOne', { name: d.name }) : t('deleteDishConfirm', { name: d.name, n: d.count });
  if (!confirm(msg)) return;
  await db.saveDishChanges({
    deleteEntryIds: d.entries.map((e) => e.id),
    deleteMetaKeys: [d.key],
    deletePhotoIds: d.photoIds,
  });
  forgetPhotoUrls(d.photoIds);
  state.entries = state.entries.filter((e) => dishKey(e.name) !== d.key);
  state.metas = state.metas.filter((m) => m.key !== d.key);
  if ($('sheet-dish').open) closeSheet($('sheet-dish'));
  renderAll();
  toast(t('dishDeleted'));
}

function forgetPhotoUrls(ids) {
  for (const id of ids) {
    const url = photoUrls.get(id);
    if (url) URL.revokeObjectURL(url);
    photoUrls.delete(id);
  }
}

// ---------- Add sheet ----------

function openAdd(preset = {}) {
  resetPending(MAX_PHOTOS_PER_ENTRY);
  state.addPreset = preset;
  renderAdd();
  $('sheet-add').showModal();
}

function renderAdd() {
  const sheet = $('sheet-add');
  const preset = state.addPreset || {};
  const dishes = sortDishes(allDishes(), 'count');
  const err = h('p', { class: 'error', id: 'name-err', role: 'alert' });
  const linkErr = h('p', { class: 'error', id: 'link-err', role: 'alert' });

  const name = h('input', { id: 'f-name', type: 'text', autocomplete: 'off', placeholder: t('dishPlaceholder'), maxlength: 80, list: 'dish-names', value: preset.name || '', 'aria-describedby': 'name-err' });
  const date = h('input', { id: 'f-date', type: 'date', value: preset.date || today(), required: true });
  const link = h('input', { id: 'f-link', type: 'text', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: t('linkPlaceholder'), maxlength: 2000, value: preset.link || '', 'aria-describedby': 'link-err' });

  const chips = h('div', { class: 'chip-row' },
    dishes.slice(0, 4).map((d) => h('button', { type: 'button', class: 'chip', onclick: () => {
      name.value = d.name;
      if (!link.value && d.link) link.value = d.link;
      err.textContent = '';
    } }, h('span', { text: d.name }))),
  );

  const save = h('button', { type: 'submit', class: 'primary-btn' }, icon('check', 20, 2.4), t('save'));
  const form = h('form', { novalidate: true },
    h('div', { class: 'form' },
      h('div', { class: 'field' }, h('label', { for: 'f-name', text: t('dish') }), name, err, chips,
        h('datalist', { id: 'dish-names' }, dishes.map((d) => h('option', { value: d.name })))),
      h('div', { class: 'field' }, h('label', { for: 'f-date', text: t('when') }), date),
      h('div', { class: 'field' },
        h('label', { for: 'f-link' }, t('link') + ' ', h('span', { class: 'opt', text: '· ' + t('optional') })),
        h('div', { class: 'with-icon' }, icon('link', 20), link), linkErr),
      h('div', { class: 'field' }, h('span', { class: 'label', text: t('photos') }), ...photoPicker()),
    ),
    h('div', { class: 'sheet-foot' }, save),
  );

  // Changed since the sheet opened (a preset name, link or date alone does not count).
  const edited = () => name.value !== (preset.name || '') || link.value !== (preset.link || '')
    || date.value !== (preset.date || today()) || state.pending.length > 0;
  const askDiscard = () => !edited() || confirm(t('discardConfirm'));

  // Checks the form; returns what to save, or null after showing the error.
  const collect = () => {
    const n = sanitizeName(name.value);
    err.textContent = n ? '' : t('nameRequired');
    const rawLink = link.value.trim();
    const okLink = rawLink ? safeUrl(rawLink) : null;
    linkErr.textContent = rawLink && !okLink ? t('linkInvalid') : '';
    if (!n) { name.focus(); return null; }
    if (rawLink && !okLink) { link.focus(); return null; }
    // Take the photos now, so reopening the sheet before the save ends cannot drop them.
    const pending = state.pending;
    state.pending = [];
    return { n, d: isISODate(date.value) ? date.value : today(), okLink, pending };
  };

  const store = async ({ n, d, okLink, pending }) => {
    const photos = pending.map((p) => ({ id: p.id, blob: p.blob }));
    const entry = cleanEntry({ id: newId(), name: n, date: d, link: okLink, photoIds: photos.map((p) => p.id), createdAt: Date.now() });
    await db.addEntry(entry, photos);
    pending.forEach((p) => photoUrls.set(p.id, p.url));
    state.entries = [...state.entries, entry];
    setCalSel(d);
    renderAll();
    toast(t('saved'));
  };

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const data = collect();
    if (!data) return;
    save.disabled = true;
    try {
      await store(data);
      closeSheet(sheet);
    } finally {
      save.disabled = false;
    }
  });

  // Only the save button saves: every other way of closing asks before discarding changes.
  sheet.beforeDismiss = askDiscard;

  sheet.replaceChildren(
    h('div', { class: 'grab', 'aria-hidden': 'true' }, h('span')),
    h('div', { class: 'sheet-head' },
      h('button', { type: 'button', class: 'icon-btn plain', 'aria-label': t('discard'), onclick: () => {
        if (askDiscard()) closeSheet(sheet);
      } }, icon('close', 22, 2.2)),
      h('h2', { text: t('sheetTitle') }),
      h('span', { class: 'spacer' }),
    ),
    h('div', { class: 'sheet-scroll' }, form),
  );
  renderPending();
}

// Camera / Gallery / Paste buttons, the previews of state.pending and the privacy note.
// Used by both the add and the edit sheet (only one is open at a time).
function photoPicker() {
  const camIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
  const galIn = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
  camIn.addEventListener('change', () => addFiles(camIn.files).finally(() => { camIn.value = ''; }));
  galIn.addEventListener('change', () => addFiles(galIn.files).finally(() => { galIn.value = ''; }));

  const notes = { camera: 'noteCamera', gallery: 'noteGallery', paste: 'notePaste' };
  const noteText = h('span', { text: t(notes[state.note]) });
  const optBtn = (id, ic, label, action) =>
    h('button', { type: 'button', 'aria-pressed': state.note === id ? 'true' : 'false', onclick: () => {
      state.note = id;
      opts.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      opts.querySelector(`[data-id="${id}"]`).setAttribute('aria-pressed', 'true');
      noteText.textContent = t(notes[id]);
      action();
    }, 'data-id': id }, icon(ic, 26), label);
  const opts = h('div', { class: 'photo-opts' },
    optBtn('camera', 'camera', t('takePhoto'), () => camIn.click()),
    optBtn('gallery', 'gallery', t('gallery'), () => galIn.click()),
    optBtn('paste', 'paste', t('pastePhoto'), pasteFromClipboard),
  );
  state.pendingBox = h('div', { class: 'pending' });
  return [opts, camIn, galIn, state.pendingBox, h('div', { class: 'note' }, icon('lock', 16), noteText)];
}

function resetPending(limit) {
  state.pending.forEach((p) => URL.revokeObjectURL(p.url));
  state.pending = [];
  state.pendingLimit = limit;
  state.note = 'camera';
}

function renderPending() {
  const box = state.pendingBox;
  if (!box) return;
  box.replaceChildren(
    ...state.pending.map((p) =>
      h('div', { class: 'p' }, h('img', { src: p.url, alt: '' }),
        h('button', { type: 'button', 'aria-label': t('removePhoto'), onclick: () => {
          URL.revokeObjectURL(p.url);
          state.pending = state.pending.filter((x) => x !== p);
          renderPending();
        } }, icon('close', 16, 2.4)))),
  );
}

async function addFiles(files) {
  for (const f of files || []) await addPhotoBlob(f);
}

async function addPhotoBlob(file) {
  if (state.pending.length >= state.pendingLimit) {
    toast(t('tooManyPhotos', { n: state.pendingLimit }));
    return;
  }
  try {
    const blob = await processImage(file);
    state.pending.push({ id: newId(), blob, url: URL.createObjectURL(blob) });
    renderPending();
  } catch {
    toast(t('photoFailed'));
  }
}

async function pasteFromClipboard() {
  try {
    if (Native) {
      // The Android WebView cannot read images from the clipboard: the native plugin does it.
      const res = await Native.ClipboardImage.read();
      if (res && res.data && /^image\//.test(res.mimeType)) return addPhotoBlob(dataURLToBlob(`data:${res.mimeType};base64,${res.data}`));
      toast(t('pasteFailed'));
      return;
    }
    const blob = await readClipboardImage();
    if (blob) return addPhotoBlob(blob);
  } catch {
    // Permission denied or not supported: the paste event below still works.
  }
  toast(t('pasteFailed'));
}

document.addEventListener('paste', (ev) => {
  if (!$('sheet-add').open && !$('sheet-edit').open) return;
  const item = [...(ev.clipboardData ? ev.clipboardData.items : [])].find((i) => i.type.startsWith('image/'));
  if (!item) return;
  ev.preventDefault();
  addPhotoBlob(item.getAsFile());
});

// ---------- Dish detail ----------

function openDish(key) {
  renderDish(key);
  const sheet = $('sheet-dish');
  if (!sheet.open) sheet.showModal();
}

function renderDish(key) {
  const sheet = $('sheet-dish');
  const d = allDishes().find((x) => x.key === key);
  if (!d) {
    closeSheet(sheet);
    return;
  }

  const slides = h('div', { class: 'slides' });
  const ids = d.photoIds.length ? d.photoIds : [null];
  for (const id of ids) {
    const slide = h('div', { class: `slide thumb ${toneClass(d.key)}` }, h('div', { class: 'glow' }), plate());
    if (id) photoUrl(id).then((url) => url && slide.replaceChildren(h('img', { src: url, alt: '' })));
    slides.append(slide);
  }

  const history = h('div', { class: 'history' },
    d.entries.map((e) =>
      h('div', { class: 'h-row' },
        h('span', { class: 'h-date' }, formatDate(e.date, state.lang, 'weekday'),
          h('span', { class: 'h-ago', text: daysAgoLabel(state.lang, e.date, today()) })),
        h('span', { class: 'h-meta', text: e.photoIds.length ? t('photoCount', { n: e.photoIds.length }) : '' }),
        h('button', { type: 'button', class: 'icon-btn plain', 'aria-label': `${t('deleteEntry')}: ${formatDate(e.date, state.lang)}`, onclick: () => removeEntry(e) }, icon('trash', 20)),
      )),
  );

  // First link is the main button; any others are listed under it with their site name.
  const links = d.links.map((l) => safeUrl(l)).filter(Boolean);
  const linkButtons = links.map((href, i) =>
    i === 0
      ? h('a', { class: 'primary-btn', href, target: '_blank', rel: 'noopener noreferrer' }, icon('link', 20), t('openRecipe'))
      : h('a', { class: 'outline-btn link-btn', href, target: '_blank', rel: 'noopener noreferrer' },
          icon('link', 18), `${t('otherRecipe', { n: i + 1 })} · ${linkHost(href)}`));

  sheet.replaceChildren(
    h('div', { class: 'sheet-scroll' },
      h('div', { class: 'hero' }, slides,
        h('button', { type: 'button', class: 'icon-btn plain back', 'aria-label': t('back'), onclick: () => closeSheet(sheet) }, icon('back', 22, 2.2)),
        h('button', { type: 'button', class: 'tonal-btn edit-btn', onclick: () => openEdit(d.key) }, icon('pencil', 18), t('edit'))),
      h('div', { class: 'dish-body' },
        h('h2', { class: 'h2', text: d.name }),
        h('div', { class: 'chip-row' },
          h('span', { class: 'tag strong', text: cookedLabel(state.lang, d.count) }),
          h('span', { class: 'tag', text: t('last', { date: dateAgo(d.last) }) }),
        ),
        linkButtons.length ? h('div', { class: 'link-list' }, linkButtons) : null,
        h('h3', { class: 'section-label history-label', text: t('timesYouMade') }),
        history,
      ),
      h('div', { class: 'again-wrap' },
        h('button', { type: 'button', class: 'again', onclick: () => { closeSheet(sheet); openAdd({ name: d.name, link: d.link || '' }); } }, icon('plus', 22, 2.4), t('madeToday'))),
    ),
  );
}

// ---------- Edit dish: name, links, photos ----------

let editing = null; // { dish, keep: photo ids still kept }

function openEdit(key) {
  const d = allDishes().find((x) => x.key === key);
  if (!d) return;
  editing = { dish: d, keep: [...d.photoIds] };
  resetPending(Math.max(0, MAX_PHOTOS_PER_DISH - d.photoIds.length));
  renderEdit();
  $('sheet-edit').showModal();
}

function renderEdit() {
  const sheet = $('sheet-edit');
  const d = editing.dish;
  const nameErr = h('p', { class: 'error', id: 'edit-name-err', role: 'alert' });
  const linksErr = h('p', { class: 'error', id: 'edit-links-err', role: 'alert' });
  const name = h('input', { id: 'e-name', type: 'text', autocomplete: 'off', maxlength: 80, value: d.name, 'aria-describedby': 'edit-name-err' });

  const linkBox = h('div', { class: 'link-edit' });
  const linkRow = (value) => {
    const input = h('input', { type: 'text', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: t('linkPlaceholder'), maxlength: 2000, value, 'aria-label': t('link') });
    const row = h('div', { class: 'with-icon link-row' }, icon('link', 20), input,
      h('button', { type: 'button', class: 'icon-btn plain', 'aria-label': t('removeLink'), onclick: () => row.remove() }, icon('close', 18, 2.2)));
    return row;
  };
  for (const l of d.links) linkBox.append(linkRow(l));
  const addLinkBtn = h('button', { type: 'button', class: 'chip', onclick: () => {
    if (linkBox.children.length >= MAX_LINKS_PER_DISH) return;
    const row = linkRow('');
    linkBox.append(row);
    row.querySelector('input').focus();
  } }, icon('plus', 16), h('span', { text: t('addLink') }));

  const kept = h('div', { class: 'pending kept' });
  const renderKept = () => {
    kept.replaceChildren(...editing.keep.map((id) => {
      const img = h('img', { alt: '' });
      photoUrl(id).then((url) => { if (url) img.src = url; });
      return h('div', { class: 'p' }, img,
        h('button', { type: 'button', 'aria-label': t('removePhoto'), onclick: () => {
          editing.keep = editing.keep.filter((x) => x !== id);
          state.pendingLimit = MAX_PHOTOS_PER_DISH - editing.keep.length;
          renderKept();
        } }, icon('close', 16, 2.4)));
    }));
  };
  renderKept();

  // One date field per time the dish was cooked.
  const dateInputs = d.entries.map((e) => ({ e, input: h('input', { type: 'date', value: e.date, required: true, 'aria-label': t('date') }) }));
  const datesBox = h('div', { class: 'date-edit' }, dateInputs.map(({ input }) => input));

  const save = h('button', { type: 'submit', class: 'primary-btn' }, icon('check', 20, 2.4), t('saveChanges'));
  const form = h('form', { novalidate: true },
    h('div', { class: 'form' },
      h('div', { class: 'field' }, h('label', { for: 'e-name', text: t('dish') }), name, nameErr),
      h('div', { class: 'field' }, h('span', { class: 'label', text: t('dates') }), datesBox),
      h('div', { class: 'field' }, h('span', { class: 'label', text: t('links') }), linkBox, linksErr, h('div', { class: 'chip-row' }, addLinkBtn)),
      h('div', { class: 'field' }, h('span', { class: 'label', text: t('photos') }), kept, ...photoPicker()),
    ),
    h('div', { class: 'sheet-foot' }, save),
  );

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const n = sanitizeName(name.value);
    nameErr.textContent = n ? '' : t('nameRequired');
    if (!n) { name.focus(); return; }
    const newLinks = [];
    for (const input of linkBox.querySelectorAll('input')) {
      const raw = input.value.trim();
      if (!raw) continue;
      const ok = safeUrl(raw);
      if (!ok) {
        linksErr.textContent = t('linkInvalid');
        input.focus();
        return;
      }
      if (!newLinks.includes(ok)) newLinks.push(ok);
    }
    linksErr.textContent = '';
    save.disabled = true;
    try {
      const dates = new Map(dateInputs.map(({ e, input }) => [e.id, isISODate(input.value) ? input.value : e.date]));
      await saveEdit(d, n, newLinks, dates);
      closeSheet(sheet);
      toast(t('saved'));
    } finally {
      save.disabled = false;
    }
  });

  sheet.replaceChildren(
    h('div', { class: 'grab', 'aria-hidden': 'true' }, h('span')),
    h('div', { class: 'sheet-head' },
      h('button', { type: 'button', class: 'icon-btn plain', 'aria-label': t('close'), onclick: () => closeSheet(sheet) }, icon('close', 22, 2.2)),
      h('h2', { text: t('editTitle') }),
      h('span', { class: 'spacer' }),
    ),
    h('div', { class: 'sheet-scroll' }, form),
  );
  renderPending();
}

// Writes an edit: renames the dish's entries, drops removed links and photos from them,
// and stores the remaining links and the dish-level photos as the dish meta.
async function saveEdit(d, newName, newLinks, dates) {
  const newKey = dishKey(newName);
  const removedLinks = d.links.filter((l) => !newLinks.includes(l));
  const removedPhotos = d.photoIds.filter((p) => !editing.keep.includes(p));
  const putEntries = d.entries.map((e) => ({
    ...e,
    name: newName,
    date: dates.get(e.id) || e.date,
    link: removedLinks.includes(e.link) ? null : e.link,
    photoIds: e.photoIds.filter((p) => !removedPhotos.includes(p)),
  }));
  const oldMeta = state.metas.find((m) => m.key === d.key);
  const target = newKey !== d.key ? state.metas.find((m) => m.key === newKey) : null; // renamed onto an existing dish
  const added = state.pending.map((p) => ({ id: p.id, blob: p.blob }));
  const meta = cleanDishMeta({
    key: newKey,
    links: [...newLinks, ...(target ? target.links : [])],
    photoIds: [
      ...(oldMeta ? oldMeta.photoIds.filter((p) => !removedPhotos.includes(p)) : []),
      ...added.map((p) => p.id),
      ...(target ? target.photoIds : []),
    ],
  });
  await db.saveDishChanges({
    putEntries,
    putMeta: meta,
    deleteMetaKeys: newKey !== d.key ? [d.key] : [],
    addPhotos: added,
    deletePhotoIds: removedPhotos,
  });
  state.pending.forEach((p) => photoUrls.set(p.id, p.url));
  state.pending = [];
  forgetPhotoUrls(removedPhotos);
  const byId = new Map(putEntries.map((e) => [e.id, e]));
  state.entries = state.entries.map((e) => byId.get(e.id) || e);
  state.metas = [...state.metas.filter((m) => m.key !== d.key && m.key !== newKey), meta];
  renderAll();
  renderDish(newKey);
}

async function removeEntry(e) {
  if (!confirm(t('deleteConfirm', { name: e.name, date: formatDate(e.date, state.lang) }))) return;
  await db.deleteEntry(e);
  forgetPhotoUrls(e.photoIds);
  state.entries = state.entries.filter((x) => x.id !== e.id);
  renderAll();
  renderDish(dishKey(e.name));
  toast(t('deleted'));
}

// ---------- Settings: privacy, language, backup ----------

async function openSettings() {
  await renderSettings();
  $('sheet-settings').showModal();
}

async function renderSettings() {
  const sheet = $('sheet-settings');
  let persisted = false;
  try {
    persisted = native || (navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false);
  } catch {
    persisted = false;
  }

  const sel = h('select', { id: 'f-lang' },
    h('option', { value: 'auto', text: t('langAuto') }),
    h('option', { value: 'it', text: 'Italiano' }),
    h('option', { value: 'en', text: 'English' }),
  );
  sel.value = state.langPref;
  sel.addEventListener('change', async () => {
    state.langPref = sel.value;
    await db.setSetting('lang', sel.value);
    applyLang();
    renderAll();
    renderSettings();
  });

  const themeSel = h('select', { id: 'f-theme' },
    h('option', { value: 'auto', text: t('themeAuto') }),
    h('option', { value: 'light', text: t('themeLight') }),
    h('option', { value: 'dark', text: t('themeDark') }),
  );
  themeSel.value = theme.pref();
  themeSel.addEventListener('change', () => theme.set(themeSel.value));

  const nameIn = h('input', { id: 'f-owner', type: 'text', autocomplete: 'given-name', maxlength: MAX_OWNER_NAME, placeholder: t('namePlaceholder'), value: state.name });
  // Saved while typing: closing the sheet with the back button does not always fire 'change'.
  let nameTimer = 0;
  nameIn.addEventListener('input', () => {
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => saveName(nameIn.value), 300);
  });
  nameIn.addEventListener('change', () => { clearTimeout(nameTimer); saveName(nameIn.value); });

  const importIn = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
  importIn.addEventListener('change', () => importBackup(importIn.files[0]).finally(() => { importIn.value = ''; }));

  sheet.replaceChildren(
    h('div', { class: 'grab', 'aria-hidden': 'true' }, h('span')),
    h('div', { class: 'sheet-head' },
      h('button', { type: 'button', class: 'icon-btn plain', 'aria-label': t('close'), onclick: () => closeSheet(sheet) }, icon('close', 22, 2.2)),
      h('h2', { text: t('settings') }),
      h('span', { class: 'spacer' }),
    ),
    h('div', { class: 'sheet-scroll' },
      h('div', { class: 'settings' },
        h('div', { class: 'note' }, icon('lock', 16), h('span', { text: t('privacyText') })),
        h('p', { text: persisted ? t('storageSafe') : t('storageNotSafe') }),
        h('div', { class: 'field' }, h('label', { for: 'f-owner', text: t('yourName') }), nameIn),
        h('div', { class: 'field' }, h('label', { for: 'f-theme', text: t('theme') }), themeSel),
        h('div', { class: 'field' }, h('label', { for: 'f-lang', text: t('language') }), sel),
        h('div', {},
          h('h3', { text: t('backupTitle') }),
          h('p', { text: t('backupText') }),
          h('div', { class: 'stack' },
            h('button', { type: 'button', class: 'outline-btn', onclick: exportBackup }, icon('download', 20), t('exportBtn')),
            h('button', { type: 'button', class: 'outline-btn', onclick: () => importIn.click() }, icon('upload', 20), t('importBtn')),
            importIn,
          ),
        ),
      ),
    ),
  );
}

async function exportBackup() {
  const filename = `mestolo-backup-${today()}.json`;
  let data;
  try {
    const photos = {};
    for (const p of await db.getAllPhotos()) photos[p.id] = await blobToDataURL(p.blob);
    data = JSON.stringify(buildBackup(state.entries, photos, new Date(), state.metas));
    if (Native) {
      // In the Android app the file is written to the app's private cache and handed to the
      // system share sheet, where the user picks where to keep it (Files, Drive, ...).
      const res = await Native.Filesystem.writeFile({ path: filename, data, directory: 'CACHE', encoding: 'utf8' });
      await Native.Share.share({ title: filename, files: [res.uri] });
      return;
    }
  } catch (err) {
    // Closing the share sheet without picking an app is not an error worth reporting.
    if (!/cancel/i.test(String(err && err.message))) toast(t('exportFailed'));
    return;
  }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function importBackup(file) {
  if (!file) return;
  try {
    if (file.size > MAX_BACKUP_BYTES) throw new Error('too-big');
    const { entries, photos, dishes } = validateBackup(JSON.parse(await file.text()));
    const photoRecs = Object.entries(photos).map(([id, data]) => ({ id, blob: dataURLToBlob(data) }));
    await db.importAll(entries, photoRecs, dishes);
    state.entries = await db.getAllEntries();
    state.metas = (await db.getAllDishMetas()).map(cleanDishMeta).filter(Boolean);
    renderAll();
    toast(t('importDone', { n: groupDishes(entries).length }));
  } catch {
    toast(t('importFailed'));
  }
}

// ---------- Startup ----------

function applyLang() {
  state.lang = pickLang(state.langPref, navigator.languages || [navigator.language]);
  document.documentElement.lang = state.lang;
}

function renderAll() {
  renderNav();
  renderHome();
  renderCalendar();
  renderBook();
}

async function saveName(value) {
  state.name = sanitizeOwnerName(value);
  await db.setSetting('name', state.name);
  renderHome();
}

// First launch only: ask for the name used in the greeting (it can be skipped).
function openWelcome() {
  const sheet = $('sheet-welcome');
  const input = h('input', { id: 'f-welcome-name', type: 'text', autocomplete: 'given-name', maxlength: MAX_OWNER_NAME, placeholder: t('namePlaceholder') });
  const form = h('form', { novalidate: true },
    h('div', { class: 'form' },
      h('p', { class: 'welcome-text', text: t('welcomeText') }),
      h('div', { class: 'field' }, h('label', { for: 'f-welcome-name', text: t('yourName') }), input),
    ),
    h('div', { class: 'sheet-foot welcome-actions' },
      h('button', { type: 'submit', class: 'primary-btn' }, icon('check', 20, 2.4), t('start')),
      h('button', { type: 'button', class: 'outline-btn', onclick: () => { saveName(''); closeSheet(sheet); } }, t('skip')),
    ),
  );
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    saveName(input.value);
    closeSheet(sheet);
  });
  sheet.replaceChildren(
    h('div', { class: 'grab', 'aria-hidden': 'true' }, h('span')),
    h('div', { class: 'sheet-head welcome-head' }, h('h2', { text: t('welcomeTitle') })),
    h('div', { class: 'sheet-scroll' }, form),
  );
  sheet.showModal();
}

async function start() {
  state.langPref = await db.getSetting('lang', 'auto');
  applyLang();
  const savedName = await db.getSetting('name', null);
  state.name = savedName || '';
  state.calView = (await db.getSetting('calView', 'month')) === 'week' ? 'week' : 'month';
  state.entries = await db.getAllEntries();
  state.metas = (await db.getAllDishMetas()).map(cleanDishMeta).filter(Boolean);
  const now = new Date();
  state.calYear = now.getFullYear();
  state.calMonth = now.getMonth();
  state.calSel = today();
  renderAll();
  if (savedName === null) openWelcome();

  const pager = $('pager');
  let raf = 0;
  pager.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (navTarget !== null) {
        if (Math.abs(pager.scrollLeft - navTarget * pager.clientWidth) < 2) navTarget = null;
        return;
      }
      const i = Math.round(pager.scrollLeft / pager.clientWidth);
      if (i !== state.panel && i >= 0 && i < PANELS.length) setPanel(i);
    });
  }, { passive: true });
  pager.addEventListener('scrollend', () => { navTarget = null; });
  window.addEventListener('resize', () => goTo(state.panel, false));
  $('fab').addEventListener('click', () => openAdd());
  // Tapping the dimmed area outside a sheet closes it.
  for (const dlg of document.querySelectorAll('dialog')) {
    enableSwipeToClose(dlg);
    // Escape key / system "cancel": animate instead of closing at once.
    dlg.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      dismissSheet(dlg);
    });
    dlg.addEventListener('click', (ev) => {
      if (ev.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      const inside = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      if (!inside) dismissSheet(dlg);
    });
  }
  // Redraw the sun/moon button whenever the theme changes (button, settings or phone setting),
  // and in the Android app recolour the phone's status and navigation bars to match.
  const syncSystemBars = () => {
    if (!Native) return;
    const dark = theme.current() === 'dark';
    Native.SystemBarsTheme.apply({ background: dark ? '#1A1110' : '#FFF8F5', dark }).catch(() => {});
  };
  document.addEventListener('mestolo-theme', () => {
    renderHome();
    syncSystemBars();
  });
  // Capacitor resets the bars on rotation and similar configuration changes: apply again.
  // The order of the native reset and the resize event is not guaranteed, so apply twice.
  window.addEventListener('resize', () => {
    syncSystemBars();
    setTimeout(syncSystemBars, 300);
  });
  syncSystemBars();

  // Refresh greeting and daily idea when the app comes back to the foreground.
  let lastDay = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (today() !== lastDay) {
      lastDay = today();
      state.shuffle = 0;
    }
    renderHome();
  });

  // Android back button: close the open sheet first, then go back to Home, then leave.
  if (Native) {
    Native.App.addListener('backButton', () => {
      const open = [...document.querySelectorAll('dialog[open]:not(.closing)')];
      if (open.length) dismissSheet(open[open.length - 1]);
      else if (state.panel !== 0) goTo(0);
      else Native.App.exitApp();
    });
  }

  if (!native && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (!native && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

start();
