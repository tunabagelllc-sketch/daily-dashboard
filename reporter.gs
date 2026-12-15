/**
 * Daily Dashboard - GMAIL REPORTER (version 2). Paste this into a new Apps Script project in EACH Gmail account
 * (script.google.com, signed in as that account), then run "setup" once.
 *
 * Every 15 minutes it sends the dashboard:
 *  - the number of unread conversations in this account's inbox (no email content ever leaves the account),
 *  - this account's calendar events from today through the next 7 days (title, time, place),
 *  - this account's open Google Tasks (title, due date, list name, link).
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

var VERSION = 2;
var EVERY_MIN = 15;    // regular report interval
var DAYS_AHEAD = 8;    // calendar: today and the next 7 days

/** Runs every minute: a full report every 15 minutes, or sooner when the dashboard's refresh button asks. */
function tick() {
  var p = PropertiesService.getScriptProperties();
  var last = Number(p.getProperty('LAST_REPORT') || 0);
  if (Date.now() - last >= EVERY_MIN * 60000 - 30000) return report();
  var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
  var r = UrlFetchApp.fetch(HUB_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ secret: SECRET, email: email, check: true })
  });
  var ask = false;
  try { ask = JSON.parse(r.getContentText()).refresh === true; } catch (e) {}
  if (ask) report();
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
        out.push({ id: t.id, title: t.title, due: t.due ? String(t.due).slice(0, 10) : '', list: l.title, link: t.webViewLink || '' });
      });
      page = r.nextPageToken;
    } while (page && out.length < 300);
  });
  return out.slice(0, 300);
}

function report() {
  if (!HUB_URL || !SECRET) throw new Error('Copy this script from the dashboard Settings page, so HUB_URL and SECRET are filled in.');
  var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
  var unread = GmailApp.getInboxUnreadCount();
  var body = { secret: SECRET, email: email, unread: unread, company: COMPANY, version: VERSION, note: '' };
  try { body.events = events_(); } catch (e) { body.note += 'Calendar: ' + e.message + ' '; }
  try { var t = tasks_(); if (t) body.gtasks = t; else body.note += 'Google Tasks service not added. '; } catch (e) { body.note += 'Google Tasks: ' + e.message; }
  var r = UrlFetchApp.fetch(HUB_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify(body)
  });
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
