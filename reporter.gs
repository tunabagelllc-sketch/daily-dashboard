/**
 * Daily Dashboard - GMAIL REPORTER (version 3). Paste this into a new Apps Script project in EACH Gmail account
 * (script.google.com, signed in as that account), then run "setup" once.
 *
 * Every 15 minutes it sends the dashboard:
 *  - the number of unread conversations in this account's inbox (no email content ever leaves the account),
 *  - this account's calendar events from today through the next 7 days (title, time, place),
 *  - this account's open Google Tasks (title, due date, list name, link).
 *  In the one account picked for new tasks (Tuna Bagel), it also adds and checks off Google Tasks for the dashboard.
 * Once a minute it also asks the dashboard whether a refresh button was pressed, and if so reports right away.
 *
 * For Google Tasks: in the Apps Script editor click the + next to "Services", pick "Google Tasks API", click Add.
 * Without it, everything else still works.
 *
 * Copy it from the dashboard's Settings page: there HUB_URL and SECRET are already filled in.
 */
var HUB_URL = '';
var SECRET = '';
var COMPANY = '';      // optional: the company this inbox belongs to, spelled as on the dashboard (you can also set it there)

var VERSION = 3;
var EVERY_MIN = 15;    // regular report interval
var DAYS_AHEAD = 8;    // calendar: today and the next 7 days

/** Runs every minute: does any task work waiting, and reports every 15 minutes or sooner when the dashboard asks. */
function tick() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(100)) return;          // the last minute's run is still going
  try {
    var p = PropertiesService.getScriptProperties();
    var due = Date.now() - Number(p.getProperty('LAST_REPORT') || 0) >= EVERY_MIN * 60000 - 30000;
    var a = {};
    try { a = JSON.parse(send_({ check: true, version: VERSION }).getContentText()); } catch (e) {}
    var did = a.jobs && a.jobs.length ? jobs_(a.jobs) : false;
    if (due || did || a.refresh === true) report();
  } finally { lock.releaseLock(); }
}

function me_() { return Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail(); }
function send_(body) {
  body.secret = SECRET; body.email = me_();
  return UrlFetchApp.fetch(HUB_URL, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify(body) });
}

/** Adds, checks off or reopens Google Tasks, then tells the dashboard. A finished job is remembered until the dashboard confirms, so nothing is added twice. */
function jobs_(list) {
  var p = PropertiesService.getScriptProperties();
  var results = list.map(function (j) {
    var saved = p.getProperty('job:' + j.id);
    if (saved) return JSON.parse(saved);
    var r = { id: j.id, ok: true };
    try {
      if (typeof Tasks === 'undefined') throw new Error('The Google Tasks service is not added in the script.');
      if (j.op === 'add') {
        var t = { title: j.title, notes: j.notes || '' };
        if (j.due) t.due = j.due + 'T00:00:00.000Z';
        var home = Tasks.Tasklists.get('@default');
        var made = Tasks.Tasks.insert(t, home.id);
        r.taskId = made.id; r.listId = home.id; r.list = home.title; r.link = made.webViewLink || '';
      } else if (j.op === 'done') Tasks.Tasks.patch({ status: 'completed' }, j.listId, j.taskId);
      else if (j.op === 'reopen') Tasks.Tasks.patch({ status: 'needsAction' }, j.listId, j.taskId);
      else throw new Error('Unknown job.');
      p.setProperty('job:' + j.id, JSON.stringify(r));
    } catch (e) { r = { id: j.id, ok: false, error: String(e.message || e) }; }
    return r;
  });
  var ok = false;
  try { ok = JSON.parse(send_({ results: results, version: VERSION }).getContentText()).ok === true; } catch (e) {}
  if (ok) results.forEach(function (r) { p.deleteProperty('job:' + r.id); });
  return ok;
}

function events_() {
  var start = new Date(); start.setHours(0, 0, 0, 0);
  var end = new Date(start.getTime() + DAYS_AHEAD * 86400000);
  var out = [];
  CalendarApp.getAllCalendars().forEach(function (cal) {
    try { if (cal.isHidden() || !cal.isSelected()) return; } catch (e) {}
    cal.getEvents(start, end).slice(0, 150).forEach(function (ev) {
      try { if (ev.getMyStatus() === CalendarApp.GuestStatus.NO) return; } catch (e) {}
      var all = ev.isAllDayEvent();
      out.push({
        id: ev.getId(), title: ev.getTitle(), calendar: cal.getName(), allDay: all, location: ev.getLocation() || '',
        start: (all ? ev.getAllDayStartDate() : ev.getStartTime()).getTime(),
        end: (all ? ev.getAllDayEndDate() : ev.getEndTime()).getTime()
      });
    });
  });
  return out.slice(0, 300);
}

function tasks_() {
  if (typeof Tasks === 'undefined') return null;     // the Google Tasks service isn't added
  var out = [];
  (Tasks.Tasklists.list({ maxResults: 100 }).items || []).forEach(function (l) {
    var page = null;
    do {
      var r = Tasks.Tasks.list(l.id, { showCompleted: false, showHidden: false, maxResults: 100, pageToken: page });
      (r.items || []).forEach(function (t) {
        if (t.status === 'completed' || !t.title) return;
        out.push({ id: t.id, title: t.title, due: t.due ? String(t.due).slice(0, 10) : '', list: l.title, listId: l.id, link: t.webViewLink || '' });
      });
      page = r.nextPageToken;
    } while (page && out.length < 300);
  });
  return out.slice(0, 300);
}

function report() {
  if (!HUB_URL || !SECRET) throw new Error('Copy this script from the dashboard Settings page, so HUB_URL and SECRET are filled in.');
  var email = me_();
  var unread = GmailApp.getInboxUnreadCount();
  var body = { unread: unread, company: COMPANY, version: VERSION, note: '' };
  try { body.events = events_(); } catch (e) { body.note += 'Calendar: ' + e.message + ' '; }
  try { var t = tasks_(); if (t) body.gtasks = t; else body.note += 'Google Tasks service not added. '; } catch (e) { body.note += 'Google Tasks: ' + e.message; }
  var r = send_(body);
  var text = r.getContentText();
  var ok = false;
  try { ok = JSON.parse(text).ok === true; } catch (e) {}
  if (!ok) throw new Error('The dashboard did not accept the report (' + r.getResponseCode() + '): ' + text.slice(0, 200));
  PropertiesService.getScriptProperties().setProperty('LAST_REPORT', String(Date.now()));
  Logger.log(email + ': ' + unread + ' unread, ' + (body.events || []).length + ' events, ' + (body.gtasks ? body.gtasks.length + ' Google Tasks' : 'no Google Tasks') + '. Sent. ' + body.note);
}

/** Run once. Sends the first report, then checks every minute (full report every 15 minutes). */
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction(); if (f === 'report' || f === 'tick') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  report();
}
