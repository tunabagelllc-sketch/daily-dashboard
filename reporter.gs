/**
 * Daily Dashboard - GMAIL REPORTER. Paste this into a new Apps Script project in EACH Gmail account
 * (script.google.com, signed in as that account), then run "setup" once.
 *
 * Every 15 minutes it sends the dashboard one number: unread conversations in this account's inbox.
 * No email content ever leaves the account.
 * Once a minute it also asks the dashboard whether the refresh button was pressed for this
 * inbox, and if so sends fresh counts right away.
 *
 * Copy it from the dashboard's Settings page: there HUB_URL and SECRET are already filled in.
 */
var HUB_URL = '';
var SECRET = '';
var COMPANY = '';      // optional: the company this inbox belongs to, spelled as on the dashboard (you can also set it there)

var EVERY_MIN = 15;    // regular report interval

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

function report() {
  if (!HUB_URL || !SECRET) throw new Error('Copy this script from the dashboard Settings page, so HUB_URL and SECRET are filled in.');
  var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
  var unread = GmailApp.getInboxUnreadCount();
  var r = UrlFetchApp.fetch(HUB_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ secret: SECRET, email: email, unread: unread, company: COMPANY })
  });
  var text = r.getContentText();
  var ok = false;
  try { ok = JSON.parse(text).ok === true; } catch (e) {}
  if (!ok) throw new Error('The dashboard did not accept the report (' + r.getResponseCode() + '): ' + text.slice(0, 200));
  PropertiesService.getScriptProperties().setProperty('LAST_REPORT', String(Date.now()));
  Logger.log(email + ': ' + unread + ' unread. Sent.');
}

/** Run once. Sends the first report, then checks every minute (full report every 15 minutes). */
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction(); if (f === 'report' || f === 'tick') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  report();
}
