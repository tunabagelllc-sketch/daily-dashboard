/**
 * Daily Dashboard - GMAIL REPORTER. Paste this into a new Apps Script project in EACH Gmail account
 * (script.google.com, signed in as that account), then run "setup" once.
 *
 * Every 15 minutes it counts this account's inbox and sends only the numbers (unread and total
 * conversations in the inbox) to the dashboard. No email content ever leaves the account.
 *
 * Copy it from the dashboard's Settings page: there HUB_URL and SECRET are already filled in.
 */
var HUB_URL = '';
var SECRET = '';
var COMPANY = '';      // optional: the company this inbox belongs to, spelled as on the dashboard (you can also set it there)

var MAX_COUNT = 5000;  // stops counting the inbox past this many conversations

function report() {
  if (!HUB_URL || !SECRET) throw new Error('Copy this script from the dashboard Settings page, so HUB_URL and SECRET are filled in.');
  var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
  var unread = GmailApp.getInboxUnreadCount();
  var inbox = 0, start = 0, page;
  do {
    page = GmailApp.search('in:inbox', start, 500);
    inbox += page.length;
    start += 500;
  } while (page.length === 500 && start < MAX_COUNT);
  var note = page.length === 500 ? 'Inbox has more than ' + MAX_COUNT + ' conversations' : '';
  var r = UrlFetchApp.fetch(HUB_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ secret: SECRET, email: email, unread: unread, inbox: inbox, company: COMPANY, note: note })
  });
  var text = r.getContentText();
  var ok = false;
  try { ok = JSON.parse(text).ok === true; } catch (e) {}
  if (!ok) throw new Error('The dashboard did not accept the report (' + r.getResponseCode() + '): ' + text.slice(0, 200));
  Logger.log(email + ': ' + unread + ' unread, ' + inbox + ' in inbox. Sent.');
}

/** Run once. Sends the first report and repeats it every 15 minutes. */
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'report') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('report').timeBased().everyMinutes(15).create();
  report();
}
