// Adding and checking off Google Tasks: the server, the real reporter.gs with a fake Google Tasks, and the Claude Duet link.
const { makeEnv } = require('./mock');
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let pass = 0;
function ok(c, m) { assert.ok(c, m); pass++; console.log('  ok -', m); }
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const env = makeEnv({ srcDir: path.join(__dirname, '..') }), C = env.ctx;
const fresh = () => vm.runInContext('delete App', C);
const api = (a, args) => { fresh(); return C.api(a, Object.assign({ token: T }, args)); };
const postRaw = s => { fresh(); return C.doPost({ postData: { contents: s } }).text; };
const get = p => { fresh(); return C.doGet({ parameter: p }).text; };
let T = '';
C.setup();
api('requestPin', { email: 'tunabagelllc@gmail.com' });
T = api('verifyPin', { email: 'tunabagelllc@gmail.com', pin: env.mails.slice(-1)[0].subject.match(/(\d{6})/)[1] }).data.token;

// One Gmail account: runs reporter.gs against a fake Google Tasks.
function account(email, company, file) {
  const G = { tasks: [], n: 0, inserts: 0, dropNext: false, fail: '' }, props = {};
  const list = { id: 'LIST1', title: 'My Tasks' };
  const ctx = { JSON, Date, String, Number, Error, Logger: { log() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] === undefined ? null : props[k], setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    Session: { getActiveUser: () => ({ getEmail: () => email }) }, GmailApp: { getInboxUnreadCount: () => 4 }, CalendarApp: { getAllCalendars: () => [] },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
    UrlFetchApp: { fetch: (u, o) => { const b = JSON.parse(o.payload), t = postRaw(o.payload); if (b.results && G.dropNext) { G.dropNext = false; throw new Error('lost'); } return { getContentText: () => t, getResponseCode: () => 200 }; } },
    Tasks: { Tasklists: { list: () => ({ items: [list] }), get: () => list }, Tasks: {
      list: () => ({ items: G.tasks.filter(t => t.status !== 'completed') }),
      insert: (t, l) => { if (G.fail) throw new Error(G.fail); assert.strictEqual(l, 'LIST1'); G.inserts++; const x = Object.assign({ id: 'G' + (++G.n), status: 'needsAction', webViewLink: 'https://tasks.google.com/task/G' + G.n }, t); G.tasks.push(x); return x; },
      patch: (p, l, id) => { assert.strictEqual(l, 'LIST1'); return Object.assign(G.tasks.find(t => t.id === id), p); } } } };
  vm.createContext(ctx);
  vm.runInContext(file || api('reporterCode', { company }).data, ctx);
  ctx.HUB_URL = 'https://hub'; G.ctx = ctx; G.props = props;
  return G;
}
const dash = () => api('dashboard').data;
const find = t => { const d = dash(); return d.tasks.concat(d.personal.tasks).find(x => x.task === t); };

console.log('add a task');
let r = api('addTask', { title: 'x', company: 'Bonus' });
ok(!r.ok && /Settings/.test(r.error), 'no account for new tasks yet: says where to pick it');
postRaw(JSON.stringify({ secret: env.props.REPORT_SECRET, email: 'tb@gmail.com', unread: 1, company: 'Tuna Bagel', version: 2, gtasks: [] }));
ok(dash().addTo.email === 'tb@gmail.com' && !dash().addTo.ready, 'Tuna Bagel is picked by itself, and marked as needing the new script');
ok(api('getSettings').data.oldScripts.length === 0, 'the other accounts are not asked to update');
r = api('addTask', { title: '1/5', company: 'Fleishigs', due: today, notes: 'Line one\nLine two' });
ok(r.ok && find('1/5').company === 'Fleishigs' && find('1/5').waiting && find('1/5').when === 'today', 'shows right away under the picked company, even a title that looks like a date');
ok(JSON.parse(postRaw(JSON.stringify({ secret: env.props.REPORT_SECRET, email: 'tb@gmail.com', check: true }))).jobs === undefined, 'the old script is not handed work');
ok(!api('addTask', { title: 'x', company: 'Nope' }).ok && !api('addTask', { title: ' ', company: 'Bonus' }).ok && !api('addTask', { title: 'x', company: 'Bonus', due: '2026-02-31' }).ok, 'bad company, empty task and impossible date refused');
ok(C.api('addTask', { title: 'x', company: 'Bonus' }).auth, 'needs a login');

const TB = account('tb@gmail.com', 'Tuna Bagel');
TB.ctx.setup();
ok(dash().addTo.ready, 'ready once the new script has run');
TB.ctx.tick();
ok(TB.tasks.length === 1 && TB.tasks[0].title === '1/5' && TB.tasks[0].due === today + 'T00:00:00.000Z' && TB.tasks[0].notes === 'Line one\nLine two\n\nCompany: Fleishigs', 'reaches Google with date, notes and company');
let x = find('1/5');
ok(x.key === 'gtb@gmail.com:G1' && !x.waiting && x.company === 'Fleishigs' && x.canCheck && /task\/G1/.test(x.link), 'then shows as a Google task, still under Fleishigs');
ok(dash().tasks.filter(t => t.task === '1/5').length === 1 && !env.props['jobs:tb@gmail.com'], 'once, with nothing left waiting');
api('addTask', { title: 'Dentist', company: 'Personal' }); TB.ctx.tick();
ok(dash().personal.tasks.some(t => t.task === 'Dentist' && t.noDate) && !dash().tasks.some(t => t.task === 'Dentist'), 'Personal goes to the personal section');
api('addTask', { title: 'Lost reply', company: 'Bonus', due: 'tomorrow' }); TB.dropNext = true; TB.ctx.tick(); TB.ctx.tick(); TB.ctx.tick();
ok(TB.tasks.filter(t => t.title === 'Lost reply').length === 1 && find('Lost reply').company === 'Bonus', 'a lost connection does not add it twice');
TB.tasks.push({ id: 'PH', title: 'From my phone', status: 'needsAction' }); TB.props.LAST_REPORT = '0'; TB.ctx.tick();
ok(find('From my phone').company === 'Tuna Bagel' && find('1/5').company === 'Fleishigs', 'a task typed in Google itself goes under Tuna Bagel; picked ones keep their company');

console.log('check off');
ok(api('completeTask', { key: x.key, done: true }).ok && !find('1/5'), 'leaves the dashboard at once');
TB.ctx.report(); ok(!find('1/5'), 'and does not flash back before Google has it');
TB.ctx.tick(); ok(TB.tasks[0].status === 'completed' && !find('1/5'), 'done in Google');
ok(api('completeTask', { key: x.key, done: false }).ok && find('1/5').company === 'Fleishigs', 'Undo brings it back under its company');
TB.ctx.tick(); ok(TB.tasks[0].status === 'needsAction' && find('1/5').company === 'Fleishigs', 'and reopens it in Google');
api('completeTask', { key: x.key, done: true }); api('completeTask', { key: x.key, done: false }); TB.ctx.tick();
ok(TB.tasks[0].status === 'needsAction' && find('1/5'), 'Undo before Google heard about it');
api('addTask', { title: 'Oops', company: 'Bonus' }); let o = find('Oops');
api('completeTask', { key: o.key, done: true }); TB.ctx.tick();
ok(!find('Oops') && !TB.tasks.some(t => t.title === 'Oops'), 'checked off before it got to Google: never sent');
api('completeTask', { key: o.key, done: false }); TB.ctx.tick(); ok(TB.tasks.some(t => t.title === 'Oops') && find('Oops'), 'Undo sends it');
api('addTask', { title: 'Mid flight', company: 'Bonus' }); o = find('Mid flight');
const jobs = JSON.parse(postRaw(JSON.stringify({ secret: env.props.REPORT_SECRET, email: 'tb@gmail.com', check: true, version: 3 }))).jobs;
api('completeTask', { key: o.key, done: true }); TB.ctx.jobs_(jobs); TB.ctx.tick();
ok(TB.tasks.find(t => t.title === 'Mid flight').status === 'completed' && !find('Mid flight'), 'checked off while being added: ends up done in Google');
TB.fail = 'quota'; api('addTask', { title: 'Stuck', company: 'Bonus' }); for (let i = 0; i < 6; i++) TB.ctx.tick();
ok(find('Stuck').problem === 'quota', 'when Google keeps refusing, the task stays and says so'); TB.fail = '';
api('setTasksEmail', { email: 'tb@gmail.com' }); TB.ctx.tick(); ok(!find('Stuck').waiting, 'picking the account again retries');
postRaw(JSON.stringify({ secret: env.props.REPORT_SECRET, email: 'tb@gmail.com', unread: 7, version: 2, gtasks: [] }));
ok(dash().addTo.ready && find('1/5').canCheck, 'an old script still running in the same account does not break it');
postRaw(JSON.stringify({ secret: env.props.REPORT_SECRET, email: 'other@gmail.com', unread: 1, company: 'Bonus', version: 2, gtasks: [{ id: 'O1', title: 'Other', due: today, list: 'L' }] }));
ok(!find('Other').canCheck && !api('completeTask', { key: find('Other').key, done: true }).ok, 'other accounts stay open-in-Google only');
const cos = api('getSettings').data.companies.map(c => ({ name: c.name === 'Fleishigs' ? 'Fleishigs Mag' : c.name, was: c.name }));
api('saveCompanies', { list: cos }); ok(find('1/5').company === 'Fleishigs Mag', 'a renamed company keeps its tasks');

console.log('claude duet link');
ok(/"ok":false/.test(get({ addtask: 'a'.repeat(40), title: 'x', company: 'Bonus' })), 'nothing works before the link is made');
const url = api('duetInfo').data.url, K = url.split('?addtask=')[1];
ok(/^https:\/\/script\.google\.com\/.*\/exec\?addtask=[a-f0-9]{40}$/.test(url), 'link made');
const help = get({ addtask: K });
ok(/title=/.test(help) && /Show and Sell/.test(help) && help.indexOf('1/5') < 0, 'opened alone it explains itself and shows no tasks');
let j = JSON.parse(get({ addtask: K, title: 'From Duet', company: 'mann', due: 'today', notes: 'hi' }));
ok(j.ok && j.added && j.company === 'Mann Sales' && find('From Duet').company === 'Mann Sales', 'adds a task');
j = JSON.parse(get({ addtask: K, title: 'From Duet', company: 'Mann Sales', due: 'today' }));
ok(j.ok && !j.added && dash().tasks.filter(t => t.task === 'From Duet').length === 1, 'the same link opened twice adds it once');
ok(JSON.parse(postRaw(JSON.stringify({ addtask: K, title: 'By POST', company: 'Shul' }))).ok, 'POST works too');
j = JSON.parse(get({ addtask: K, title: 'No company' })); ok(!j.ok && /Mann Sales/.test(j.error), 'no company: lists them');
ok(!JSON.parse(get({ addtask: 'b'.repeat(40), title: 'x', company: 'Bonus' })).ok && api('dashboard', { token: K }).auth, 'wrong code refused, and the code opens nothing else');
TB.ctx.tick(); ok(TB.tasks.some(t => t.title === 'From Duet') && find('From Duet').company === 'Mann Sales', 'and it reaches Google');
api('newDuetKey'); ok(!JSON.parse(get({ addtask: K, title: 'x', company: 'Bonus' })).ok, 'a new link stops the old one');
console.log('\n' + pass + ' passed');
