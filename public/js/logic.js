// Pure functions with no DOM or storage access, so they can be unit-tested in Node.

export const MAX_NAME = 80;
export const MAX_URL = 2000;
export const MAX_PHOTOS_PER_ENTRY = 6;

const pad = (n) => String(n).padStart(2, '0');

export function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseISODate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const MAX_OWNER_NAME = 40;

export function sanitizeOwnerName(s) {
  return sanitizeName(s).slice(0, MAX_OWNER_NAME);
}

export function greetingKey(hour) {
  if (hour >= 5 && hour < 13) return 'morning';
  if (hour >= 13 && hour < 18) return 'afternoon';
  return 'evening';
}

function hash(s) {
  let h = 2166136261;
  for (const ch of s) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Stable pseudo-random index for a string (used for tile colours).
export function dailyIndex(seed, count) {
  if (count <= 0) return -1;
  return hash(seed) % count;
}

// Orders dishes by a per-day hash: the first one is today's idea. Each dish gets its own
// score, so logging a meal keeps today's idea unless a brand-new dish happens to win.
export function dailyOrder(dishes, isoDate) {
  return dishes
    .map((d) => ({ d, score: hash(isoDate + '|' + d.key) }))
    .sort((a, b) => a.score - b.score || (a.d.key < b.d.key ? -1 : 1))
    .map((x) => x.d);
}

export function sanitizeName(s) {
  if (typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

export function foldText(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function dishKey(name) {
  return foldText(sanitizeName(name));
}

// Accepts only http(s) links; adds https:// when the scheme is missing.
export function safeUrl(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim();
  if (!s || s.length > MAX_URL) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (!u.hostname || !u.hostname.includes('.')) return null;
  if (u.username || u.password) return null;
  return u.href;
}

export function linkHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export const MAX_LINKS_PER_DISH = 10;
export const MAX_PHOTOS_PER_DISH = 30;
const ID_RE = /^[a-f0-9]{8,64}$/;

// Collapses all entries into one card per dish, newest information first.
// metas: optional per-dish extras saved from the edit screen, { key, links[], photoIds[] }.
// A dish's links and photos are the union of its metas' and its entries' ones.
export function groupDishes(entries, metas = []) {
  const map = new Map();
  const sorted = [...entries].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
  for (const e of sorted) {
    const key = dishKey(e.name);
    if (!key) continue;
    let d = map.get(key);
    if (!d) {
      d = { key, name: e.name, count: 0, last: e.date, link: null, links: [], photoIds: [], entries: [] };
      map.set(key, d);
    }
    d.count += 1;
    d.entries.push(e);
    if (e.link && !d.links.includes(e.link)) d.links.push(e.link);
    for (const p of e.photoIds || []) if (!d.photoIds.includes(p)) d.photoIds.push(p);
  }
  for (const m of metas) {
    const d = map.get(m.key);
    if (!d) continue;
    d.links = [...m.links, ...d.links.filter((l) => !m.links.includes(l))];
    for (const p of m.photoIds) if (!d.photoIds.includes(p)) d.photoIds.push(p);
  }
  for (const d of map.values()) d.link = d.links[0] || null;
  return [...map.values()];
}

// Builds a clean dish meta from untrusted edit-screen or backup data; returns null if invalid.
export function cleanDishMeta(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const key = dishKey(String(raw.key || ''));
  if (!key) return null;
  const links = [];
  for (const l of Array.isArray(raw.links) ? raw.links : []) {
    const u = safeUrl(String(l));
    if (u && !links.includes(u)) links.push(u);
  }
  const photoIds = (Array.isArray(raw.photoIds) ? raw.photoIds : [])
    .filter((p) => typeof p === 'string' && ID_RE.test(p))
    .slice(0, MAX_PHOTOS_PER_DISH);
  return { key, links: links.slice(0, MAX_LINKS_PER_DISH), photoIds };
}

export function sortDishes(list, mode, lang = 'it') {
  const out = [...list];
  if (mode === 'recent') out.sort((a, b) => (a.last === b.last ? 0 : a.last < b.last ? 1 : -1));
  else if (mode === 'az') out.sort((a, b) => a.name.localeCompare(b.name, lang, { sensitivity: 'base' }));
  else out.sort((a, b) => b.count - a.count || (a.last < b.last ? 1 : -1));
  return out;
}

export function filterDishes(list, query) {
  const q = foldText((query || '').trim());
  if (!q) return list;
  return list.filter((d) => foldText(d.name).includes(q));
}

export function entriesByDate(entries) {
  const map = new Map();
  for (const e of entries) {
    if (!map.has(e.date)) map.set(e.date, []);
    map.get(e.date).push(e);
  }
  return map;
}

// Monday-first month grid: 6 rows of 7 cells; cells outside the month are null.
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const day = i - offset + 1;
    cells.push(day >= 1 && day <= days ? toISODate(new Date(year, month, day)) : null);
  }
  while (cells.length > 35 && cells.slice(-7).every((c) => c === null)) cells.splice(-7);
  return cells;
}

// The 7 ISO dates (Monday first) of the week containing iso.
export function weekDays(iso) {
  const d = parseISODate(iso);
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => toISODate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
}

// Whole days from iso to todayIso (positive = in the past).
export function daysBetween(iso, todayIso) {
  const a = parseISODate(iso);
  const b = parseISODate(todayIso);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
}

// "oggi", "ieri", "5 giorni fa", "tra 2 giorni".
export function daysAgoLabel(lang, iso, todayIso) {
  const n = daysBetween(iso, todayIso);
  if (n === 0) return tr(lang, 'dToday');
  if (n === 1) return tr(lang, 'dYesterday');
  if (n === -1) return tr(lang, 'dTomorrow');
  return n > 0 ? tr(lang, 'dAgo', { n }) : tr(lang, 'dIn', { n: -n });
}

export function newId() {
  const a = new Uint8Array(12);
  globalThis.crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Builds a clean entry from untrusted form or backup data; returns null if invalid.
export function cleanEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = sanitizeName(raw.name);
  if (!name || !isISODate(raw.date)) return null;
  const link = raw.link ? safeUrl(String(raw.link)) : null;
  const id = typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : newId();
  const photoIds = Array.isArray(raw.photoIds)
    ? raw.photoIds.filter((p) => typeof p === 'string' && ID_RE.test(p)).slice(0, MAX_PHOTOS_PER_ENTRY)
    : [];
  const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  return { id, name, date: raw.date, link, photoIds, createdAt };
}

// photos: { id: dataURL }; dishes: per-dish metas (optional, added after the first release).
export function buildBackup(entries, photos, now = new Date(), dishes = []) {
  return { app: 'mestolo', version: 1, exportedAt: now.toISOString(), entries, photos, dishes };
}

const IMAGE_DATA_URL =/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function validateBackup(obj) {
  if (!obj || obj.app !== 'mestolo' || obj.version !== 1 || !Array.isArray(obj.entries)) {
    throw new Error('invalid-backup');
  }
  const photos = {};
  if (obj.photos && typeof obj.photos === 'object') {
    for (const [id, data] of Object.entries(obj.photos)) {
      if (ID_RE.test(id) && typeof data === 'string' && IMAGE_DATA_URL.test(data)) photos[id] = data;
    }
  }
  const entries = [];
  for (const raw of obj.entries) {
    const e = cleanEntry(raw);
    if (!e) continue;
    e.photoIds = e.photoIds.filter((p) => photos[p]);
    entries.push(e);
  }
  const dishes = [];
  for (const raw of Array.isArray(obj.dishes) ? obj.dishes : []) {
    const m = cleanDishMeta(raw);
    if (!m || dishes.some((x) => x.key === m.key)) continue;
    m.photoIds = m.photoIds.filter((p) => photos[p]);
    dishes.push(m);
  }
  return { entries, photos, dishes };
}

// ---------- Languages ----------

export const STRINGS = {
  it: {
    appName: 'Mestolo',
    greet_morning: 'Buongiorno',
    greet_afternoon: 'Ciao',
    greet_evening: 'Buonasera',
    private: 'Privato',
    todayTip: 'Il consiglio di oggi',
    another: "Un'altra",
    anotherAria: "Suggerisci un'altra ricetta",
    emptyTipTitle: 'Il ricettario è ancora vuoto',
    emptyTipText: 'Premi + e aggiungi il primo piatto che hai cucinato: da domani qui troverai un consiglio.',
    lastTime: 'Ultima volta: {date}',
    recentDishes: 'Ultimi piatti',
    navHome: 'Home',
    navCalendar: 'Calendario',
    navBook: 'Ricettario',
    navSections: 'Sezioni',
    add: 'Aggiungi un piatto cucinato',
    whatCooked: 'Cosa hai cucinato',
    prevMonth: 'Mese precedente',
    nextMonth: 'Mese successivo',
    nothingThatDay: 'Nessun piatto segnato in questo giorno.',
    addThisDay: 'Aggiungi in questo giorno',
    weekdaysShort: ['L', 'M', 'M', 'G', 'V', 'S', 'D'],
    bookSummary: '{dishes} piatti · {times} volte ai fornelli',
    bookSummaryOne: '1 piatto · {times} volte ai fornelli',
    search: 'Cerca un piatto',
    sortBy: 'Ordina',
    sortCount: 'Più fatti',
    sortRecent: 'Recenti',
    sortAz: 'A–Z',
    noResults: 'Nessun piatto trovato.',
    bookEmpty: 'Qui compariranno tutti i piatti che cucini.',
    last: 'Ultima: {date}',
    withLink: 'con link',
    cookedTimes: 'Cucinato {n} volte',
    cookedOnce: 'Cucinato 1 volta',
    sheetTitle: 'Cosa hai cucinato?',
    close: 'Chiudi',
    dish: 'Piatto',
    dishPlaceholder: 'Es. Lasagne',
    when: 'Quando',
    link: 'Link alla ricetta',
    optional: 'facoltativo',
    linkPlaceholder: 'Incolla il link',
    linkInvalid: 'Il link non sembra valido: deve iniziare con https://',
    photos: 'Foto del piatto',
    takePhoto: 'Scatta',
    gallery: 'Galleria',
    pastePhoto: 'Incolla',
    removePhoto: 'Rimuovi foto',
    noteCamera: 'La foto resta solo sul tuo telefono: non viene caricata da nessuna parte.',
    noteGallery: "Scegli una foto dal telefono: l'app ne salva una copia privata, solo per te.",
    notePaste: "Trovi una foto online? Tienila premuta, scegli \"Copia immagine\" e poi premi Incolla. Viene salvata solo sul telefono.",
    pasteFailed: 'Nessuna immagine negli appunti. Sul sito tieni premuta la foto, scegli "Copia immagine" e riprova.',
    exportFailed: 'Il backup non è stato salvato. Riprova.',
    photoFailed: 'Non è stato possibile leggere questa foto.',
    tooManyPhotos: 'Puoi aggiungere al massimo {n} foto.',
    save: 'Salva nel ricettario',
    nameRequired: 'Scrivi il nome del piatto.',
    saved: 'Salvato!',
    back: 'Indietro',
    openRecipe: 'Apri la ricetta',
    timesYouMade: "Le volte che l'hai fatto",
    madeToday: "L'ho rifatto oggi",
    photoCount: '{n} foto',
    deleteEntry: 'Elimina',
    deleteConfirm: 'Eliminare "{name}" del {date}?',
    deleted: 'Eliminato',
    settings: 'Privacy e backup',
    privacyText: "Tutto quello che salvi (piatti, link e foto) resta solo su questo telefono. Non c'è un account, non c'è un server e l'app non invia dati a nessuno.",
    backupTitle: 'Backup',
    backupText: 'Salva una copia di sicurezza in un file. Tienila tu, per esempio per cambiare telefono.',
    exportBtn: 'Salva backup',
    importBtn: 'Ripristina da backup',
    importDone: 'Ripristinati {n} piatti.',
    importFailed: 'Questo file non è un backup di Mestolo.',
    language: 'Lingua',
    langAuto: 'Automatica',
    edit: 'Modifica',
    editTitle: 'Modifica piatto',
    links: 'Link alle ricette',
    addLink: 'Aggiungi link',
    removeLink: 'Rimuovi link',
    saveChanges: 'Salva modifiche',
    otherRecipe: 'Ricetta {n}',
    deleteDishConfirm: 'Eliminare "{name}" e tutte le {n} volte che l\'hai cucinato?',
    deleteDishConfirmOne: 'Eliminare "{name}"?',
    dishDeleted: 'Piatto eliminato',
    addedToday: '{name}: +1 oggi',
    undo: 'Annulla',
    addTodayAria: 'Segna {name} come cucinato oggi',
    holdToDelete: 'Tieni premuto un piatto per eliminarlo.',
    welcomeTitle: 'Ciao! Come ti chiami?',
    welcomeText: 'Il nome serve solo per salutarti e resta su questo telefono. Puoi cambiarlo quando vuoi in Privato.',
    yourName: 'Il tuo nome',
    namePlaceholder: 'Es. Anna',
    start: 'Inizia',
    skip: 'Salta',
    theme: 'Tema',
    themeAuto: 'Automatico (come il telefono)',
    themeLight: 'Chiaro',
    themeDark: 'Scuro',
    toDark: 'Passa al tema scuro',
    toLight: 'Passa al tema chiaro',
    storageSafe: 'Archivio protetto dalla pulizia automatica del browser.',
    storageNotSafe: 'Il browser potrebbe cancellare i dati se manca spazio: fai un backup ogni tanto.',
    swipeHint: 'Scorri per cambiare sezione',
    dToday: 'oggi',
    dYesterday: 'ieri',
    dTomorrow: 'domani',
    dAgo: '{n} giorni fa',
    dIn: 'tra {n} giorni',
    viewMonth: 'Mese',
    viewWeek: 'Settimana',
    calView: 'Vista del calendario',
    prevWeek: 'Settimana precedente',
    nextWeek: 'Settimana successiva',
    minusOneAria: "Togli l'ultima volta di {name}",
    removedOne: '{name}: −1',
    discard: 'Annulla senza salvare',
    date: 'Data',
    discardConfirm: 'Vuoi annullare questo piatto? Non verrà salvato.',
    dates: "Le volte che l'hai fatto",
  },
  en: {
    appName: 'Mestolo',
    greet_morning: 'Good morning',
    greet_afternoon: 'Hi',
    greet_evening: 'Good evening',
    private: 'Private',
    todayTip: "Today's idea",
    another: 'Another',
    anotherAria: 'Suggest another recipe',
    emptyTipTitle: 'Your recipe book is still empty',
    emptyTipText: 'Tap + and add the first dish you cooked: from then on you will find an idea here.',
    lastTime: 'Last time: {date}',
    recentDishes: 'Recent dishes',
    navHome: 'Home',
    navCalendar: 'Calendar',
    navBook: 'Recipe book',
    navSections: 'Sections',
    add: 'Add a dish you cooked',
    whatCooked: 'What you cooked',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    nothingThatDay: 'No dish logged on this day.',
    addThisDay: 'Add on this day',
    weekdaysShort: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    bookSummary: '{dishes} dishes · cooked {times} times',
    bookSummaryOne: '1 dish · cooked {times} times',
    search: 'Search a dish',
    sortBy: 'Sort',
    sortCount: 'Most cooked',
    sortRecent: 'Recent',
    sortAz: 'A–Z',
    noResults: 'No dish found.',
    bookEmpty: 'Every dish you cook will show up here.',
    last: 'Last: {date}',
    withLink: 'with link',
    cookedTimes: 'Cooked {n} times',
    cookedOnce: 'Cooked once',
    sheetTitle: 'What did you cook?',
    close: 'Close',
    dish: 'Dish',
    dishPlaceholder: 'E.g. Lasagne',
    when: 'When',
    link: 'Recipe link',
    optional: 'optional',
    linkPlaceholder: 'Paste the link',
    linkInvalid: "This link doesn't look right: it should start with https://",
    photos: 'Dish photos',
    takePhoto: 'Camera',
    gallery: 'Gallery',
    pastePhoto: 'Paste',
    removePhoto: 'Remove photo',
    noteCamera: 'The photo stays on your phone only: it is never uploaded anywhere.',
    noteGallery: 'Pick a photo from your phone: the app keeps a private copy, just for you.',
    notePaste: 'Found a photo online? Long-press it, choose "Copy image", then tap Paste. It is saved on your phone only.',
    pasteFailed: 'No image on the clipboard. On the website, long-press the photo, choose "Copy image" and try again.',
    exportFailed: 'The backup was not saved. Please try again.',
    photoFailed: "Couldn't read this photo.",
    tooManyPhotos: 'You can add up to {n} photos.',
    save: 'Save to recipe book',
    nameRequired: 'Write the name of the dish.',
    saved: 'Saved!',
    back: 'Back',
    openRecipe: 'Open the recipe',
    timesYouMade: 'Times you made it',
    madeToday: 'Made it again today',
    photoCount: '{n} photos',
    deleteEntry: 'Delete',
    deleteConfirm: 'Delete "{name}" from {date}?',
    deleted: 'Deleted',
    settings: 'Privacy & backup',
    privacyText: 'Everything you save (dishes, links and photos) stays on this phone only. There is no account, no server, and the app sends data to no one.',
    backupTitle: 'Backup',
    backupText: 'Save a safety copy to a file. Keep it yourself, for example when changing phone.',
    exportBtn: 'Save backup',
    importBtn: 'Restore from backup',
    importDone: 'Restored {n} dishes.',
    importFailed: 'This file is not a Mestolo backup.',
    language: 'Language',
    langAuto: 'Automatic',
    edit: 'Edit',
    editTitle: 'Edit dish',
    links: 'Recipe links',
    addLink: 'Add link',
    removeLink: 'Remove link',
    saveChanges: 'Save changes',
    otherRecipe: 'Recipe {n}',
    deleteDishConfirm: 'Delete "{name}" and all {n} times you cooked it?',
    deleteDishConfirmOne: 'Delete "{name}"?',
    dishDeleted: 'Dish deleted',
    addedToday: '{name}: +1 today',
    undo: 'Undo',
    addTodayAria: 'Mark {name} as cooked today',
    holdToDelete: 'Press and hold a dish to delete it.',
    welcomeTitle: "Hi! What's your name?",
    welcomeText: 'Your name is only used to greet you and stays on this phone. You can change it any time in Private.',
    yourName: 'Your name',
    namePlaceholder: 'E.g. Anna',
    start: 'Start',
    skip: 'Skip',
    theme: 'Theme',
    themeAuto: 'Automatic (same as phone)',
    themeLight: 'Light',
    themeDark: 'Dark',
    toDark: 'Switch to dark theme',
    toLight: 'Switch to light theme',
    storageSafe: "Storage is protected from the browser's automatic cleanup.",
    storageNotSafe: 'The browser might delete data when space runs low: make a backup now and then.',
    swipeHint: 'Swipe to change section',
    dToday: 'today',
    dYesterday: 'yesterday',
    dTomorrow: 'tomorrow',
    dAgo: '{n} days ago',
    dIn: 'in {n} days',
    viewMonth: 'Month',
    viewWeek: 'Week',
    calView: 'Calendar view',
    prevWeek: 'Previous week',
    nextWeek: 'Next week',
    minusOneAria: 'Remove the last time you made {name}',
    removedOne: '{name}: −1',
    discard: 'Discard without saving',
    date: 'Date',
    discardConfirm: 'Discard this dish? It will not be saved.',
    dates: 'Times you made it',
  },
};

export function pickLang(pref, navigatorLanguages) {
  if (pref === 'it' || pref === 'en') return pref;
  for (const l of navigatorLanguages || []) {
    const base = String(l).toLowerCase().slice(0, 2);
    if (base === 'it' || base === 'en') return base;
  }
  return 'it';
}

export function tr(lang, key, vars) {
  const table = STRINGS[lang] || STRINGS.it;
  let s = key in table ? table[key] : STRINGS.it[key];
  if (s === undefined) return key;
  if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

// The Home heading: ["Buongiorno,", "Anna"] with a name, ["Buongiorno!"] without.
export function greetingLines(lang, hour, name) {
  const greet = tr(lang, 'greet_' + greetingKey(hour));
  const who = sanitizeOwnerName(name || '');
  return who ? [greet + ',', who] : [greet + '!'];
}

export function cookedLabel(lang, n) {
  return n === 1 ? tr(lang, 'cookedOnce') : tr(lang, 'cookedTimes', { n });
}

const LOCALES = { it: 'it-IT', en: 'en-GB' };

export function formatDate(iso, lang, style = 'long') {
  const d = parseISODate(iso);
  const opts =
    style === 'weekday'
      ? { weekday: 'long', day: 'numeric', month: 'long' }
      : style === 'short'
        ? { weekday: 'short' }
        : style === 'month'
          ? { month: 'long', year: 'numeric' }
          : style === 'dayShort'
            ? { day: 'numeric', month: 'short' }
          : { day: 'numeric', month: 'long' };
  const s = new Intl.DateTimeFormat(LOCALES[lang] || LOCALES.it, opts).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
