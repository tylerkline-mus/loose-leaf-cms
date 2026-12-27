/* ============================================================
 * Loose Leaf CMS: the script behind the micro/Maker release schedule
 *
 * Lives in the release schedule Sheet (Extensions → Apps Script), deployed
 * as a web app (Execute as: Me, Who has access: Anyone). The passphrase in
 * Script Properties (TOKEN) is what keeps it private.
 *
 * What it may write:
 *   Release Schedule  only Produced?, Scheduled? and YouTube?, one cell at a time, when Tyler ticks it
 *   Guests            its own tab
 *   Living Classical  its own tab, for ticks
 * Nothing else, ever. It has no code that can move, add or rewrite an episode.
 * The Living Classical scheduler, scripts and rundown docs are only ever read.
 * ============================================================ */

const VERSION = 2;
const SCHEDULE = 'Release Schedule';
const EXCERPTS = 'Excerpt List';
const GUESTS = 'Guests';
const GUEST_HEADERS = ['Guest', 'Code', 'Kind', 'Doc', 'Cuts OK', 'Titles OK', 'Codes before', 'Notes', 'Updated'];
const ARCHIVE_FOLDER = '000.5 micro/Maker Archive';
const GUEST_FOLDER = 'for Claude';
const LC_TAB = 'Living Classical';
const LC_HEADERS = ['Key', 'Produced', 'PRX', 'Mixcloud', 'Patreon', 'Highlights sent', 'Notes', 'Updated'];
const LC_SCHEDULER = 'Living Classical Master Database + Scheduler';
const LC_ARCHIVE = '04 Script Archive';            // a script in here has been recorded
const LC_RUNDOWNS = '05 Monthly Rundown + Artist Lists';
const DESC_DAYS_BACK = 14;      // descriptions of older episodes are fetched one at a time

/** Run once from the editor. Safe to run again: it never changes anything already there. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  scheduleTable();                                  // stops here with a clear message if a column is missing
  let sh = ss.getSheetByName(GUESTS);
  if (!sh) {
    sh = ss.insertSheet(GUESTS, ss.getSheets().length);
    sh.getRange(1, 1, 1, GUEST_HEADERS.length).setValues([GUEST_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const have = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  GUEST_HEADERS.filter(function (h) { return have.indexOf(h) === -1; })
    .forEach(function (h) { sh.getRange(1, sh.getLastColumn() + 1).setValue(h).setFontWeight('bold'); });

  let lc = ss.getSheetByName(LC_TAB);
  if (!lc) {
    lc = ss.insertSheet(LC_TAB, ss.getSheets().length);
    lc.getRange(1, 1, 1, LC_HEADERS.length).setValues([LC_HEADERS]).setFontWeight('bold');
    lc.getRange(1, 1, lc.getMaxRows(), 1).setNumberFormat('@');      // keeps 2027-01 a name, not a date
    lc.setFrozenRows(1);
  }

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN')) props.setProperty('TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  if (!props.getProperty('GUEST_FOLDER_ID')) {
    const id = findGuestFolder();
    if (id) props.setProperty('GUEST_FOLDER_ID', id);
  }
  Logger.log('Your passphrase: ' + props.getProperty('TOKEN'));
  Logger.log(props.getProperty('GUEST_FOLDER_ID') ? 'Guest folder found in Drive.' : 'Could not find "' + GUEST_FOLDER + '" in Drive. Add its ID as GUEST_FOLDER_ID in Script Properties.');
  try {
    const s = readLivingClassical();
    Logger.log('Living Classical: ' + s.tabs.length + ' monthly tabs, ' + s.scripts.length + ' scripts, '
      + s.docs.filter(function (d) { return d.text; }).length + ' of ' + s.docs.length + ' rundown docs read.' + (s.problems.length ? ' Problems: ' + s.problems.join('; ') : ''));
  } catch (err) { Logger.log('Living Classical could not be read: ' + err.message); }
}

function findGuestFolder() {
  const it = DriveApp.getFoldersByName(GUEST_FOLDER);
  while (it.hasNext()) {
    const f = it.next(), parents = f.getParents();
    while (parents.hasNext()) if (parents.next().getName() === ARCHIVE_FOLDER) return f.getId();
  }
  return '';
}

/* ---------- web endpoints ---------- */

function doGet() { return json({ ok: true, data: 'Loose Leaf CMS is running.' }); }

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || String(p.token) !== token) return json({ ok: false, error: 'Wrong passphrase' });
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, p.action)) return json({ ok: false, error: 'Unknown action: ' + p.action });
    return json({ ok: true, data: ACTIONS[p.action](p) });
  } catch (err) {
    return json({ ok: false, error: String((err && err.message) || err) });
  }
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

const ACTIONS = {
  /** Everything except Drive: every episode, and the Guests tab. */
  bootstrap: function () {
    const t = scheduleTable();
    const from = Utilities.formatDate(new Date(Date.now() - DESC_DAYS_BACK * 864e5), t.tz, 'yyyy-MM-dd');
    return {
      version: VERSION,
      sheet: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
      episodes: t.rows.map(function (r) { return episode(t, r, r.date >= from); }),
      guests: readGuests(),
    };
  },

  /** One episode in full. */
  episode: function (p) {
    const t = scheduleTable();
    return episode(t, rowFor(t, p), true);
  },

  /** Tick or untick Produced, Scheduled or YouTube on one episode. */
  tick: function (p) {
    const field = { produced: 'Produced?', scheduled: 'Scheduled?', youtube: 'YouTube?' }[p.field];
    if (!field) throw new Error('That can’t be ticked');
    return withLock(function () {
      const t = scheduleTable();
      const r = rowFor(t, p);
      if (!r.cells[t.col['Excerpt Code']] && !r.cells[t.col['Guest Name']]) throw new Error('That date has no episode');
      t.sheet.getRange(r.row, t.col[field] + 1).setValue(p.value ? 'X' : '');
      r.cells[t.col[field]] = p.value ? 'X' : '';
      return episode(t, r, false);
    });
  },

  /** What's in each guest's Drive folder. A folder with no row in Guests gets one. */
  files: function (p) {
    const cache = CacheService.getScriptCache();
    const kept = p.fresh ? null : cache.get('files');
    const folders = kept ? JSON.parse(kept) : readFolders();
    if (folders && !kept) {
      const s = JSON.stringify(folders);
      if (s.length < 90000) cache.put('files', s, 300);
      withLock(function () { addNewGuests(folders); });
    }
    return { found: !!folders, folders: folders || [], guests: readGuests() };
  },

  /** The Living Classical scheduler, scripts and rundown docs as they are (the app works out what they mean), plus the ticks. */
  lc: function (p) {
    const cache = CacheService.getScriptCache();
    let source = null;
    if (!p.fresh) try { source = unpack(cache.get('lc')); } catch (err) {}
    if (!source) {
      source = readLivingClassical();
      try { cache.put('lc', pack(source), 300); } catch (err) {}      // too big to keep: just read it again next time
    }
    return { source: source, ticks: readLcTicks() };
  },

  /** Tick or untick one Living Classical step. key is an episode (LC-054) or a month (2027-01). */
  lcTick: function (p) {
    const field = { produced: 'Produced', prx: 'PRX', mixcloud: 'Mixcloud', patreon: 'Patreon', sent: 'Highlights sent' }[p.field];
    const key = String(p.key || '');
    if (!field) throw new Error('That can’t be ticked');
    if (!/^(LC-[A-Z]*\d+|\d{4}-\d{2})$/.test(key)) throw new Error('Unknown episode: ' + key);
    return withLock(function () {
      const t = lcTable();
      let row = (t.rows.filter(function (r) { return r.cells[t.col.Key].trim() === key; })[0] || {}).row;
      if (!row) {
        row = t.sheet.getLastRow() + 1;
        t.sheet.getRange(row, t.col.Key + 1).setNumberFormat('@').setValue(key);
      }
      t.sheet.getRange(row, t.col[field] + 1).setValue(p.value ? 'X' : '');
      t.sheet.getRange(row, t.col.Updated + 1).setValue(new Date().toISOString());
      return true;
    });
  },

  /** Change one thing about a guest. */
  guest: function (p) {
    const field = { doc: 'Doc', cuts: 'Cuts OK', titles: 'Titles OK', notes: 'Notes' }[p.field];
    if (!field) throw new Error('That can’t be changed');
    let v = p.value;
    if (p.field === 'cuts' || p.field === 'titles') v = v ? 'X' : '';
    v = String(v == null ? '' : v).trim();
    if (p.field === 'doc' && v && !/^https:\/\//.test(v)) throw new Error('The doc link should start with https://');
    if (/^[=+\-@]/.test(v)) v = "'" + v;            // keep a note a note, never a formula
    return withLock(function () {
      const g = guestsTable();
      let row = g.rows.filter(function (r) { return fold(r.cells[g.col.Guest]) === fold(p.guest); })[0];
      if (!row) {
        appendGuest(g, String(p.guest), scheduleTable());
        const again = guestsTable();
        row = again.rows.filter(function (r) { return fold(r.cells[again.col.Guest]) === fold(p.guest); })[0];
      }
      g.sheet.getRange(row.row, g.col[field] + 1).setValue(v);
      g.sheet.getRange(row.row, g.col.Updated + 1).setValue(new Date().toISOString());
      SpreadsheetApp.flush();
      return readGuests().filter(function (x) { return fold(x.guest) === fold(p.guest); })[0];
    });
  },
};

/* ---------- Release Schedule ---------- */

function scheduleTable() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SCHEDULE);
  if (!sh) throw new Error('Missing tab "' + SCHEDULE + '"');
  const tz = ss.getSpreadsheetTimeZone();
  const range = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn());
  const shown = range.getDisplayValues(), raw = range.getValues();
  const col = columns(shown[0], ['Episode #', 'Date', 'Excerpt Code', 'Guest Name', 'Produced?', 'Scheduled?', 'YouTube?',
    'Episode Title', 'Episode Description', 'Length', 'Category', 'Episode Pull Quote'], SCHEDULE);
  const rows = [];
  for (let i = 1; i < shown.length; i++) {
    const date = isoDate(raw[i][col.Date], tz);
    if (!shown[i][col['Episode #']] || !date) continue;
    rows.push({ row: i + 1, date: date, cells: shown[i] });
  }
  return { sheet: sh, col: col, rows: rows, tz: tz };
}

function columns(header, wanted, tab) {
  const names = header.map(function (h) { return String(h).trim(); }), col = {};
  wanted.forEach(function (w) {
    const i = names.indexOf(w);
    if (i === -1) throw new Error('The ' + tab + ' tab has no "' + w + '" column. Was it renamed?');
    col[w] = i;
  });
  return col;
}

function isoDate(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  const m = /([A-Z][a-z]{2})[a-z]* (\d{1,2}), (\d{4})/.exec(String(v));     // "Tue, May 13, 2025" typed as text
  const n = m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[1]) : -1;
  return n < 0 ? '' : m[3] + '-' + ('0' + (n + 1)).slice(-2) + '-' + ('0' + m[2]).slice(-2);
}

function episode(t, r, withText) {
  const c = r.cells, k = t.col;
  const o = {
    n: Number(c[k['Episode #']]), date: r.date, code: c[k['Excerpt Code']].trim(), guest: c[k['Guest Name']].trim(),
    produced: !!c[k['Produced?']].trim(), scheduled: !!c[k['Scheduled?']].trim(), youtube: !!c[k['YouTube?']].trim(),
    title: c[k['Episode Title']].trim(),
  };
  if (withText) {
    o.desc = c[k['Episode Description']]; o.length = c[k.Length]; o.category = c[k.Category]; o.quote = c[k['Episode Pull Quote']];
  }
  return o;
}

/** The row the app means: number, date and code must all still match, so a tick can't land on another episode. */
function rowFor(t, p) {
  const hits = t.rows.filter(function (r) { return Number(r.cells[t.col['Episode #']]) === Number(p.n); });
  const r = hits.filter(function (x) { return x.date === p.date && x.cells[t.col['Excerpt Code']].trim() === String(p.code || ''); })[0];
  if (!r) throw new Error('The Sheet has changed for episode ' + p.n + ', so nothing was saved');
  return r;
}

/* ---------- Guests ---------- */

function guestsTable() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(GUESTS);
  if (!sh) throw new Error('Missing tab "' + GUESTS + '". Run setup in Apps Script.');
  const shown = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  const col = columns(shown[0], GUEST_HEADERS, GUESTS), rows = [];
  for (let i = 1; i < shown.length; i++) if (shown[i][col.Guest].trim()) rows.push({ row: i + 1, cells: shown[i] });
  return { sheet: sh, col: col, rows: rows, width: shown[0].length };
}

function readGuests() {
  const g = guestsTable();
  return g.rows.map(function (r) {
    const v = function (h) { return r.cells[g.col[h]].trim(); };
    return { guest: v('Guest'), code: v('Code'), kind: v('Kind'), doc: v('Doc'), cuts: !!v('Cuts OK'), titles: !!v('Titles OK'),
      before: Number(v('Codes before')) || 0, notes: v('Notes') };
  });
}

function addNewGuests(folders) {
  const g = guestsTable(), known = {};
  g.rows.forEach(function (r) { known[fold(r.cells[g.col.Guest])] = true; });
  const fresh = folders.filter(function (f) { return !known[fold(f.guest)]; });
  if (!fresh.length) return;
  const t = scheduleTable();
  fresh.forEach(function (f) { appendGuest(g, f.guest, t); });
}

/** A guest who has already aired is an archive guest. Their highest code so far is kept in "Codes before",
    which is how the app later tells the new episodes from the old ones. */
function appendGuest(g, name, t) {
  const today = Utilities.formatDate(new Date(), t.tz, 'yyyy-MM-dd');
  const mine = t.rows.filter(function (r) { return fold(r.cells[t.col['Guest Name']]) === fold(name); });
  const aired = mine.some(function (r) { return r.date < today; });
  let codes = mine.map(function (r) { return r.cells[t.col['Excerpt Code']].trim(); });
  const ex = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EXCERPTS);
  if (ex && ex.getLastRow() > 1) {
    codes = codes.concat(ex.getRange(2, 1, ex.getLastRow() - 1, 2).getDisplayValues()
      .filter(function (r) { return fold(r[1]) === fold(name); }).map(function (r) { return r[0].trim(); }));
  }
  const parts = codes.map(function (c) { return /^(.*)-(\d+)$/.exec(c); }).filter(Boolean);
  const prefix = parts.length ? parts[0][1] : '';
  const top = parts.filter(function (m) { return m[1] === prefix; }).reduce(function (a, m) { return Math.max(a, Number(m[2])); }, 0);
  const row = new Array(g.width).fill('');
  row[g.col.Guest] = mine.length ? mine[0].cells[t.col['Guest Name']].trim() : name;
  row[g.col.Code] = prefix;
  row[g.col.Kind] = aired ? 'archive' : 'new';
  row[g.col['Codes before']] = aired ? top : 0;
  row[g.col.Updated] = new Date().toISOString();
  g.sheet.appendRow(row);
  SpreadsheetApp.flush();
}

/* ---------- Drive (read only) ---------- */

function readFolders() {
  const id = PropertiesService.getScriptProperties().getProperty('GUEST_FOLDER_ID') || findGuestFolder();
  if (!id) return null;
  const out = [], it = DriveApp.getFolderById(id).getFolders();
  while (it.hasNext()) {
    const f = it.next(), files = [], fi = f.getFiles();
    if (/^[^A-Za-z\u00C0-\uFFFF]/.test(f.getName().trim())) continue;     // *PROCESSED and the like are for sorting, not guests
    while (fi.hasNext()) { const x = fi.next(); files.push({ name: x.getName(), google: x.getMimeType() === MimeType.GOOGLE_DOCS }); }
    out.push({ guest: f.getName(), url: f.getUrl(), files: files });
  }
  return out.sort(function (a, b) { return a.guest < b.guest ? -1 : 1; });
}

/* ---------- Living Classical (read only, apart from its own tab here) ---------- */

function readLivingClassical() {
  const props = PropertiesService.getScriptProperties(), problems = [];
  const now = new Date(), month = Utilities.formatDate(now, 'America/New_York', 'yyyy-MM');
  let id = props.getProperty('LC_SHEET_ID');
  if (!id) {
    const it = DriveApp.getFilesByName(LC_SCHEDULER);
    if (!it.hasNext()) throw new Error('Could not find "' + LC_SCHEDULER + '" in Drive. Add its ID as LC_SHEET_ID in Script Properties.');
    id = it.next().getId();
    props.setProperty('LC_SHEET_ID', id);
  }
  const book = SpreadsheetApp.openById(id), tabs = [];
  book.getSheets().forEach(function (sh) {
    const m = /^(\d{4}-\d{2})\b/.exec(sh.getName());
    if (!m || m[1] < month || sh.isSheetHidden() || !sh.getLastRow()) return;
    const rows = sh.getRange(1, 1, sh.getLastRow(), Math.min(17, sh.getLastColumn())).getDisplayValues().map(function (r) {
      let n = r.length; while (n && !r[n - 1]) n--;
      return r.slice(0, n);
    });
    tabs.push({ month: m[1], rows: rows });
  });

  // Scripts: still in the main folder, or moved to the archive once recorded
  const scripts = [], docs = [], archive = first(DriveApp.getFoldersByName(LC_ARCHIVE));
  const years = [month.slice(0, 4), String(Number(month.slice(0, 4)) + 1)];
  const take = function (folder, archived) {
    const it = folder.getFiles();
    while (it.hasNext()) {
      const f = it.next(), m = /^Ep\s*0*(\d+)\b/i.exec(f.getName());
      if (m && f.getMimeType() === MimeType.GOOGLE_DOCS) scripts.push({ n: Number(m[1]), url: f.getUrl(), archived: archived });
    }
  };
  if (archive) {
    const parents = archive.getParents();
    if (parents.hasNext()) take(parents.next(), false);
    take(archive, true);
    const subs = archive.getFolders();
    while (subs.hasNext()) { const f = subs.next(); if (years.some(function (y) { return f.getName().indexOf(y) !== -1; })) take(f, true); }
  } else problems.push('no "' + LC_ARCHIVE + '" folder in Drive');

  const rundowns = first(DriveApp.getFoldersByName(LC_RUNDOWNS));
  if (rundowns) {
    const it = rundowns.getFiles();
    while (it.hasNext()) {
      const f = it.next(), m = /^(\d{4})\s+(\d{2})\b/.exec(f.getName());
      if (!m || m[1] + '-' + m[2] < month || f.getMimeType() !== MimeType.GOOGLE_DOCS) continue;
      const d = { month: m[1] + '-' + m[2], url: f.getUrl(), text: '' };
      try { d.text = docText(f.getId()); } catch (err) { problems.push('the ' + d.month + ' rundown could not be read (' + err.message + ')'); }
      docs.push(d);
    }
  } else problems.push('no "' + LC_RUNDOWNS + '" folder in Drive');
  return { url: book.getUrl(), tabs: tabs, scripts: scripts, docs: docs, problems: problems };
}

/** A Google Doc's words, through its plain-text download. This needs only permission to see files, not to edit docs. */
function docText(id) {
  const res = UrlFetchApp.fetch('https://docs.google.com/document/d/' + id + '/export?format=txt', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Google answered ' + res.getResponseCode());
  const text = res.getContentText('UTF-8');
  if (/^\s*<(!doctype|html)/i.test(text)) throw new Error('Google sent a sign-in page');
  return text.replace(/^\uFEFF/, '');
}

function lcTable() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LC_TAB);
  if (!sh) throw new Error('Missing tab "' + LC_TAB + '". Run setup in Apps Script.');
  const shown = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  const col = columns(shown[0], LC_HEADERS, LC_TAB), rows = [];
  for (let i = 1; i < shown.length; i++) if (shown[i][col.Key].trim()) rows.push({ row: i + 1, cells: shown[i] });
  return { sheet: sh, col: col, rows: rows };
}

function readLcTicks() {
  const t = lcTable(), out = {};
  t.rows.forEach(function (r) {
    const v = function (h) { return r.cells[t.col[h]].trim(); };
    out[v('Key')] = { produced: !!v('Produced'), prx: !!v('PRX'), mixcloud: !!v('Mixcloud'), patreon: !!v('Patreon'), sent: !!v('Highlights sent'), notes: v('Notes') };
  });
  return out;
}

function first(it) { return it.hasNext() ? it.next() : null; }
function pack(o) { return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(o), 'text/plain')).getBytes()); }
function unpack(s) { return s ? JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(s), 'application/x-gzip')).getDataAsString('UTF-8')) : null; }

/* ---------- small things ---------- */

function fold(s) { return String(s || '').normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase(); }

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}
