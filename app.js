/**
 * Daily Dashboard - server code. Loaded at run time by loader.gs (pasted once into Apps Script).
 * Shows, for every company: open Paymo tasks assigned to you (due today / overdue) from two Paymo accounts,
 * unread and inbox counts from every Gmail account, and a link to that company's Muse AI chat.
 *
 * Gmail counts arrive from reporter.gs, a small script pasted into each Gmail account, which posts
 * its counts to this web app every 15 minutes with a shared secret.
 *
 * Tabs (created by setup): Companies, Tasks, Rules, Inboxes, GTasks, TaskQueue, Events, History, Users, Sessions, Login log, Settings, Log
 */
var App = (function () {
  'use strict';

  // ---------- constants ----------
  var NAME = 'Daily Dashboard';
  var TZ = 'America/New_York';
  var PAYMO = 'https://app.paymoapp.com/api/';
  var SESSION_DAYS = 90, PIN_MINUTES = 10, PIN_TRIES = 5, PINS_PER_HOUR = 5;
  var DAY = 86400000;
  var SLOTS = [1, 2];                     // two Paymo accounts
  var STALE_MIN = 60;                     // an inbox not heard from in this long is flagged
  var PERSONAL_DEFAULT = 'bestyaakovperl@gmail.com';   // personal Gmail: shown apart, never in work totals
  var REPORTER_VERSION = 2;
  var WEATHER = { place: 'Toms River', zip: '08755', lat: 40.0, lon: -74.22 };   // shown on the TV; changeable in Script Properties WEATHER_JSON               // reporter.gs that also sends calendar events and Google Tasks

  var VERSION = '3.3';
  var TASKS_REPORTER = 3;                 // reporter.gs that can also add and check off Google Tasks; only one account needs it
  var UPDATES = [
    ['3.3', 'Dec 30, 2026', 'Add tasks from the dashboard: pick the company and the due date, and it is saved in the Tuna Bagel Google Tasks. Those Google tasks can be checked off here too. Settings has a link for Claude Duet to add tasks. Only the Tuna Bagel Gmail needs the new script.'],
    ['3.2', 'Dec 28, 2026', 'Alert quiet times now cover Yom Tov too, from sundown the evening before until 15 minutes after sundown when it ends. Settings, Alerts shows the next one.'],
    ['3.1', 'Dec 28, 2026', 'Alert quiet times: no email, text or call from midnight to 6 AM, or from Friday sundown until 15 minutes after sundown on Saturday. If a site is still down when quiet time ends, you get the alert then. Change the times under Settings, Alerts.'],
    ['3.0', 'Dec 27, 2026', 'Alerts: when a site goes down you get an email, and once Twilio is filled in under Settings, a text and a phone call. You also get an email and a text when it comes back.'],
    ['2.9', 'Dec 27, 2026', 'Servers: shows whether each of your sites is up and when it was last checked, about every 10 minutes. Edit the list in Settings, which also shows how much of Google\'s daily limits this dashboard uses.'],
    ['2.8', 'Dec 17, 2026', 'Check off Paymo tasks from the dashboard: click or tap the circle on a Paymo task to mark it done in Paymo, with Undo for 10 seconds.'],
    ['2.7', 'Dec 16, 2026', 'Desktop fits one screen: smaller task cards, each column scrolls, company tiles stay at the bottom. Weather is off the desktop; the Muse panel is there instead, and you can answer Muse from the computer or phone with its buttons or by typing.'],
    ['2.6.1', 'Dec 16, 2026', 'TV view on a computer: the mouse pointer shows when you move the mouse (it hides again after 3 seconds), and Esc leaves the TV view.'],
    ['2.6', 'Dec 16, 2026', 'Muse on the office TV: Muse can send a browser screenshot every 30 seconds and the question it is waiting on. The TV shows them in a Muse panel, which disappears when Muse sends nothing for 3 minutes. The key and instructions are in Settings.'],
    ['2.5', 'Dec 16, 2026', 'Desktop view on computers: the TV layout but clickable, with refresh buttons, assigning, company filters and scrolling. The full-screen TV view now only opens from the TV link.'],
    ['2.4', 'Dec 15, 2026', 'Weather for Toms River on the TV and the phone: now, today\'s high and low, and the next 8 hours.'],
    ['2.3', 'Dec 15, 2026', 'Office TV: "Copy just the link" for setting up the Pi from a PC with the setup file.'],
    ['2.2', 'Dec 15, 2026', 'TV link for a Raspberry Pi: boots straight into the TV view with no login. Settings shows the one command to set up the Pi. The mouse pointer hides on the TV.'],
    ['2.1', 'Dec 15, 2026', 'Settings: a step-by-step "Link a Gmail account" box. Pick the account, copy its code, follow the numbered steps. Each account shows whether it\'s up to date.'],
    ['2.0', 'Dec 15, 2026', 'New dark look. Full-screen TV view on big screens. Google Tasks mixed in with Paymo tasks, each with a button to open it where it lives. Calendar from every Google account. Personal Gmail, calendar and tasks shown apart and left out of the work totals.'],
    ['1.9', 'Dec 14, 2026', 'My tasks is split into Overdue, Today and Tomorrow. Tomorrow\'s tasks are pulled from Paymo too. Task lists read as cards on a phone.'],
    ['1.8', 'Dec 14, 2026', 'Three refresh buttons at the top: Refresh Paymo, Refresh Gmail (every inbox), and Refresh all.'],
    ['1.7', 'Dec 14, 2026', 'New layout: smaller company tiles, 4 per row and centered. Filter your tasks by company with the buttons above the list, or by clicking a company.'],
    ['1.6', 'Dec 14, 2026', 'Refresh button next to each Gmail account (needs the new Gmail script). "Show tasks" on each company card lists its tasks due today and overdue. Gmail shows unread only; the inbox total is gone.'],
    ['1.5', 'Dec 14, 2026', 'Each company card has "Link a Gmail account": it copies the Gmail script with that company already filled in. Also in Settings under each company.'],
    ['1.4', 'Dec 14, 2026', 'The reporter script always gets the public web app address, so Gmail reports reach the dashboard.'],
    ['1.3', 'Dec 14, 2026', 'Tasks or projects with a Done/Complete status in Paymo are left out too.'],
    ['1.2', 'Dec 14, 2026', 'Only tasks assigned to you, not completed, in active projects, and due today or overdue.'],
    ['1.1', 'Dec 14, 2026', 'Added Auto Sales as a company.'],
    ['1.0', 'Dec 14, 2026', 'First version: open Paymo tasks from 2 accounts, Gmail counts from every account, sorted by company, with Muse AI links.']
  ];

  var COMPANIES = [
    ['Mann Sales', ''], ['Fleishigs', ''], ['Bonus', ''], ['Show and Sell', ''], ['Shul', 'Hechel Melech Dinev'], ['Tuna Bagel', ''], ['Auto Sales', '']
  ];
  // Companies added after the first setup. Each is added to an existing sheet once; deleting it later in Settings sticks.
  var ADDED_COMPANIES = ['Auto Sales'];

  var T = {
    'Companies': ['Name', 'Subtitle', 'Muse link', 'Order'],
    'Tasks': ['Account', 'Task ID', 'Task', 'Project ID', 'Project', 'Client ID', 'Client', 'Due', 'Company', 'Matched by'],
    'Rules': ['Account', 'Key', 'Name', 'Company', 'Set by', 'Set at'],
    'Inboxes': ['Email', 'Company', 'Unread', 'Inbox', 'Checked', 'Note'],
    'GTasks': ['Email', 'List', 'Task ID', 'Task', 'Due', 'Link', 'List ID'],
    'TaskQueue': ['ID', 'Op', 'Email', 'Task', 'Notes', 'Due', 'Company', 'List ID', 'Google ID', 'Status', 'Created', 'By', 'Tries', 'Error'],
    'Events': ['Email', 'Calendar', 'Event ID', 'Title', 'Start', 'End', 'All day', 'Location'],
    'History': ['Date', 'Due today', 'Overdue', 'Needs a company', 'Unread', 'Inbox'],
    'Users': ['Email', 'Name', 'Role', 'Status', 'Last login', 'Requested at', 'Approved by'],
    'Sessions': ['Token hash', 'Email', 'Created', 'Last seen', 'Expires', 'Device'],
    'Login log': ['Time', 'Email', 'Event', 'Device'],
    'Settings': ['Setting', 'Value', 'What it means'],
    'Log': ['Time', 'Message']
  };
  var SETTINGS = [];

  // ---------- sheet helpers ----------
  function ss_() {
    var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActive();
  }

  function sheet_(name) {
    var ss = ss_(), sh = ss.getSheetByName(name), h = T[name];
    if (!sh) sh = ss.insertSheet(name);
    var lastCol = sh.getLastColumn();
    var cur = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].slice(0, h.length) : [];
    if (cur.join('|') !== h.join('|')) {
      if (sh.getLastRow() <= 1) {
        sh.clear();
        sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
        sh.setFrozenRows(1);
      } else if (cur.length < h.length && cur.join('|') === h.slice(0, cur.length).join('|')) {
        sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');   // new columns added at the end
      }
    }
    return sh;
  }

  function read_(name) {
    var sh = sheet_(name), h = T[name], n = sh.getLastRow() - 1;
    var vals = n > 0 ? sh.getRange(2, 1, n, h.length).getValues() : [];
    return {
      sh: sh, h: h,
      rows: vals.map(function (r, i) {
        var o = { _row: i + 2 };
        h.forEach(function (k, j) { o[k] = r[j]; });
        return o;
      })
    };
  }

  function rowOf_(h, o) { return h.map(function (k) { return o[k] === undefined || o[k] === null ? '' : o[k]; }); }
  function write_(t, o) { t.sh.getRange(o._row, 1, 1, t.h.length).setValues([rowOf_(t.h, o)]); }
  function append_(name, o) { var sh = sheet_(name); sh.appendRow(rowOf_(T[name], o)); }
  function deleteRows_(t, list) {
    list.map(function (o) { return o._row; }).sort(function (a, b) { return b - a; })
      .forEach(function (r) { t.sh.deleteRow(r); });
  }
  function trim_(name, max) {
    var sh = sheet_(name), extra = sh.getLastRow() - 1 - max;
    if (extra > 0) sh.deleteRows(2, extra);
  }
  /** Replace everything under the header row with these objects (one write). */
  function replace_(name, list) {
    var sh = sheet_(name), h = T[name], old = sh.getLastRow() - 1;
    if (old > 0) sh.getRange(2, 1, old, h.length).clearContent();
    if (list.length) sh.getRange(2, 1, list.length, h.length).setValues(list.map(function (o) { return rowOf_(h, o); }));
  }

  // ---------- small utils ----------
  function norm_(e) { return String(e || '').trim().toLowerCase(); }
  function validEmail_(e) { return e.length < 200 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(e); }
  function clean_(s, max) {                       // user text -> safe cell text
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 120);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  }
  function hash_(s) {
    return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
  }
  function fmt_(d) {
    if (!d) return '';
    d = d instanceof Date ? d : new Date(d);
    if (isNaN(d.getTime())) return '';
    return Utilities.formatDate(d, TZ, 'MMM d, yyyy h:mm a');
  }
  /** Any date-ish cell -> 'yyyy-MM-dd' ('' if empty). Sheets turns typed dates into Date objects. */
  function dstr_(v) {
    if (v === '' || v === null || v === undefined) return '';
    if (v instanceof Date) return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
    var s = String(v).trim();
    return /^\d{4}-\d{2}(-\d{2})?/.test(s) ? s.slice(0, 10) : '';
  }
  function mstr_(v) { return dstr_(v).slice(0, 7); }
  function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
  function tomorrow_(today) { var d = new Date((today || today_()) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }
  function bool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
  function n_(v) { var n = Number(v); return isNaN(n) ? 0 : n; }
  function money_(n) { return Math.round(n_(n) * 100) / 100; }
  function num_(v) {                              // Paymo "not set" -> null
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isNaN(n) ? null : n;
  }
  function cache_() { return CacheService.getScriptCache(); }
  function props_() { return PropertiesService.getScriptProperties(); }
  function appUrl_() {
    var u = props_().getProperty('SITE_URL');
    if (!u) { try { u = ScriptApp.getService().getUrl() || ''; } catch (e) { u = ''; } }
    return cleanUrl_(u);
  }
  /** The public /exec address: no signed-in account number (/u/1/), no domain path, never the /dev test link. */
  function cleanUrl_(u) {
    u = String(u || '').trim();
    var m = u.match(/\/s\/([A-Za-z0-9_-]{20,})\//);
    return m ? 'https://script.google.com/macros/s/' + m[1] + '/exec' : u;
  }
  function withLock_(fn) {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try { return fn(); } finally { lock.releaseLock(); }
  }
  function securePin_() {
    var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now());
    var n = (((b[0] & 255) << 16) | ((b[1] & 255) << 8) | (b[2] & 255)) % 1000000;
    return ('000000' + n).slice(-6);
  }
  function addMonths_(ymd, k) {                   // '2026-01-31' + 1 -> '2026-02-28'
    var y = Number(ymd.slice(0, 4)), m = Number(ymd.slice(5, 7)) - 1 + k, d = Number(ymd.slice(8, 10));
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + Math.min(d, last)).slice(-2);
  }
  function monthList_(first, n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(addMonths_(first + '-01', i).slice(0, 7));
    return out;
  }

  function logError(msg) {
    try { append_('Log', { 'Time': new Date(), 'Message': String(msg).slice(0, 1000) }); trim_('Log', 500); } catch (e) {}
  }
  function logLogin_(email, event, device) {
    append_('Login log', { 'Time': new Date(), 'Email': email, 'Event': event, 'Device': clean_(device, 120) });
    trim_('Login log', 3000);
  }
  function mail_(to, subject, body) {
    if (!to || (Array.isArray(to) && !to.length)) return;
    MailApp.sendEmail({ to: Array.isArray(to) ? to.join(',') : to, subject: subject, body: body, name: NAME });
  }

  // ---------- users & sessions ----------
  function findUser_(email) {
    var t = read_('Users'), u = null;
    t.rows.forEach(function (r) { if (norm_(r.Email) === email) u = r; });
    return { t: t, u: u };
  }
  function adminEmails_() {
    return read_('Users').rows.filter(function (r) { return r.Role === 'admin' && r.Status === 'approved'; })
      .map(function (r) { return norm_(r.Email); });
  }
  function me_(u) { return { email: norm_(u.Email), name: String(u.Name || ''), role: u.Role, version: VERSION }; }
  function version() { return { version: VERSION, updates: UPDATES }; }

  function authErr_() { return new Error('AUTH: Please log in again.'); }

  function auth_(token, needAdmin) {
    if (!token || String(token).length < 40) throw authErr_();
    var h = hash_(String(token)), key = 'ses:' + h, email = cache_().get(key);
    if (!email) {
      var t = read_('Sessions'), s = null;
      t.rows.forEach(function (r) { if (r['Token hash'] === h) s = r; });
      if (!s || new Date(s.Expires).getTime() < Date.now()) throw authErr_();
      email = norm_(s.Email);
      s['Last seen'] = new Date();
      s.Expires = new Date(Date.now() + SESSION_DAYS * DAY);       // stays logged in while used
      write_(t, s);
      cache_().put(key, email, 1800);
    }
    var u = findUser_(email).u;
    if (!u || u.Status !== 'approved') { cache_().remove(key); throw authErr_(); }
    if (needAdmin && u.Role !== 'admin') throw new Error('Only admins can do that.');
    return u;
  }

  function revokeSessions_(email) {
    var t = read_('Sessions');
    var mine = t.rows.filter(function (r) { return norm_(r.Email) === email; });
    mine.forEach(function (r) { cache_().remove('ses:' + r['Token hash']); });
    deleteRows_(t, mine);
    return mine.length;
  }

  function requestPin(a) {
    var email = norm_(a.email);
    if (!validEmail_(email)) throw new Error('Enter a valid email address.');
    return withLock_(function () {
      var f = findUser_(email), u = f.u;
      if (!u) {
        var name = clean_(a.name, 80);
        append_('Users', { 'Email': email, 'Name': name, 'Role': 'user', 'Status': 'pending', 'Requested at': new Date() });
        logLogin_(email, 'Requested access', a.device);
        mail_(adminEmails_(), NAME + ': ' + (name || email) + ' asked for access',
          (name ? name + '\n' : '') + email + ' asked to use ' + NAME + '.\n\nApprove or block them on the Users page:\n' + appUrl_());
        return { state: 'pending' };
      }
      if (u.Status === 'blocked') return { state: 'blocked' };
      if (u.Status !== 'approved') return { state: 'pending' };

      var c = cache_();
      if (c.get('pinrl:' + email)) throw new Error('A PIN was just sent. Check your email, or wait a minute to ask for another.');
      var hr = Number(c.get('pinhr:' + email) || 0);
      if (hr >= PINS_PER_HOUR) throw new Error('Too many PINs asked for. Try again in an hour.');
      var pin = securePin_();
      c.put('pin:' + email, JSON.stringify({ h: hash_(pin + '|' + email), tries: 0 }), PIN_MINUTES * 60);
      c.put('pinrl:' + email, '1', 60);
      c.put('pinhr:' + email, String(hr + 1), 3600);
      mail_(email, 'Your ' + NAME + ' PIN: ' + pin,
        'Your ' + NAME + ' PIN is ' + pin + '\n\nIt works for ' + PIN_MINUTES + ' minutes. If you did not ask for it, you can ignore this email.');
      logLogin_(email, 'PIN sent', a.device);
      return { state: 'sent' };
    });
  }

  function verifyPin(a) {
    var email = norm_(a.email), pin = String(a.pin || '').replace(/\D/g, '');
    return withLock_(function () {
      var c = cache_(), key = 'pin:' + email, raw = c.get(key);
      if (!raw) throw new Error('That PIN has expired. Ask for a new one.');
      var p = JSON.parse(raw);
      if (hash_(pin + '|' + email) !== p.h) {
        p.tries++;
        logLogin_(email, 'Wrong PIN', a.device);
        if (p.tries >= PIN_TRIES) { c.remove(key); throw new Error('Too many wrong tries. Ask for a new PIN.'); }
        c.put(key, JSON.stringify(p), PIN_MINUTES * 60);
        throw new Error('Wrong PIN. ' + (PIN_TRIES - p.tries) + ' tries left.');
      }
      c.remove(key);
      var f = findUser_(email);
      if (!f.u || f.u.Status !== 'approved') throw new Error('Your access is not approved.');
      var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
      var now = new Date();
      append_('Sessions', { 'Token hash': hash_(token), 'Email': email, 'Created': now, 'Last seen': now,
                            'Expires': new Date(now.getTime() + SESSION_DAYS * DAY), 'Device': clean_(a.device, 120) });
      f.u['Last login'] = now;
      write_(f.t, f.u);
      logLogin_(email, 'Logged in', a.device);
      return { token: token, me: me_(f.u) };
    });
  }

  function logout(a) {
    var h = hash_(String(a.token)), t = read_('Sessions');
    var mine = t.rows.filter(function (r) { return r['Token hash'] === h; });
    cache_().remove('ses:' + h);
    deleteRows_(t, mine);
    return true;
  }

  function whoami(a, u) { return me_(u); }

  // ---------- users (admin) ----------
  function listUsers() {
    var counts = {};
    read_('Sessions').rows.forEach(function (r) {
      if (new Date(r.Expires).getTime() > Date.now()) counts[norm_(r.Email)] = (counts[norm_(r.Email)] || 0) + 1;
    });
    var order = { pending: 0, approved: 1, blocked: 2 };
    return read_('Users').rows.map(function (r) {
      var e = norm_(r.Email);
      return { email: e, name: String(r.Name || ''), role: r.Role || 'user', status: r.Status || 'pending',
               lastLogin: fmt_(r['Last login']), requested: fmt_(r['Requested at']),
               approvedBy: String(r['Approved by'] || ''), devices: counts[e] || 0 };
    }).sort(function (a, b) { return (order[a.status] - order[b.status]) || a.email.localeCompare(b.email); });
  }

  function welcome_(email) {
    mail_(email, 'You now have access to ' + NAME,
      'You can sign in to ' + NAME + ' here:\n' + appUrl_() + '\n\nSign in with this email address. A PIN will be emailed to you.');
  }

  function addUser(a, me) {
    var email = norm_(a.email);
    if (!validEmail_(email)) throw new Error('Enter a valid email address.');
    var role = a.role === 'admin' ? 'admin' : 'user';
    withLock_(function () {
      var f = findUser_(email);
      if (f.u) throw new Error('That email is already on the list.');
      append_('Users', { 'Email': email, 'Name': clean_(a.name, 80), 'Role': role, 'Status': 'approved',
                         'Requested at': new Date(), 'Approved by': norm_(me.Email) });
    });
    if (a.notify) welcome_(email);
    return listUsers();
  }

  function setUser(a, me) {
    var email = norm_(a.email), self = email === norm_(me.Email);
    var f = findUser_(email);
    if (!f.u) throw new Error('User not found.');
    var was = f.u.Status;
    if (a.status) {
      if (['approved', 'pending', 'blocked'].indexOf(a.status) < 0) throw new Error('Bad status.');
      if (self && a.status !== 'approved') throw new Error("You can't block yourself.");
      f.u.Status = a.status;
      if (a.status === 'approved' && was !== 'approved') f.u['Approved by'] = norm_(me.Email);
    }
    if (a.role) {
      if (['admin', 'user'].indexOf(a.role) < 0) throw new Error('Bad role.');
      if (self && a.role !== 'admin') throw new Error("You can't remove your own admin rights.");
      f.u.Role = a.role;
    }
    if (a.name !== undefined) f.u.Name = clean_(a.name, 80);
    write_(f.t, f.u);
    if (f.u.Status === 'blocked') revokeSessions_(email);
    if (a.status === 'approved' && was !== 'approved') {
      welcome_(email);
      logLogin_(email, 'Approved by ' + norm_(me.Email), '');
    }
    if (a.status === 'blocked' && was !== 'blocked') logLogin_(email, 'Blocked by ' + norm_(me.Email), '');
    return listUsers();
  }

  function removeUser(a, me) {
    var email = norm_(a.email);
    if (email === norm_(me.Email)) throw new Error("You can't remove yourself.");
    var f = findUser_(email);
    if (f.u) deleteRows_(f.t, [f.u]);
    revokeSessions_(email);
    logLogin_(email, 'Removed by ' + norm_(me.Email), '');
    return listUsers();
  }

  /** A link that logs a TV (the Raspberry Pi) straight into the TV view, no PIN. Works until signed out. */
  var TV_DEVICE = 'TV (Raspberry Pi link)';
  function tvLink(a, me) {
    var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), now = new Date();
    append_('Sessions', { 'Token hash': hash_(token), 'Email': norm_(me.Email), 'Created': now, 'Last seen': now,
                          'Expires': new Date(now.getTime() + SESSION_DAYS * DAY), 'Device': TV_DEVICE });
    logLogin_(norm_(me.Email), 'Made a TV link', a.device);
    return { url: appUrl_() + '?tv=' + token, tvs: tvCount_() };
  }
  function tvCount_() { return read_('Sessions').rows.filter(function (r) { return r.Device === TV_DEVICE && new Date(r.Expires).getTime() > Date.now(); }).length; }
  function tvInfo() { return { tvs: tvCount_() }; }
  function tvSignOut(a, me) {
    var t = read_('Sessions'), tvs = t.rows.filter(function (r) { return r.Device === TV_DEVICE; });
    tvs.forEach(function (r) { cache_().remove('ses:' + r['Token hash']); });
    deleteRows_(t, tvs);
    logLogin_(norm_(me.Email), 'Signed out ' + tvs.length + ' TV link(s)', a.device);
    return { tvs: 0 };
  }

  function signOutUser(a, me) {
    var n = revokeSessions_(norm_(a.email));
    logLogin_(norm_(a.email), 'Signed out of ' + n + ' device(s) by ' + norm_(me.Email), '');
    return listUsers();
  }

  function listLoginLog() {
    var rows = read_('Login log').rows.slice(-300).reverse();
    return rows.map(function (r) { return { time: fmt_(r.Time), email: String(r.Email || ''), event: String(r.Event || ''), device: String(r.Device || '') }; });
  }

  /** GET one Paymo list. Waits and retries when Paymo says "too many requests" (429). */
  function paymoGet_(path, params, key) {
    var qs = Object.keys(params || {}).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    var url = PAYMO + path + (qs ? '?' + qs : '');
    var opts = { muteHttpExceptions: true,
                 headers: { Authorization: 'Basic ' + Utilities.base64Encode((key || paymoKey_()) + ':x'), Accept: 'application/json' } };
    for (var attempt = 0; attempt < 5; attempt++) {
      var r = UrlFetchApp.fetch(url, opts), code = r.getResponseCode();
      if (code === 200) return JSON.parse(r.getContentText());
      if (code === 401 || code === 403) throw new Error('Paymo did not accept the API key (error ' + code + '). Check it on the Settings page.');
      if (code === 429 || code >= 500) {
        var hd = (r.getHeaders && r.getHeaders()) || {};
        var wait = Number(hd['Retry-After'] || hd['retry-after'] || 0) || (code === 429 ? 10 : 3);
        Utilities.sleep(Math.min(Math.max(wait, 1), 40) * 1000);
        continue;
      }
      throw new Error('Paymo error ' + code + ' on ' + path + ': ' + String(r.getContentText()).slice(0, 200));
    }
    throw new Error('Paymo kept refusing (' + path + '). It will try again on the next sync.');
  }
  /** Marks one Paymo task complete (or not complete again, for Undo). */
  function paymoSetDone_(slot, taskId, done) {
    var key = keyOf_(slot);
    if (!key) throw new Error('Paymo account ' + slot + ' has no API key in Settings.');
    var opts = { method: 'put', contentType: 'application/json', payload: JSON.stringify({ complete: !!done }), muteHttpExceptions: true,
                 headers: { Authorization: 'Basic ' + Utilities.base64Encode(key + ':x'), Accept: 'application/json' } };
    for (var attempt = 0; attempt < 3; attempt++) {
      var r = UrlFetchApp.fetch(PAYMO + 'tasks/' + encodeURIComponent(taskId), opts), code = r.getResponseCode();
      if (code === 200) return true;
      if (code === 401 || code === 403) throw new Error('Paymo did not accept the change (error ' + code + '). The API key may not be allowed to edit this task.');
      if (code === 404) throw new Error('Paymo could not find this task. It may have been deleted. Refresh Paymo.');
      if (code === 429 || code >= 500) { Utilities.sleep(3000); continue; }
      throw new Error('Paymo error ' + code + ': ' + String(r.getContentText()).slice(0, 160));
    }
    throw new Error('Paymo is busy. Try again in a minute.');
  }
  function list_(path, key, params) {
    var j = paymoGet_(path, params, key), out = j[path.split('/')[0]];
    return Array.isArray(out) ? out : [];
  }
  /** Tries each set of params in turn (narrowest first). Bad-key errors stop right away. */
  function listTry_(path, key, tries) {
    var last;
    for (var i = 0; i < tries.length; i++) {
      try { return list_(path, key, tries[i]); }
      catch (e) { if (/API key/.test(e.message)) throw e; last = e; }
    }
    throw last;
  }

  /** Hourly rate for one time entry, following the project's hourly_billing_mode. */

  // ---------- Paymo accounts ----------
  function paymoKey_() { throw new Error('No Paymo API key given.'); }
  function keyOf_(slot) { return props_().getProperty('PAYMO_KEY_' + slot) || ''; }
  function infoOf_(slot) {
    try { return JSON.parse(props_().getProperty('PAYMO_INFO_' + slot) || '{}'); } catch (e) { return {}; }
  }
  function setInfo_(slot, o) { props_().setProperty('PAYMO_INFO_' + slot, JSON.stringify(o)); }
  function acctName_(slot, info) { info = info || infoOf_(slot); return info.name ? info.name : 'Paymo ' + slot; }

  /** Who the key belongs to, and the Paymo company name. Throws if Paymo refuses the key. */
  function whoIs_(key) {
    var me = paymoGet_('me', {}, key);
    var u = (me.users && me.users[0]) || me.user || {};
    if (!u.id) throw new Error('Paymo did not say who this API key belongs to.');
    var name = '';
    try { var c = paymoGet_('company', {}, key); name = (c.company && c.company.name) || ''; } catch (e) {}
    return { userId: u.id, userName: u.name || u.email || '', name: name };
  }

  function words_(s) { return ' ' + String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }

  /** Rules: "task:ID" beats "project:ID" beats "client:ID", then a client or project whose name contains a company name. */
  function resolver_() {
    var rules = {};
    read_('Rules').rows.forEach(function (r) { rules[String(r.Account) + '|' + r.Key] = String(r.Company || ''); });
    var names = companies_().map(function (c) { return c.name; });
    return function (acct, t) {
      var keys = [['task:' + t.taskId, 'Task'], ['project:' + t.projectId, 'Project'], ['client:' + t.clientId, 'Client']];
      for (var i = 0; i < keys.length; i++) {
        var k = acct + '|' + keys[i][0];
        if (rules[k] && names.indexOf(rules[k]) >= 0) return { company: rules[k], how: keys[i][1] + ' rule' };
      }
      var hay = words_(t.client) + ' ' + words_(t.project);
      for (var j = 0; j < names.length; j++) {
        var w = words_(names[j]);
        if (w.trim() && hay.indexOf(w) >= 0) return { company: names[j], how: 'Name' };
      }
      return { company: '', how: '' };
    };
  }

  /**
   * Tasks for the dashboard: assigned to this key's own user, not completed, in an active project,
   * and due tomorrow or earlier. Later, undated, completed and archived-project tasks are left out.
   */
  function pullSlot_(slot) {
    var key = keyOf_(slot);
    var who = whoIs_(key), uid = Number(who.userId), last = tomorrow_();
    var tasks = listTry_('tasks', key, [
      { where: 'complete=false and users in (' + uid + ')' },
      { where: 'complete=false' }
    ]);
    var projects = {}, clients = {};
    list_('projects', key, {}).forEach(function (p) { projects[p.id] = p; });
    list_('clients', key, {}).forEach(function (c) { clients[c.id] = c; });
    // Statuses that mean "done": a task workflow status whose action is complete, or any status named done/complete/closed/finished/cancelled.
    var DONE = /\b(done|complete|completed|closed|finished|cancell?ed|archived)\b/i;
    var doneTask = {}, doneProject = {};
    try { list_('workflowstatuses', key, {}).forEach(function (w) { if (w.action === 'complete' || DONE.test(w.name || '')) doneTask[w.id] = 1; }); } catch (e) {}
    try { list_('projectstatuses', key, {}).forEach(function (st) { if (DONE.test(st.name || '')) doneProject[st.id] = 1; }); } catch (e) {}
    tasks = tasks.filter(function (t) {
      if (t.complete === true || t.complete === 1 || t.complete === '1') return false;
      if (t.status_id && doneTask[t.status_id]) return false;
      var mine = Array.isArray(t.users) ? t.users.map(Number).indexOf(uid) >= 0 : Number(t.user_id) === uid;
      if (!mine) return false;
      var due = String(t.due_date || '').slice(0, 10);
      if (!due || due > last) return false;
      var p = projects[t.project_id];
      if (!p || p.active === false || p.active === 0) return false;
      if (p.complete === true || (p.status_id && doneProject[p.status_id])) return false;
      return true;
    });
    var out = tasks.map(function (t) {
      var p = projects[t.project_id] || {}, c = clients[p.client_id] || {};
      return { taskId: t.id, task: String(t.name || ''), projectId: t.project_id || '', project: String(p.name || ''),
               clientId: p.client_id || '', client: String(c.name || ''), due: String(t.due_date || '').slice(0, 10) };
    });
    return { who: who, tasks: out };
  }

  // ---------- companies ----------
  function companies_() {
    addNewCompanies_();
    return read_('Companies').rows.map(function (r) {
      return { name: String(r.Name || '').trim(), subtitle: String(r.Subtitle || ''), muse: String(r['Muse link'] || ''), order: n_(r.Order) };
    }).filter(function (c) { return c.name; }).sort(function (a, b) { return a.order - b.order; });
  }

  function addNewCompanies_() {
    var p = props_(), todo = ADDED_COMPANIES.filter(function (n) { return !p.getProperty('added:' + n); });
    if (!todo.length) return;
    var rows = read_('Companies').rows;
    if (!rows.length) return;   // setup seeds the full list
    var have = {}, max = 0;
    rows.forEach(function (r) { have[String(r.Name || '').trim().toLowerCase()] = 1; max = Math.max(max, n_(r.Order)); });
    todo.forEach(function (n) {
      if (!have[n.toLowerCase()]) append_('Companies', { 'Name': n, 'Subtitle': '', 'Muse link': '', 'Order': ++max });
      p.setProperty('added:' + n, '1');
    });
  }

  // ---------- sync ----------
  function syncAll() {
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return 'busy';
    try { return sync_(); } finally { lock.releaseLock(); }
  }

  /** The 15-minute timer: Paymo, then the sites if they're due. Its run time is what counts toward Google's daily timer limit. */
  function timerRun() {
    var t0 = Date.now();
    try {
      var msg = syncAll();
      try { checkSites_(false); } catch (e) { logError('Servers: ' + (e.message || e)); }
      return msg;
    } finally { try { addRun_(Date.now() - t0); } catch (e) {} }
  }

  // ---------- servers: is each site up? ----------
  // No timer of its own. An open dashboard asks for a check every 10 minutes (page requests don't use Google's
  // daily timer minutes), and the 15-minute Paymo timer covers the time when no dashboard is open.
  var SITES = [
    { name: 'CheckBridge', url: 'https://checkbridge.app', text: '' },
    { name: 'Ten Four', url: 'https://tenfour.co', text: '' },
    { name: 'Radio server', url: 'https://ptt.tenfour.co', text: 'Ten Four' },
    { name: 'Family photos', url: 'https://adlerfamily.app', text: 'Family Photos' },
    { name: 'Fundraiser', url: 'https://family-fundraiser-delta.vercel.app', text: '' },
    { name: 'Chaverim', url: 'https://chaverim.clarityfinancialsconsulting.com', text: '' }
  ];
  var SITE_EVERY = 10 * 60000;      // a check is due after this long
  var SITE_SLOW = 60 * 60000;       // a site that doesn't answer at all can hold a check for a minute, so it's retried hourly
  function json_(key, def) { try { return JSON.parse(props_().getProperty(key) || 'null') || def; } catch (e) { return def; } }
  function siteList_() { return json_('SITES', SITES); }
  function sites_() {
    var st = json_('SITE_STATE', { last: 0, by: {} });
    return { last: st.last || 0, every: SITE_EVERY, list: siteList_().map(function (x) {
      var r = st.by[x.url] || {};
      return { name: x.name, url: x.url, text: x.text || '', up: r.at ? !!r.up : null, at: r.at || 0, since: r.since || 0, why: r.why || '' };
    }) };
  }
  function judge_(x, r) {
    var code = r.getResponseCode();
    if (code >= 400) return { up: false, why: 'Error ' + code };
    if (x.text && r.getContentText().toLowerCase().indexOf(String(x.text).toLowerCase()) < 0) return { up: false, why: 'Page is missing "' + x.text + '"' };
    return { up: true, why: '' };
  }
  /** Load these sites together. If one doesn't answer, Google fails the whole batch, so then ask one at a time. */
  function ask_(list) {
    var opt = function (x) { return { url: x.url, muteHttpExceptions: true, followRedirects: true }; };
    try { return UrlFetchApp.fetchAll(list.map(opt)).map(function (r, i) { return judge_(list[i], r); }); } catch (e) {}
    var t0 = Date.now();
    return list.map(function (x) {
      if (Date.now() - t0 > 150000) return null;       // out of time: leave it as it was
      try { return judge_(x, UrlFetchApp.fetch(x.url, { muteHttpExceptions: true, followRedirects: true })); }
      catch (e) { return { up: false, why: 'No answer', dead: true }; }
    });
  }
  /** Check the sites if it's been 10 minutes (or now, when forced). A site is only called down after two tries. */
  function checkSites_(force) {
    var c = cache_(), st = json_('SITE_STATE', { last: 0, by: {} }), now = Date.now();
    if (!force && now - (st.last || 0) < SITE_EVERY - 30000) return false;
    if (c.get('sites:busy')) return false;             // the TV and the computer asked at the same moment
    c.put('sites:busy', '1', 360);
    try {
      var by = {}, all = siteList_(), due = all.filter(function (x) {
        var o = st.by[x.url]; if (o) by[x.url] = o;
        return force || !(o && o.dead && now - o.at < SITE_SLOW) || (o.owe && !quietNow_());   // a held alert is checked fresh before it goes out
      });
      var got = due.length ? ask_(due) : [], again = [];
      got.forEach(function (g, i) { if (g && !g.up && !g.dead) again.push(i); });
      if (again.length) {
        Utilities.sleep(3000);
        ask_(again.map(function (i) { return due[i]; })).forEach(function (g, k) { if (g) got[again[k]] = g; });
      }
      // Was up, now down: wait 20 seconds and try once more, so a hiccup never causes a phone call.
      var fell = due.map(function (x, i) { return i; }).filter(function (i) { var o = by[due[i].url]; return got[i] && !got[i].up && o && o.up; });
      if (fell.length) {
        Utilities.sleep(20000);
        ask_(fell.map(function (i) { return due[i]; })).forEach(function (g, k) { if (g) got[fell[k]] = g; });
      }
      // Every site unreachable at once, on different hosts, is Google's connection and not the sites.
      if (due.length > 2 && got.every(function (g) { return g && g.dead; })) {
        logError('Servers: Google could not reach any site, so this check was not counted.');
        st.last = Date.now(); props_().setProperty('SITE_STATE', JSON.stringify(st));
        return true;
      }
      // owe: what still has to be sent about this site. During quiet time it stays owed, and an outage that ends before then is never sent.
      due.forEach(function (x, i) {
        var g = got[i], o = by[x.url]; if (!g) return;
        var owe = (o && o.owe) || '', was = (o && o.was) || 0, same = !!o && o.up === g.up;
        if (o && o.up && !g.up) owe = owe === 'back' ? '' : 'down';
        if (o && !o.up && g.up) { if (owe === 'down') owe = ''; else { owe = 'back'; was = o.since; } }
        var n = { up: g.up, why: g.why, dead: !!g.dead, at: Date.now(), since: same ? o.since : Date.now() };
        if (owe) n.owe = owe;
        if (owe === 'back') n.was = was;
        by[x.url] = n;
      });
      var down = [], back = [];
      if (!quietNow_()) all.forEach(function (x) {
        var o = by[x.url]; if (!o || !o.owe) return;
        if (o.owe === 'down') down.push({ name: x.name, url: x.url, why: o.why, since: o.since });
        else back.push({ name: x.name, url: x.url, since: o.was, till: o.since });
        delete o.owe; delete o.was;
      });
      props_().setProperty('SITE_STATE', JSON.stringify({ last: Date.now(), by: by }));   // saved before alerting, so nothing is sent twice
      if (down.length || back.length) tell_(down, back);
    } finally { c.remove('sites:busy'); }
    return true;
  }
  /** Called by the page: when a check is due, or by the "Check now" button. */
  function checkSites(a) { checkSites_(!!(a && a.now === true)); return sites_(); }
  function saveSites(a) {
    var seen = {}, out = [], list = Array.isArray(a.list) ? a.list : [];
    if (list.length > 20) throw new Error('Up to 20 sites.');
    list.forEach(function (x) {
      var name = mt_(x.name, 40), url = String(x.url || '').trim().replace(/\/+$/, '');
      if (!name && !url) return;
      if (!name) throw new Error('Type a name for ' + url.slice(0, 80) + '.');
      if (!/^https?:\/\/[^\s"'<>]+\.[^\s"'<>]+$/i.test(url) || url.length > 300) throw new Error('Type a full address for ' + name + ', starting with https://');
      if (seen[url]) throw new Error('Two sites have the same address.');
      seen[url] = 1; out.push({ name: name, url: url, text: mt_(x.text, 80) });
    });
    // An empty list is saved as [] on purpose: it hides the panel.
    props_().setProperty('SITES', JSON.stringify(out));
    checkSites_(true);
    return getSettings();
  }

  // ---------- alerts: email, and a text and a phone call through Twilio ----------
  function alerts_() {
    var a = json_('ALERTS', {});
    return { email: a.email === undefined ? (adminEmails_()[0] || '') : a.email, sid: a.sid || '', from: a.from || '', to: a.to || '',
             sms: a.sms !== false, call: a.call !== false, quiet: quietSet_(a.quiet), token: props_().getProperty('TWILIO_TOKEN') || '' };
  }
  // Quiet time: nothing at all is sent. Each night, and on Shabbos and Yom Tov, from sundown the evening before until some minutes after sundown.
  function alertClock_() { return typeof TEST_CLOCK === 'function' ? TEST_CLOCK() : Date.now(); }      // the tests set their own time
  function quietSet_(q) {
    q = q || {};
    var t = function (v, d) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : d; };
    return { night: q.night !== false, from: t(q.from, '00:00'), to: t(q.to, '06:00'), shabbos: q.shabbos !== false, yomtov: q.yomtov !== false, after: q.after === undefined ? 15 : n_(q.after) };
  }
  /** Sundown on a yyyy-MM-dd date at the weather location, in ms. NOAA's formula, good to about a minute, so it needs no web service. */
  function sundown_(ymd) {
    var pl = wxPlace_(), R = Math.PI / 180, p = ymd.split('-').map(Number), noon = Date.UTC(p[0], p[1] - 1, p[2], 12), ms = noon - pl.lon * 240000 + 5 * 3600000;
    for (var i = 0; i < 3; i++) {
      var T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
      var L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T), ec = 0.016708634 - T * 0.000042037;
      var C = Math.sin(M * R) * (1.914602 - T * 0.004817) + Math.sin(2 * M * R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * R) * 0.000289;
      var om = (125.04 - 1934.136 * T) * R, lam = (L + C - 0.00569 - 0.00478 * Math.sin(om)) * R, ep = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(om)) * R;
      var dec = Math.asin(Math.sin(ep) * Math.sin(lam)), y = Math.pow(Math.tan(ep / 2), 2), l = L * R, m = M * R;
      var eq = 4 / R * (y * Math.sin(2 * l) - 2 * ec * Math.sin(m) + 4 * ec * y * Math.sin(m) * Math.cos(2 * l) - 0.5 * y * y * Math.sin(4 * l) - 1.25 * ec * ec * Math.sin(2 * m));
      var ha = Math.acos(Math.cos(90.833 * R) / (Math.cos(pl.lat * R) * Math.cos(dec)) - Math.tan(pl.lat * R) * Math.tan(dec)) / R;
      ms = noon + (-4 * pl.lon - eq + 4 * ha) * 60000;
    }
    return ms;
  }
  function ymdAdd_(ymd, n) { var p = ymd.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); }
  function weekday_(ymd) { return new Date(ymd + 'T00:00:00Z').getUTCDay(); }
  /** Rosh Hashana of a Hebrew year, in days since 1970-01-01 (the standard molad and postponement rules). */
  function roshHashana_(y) {
    var el = function (y) { var m = Math.floor((235 * y - 234) / 19), d = 29 * m + Math.floor((12084 + 13753 * m) / 25920); return (3 * (d + 1)) % 7 < 3 ? d + 1 : d; };
    var a = el(y - 1), b = el(y), c = el(y + 1);
    return b + (c - b === 356 ? 2 : b - a === 382 ? 1 : 0) - 1373427 - 719163;
  }
  /** Name of the Yom Tov on a yyyy-MM-dd date (two days, as kept outside Israel), or ''. Chol Hamoed is not one. */
  function yomTov_(ymd) {
    var n = Date.parse(ymd + 'T00:00:00Z') / 86400000, y = Number(ymd.slice(0, 4)) + 3761;
    var f = { 0: 'Rosh Hashana', 1: 'Rosh Hashana', 9: 'Yom Kippur', 14: 'Sukkos', 15: 'Sukkos', 21: 'Shemini Atzeres', 22: 'Simchas Torah' }[n - roshHashana_(y)];
    var s = { 0: 'Pesach', 1: 'Pesach', 6: 'Pesach', 7: 'Pesach', 50: 'Shavuos', 51: 'Shavuos' }[n - roshHashana_(y) + 163];   // Pesach is always 163 days before the next Rosh Hashana
    return f || s || '';
  }
  function holy_(q, ymd) { return (q.shabbos && weekday_(ymd) === 6) || (q.yomtov && !!yomTov_(ymd)); }
  /** Why nothing may be sent at this moment: 'shabbos' (or Yom Tov), 'night' or ''. */
  function quietAt_(q, ms) {
    var ymd = dayOf_(ms), today = holy_(q, ymd), tomorrow = holy_(q, ymdAdd_(ymd, 1));
    if (today || tomorrow) {
      var down = sundown_(ymd);
      if (ms < down ? today : tomorrow || ms < down + q.after * 60000) return 'shabbos';
    }
    if (!q.night || q.from === q.to) return '';
    var t = Utilities.formatDate(new Date(ms), TZ, 'HH') + ':' + ('0' + new Date(ms).getUTCMinutes()).slice(-2);
    return (q.from < q.to ? t >= q.from && t < q.to : t >= q.from || t < q.to) ? 'night' : '';
  }
  function quietNow_() { return quietAt_(alerts_().quiet, alertClock_()); }
  /** The next (or current) Shabbos or Yom Tov, from start to end. Days that touch, like Yom Tov going into Shabbos, count as one stretch. */
  function nextHoly_(q, is) {
    var now = alertClock_(), d = dayOf_(now), i, end = function (x) { return sundown_(x) + q.after * 60000; };
    if (!is(d) || now >= end(d)) { for (i = 0, d = ymdAdd_(d, 1); !is(d); d = ymdAdd_(d, 1)) if (++i > 250) return null; }
    var a = d, b = d;
    while (holy_(q, ymdAdd_(a, -1))) a = ymdAdd_(a, -1);
    while (holy_(q, ymdAdd_(b, 1))) b = ymdAdd_(b, 1);
    return { name: yomTov_(d), from: fmt_(new Date(sundown_(ymdAdd_(a, -1)))), to: fmt_(new Date(end(b))) };
  }
  function twReady_(a) { return !!(a.sid && a.token && a.from && a.to); }
  function alertInfo_() {
    var a = alerts_();
    return { email: a.email, sid: a.sid, from: a.from, to: a.to, sms: a.sms, call: a.call, token: mask_(a.token), ready: twReady_(a),
             quiet: a.quiet, quietNow: quietNow_(), shabbos: a.quiet.shabbos ? nextHoly_(a.quiet, function (d) { return weekday_(d) === 6; }) : null,
             yomtov: a.quiet.yomtov ? nextHoly_(a.quiet, yomTov_) : null };
  }
  function twilio_(a, what, body) {
    var r = UrlFetchApp.fetch('https://api.twilio.com/2010-04-01/Accounts/' + a.sid + '/' + what + '.json', {
      method: 'post', payload: body, muteHttpExceptions: true, headers: { Authorization: 'Basic ' + Utilities.base64Encode(a.sid + ':' + a.token) } });
    if (r.getResponseCode() < 300) return;
    var m = ''; try { m = JSON.parse(r.getContentText()).message || ''; } catch (e) {}
    throw new Error('Twilio said: ' + (m || 'error ' + r.getResponseCode()));
  }
  function sendSms_(a, text) { twilio_(a, 'Messages', { To: a.to, From: a.from, Body: text.slice(0, 480) }); }
  function sendCall_(a, text) {
    var t = text.replace(/&/g, ' and ').replace(/[<>"']/g, ' ');
    twilio_(a, 'Calls', { To: a.to, From: a.from, Twiml: '<Response><Pause length="1"/><Say>' + t + '</Say><Pause length="1"/><Say>Again. ' + t + '</Say></Response>' });
  }
  /** One failure never stops the others. A call is only made when something goes down. */
  function tell_(down, back) {
    var a = alerts_(), lines = [], names = function (l) { return l.map(function (x) { return x.name; }).join(', '); };
    down.forEach(function (x) { lines.push('DOWN: ' + x.name + ' (' + x.why + ')' + (Date.now() - x.since > 15 * 60000 ? ' since ' + fmt_(new Date(x.since)) : '') + ' ' + x.url); });
    back.forEach(function (x) { lines.push('Back up: ' + x.name + ', was down ' + Math.max(1, Math.round(((x.till || Date.now()) - x.since) / 60000)) + ' min. ' + x.url); });
    var subj = down.length ? 'DOWN: ' + names(down) : 'Back up: ' + names(back);
    var go = function (what, fn) { try { fn(); } catch (e) { logError('Alert by ' + what + ' failed: ' + (e.message || e)); } };
    if (a.email) go('email', function () { mail_(a.email, subj, lines.join('\n') + '\n\nChecked ' + fmt_(new Date()) + '\n' + appUrl_()); });
    if (!twReady_(a)) return;
    if (a.call && down.length) go('call', function () { sendCall_(a, 'Server alert. ' + names(down) + (down.length > 1 ? ' are' : ' is') + ' down.'); });
    if (a.sms) go('text', function () { sendSms_(a, lines.join('\n')); });
  }
  function phone_(v, label) {
    var raw = String(v || '').trim(), d = raw.replace(/\D/g, '');
    if (!raw) return '';
    if (raw[0] !== '+' && d.length === 10) d = '1' + d;
    if (d.length < 11 || d.length > 15) throw new Error('Type ' + label + ' with the area code.');
    return '+' + d;
  }
  function saveAlerts(a) {
    var email = norm_(a.email), sid = String(a.sid || '').trim(), token = String(a.auth || '').trim();
    if (email && !validEmail_(email)) throw new Error('Type a valid email address for the alerts.');
    if (sid && !/^AC[a-f0-9]{32}$/i.test(sid)) throw new Error('Type the Account SID from Twilio. It starts with AC and has 34 characters.');
    if (token && !/^[A-Za-z0-9]{20,80}$/.test(token)) throw new Error('That does not look like a Twilio Auth Token.');
    var q = a.quiet;
    if (q) {
      [q.from, q.to].forEach(function (v) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '')) throw new Error('Type both quiet times.'); });
      if (!/^\d{1,3}$/.test(String(q.after)) || Number(q.after) > 180) throw new Error('Type the minutes after sundown, from 0 to 180.');
    }
    props_().setProperty('ALERTS', JSON.stringify({ quiet: q ? quietSet_(q) : alerts_().quiet, email: email, sid: sid, from: phone_(a.from, 'the Twilio number'), to: phone_(a.to, 'your cell number'), sms: a.sms !== false, call: a.call !== false }));
    if (token) props_().setProperty('TWILIO_TOKEN', token);        // blank keeps the saved one
    if (!sid) props_().deleteProperty('TWILIO_TOKEN');
    return getSettings();
  }
  function testAlert(a) {
    var s = alerts_(), how = String(a.how || '');
    if (how === 'email') { if (!s.email) throw new Error('Type an email address first.'); mail_(s.email, 'Test: server alerts work', 'This is a test from ' + NAME + '. Nothing is down.'); return true; }
    if (!twReady_(s)) throw new Error('Type all four Twilio details and save first.');
    if (how === 'text') sendSms_(s, 'Test from ' + NAME + '. Nothing is down.');
    else if (how === 'call') sendCall_(s, 'This is a test from your daily dashboard. Nothing is down.');
    else throw new Error('Pick a test.');
    return true;
  }

  // ---------- how much of Google's daily limits this uses ----------
  function addRun_(ms) {
    var u = json_('RUNS', {}), d = today_(), o = u[d] || { ms: 0, n: 0 }, keep = {};
    o.ms += ms; o.n++; u[d] = o;
    Object.keys(u).sort().slice(-3).forEach(function (k) { keep[k] = u[k]; });
    props_().setProperty('RUNS', JSON.stringify(keep));
  }
  function usage_() {
    var u = json_('RUNS', {}), t = today_(), y = addDays_(t, -1), mail = null;
    try { mail = MailApp.getRemainingDailyQuota(); } catch (e) {}
    var f = function (o) { return o ? { min: Math.round(o.ms / 6000) / 10, runs: o.n } : null; };
    return { today: f(u[t]), yesterday: f(u[y]), mailLeft: mail };
  }

  function sync_() {
    var started = Date.now(), resolve = resolver_(), rows = [], failed = [], errors = [];
    SLOTS.forEach(function (slot) {
      var info = infoOf_(slot);
      if (!keyOf_(slot)) return;
      var acct = String(slot);
      try {
        var got = pullSlot_(slot);
        got.tasks.forEach(function (t) {
          var m = resolve(acct, t);
          rows.push({ 'Account': acct, 'Task ID': t.taskId, 'Task': clean_(t.task, 300), 'Project ID': t.projectId, 'Project': clean_(t.project, 200),
                      'Client ID': t.clientId, 'Client': clean_(t.client, 200), 'Due': t.due, 'Company': m.company, 'Matched by': m.how });
        });
        info.name = got.who.name || info.name || ''; info.userId = got.who.userId; info.userName = got.who.userName;
        info.error = ''; info.last = Date.now(); info.count = got.tasks.length;
      } catch (e) {
        failed.push(acct); info.error = String(e.message || e).slice(0, 300); errors.push(acctName_(slot, info) + ': ' + info.error);
        logError('Paymo ' + slot + ': ' + info.error);
      }
      setInfo_(slot, info);
    });
    // keep the last good tasks of an account that failed this time
    read_('Tasks').rows.forEach(function (r) {
      if (failed.indexOf(String(r.Account)) >= 0) { var o = {}; T['Tasks'].forEach(function (k) { o[k] = r[k]; }); rows.push(o); }
    });
    replace_('Tasks', rows);
    props_().setProperty('SYNC', JSON.stringify({ last: Date.now(), seconds: Math.round((Date.now() - started) / 100) / 10, errors: errors }));
    saveHistory_();
    return errors.length ? 'Done with errors: ' + errors.join('; ') : 'Done';
  }

  function syncInfo_() {
    try { return JSON.parse(props_().getProperty('SYNC') || '{}'); } catch (e) { return {}; }
  }

  // ---------- numbers ----------
  function bucket_(due, today) { if (!due) return 'none'; return due < today ? 'overdue' : due === today ? 'today' : due === tomorrow_(today) ? 'tomorrow' : 'later'; }
  function daysLate_(due, today) { return Math.round((Date.parse(today) - Date.parse(due)) / DAY); }

  function inboxes_() {
    return read_('Inboxes').rows.map(function (r) {
      var checked = r.Checked instanceof Date ? r.Checked.getTime() : (r.Checked ? new Date(r.Checked).getTime() : 0);
      return { email: norm_(r.Email), company: String(r.Company || ''), unread: n_(r.Unread), inbox: n_(r.Inbox),
               checked: checked || 0, stale: !checked || Date.now() - checked > STALE_MIN * 60000, note: String(r.Note || '') };
    }).filter(function (b) { return b.email; });
  }

  function totals_(tasks, boxes, today) {
    var t = { today: 0, overdue: 0, unassigned: 0, unread: 0, inbox: 0, oldestLate: 0 };
    tasks.forEach(function (r) {
      var b = bucket_(r.due, today);
      if (b === 'today') t.today++;
      if (b === 'overdue') { t.overdue++; t.oldestLate = Math.max(t.oldestLate, daysLate_(r.due, today)); }
      if (!r.company) t.unassigned++;
    });
    boxes.forEach(function (b) { t.unread += b.unread; t.inbox += b.inbox; });
    return t;
  }

  /** Check off a Paymo task from the dashboard (done: true), or put it back (done: false, for Undo). */
  function completeTask(a, u) {
    if (/^[gn]/.test(String(a.key || ''))) return completeGTask_(String(a.key), a.done !== false, norm_(u && u.Email));
    var slot = String(a.account || ''), id = String(a.taskId || ''), done = a.done !== false;
    if (!/^[12]$/.test(slot) || !/^\d{1,15}$/.test(id)) throw new Error('That is not a Paymo task.');
    var c = CacheService.getScriptCache(), ck = 'undo:p' + slot + ':' + id;
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      var t = read_('Tasks'), row = null;
      t.rows.forEach(function (r) { if (String(r.Account) === slot && String(r['Task ID']) === id) row = r; });
      if (done) {
        if (!row) throw new Error('That task is no longer on the list. Refresh Paymo.');
        paymoSetDone_(slot, id, true);
        var keep = {}; T['Tasks'].forEach(function (k) { keep[k] = row[k] instanceof Date ? dstr_(row[k]) : row[k]; });
        c.put(ck, JSON.stringify(keep), 3600);
        replace_('Tasks', t.rows.filter(function (r) { return r !== row; }));
      } else {
        var back = null; try { back = JSON.parse(c.get(ck) || 'null'); } catch (x) {}
        if (!back) throw new Error('Too late to undo here. Open the task in Paymo to reopen it.');
        paymoSetDone_(slot, id, false);
        if (!row) replace_('Tasks', t.rows.concat([back]));
        c.remove(ck);
      }
    } finally { lock.releaseLock(); }
    return { ok: true, done: done };
  }

  function taskRows_() {
    return read_('Tasks').rows.map(function (r) {
      return { account: String(r.Account), taskId: String(r['Task ID']), task: String(r.Task || ''), projectId: String(r['Project ID'] || ''),
               project: String(r.Project || ''), clientId: String(r['Client ID'] || ''), client: String(r.Client || ''),
               due: dstr_(r.Due), company: String(r.Company || ''), how: String(r['Matched by'] || '') };
    });
  }

  function saveHistory_() {
    var pe = personalEmail_();
    var today = today_(), t = totals_(taskRows_(), inboxes_().filter(function (b) { return b.email !== pe; }), today);
    var h = read_('History'), row = null;
    h.rows.forEach(function (r) { if (dstr_(r.Date) === today) row = r; });
    var o = { 'Date': today, 'Due today': t.today, 'Overdue': t.overdue, 'Needs a company': t.unassigned, 'Unread': t.unread, 'Inbox': t.inbox };
    if (row) { o._row = row._row; write_(h, o); } else append_('History', o);
    trim_('History', 800);
  }


  // ---------- Google Tasks, calendar and the personal account ----------
  function personalEmail_() { return norm_(props_().getProperty('PERSONAL_EMAIL') || PERSONAL_DEFAULT); }
  function ms_(v) { var n = v instanceof Date ? v.getTime() : Number(v); return isNaN(n) ? 0 : n; }
  function dayOf_(ms) { return Utilities.formatDate(new Date(ms), TZ, 'yyyy-MM-dd'); }
  function addDays_(ymd, k) { var d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); }

  /** Replace the rows a reporter sent last time with the ones it sent now. */
  function replaceFor_(tab, email, rows) {
    var keep = read_(tab).rows.filter(function (r) { return norm_(r.Email) !== email; }).map(function (r) {
      var o = {}; T[tab].forEach(function (k) { o[k] = r[k]; }); return o;
    });
    replace_(tab, keep.concat(rows));
  }

  function cleanTasks_(email, list) {
    return (list || []).slice(0, 300).map(function (t) {
      var due = String(t.due || '').slice(0, 10), link = String(t.link || '');
      return { 'Email': email, 'List': clean_(t.list || '', 100), 'Task ID': clean_(t.id || '', 120), 'Task': clean_(t.title || '(no title)', 300),
               'Due': /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : '', 'Link': /^https:\/\/[^\s"'<>]+$/.test(link) ? link : '', 'List ID': clean_(t.listId || '', 200) };
    });
  }
  function cleanEvents_(email, list) {
    return (list || []).slice(0, 300).filter(function (e) { return ms_(e.start) > 0; }).map(function (e) {
      var st = ms_(e.start), en = Math.max(ms_(e.end), st);
      return { 'Email': email, 'Calendar': clean_(e.calendar || '', 100), 'Event ID': clean_(e.id || '', 200), 'Title': clean_(e.title || '(no title)', 300),
               'Start': st, 'End': en, 'All day': !!e.allDay, 'Location': clean_(e.location || '', 200) };
    });
  }

  function gtasks_() {
    return read_('GTasks').rows.map(function (r) {
      return { email: norm_(r.Email), list: String(r.List || ''), id: String(r['Task ID'] || ''), task: String(r.Task || ''), due: dstr_(r.Due), link: String(r.Link || ''), listId: String(r['List ID'] || '') };
    }).filter(function (t) { return t.email && t.task; });
  }

  function events_() {
    var seen = {};
    return read_('Events').rows.map(function (r) {
      return { email: norm_(r.Email), calendar: String(r.Calendar || ''), id: String(r['Event ID'] || ''), title: String(r.Title || ''),
               start: ms_(r.Start), end: ms_(r.End), allDay: bool_(r['All day']), location: String(r.Location || '') };
    }).filter(function (e) {
      if (!e.start) return false;
      var k = e.title.toLowerCase() + '|' + e.start + '|' + e.allDay;     // the same meeting on two calendars shows once
      if (seen[k]) return false; seen[k] = 1; return true;
    });
  }

  /** Every task for the lists: Paymo tasks plus Google Tasks, due tomorrow or earlier (undated Google Tasks count as today). */
  function taskItems_(tasks, gts, today, names, coOf) {
    var tmr = tomorrow_(today), out = [];
    tasks.forEach(function (r) {
      var b = bucket_(r.due, today);
      if (b !== 'today' && b !== 'overdue' && b !== 'tomorrow') return;
      out.push({ src: 'Paymo', key: 'p' + r.account + ':' + r.taskId, link: 'https://app.paymoapp.com/#Paymo.Tasks/' + encodeURIComponent(r.taskId),
                 account: r.account, accountName: names[r.account] || '', taskId: r.taskId, task: r.task, project: r.project, client: r.client,
                 where: [r.client && r.client !== r.company ? r.client : '', r.project].filter(String).join(' · '),
                 company: r.company, due: r.due, when: b, late: b === 'overdue' ? daysLate_(r.due, today) : 0, personal: false });
    });
    gts.forEach(function (g) {
      var b = g.due ? bucket_(g.due, today) : 'today';
      if (b !== 'today' && b !== 'overdue' && b !== 'tomorrow') return;
      var co = g.company || coOf(g.email), personal = co === 'Personal';
      out.push({ src: 'Google Tasks', key: g.key || 'g' + g.email + ':' + g.id, canCheck: !!g.canCheck, waiting: !!g.waiting, problem: g.problem || '', link: g.link || 'https://tasks.google.com/', email: g.email,
                 task: g.task, where: g.list, company: personal ? '' : co, due: g.due, noDate: !g.due, when: b,
                 late: b === 'overdue' ? daysLate_(g.due, today) : 0, personal: personal });
    });
    return out.sort(function (x, y) {
      var dx = x.due || today, dy = y.due || today;
      return dx < dy ? -1 : dx > dy ? 1 : x.task.localeCompare(y.task);
    });
  }


  // ---------- adding and checking off Google Tasks ----------
  // Google only lets a script reach its own account's tasks, so the dashboard keeps a short to-do list (TaskQueue) and
  // reporter.gs version 3, in the one Gmail account that holds the tasks, carries it out within about a minute.
  // The company picked for a task stays in TaskQueue, matched by the task's Google ID.
  // Op: add, done or reopen. Status: waiting, synced (an add that is in Google), cancelled (checked off before it got there), error.
  function txt_(s, max) { return String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, max); }
  function qRows_() {
    return read_('TaskQueue').rows.map(function (r) {
      var o = {}; T.TaskQueue.forEach(function (k) { o[k] = String(r[k] == null ? '' : r[k]); });
      o.Due = dstr_(r.Due); return o;
    }).filter(function (o) { return o.ID; });
  }
  /** Saves the whole list, every cell as plain text, and notes which accounts have something waiting. */
  function qSave_(rows) {
    replace_('TaskQueue', rows.map(function (r) {
      var o = {}; T.TaskQueue.forEach(function (k) { var v = String(r[k] == null ? '' : r[k]); o[k] = v ? "'" + v : ''; }); return o;
    }));
    var wait = {}; rows.forEach(function (r) { if (r.Status === 'waiting') wait[r.Email] = 1; });
    inboxes_().forEach(function (b) { if (wait[b.email]) props_().setProperty('jobs:' + b.email, '1'); else props_().deleteProperty('jobs:' + b.email); });
  }
  function qNew_(op, o, by) {
    return { 'ID': Utilities.getUuid(), 'Op': op, 'Email': o.email, 'Task': o.task || '', 'Notes': o.notes || '', 'Due': o.due || '', 'Company': o.company || '',
             'List ID': o.listId || '', 'Google ID': o.id || '', 'Status': 'waiting', 'Created': String(Date.now()), 'By': by || '', 'Tries': '0', 'Error': '' };
  }
  function reporterVer_(email) { return Number(props_().getProperty('rv:' + email) || 1); }
  /** The Gmail account new tasks are saved in: the one picked in Settings, or Tuna Bagel's. */
  function tasksEmail_() {
    var boxes = inboxes_(), set = norm_(props_().getProperty('TASKS_EMAIL')), pe = personalEmail_();
    if (set && boxes.some(function (b) { return b.email === set; })) return set;
    var hit = boxes.filter(function (b) { return b.email !== pe && /^tuna\s*bagel/i.test(b.company); })[0];
    return hit ? hit.email : '';
  }
  function addTo_() { var e = tasksEmail_(); return { email: e, ready: !!e && reporterVer_(e) >= TASKS_REPORTER }; }
  function setTasksEmail(a) {
    var email = norm_(a.email);
    if (!inboxes_().some(function (b) { return b.email === email; })) throw new Error('Pick a Gmail account that is on the dashboard.');
    withLock_(function () {
      props_().setProperty('TASKS_EMAIL', email);
      var rows = qRows_(); rows.forEach(function (r) { if (r.Op === 'add' && (r.Status === 'waiting' || r.Status === 'error')) { r.Email = email; r.Status = 'waiting'; r.Tries = '0'; } });
      qSave_(rows);
    });
    return getSettings();
  }

  /** Google Tasks with their picked company, minus the ones just checked off, plus the ones still on their way to Google. */
  function withQueue_(gts, cos) {
    var co = {}, hide = {}, valid = { 'Personal': 1 }, out = [], ver = {}, have = {}, q = qRows_();
    cos.forEach(function (c) { valid[c.name] = 1; });
    q.forEach(function (r) {
      if (r['Google ID'] && r.Op === 'add' && valid[r.Company]) co[r['Google ID']] = r.Company;
      if (r['Google ID'] && r.Op === 'done' && r.Status === 'waiting') hide[r['Google ID']] = 1;
    });
    gts.forEach(function (g) {
      if (hide[g.id]) return;
      if (!(g.email in ver)) ver[g.email] = reporterVer_(g.email);
      g.company = co[g.id] || ''; g.canCheck = !!g.listId && ver[g.email] >= TASKS_REPORTER;
      out.push(g);
    });
    q.forEach(function (r) {
      if (r.Op !== 'add' || (r.Status !== 'waiting' && r.Status !== 'error')) return;
      out.push({ key: 'n' + r.ID, email: r.Email, list: '', id: r.ID, task: r.Task, due: r.Due, link: '', company: valid[r.Company] ? r.Company : '',
                 canCheck: true, waiting: true, problem: r.Status === 'error' ? r.Error || 'Google did not take it' : '' });
    });
    return out;
  }

  function dueOf_(v) {
    var s = String(v == null ? '' : v).trim().toLowerCase();
    if (!s || s === 'none') return '';
    if (s === 'today') return today_();
    if (s === 'tomorrow') return tomorrow_();
    var d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00Z') : null;
    if (!d || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new Error('Type the due date as YYYY-MM-DD, or today, tomorrow or none.');
    return s;
  }
  /** A company as typed ("mann" is enough when only one fits). Never guesses. */
  function pickCo_(v) {
    var names = companies_().map(function (c) { return c.name; }).concat(['Personal']), key = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]/g, ''); };
    var k = key(v || ''), hit = names.filter(function (n) { return key(n) === k; });
    if (!hit.length && k.length > 2) hit = names.filter(function (n) { return key(n).indexOf(k) === 0 || k.indexOf(key(n)) === 0; });
    if (hit.length !== 1) throw new Error('Pick a company: ' + names.join(', ') + '.');
    return hit[0];
  }
  /** Saves a new task. once: skip it when the same one was added in the last 10 minutes (a link can be opened twice). */
  function newGTask_(a, by, once) {
    var title = txt_(a.title, 300).replace(/\n/g, ' ');
    if (!title) throw new Error('Type the task.');
    var company = pickCo_(a.company), due = dueOf_(a.due), notes = txt_(a.notes, 2000);
    return withLock_(function () {
      var email = tasksEmail_();
      if (!email) throw new Error('Pick the Gmail account for new tasks in Settings, under Adding tasks.');
      var rows = qRows_();
      var same = once && rows.some(function (r) { return r.Op === 'add' && r.Task === title && r.Company === company && r.Due === due && Date.now() - Number(r.Created) < 600000; });
      if (!same) { rows.push(qNew_('add', { email: email, task: title, notes: notes, due: due, company: company }, by)); qSave_(rows); }
      return { task: title, company: company, due: due, repeat: !!same };
    });
  }
  function addTask(a, u) { newGTask_(a, norm_(u.Email), false); return dashboard(a, u); }

  /** Check off (or put back) a Google task. The key is the one the page has: g<email>:<Google ID>, or n<queue ID> while it is on its way. */
  function completeGTask_(key, done, by) {
    return withLock_(function () {
      var rows = qRows_(), email, gid, i;
      if (key.charAt(0) === 'n') {
        var row = rows.filter(function (r) { return r.Op === 'add' && r.ID === key.slice(1); })[0];
        if (!row) throw new Error('That task is no longer on the list. Refresh the page.');
        if (!row['Google ID']) { row.Status = done ? 'cancelled' : 'waiting'; row.Tries = '0'; qSave_(rows); return { ok: true, done: done }; }
        email = row.Email; gid = row['Google ID'];
      } else { i = key.indexOf(':'); email = norm_(key.slice(1, i)); gid = key.slice(i + 1); }
      var c = cache_(), ck = 'undo:g' + hash_(email + ':' + gid), keep = null;
      if (done) {
        keep = gtasks_().filter(function (g) { return g.email === email && g.id === gid; })[0];
        if (!keep) throw new Error('That task is no longer on the list. Refresh the page.');
        if (!keep.listId || reporterVer_(email) < TASKS_REPORTER) throw new Error('That task can only be checked off in Google Tasks.');
        c.put(ck, JSON.stringify(keep), 3600);
      } else {
        try { keep = JSON.parse(c.get(ck) || 'null'); } catch (x) {}
        if (!keep) throw new Error('Too late to undo here. Reopen the task in Google Tasks.');
        c.remove(ck);
        if (!gtasks_().some(function (g) { return g.email === email && g.id === gid; })) putGTask_(email, { id: gid, title: keep.task, due: keep.due, list: keep.list, listId: keep.listId, link: keep.link });
      }
      rows = rows.filter(function (r) { return !(r['Google ID'] === gid && (r.Op === 'done' || r.Op === 'reopen')); });
      rows.push(qNew_(done ? 'done' : 'reopen', { email: email, task: keep.task, id: gid, listId: keep.listId }, by));
      qSave_(rows);
      return { ok: true, done: done };
    });
  }
  function putGTask_(email, t) {
    var mine = read_('GTasks').rows.filter(function (r) { return norm_(r.Email) === email && String(r['Task ID']) !== t.id; })
      .map(function (r) { return { id: r['Task ID'], title: r.Task, due: dstr_(r.Due), list: r.List, listId: r['List ID'], link: r.Link }; });
    replaceFor_('GTasks', email, cleanTasks_(email, mine.concat([t])));
  }

  /** What the reporter should do in its Google Tasks now. */
  function jobsFor_(email) {
    if (!props_().getProperty('jobs:' + email)) return [];
    return qRows_().filter(function (r) { return r.Email === email && r.Status === 'waiting'; }).slice(0, 40).map(function (r) {
      return { id: r.ID, op: r.Op, title: r.Task, due: r.Due, listId: r['List ID'], taskId: r['Google ID'],
               notes: r.Op === 'add' ? (r.Notes ? r.Notes + '\n\n' : '') + 'Company: ' + r.Company : '' };
    });
  }
  /** What the reporter did. */
  function jobsDone_(email, list) {
    withLock_(function () {
      var rows = qRows_(), drop = {};
      list.slice(0, 60).forEach(function (x) {
        var r = rows.filter(function (y) { return y.ID === String(x.id) && y.Email === email; })[0];
        if (!r || r.Status === 'synced') return;
        if (x.ok !== true) {
          r.Tries = String(n_(r.Tries) + 1); r.Error = mt_(x.error, 200);
          if (n_(r.Tries) >= 5) {
            logError('Google Tasks (' + email + '), ' + r.Op + ' "' + r.Task + '": ' + r.Error);
            if (r.Op === 'add') r.Status = r.Status === 'cancelled' ? 'cancelled' : 'error'; else drop[r.ID] = 1;
          }
          return;
        }
        if (r.Op === 'add') {
          r['Google ID'] = mt_(x.taskId, 120); r['List ID'] = mt_(x.listId, 200); r.Error = '';
          var gone = r.Status === 'cancelled';
          r.Status = 'synced';
          if (gone) rows.push(qNew_('done', { email: email, task: r.Task, id: r['Google ID'], listId: r['List ID'] }, r.By));
          else putGTask_(email, { id: r['Google ID'], title: r.Task, due: r.Due, list: x.list, listId: r['List ID'], link: x.link });
        } else {
          drop[r.ID] = 1;
          if (r.Op === 'done') {
            var left = read_('GTasks').rows.filter(function (g) { return !(norm_(g.Email) === email && String(g['Task ID']) === r['Google ID']); });
            replace_('GTasks', left.map(function (g) { g.Due = dstr_(g.Due); return g; }));
          }
        }
      });
      qSave_(rows.filter(function (r) { return !drop[r.ID]; }));
    });
  }
  /** Forget finished tasks, a few days after they leave Google's open list. */
  function qTidy_(email, open) {
    var ids = {}, rows = qRows_(), old = Date.now() - 3 * DAY; open.forEach(function (t) { ids[String(t.id)] = 1; });
    var keep = rows.filter(function (r) { return r.Email !== email || Number(r.Created) > old || !(r.Status === 'cancelled' || (r.Status === 'synced' && !ids[r['Google ID']])); });
    if (keep.length !== rows.length) qSave_(keep);
  }

  // The link for Claude Duet: opened as it is, it explains itself; with a task on the end, it adds the task. It can do nothing else.
  function duetKey_() {
    var k = props_().getProperty('DUET_KEY');
    if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); props_().setProperty('DUET_KEY', k); }
    return k;
  }
  function duetInfo() { return { url: appUrl_() + '?addtask=' + duetKey_() }; }
  function newDuetKey() { props_().deleteProperty('DUET_KEY'); return duetInfo(); }
  function duetIn_(p) {
    try {
      var k = props_().getProperty('DUET_KEY');
      if (!k || String(p.addtask || '') !== k) throw new Error('This link no longer works. Ask Yanky for the new one.');
      if (!String(p.title || '').trim()) return duetHelp_();
      var c = cache_(), n = Number(c.get('duet:n') || 0);
      if (n >= 60) throw new Error('Too many tasks in the last hour. Try again later.');
      var r = newGTask_(p, 'Claude Duet', true);
      c.put('duet:n', String(n + 1), 3600);
      return JSON.stringify({ ok: true, added: !r.repeat, task: r.task, company: r.company, due: r.due || 'none', message: r.repeat ? 'Already added a few minutes ago, so it was not added twice.' : 'Added.' });
    } catch (err) { return JSON.stringify({ ok: false, error: String(err.message || err) }); }
  }
  function duetHelp_() {
    var u = duetInfo().url;
    return ["Daily Dashboard: add a task to Yanky's list", '',
      'To add a task, open this link with the task on the end (a normal GET; follow redirects):', '',
      u + '&title=Call%20the%20printer&company=Fleishigs&due=' + tomorrow_(), '',
      'title    required. The task, URL-encoded.',
      'company  required. One of: ' + companies_().map(function (c) { return c.name; }).join(', ') + ', Personal.',
      'due      optional. YYYY-MM-DD, today or tomorrow. Leave it out for no date. Today is ' + today_() + '.',
      'notes    optional. Extra details.', '',
      'Or POST the same fields as JSON, with "addtask" set to the code in this link, to ' + appUrl_(), '',
      'The answer is JSON: {"ok":true,"added":true,...} or {"ok":false,"error":"..."}. The task is added only when ok is true.',
      'One link per task. If it is not clear which company a task is for, ask Yanky first.'].join('\n');
  }


  // ---------- weather (Open-Meteo, free, no key) ----------
  function wxPlace_() { try { return JSON.parse(props_().getProperty('WEATHER_JSON') || 'null') || WEATHER; } catch (e) { return WEATHER; } }
  /** WMO weather code -> words and an icon name the page knows. */
  function wxText_(code, day) {
    var c = Number(code);
    if (c === 0) return [day ? 'Sunny' : 'Clear', day ? 'sun' : 'moon'];
    if (c === 1 || c === 2) return ['Partly cloudy', day ? 'partly' : 'partlynight'];
    if (c === 3) return ['Cloudy', 'cloud'];
    if (c === 45 || c === 48) return ['Fog', 'fog'];
    if (c >= 51 && c <= 57) return ['Drizzle', 'rain'];
    if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return [c >= 80 ? 'Showers' : 'Rain', 'rain'];
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return ['Snow', 'snow'];
    if (c >= 95) return ['Thunderstorms', 'storm'];
    return ['', 'cloud'];
  }
  function weather_() {
    var c = cache_(), hit = c.get('wx');
    if (hit) { try { return JSON.parse(hit); } catch (e) {} }
    var pl = wxPlace_(), out = null;
    try {
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + pl.lat + '&longitude=' + pl.lon +
        '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
        '&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
        '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
        '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FNew_York&forecast_days=2';
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error('Weather service answered ' + r.getResponseCode());
      var j = JSON.parse(r.getContentText()), cur = j.current || {}, h = j.hourly || {}, d = j.daily || {};
      var now = wxText_(cur.weather_code, cur.is_day !== 0);
      var nd = new Date(), nowHour = Utilities.formatDate(nd, TZ, 'yyyy-MM-dd') + 'T' + Utilities.formatDate(nd, TZ, 'HH') + ':00', hours = [];
      var start = 0;
      while (h.time && start < h.time.length && h.time[start] <= nowHour) start++;    // first hour after now
      for (var i = start; hours.length < 4 && h.time && i < h.time.length; i += 2) {
        var hr = Number(h.time[i].slice(11, 13)), w = wxText_(h.weather_code[i], h.is_day ? h.is_day[i] !== 0 : (hr >= 7 && hr < 17));
        hours.push({ t: (hr % 12 || 12) + (hr < 12 ? ' AM' : ' PM'), temp: Math.round(h.temperature_2m[i]), icon: w[1],
                     pop: h.precipitation_probability ? Math.round(h.precipitation_probability[i] || 0) : 0 });
      }
      out = { place: pl.place, temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature), wind: Math.round(cur.wind_speed_10m || 0),
              text: now[0], icon: now[1], high: Math.round((d.temperature_2m_max || [])[0]), low: Math.round((d.temperature_2m_min || [])[0]),
              pop: Math.round((d.precipitation_probability_max || [0])[0] || 0), hours: hours, at: Date.now() };
      if (isNaN(out.temp)) throw new Error('No temperature in the weather answer');
      c.put('wx', JSON.stringify(out), 900);           // 15 minutes
    } catch (e) {
      logError('Weather: ' + (e.message || e));
      c.put('wx', 'null', 300);                         // try again in 5 minutes
      out = null;
    }
    return out;
  }

  // ---------- what the website reads ----------
  function dashboard(a, u) {
    var today = today_(), tmr = tomorrow_(today), tasks = taskRows_(), boxes = inboxes_(), cos = companies_(), pe = personalEmail_();
    var names = {}; SLOTS.forEach(function (s) { names[String(s)] = acctName_(s); });
    var coByEmail = {}; boxes.forEach(function (b) { coByEmail[b.email] = b.company; });
    var coOf = function (email) { return email === pe ? 'Personal' : (coByEmail[email] || ''); };
    var items = taskItems_(tasks, withQueue_(gtasks_(), cos), today, names, coOf);
    var work = items.filter(function (t) { return !t.personal; }), mine = items.filter(function (t) { return t.personal; });

    var byCo = {};
    cos.forEach(function (c) { byCo[c.name] = { name: c.name, subtitle: c.subtitle, muse: c.muse, today: 0, overdue: 0, tomorrow: 0, later: 0, accounts: [], inboxes: [] }; });
    work.forEach(function (t) {
      var c = byCo[t.company]; if (!c) return;
      c[t.when]++;
      var an = t.src === 'Paymo' ? (t.accountName || 'Paymo') : 'Google Tasks';
      if (c.accounts.indexOf(an) < 0) c.accounts.push(an);
    });
    var loose = [], personalBox = null, old = [];
    boxes.forEach(function (b) {
      var ask = Number(props_().getProperty('ask:' + b.email) || 0);
      var rv = Number(props_().getProperty('rv:' + b.email) || 1);
      if (rv < REPORTER_VERSION) old.push(b.email);
      var v = { email: b.email, unread: b.unread, inbox: b.inbox, checked: b.checked, stale: b.stale, asked: ask && Date.now() - ask < 10 * 60000 ? ask : 0, oldScript: rv < REPORTER_VERSION };
      if (b.email === pe) personalBox = v; else if (byCo[b.company]) byCo[b.company].inboxes.push(v); else loose.push(v);
    });
    var workBoxes = boxes.filter(function (b) { return b.email !== pe; });

    // calendar: today through 7 days out
    var now = Date.now(), last = addDays_(today, 7);
    var events = events_().map(function (e) {
      var personal = e.email === pe;
      var d0 = dayOf_(e.start), d1 = e.allDay ? dayOf_(Math.max(e.start, e.end - 1000)) : d0;
      return { title: e.title, start: e.start, end: e.end, allDay: e.allDay, location: e.location, calendar: e.calendar,
               company: personal ? 'Personal' : (coByEmail[e.email] || ''), personal: personal, day: d0, lastDay: d1 };
    }).filter(function (e) { return e.lastDay >= today && e.day <= last; })
      .sort(function (x, y) { return (y.allDay - x.allDay) || (x.start - y.start); });
    var todays = events.filter(function (e) { return !e.allDay && e.day === today; });
    var meetings = todays.filter(function (e) { return !e.personal; });
    var next = todays.filter(function (e) { return e.start > now; })[0] || null;

    var t = { today: 0, overdue: 0, tomorrow: 0, unassigned: 0, unread: 0, inbox: 0, oldestLate: 0, meetings: meetings.length,
              nextMeeting: (meetings.filter(function (e) { return e.start > now; })[0] || {}).start || 0, inboxes: workBoxes.length };
    work.forEach(function (x) {
      t[x.when]++;
      if (x.when === 'overdue') t.oldestLate = Math.max(t.oldestLate, x.late);
      if (!x.company) t.unassigned++;
    });
    workBoxes.forEach(function (b) { t.unread += b.unread; t.inbox += b.inbox; });

    var p = { email: pe, box: personalBox, today: 0, overdue: 0, tomorrow: 0, oldestLate: 0, tasks: mine,
              events: todays.filter(function (e) { return e.personal; }).length };
    mine.forEach(function (x) { p[x.when]++; if (x.when === 'overdue') p.oldestLate = Math.max(p.oldestLate, x.late); });

    var unassigned = tasks.filter(function (r) { return !r.company; })
      .sort(function (x, y) { return (x.client + x.project).localeCompare(y.client + y.project) || (x.due || '9').localeCompare(y.due || '9'); })
      .map(function (r) {
        return { account: r.account, accountName: names[r.account] || '', taskId: r.taskId, task: r.task, project: r.project, projectId: r.projectId,
                 client: r.client, clientId: r.clientId, due: r.due, late: r.due && r.due < today ? daysLate_(r.due, today) : 0 };
      });
    var s = syncInfo_();
    var connected = SLOTS.filter(function (sl) { return !!keyOf_(sl); }).length;
    var gmailLast = 0; boxes.forEach(function (b) { gmailLast = Math.max(gmailLast, b.checked); });
    return { today: today, tomorrow: tmr, now: now, version: VERSION, totals: t, companies: cos.map(function (c) { return byCo[c.name]; }),
             looseInboxes: loose, tasks: work, personal: p, events: events, next: next, unassigned: unassigned,
             sync: { last: s.last || 0, errors: s.errors || [], gmail: gmailLast }, connected: connected, inboxCount: workBoxes.length, oldScripts: old,
             weather: weather_(), sites: sites_(), addTo: addTo_() };
  }

  function refresh(a, u) {
    var s = syncInfo_();
    if (!s.last || Date.now() - s.last > 60000) syncAll();
    return dashboard(a, u);
  }

  /** "Refresh Paymo": pull tasks now (skipped if a sync finished in the last 15 seconds). */
  function refreshPaymo(a, u) {
    var s = syncInfo_();
    if (!s.last || Date.now() - s.last > 15000) syncAll();
    return dashboard(a, u);
  }

  /** Ask every Gmail reporter for fresh counts; each one sees it within about a minute. */
  function askAll_() {
    var o = {}, now = String(Date.now());
    inboxes_().forEach(function (b) { o['ask:' + b.email] = now; });
    if (Object.keys(o).length) props_().setProperties(o);
    return Object.keys(o).length;
  }

  /** "Refresh Gmail". */
  function refreshGmail(a, u) {
    var n = askAll_(), d = dashboard(a, u);
    d.asked = n;
    return d;
  }

  /** "Refresh all": Paymo now, Gmail within about a minute. */
  function refreshAll(a, u) {
    var n = askAll_(), d = refreshPaymo(a, u);
    d.asked = n;
    return d;
  }

  /** Put an unmatched task (and, if "always", everything from its client or project) under a company. */
  function assign(a, me) {
    var acct = String(a.account || ''), company = String(a.company || '');
    if (SLOTS.map(String).indexOf(acct) < 0) throw new Error('Bad Paymo account.');
    if (!companies_().some(function (c) { return c.name === company; })) throw new Error('Pick a company.');
    var key, name;
    if (a.always && a.clientId) { key = 'client:' + a.clientId; name = clean_(a.client || 'Client ' + a.clientId, 200); }
    else if (a.always && a.projectId) { key = 'project:' + a.projectId; name = clean_(a.project || 'Project ' + a.projectId, 200); }
    else if (a.taskId) { key = 'task:' + a.taskId; name = clean_(a.task || 'Task ' + a.taskId, 200); }
    else throw new Error('Nothing to assign.');
    withLock_(function () {
      var t = read_('Rules'), row = null;
      t.rows.forEach(function (r) { if (String(r.Account) === acct && r.Key === key) row = r; });
      var o = { 'Account': acct, 'Key': key, 'Name': name, 'Company': company, 'Set by': norm_(me.Email), 'Set at': new Date() };
      if (row) { o._row = row._row; write_(t, o); } else append_('Rules', o);
      rematch_();
    });
    return dashboard(a, me);
  }

  /** Re-run the rules over the saved tasks, without asking Paymo. */
  function rematch_() {
    var resolve = resolver_(), t = read_('Tasks');
    var vals = t.rows.map(function (r) {
      var m = resolve(String(r.Account), { taskId: r['Task ID'], projectId: r['Project ID'], clientId: r['Client ID'], client: r.Client, project: r.Project });
      r.Company = m.company; r['Matched by'] = m.how;
      return rowOf_(t.h, r);
    });
    if (vals.length) t.sh.getRange(2, 1, vals.length, t.h.length).setValues(vals);
  }

  // ---------- Gmail reports (POST from reporter.gs) ----------
  function doPost(e) {
    var out = { ok: false };
    try {
      var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
      if (b.addtask) return ContentService.createTextOutput(duetIn_(b)).setMimeType(ContentService.MimeType.JSON);
      if (b.muse) return ContentService.createTextOutput(JSON.stringify(museIn_(b))).setMimeType(ContentService.MimeType.JSON);
      var secret = props_().getProperty('REPORT_SECRET');
      if (!secret || String(b.secret || '') !== secret) throw new Error('Wrong secret.');
      var email = norm_(b.email);
      if (!validEmail_(email)) throw new Error('Bad email.');
      if (b.check === true) {
        // A quick "anything for me?" ping from the reporter, every minute. Writes nothing.
        out = { ok: true, refresh: !!props_().getProperty('ask:' + email) };
        if (n_(b.version) >= TASKS_REPORTER) out.jobs = jobsFor_(email);
        return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
      }
      if (Array.isArray(b.results)) {
        jobsDone_(email, b.results);
        return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
      }
      var hint = String(b.company || '').trim();
      // An older copy of the script still running in the same account must not undo what the newer one set up.
      var ver = Math.max(1, Math.round(n_(b.version)) || 1), older = ver < reporterVer_(email);
      props_().deleteProperty('ask:' + email);
      withLock_(function () {
        var t = read_('Inboxes'), row = null;
        t.rows.forEach(function (r) { if (norm_(r.Email) === email) row = r; });
        var company = row ? String(row.Company || '') : '';
        if (!company && hint && companies_().some(function (c) { return c.name === hint; })) company = hint;
        var o = { 'Email': email, 'Company': company, 'Unread': Math.max(0, Math.round(n_(b.unread))), 'Inbox': Math.max(0, Math.round(n_(b.inbox))),
                  'Checked': new Date(), 'Note': clean_(b.note || '', 200) };
        if (row) { o._row = row._row; write_(t, o); } else append_('Inboxes', o);
        if (Array.isArray(b.gtasks) && !older) { replaceFor_('GTasks', email, cleanTasks_(email, b.gtasks)); qTidy_(email, b.gtasks); }
        if (Array.isArray(b.events)) replaceFor_('Events', email, cleanEvents_(email, b.events));
      });
      if (!older) props_().setProperty('rv:' + email, String(ver));
      out = { ok: true };
    } catch (err) {
      out = { ok: false, error: String(err.message || err) };
    }
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
  }

  /** Refresh button next to an inbox: its reporter sees this within about a minute and sends fresh counts. */
  function askInbox(a) {
    var email = norm_(a.email);
    if (!inboxes_().some(function (b) { return b.email === email; })) throw new Error('That Gmail account is not on the dashboard.');
    props_().setProperty('ask:' + email, String(Date.now()));
    return { asked: email };
  }

  // ---------- Muse on the TV ----------
  // Muse posts a browser screenshot every ~30 seconds, and a question when it's waiting for an answer.
  // Everything is kept in the cache for 3 minutes only, so the TV panel disappears by itself when Muse goes quiet.
  var MUSE_TTL = 180, MUSE_CHUNK = 90000, MUSE_MAX = 6000000;
  function mt_(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 120); }
  function mc_() { return CacheService.getScriptCache(); }
  function museKey_() {
    var k = props_().getProperty('MUSE_KEY');
    if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); props_().setProperty('MUSE_KEY', k); }
    return k;
  }
  function museCo_(c) {
    c = String(c || '').trim(); if (!c) return '';
    var hit = ''; companies_().forEach(function (x) { if (x.name.toLowerCase() === c.toLowerCase()) hit = x.name; });
    return hit || mt_(c, 60);
  }
  function museIn_(b) {
    try {
      if (String(b.key || '') !== museKey_()) throw new Error('Wrong Muse key.');
      var type = String(b.muse || '').toLowerCase(), c = mc_(), now = Date.now();
      if (type === 'screenshot') {
        var img = String(b.image || ''), mime = 'image/png', m = /^data:(image\/(?:png|jpeg|jpg|webp));base64,/.exec(img);
        if (m) { mime = m[1].replace('jpg', 'jpeg'); img = img.slice(m[0].length); }
        else if (b.type && /^image\/(png|jpeg|webp)$/.test(String(b.type))) mime = String(b.type);
        img = img.replace(/\s+/g, '');
        if (!img || !/^[A-Za-z0-9+\/=_-]+$/.test(img)) throw new Error('Send the screenshot as base64 in "image".');
        if (img.length > MUSE_MAX) throw new Error('Screenshot is too big. Keep it under about 4 MB (a JPEG works best).');
        var id = String(now), parts = {}, n = Math.ceil(img.length / MUSE_CHUNK);
        for (var i = 0; i < n; i++) parts['mu:img:' + id + ':' + i] = img.slice(i * MUSE_CHUNK, (i + 1) * MUSE_CHUNK);
        c.putAll(parts, MUSE_TTL);
        c.put('mu:shot', JSON.stringify({ id: id, n: n, mime: mime, at: now, company: museCo_(b.company), note: mt_(b.note || b.doing || '', 160) }), MUSE_TTL);
        var ask = c.get('mu:ask'); if (ask) c.put('mu:ask', ask, MUSE_TTL);     // still alive: keep the question up
        return museReply_({ ok: true, shown: 'screenshot', expires: MUSE_TTL });
      }
      if (type === 'ask' || type === 'waiting') {
        var q = mt_(b.question || b.text || '', 400);
        if (!q) throw new Error('Send the question in "question".');
        var old = null; try { old = JSON.parse(c.get('mu:ask') || 'null'); } catch (x) {}
        if (!old || old.q !== q) c.remove('mu:ans');                          // a new question: forget any old answer
        var opts = (Array.isArray(b.options) ? b.options : []).slice(0, 6).map(function (o) { return mt_(o, 60); }).filter(String);
        c.put('mu:ask', JSON.stringify({ q: q, options: opts, since: old && old.q === q ? old.since : now, at: now, company: museCo_(b.company) }), MUSE_TTL);
        return museReply_({ ok: true, shown: 'question', expires: MUSE_TTL });
      }
      if (type === 'done' || type === 'answered' || type === 'clear') {
        c.remove('mu:ask'); c.remove('mu:ans');
        if (b.all === true || type === 'clear') c.remove('mu:shot');
        return { ok: true, cleared: true };
      }
      if (type === 'check') return museReply_({ ok: true });
      throw new Error('Unknown muse type. Use "screenshot", "ask", "check" or "done".');
    } catch (err) { return { ok: false, error: String(err.message || err) }; }
  }
  /** Adds my answer to Muse's reply, once I've answered its current question on the dashboard. */
  function museReply_(out) {
    var a = null; try { a = JSON.parse(mc_().get('mu:ans') || 'null'); } catch (x) {}
    if (a) { out.answer = a.answer; out.question = a.q; out.answeredBy = a.by; }
    return out;
  }
  /** I answer Muse's question from the computer or phone. Muse gets it the next time it checks in (every ~30 seconds). */
  function museAnswer(a, u) {
    var c = mc_(), ask = null;
    try { ask = JSON.parse(c.get('mu:ask') || 'null'); } catch (x) {}
    var ans = mt_(a.answer, 300);
    if (!ans) throw new Error('Type an answer first.');
    if (!ask || String(a.q || '') !== ask.q) throw new Error('That question is no longer open. Muse may have moved on.');
    c.put('mu:ans', JSON.stringify({ q: ask.q, answer: ans, by: String(u && u.Name || u && u.Email || ''), at: Date.now() }), 900);
    c.put('mu:ask', JSON.stringify(ask), MUSE_TTL);
    return museFeed({});
  }
  /** What the TV shows. The picture is only sent when it changed since the one the TV has. */
  function museFeed(a) {
    var c = mc_(), shot = null, ask = null;
    try { shot = JSON.parse(c.get('mu:shot') || 'null'); } catch (x) {}
    try { ask = JSON.parse(c.get('mu:ask') || 'null'); } catch (x) {}
    if (!shot && !ask) return { live: false };
    var ans = null; try { ans = JSON.parse(c.get('mu:ans') || 'null'); } catch (x) {}
    if (ask && ans && ans.q === ask.q) { ask.answer = ans.answer; ask.answeredAt = ans.at; }
    var out = { live: true, now: Date.now(), ask: ask, shot: null };
    if (shot) {
      out.shot = { id: shot.id, at: shot.at, company: shot.company, note: shot.note };
      if (String((a && a.have) || '') !== shot.id) {
        var keys = []; for (var i = 0; i < shot.n; i++) keys.push('mu:img:' + shot.id + ':' + i);
        var got = c.getAll(keys), all = '';
        for (var j = 0; j < keys.length; j++) { if (got[keys[j]] == null) { all = ''; break; } all += got[keys[j]]; }
        if (all) out.shot.img = 'data:' + shot.mime + ';base64,' + all;
      }
    }
    return out;
  }
  function museInfo() { return { key: museKey_(), url: appUrl_() }; }
  function newMuseKey() { props_().deleteProperty('MUSE_KEY'); return museInfo(); }

  // ---------- settings (admin) ----------
  function mask_(k) { return k ? '••••' + k.slice(-4) : ''; }
  function getSettings() {
    var s = syncInfo_();
    var slots = SLOTS.map(function (sl) {
      var i = infoOf_(sl), k = keyOf_(sl);
      return { slot: sl, connected: !!k, key: mask_(k), name: i.name || '', user: i.userName || '', error: i.error || '', last: i.last || 0, count: i.count || 0 };
    });
    var rules = read_('Rules').rows.map(function (r) {
      return { account: String(r.Account), accountName: acctName_(Number(r.Account)), key: String(r.Key), name: String(r.Name || ''), company: String(r.Company || ''),
               setBy: String(r['Set by'] || ''), setAt: fmt_(r['Set at']) };
    });
    var errors = read_('Log').rows.slice(-30).reverse().map(function (r) { return { time: fmt_(r.Time), msg: String(r.Message || '') }; });
    return { slots: slots, companies: companies_(), inboxes: inboxes_(), rules: rules, secret: props_().getProperty('REPORT_SECRET') || '',
             url: appUrl_(), sync: { last: s.last || 0, seconds: s.seconds, errors: s.errors || [] }, errors: errors, version: VERSION, updates: UPDATES,
             personal: personalEmail_(), tvs: tvCount_(), sites: sites_(), usage: usage_(), alerts: alertInfo_(), addTo: addTo_(),
             oldScripts: inboxes_().filter(function (b) { return Number(props_().getProperty('rv:' + b.email) || 1) < REPORTER_VERSION; }).map(function (b) { return b.email; }) };
  }

  /** Which Gmail is personal: shown apart and left out of the work totals. */
  function setPersonal(a) {
    var email = norm_(a.email);
    if (!validEmail_(email)) throw new Error('Type a Gmail address.');
    props_().setProperty('PERSONAL_EMAIL', email);
    return getSettings();
  }

  function saveKey(a, me) {
    var slot = Number(a.slot);
    if (SLOTS.indexOf(slot) < 0) throw new Error('Bad Paymo account.');
    var key = String(a.key || '').trim();
    if (key.length < 10 || /\s/.test(key)) throw new Error('That does not look like a Paymo API key.');
    for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i] !== slot && keyOf_(SLOTS[i]) === key) throw new Error('That key is already used for the other Paymo account.');
    var who = whoIs_(key);
    props_().setProperty('PAYMO_KEY_' + slot, key);
    setInfo_(slot, { name: who.name, userId: who.userId, userName: who.userName, error: '', last: 0, count: 0 });
    logError('Paymo ' + slot + ' connected by ' + norm_(me.Email) + (who.name ? ' (' + who.name + ')' : ''));
    syncAll();
    return getSettings();
  }

  function removeKey(a, me) {
    var slot = Number(a.slot);
    if (SLOTS.indexOf(slot) < 0) throw new Error('Bad Paymo account.');
    props_().deleteProperty('PAYMO_KEY_' + slot);
    props_().deleteProperty('PAYMO_INFO_' + slot);
    withLock_(function () {
      var t = read_('Tasks');
      replace_('Tasks', t.rows.filter(function (r) { return String(r.Account) !== String(slot); }));
    });
    logError('Paymo ' + slot + ' disconnected by ' + norm_(me.Email));
    return getSettings();
  }

  /** Save the company list. Each item may carry "was" (its old name) so rules and inboxes follow a rename. */
  function saveCompanies(a, me) {
    var list = Array.isArray(a.list) ? a.list : [], seen = {}, out = [], renames = {};
    if (list.length > 40) throw new Error('Up to 40 companies.');
    list.forEach(function (c, i) {
      var name = clean_(c.name, 60).replace(/^'/, '');
      if (!name) return;
      if (seen[name.toLowerCase()]) throw new Error('Two companies are named "' + name + '".');
      seen[name.toLowerCase()] = 1;
      var muse = String(c.muse || '').trim();
      if (muse && !/^https:\/\/[^\s"'<>]+$/i.test(muse)) throw new Error('The Muse link for ' + name + ' must start with https://');
      out.push({ 'Name': name, 'Subtitle': clean_(c.subtitle, 80), 'Muse link': muse, 'Order': i + 1 });
      if (c.was && c.was !== name) renames[c.was] = name;
    });
    if (!out.length) throw new Error('Keep at least one company.');
    withLock_(function () {
      replace_('Companies', out);
      ['Rules', 'Inboxes'].forEach(function (tab) {
        var t = read_(tab);
        t.rows.forEach(function (r) { if (renames[r.Company]) { r.Company = renames[r.Company]; write_(t, r); } });
      });
      var q = qRows_(), moved = false;
      q.forEach(function (r) { if (renames[r.Company]) { r.Company = renames[r.Company]; moved = true; } });
      if (moved) qSave_(q);
      rematch_();
    });
    return getSettings();
  }

  function setInbox(a) {
    var email = norm_(a.email), company = String(a.company || '');
    if (company && !companies_().some(function (c) { return c.name === company; })) throw new Error('Pick a company.');
    var t = read_('Inboxes'), row = null;
    t.rows.forEach(function (r) { if (norm_(r.Email) === email) row = r; });
    if (!row) throw new Error('That inbox is not on the list.');
    row.Company = company; write_(t, row);
    return getSettings();
  }

  function removeInbox(a) {
    var email = norm_(a.email), t = read_('Inboxes');
    deleteRows_(t, t.rows.filter(function (r) { return norm_(r.Email) === email; }));
    withLock_(function () { replaceFor_('GTasks', email, []); replaceFor_('Events', email, []); });
    return getSettings();
  }

  function removeRule(a) {
    withLock_(function () {
      var t = read_('Rules');
      deleteRows_(t, t.rows.filter(function (r) { return String(r.Account) === String(a.account) && r.Key === a.key; }));
      rematch_();
    });
    return getSettings();
  }

  function newSecret() {
    props_().setProperty('REPORT_SECRET', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40));
    return getSettings();
  }

  function syncNow() { var msg = syncAll(); var s = getSettings(); s.message = msg; return s; }

  function clientError(a) { logError('Page: ' + clean_(a.msg, 600) + ' | ' + clean_(a.ua, 200)); return true; }

  // ---------- setup (run once from the Apps Script editor) ----------
  function setup() {
    var ss = SpreadsheetApp.getActive();
    props_().setProperty('SHEET_ID', ss.getId());
    Object.keys(T).forEach(sheet_);
    if (!read_('Companies').rows.length) {
      replace_('Companies', COMPANIES.map(function (c, i) { return { 'Name': c[0], 'Subtitle': c[1], 'Muse link': '', 'Order': i + 1 }; }));
      ADDED_COMPANIES.forEach(function (n) { props_().setProperty('added:' + n, '1'); });
    } else addNewCompanies_();
    if (!props_().getProperty('REPORT_SECRET')) newSecret();

    var owner = norm_(Session.getEffectiveUser().getEmail());
    if (owner && !findUser_(owner).u)
      append_('Users', { 'Email': owner, 'Name': 'Owner', 'Role': 'admin', 'Status': 'approved', 'Requested at': new Date(), 'Approved by': 'setup' });
    ['Sheet1'].forEach(function (n) { var s = ss.getSheetByName(n); if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s); });

    ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'syncAll') ScriptApp.deleteTrigger(tr); });
    ScriptApp.newTrigger('syncAll').timeBased().everyMinutes(15).create();

    try { fetchSrc_('index.html'); fetchSrc_('reporter.gs'); } catch (e) { logError('Setup: could not download from GitHub yet: ' + e.message); }

    var msg = 'Setup done. Admin: ' + owner + '. Deploy as a web app, then add the Paymo keys on the Settings page.';
    logError(msg);
    Logger.log(msg);
    return msg;
  }

  // ---------- web ----------
  function doGet(e) {
    var p = (e && e.parameter) || {};
    if (p.addtask) {
      var ans = duetIn_(p);
      return ContentService.createTextOutput(ans).setMimeType(ans.charAt(0) === '{' ? ContentService.MimeType.JSON : ContentService.MimeType.TEXT);
    }
    if (p.action) {
      var args = {};
      try { args = JSON.parse(p.args || '{}'); } catch (x) {}
      return ContentService.createTextOutput(JSON.stringify(api(p.action, args))).setMimeType(ContentService.MimeType.JSON);
    }
    var html = fetchSrc_('index.html');
    if (/^[a-f0-9]{64}$/.test(String(p.tv || ''))) {
      // TV link: if it's a live session, hand it to the page and switch to the TV view.
      var h = hash_(String(p.tv)), live = read_('Sessions').rows.some(function (r) { return r['Token hash'] === h && new Date(r.Expires).getTime() > Date.now(); });
      var js = live ? "try{localStorage.setItem('dd_token','" + p.tv + "');localStorage.setItem('dd_mode','tv')}catch(e){}"
                    : "try{localStorage.removeItem('dd_token')}catch(e){}";
      html = html.replace('<div class="wrap" id="app">', '<script>' + js + '</script><div class="wrap" id="app">');
    }
    return HtmlService.createHtmlOutput(html)
      .setTitle(NAME)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  }

  /** The reporter script, with this site's address and secret filled in, for copying into each Gmail account. */
  function reporterCode(a) {
    var src = fetchSrc_('reporter.gs');
    var want = String((a && a.company) || '').trim(), company = '';
    if (want.toLowerCase() === 'personal') want = '';      // the personal Gmail is known by its address
    companies_().forEach(function (c) { if (c.name.toLowerCase() === want.toLowerCase()) company = c.name; });
    if (want && !company) throw new Error('No company named "' + want + '".');
    return src.replace("var HUB_URL = '';", "var HUB_URL = '" + appUrl_() + "';")
              .replace("var SECRET = '';", "var SECRET = '" + (props_().getProperty('REPORT_SECRET') || '') + "';")
              .replace("var COMPANY = '';", "var COMPANY = " + JSON.stringify(company).replace(/^"|"$/g, "'") + ";");
  }

  var PUBLIC = { requestPin: requestPin, verifyPin: verifyPin, clientError: clientError };
  var USER = { whoami: whoami, version: version, logout: logout, dashboard: dashboard, refresh: refresh, refreshPaymo: refreshPaymo, refreshGmail: refreshGmail, refreshAll: refreshAll, assign: assign, askInbox: askInbox, museFeed: museFeed, museAnswer: museAnswer, completeTask: completeTask, addTask: addTask, checkSites: checkSites };
  var ADMIN = { listUsers: listUsers, addUser: addUser, setUser: setUser, removeUser: removeUser, signOutUser: signOutUser, listLoginLog: listLoginLog,
                getSettings: getSettings, setPersonal: setPersonal, tvLink: tvLink, tvInfo: tvInfo, tvSignOut: tvSignOut, saveKey: saveKey, removeKey: removeKey, saveCompanies: saveCompanies, setInbox: setInbox,
                removeInbox: removeInbox, removeRule: removeRule, newSecret: newSecret, syncNow: syncNow, reporterCode: reporterCode, museInfo: museInfo, newMuseKey: newMuseKey, setTasksEmail: setTasksEmail, duetInfo: duetInfo, newDuetKey: newDuetKey, saveSites: saveSites, saveAlerts: saveAlerts, testAlert: testAlert };

  function api(action, args) {
    args = args || {};
    action = String(action || '');
    try {
      if (PUBLIC.hasOwnProperty(action)) return { ok: true, data: PUBLIC[action](args) };
      var isAdmin = ADMIN.hasOwnProperty(action);
      if (!isAdmin && !USER.hasOwnProperty(action)) throw new Error('Unknown action.');
      var u = auth_(args.token, isAdmin);
      return { ok: true, data: (isAdmin ? ADMIN : USER)[action](args, u) };
    } catch (e) {
      var m = String(e && e.message || e);
      if (m.indexOf('AUTH:') !== 0 && !/^(Enter|Type|Twilio said|That|Too|Wrong|Pick|Only|You|A PIN|User|Bad|Keep|Two|Up to|The Muse|Nothing|Paymo did not accept|Wrong Muse|Send the|Screenshot is|That question|That task is no|Too late to undo|Paymo could not find|Paymo did not accept the change)/.test(m))
        logError(action + ': ' + m);
      return { ok: false, auth: m.indexOf('AUTH:') === 0, error: m.replace(/^AUTH: /, '') };
    }
  }

  return {
    doGet: doGet, doPost: doPost, api: api, setup: setup, logError: logError, syncAll: timerRun,
    _test: { bucket: bucket_, words: words_, sundown: sundown_, quietAt: quietAt_, yomTov: yomTov_, nextHoly: nextHoly_ }
  };
})();
