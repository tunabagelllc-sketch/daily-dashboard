const { makeEnv } = require('./mock');
const assert = require('assert');
const vm = require('vm');
let pass = 0;
function ok(cond, msg) { assert.ok(cond, msg); pass++; console.log('  ok -', msg); }
function eq(a, b, msg) { assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ')'); pass++; console.log('  ok -', msg); }

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function addDays(n) { const d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

// Paymo account A (Mann Sales' Paymo): me = 7
const A = (path, where) => {
  if (path === 'me') return { users: [{ id: 7, name: 'Yanky Perl' }] };
  if (path === 'company') return { company: { name: 'Mann Sales' } };
  if (path === 'tasks') return { tasks: [
    { id: 101, name: 'Approve ad proofs', project_id: 11, users: [7], due_date: today, complete: false },
    { id: 102, name: 'Send invoice', project_id: 12, users: [7, 9], due_date: addDays(-4), complete: false },
    { id: 103, name: 'Not mine', project_id: 11, users: [9], due_date: today, complete: false },
    { id: 104, name: 'Fleishigs layout', project_id: 13, users: [7], due_date: addDays(-1), complete: false },
    { id: 105, name: 'Later thing', project_id: 11, users: [7], due_date: addDays(5), complete: false },
    { id: 120, name: 'Tomorrow thing', project_id: 13, users: [7], due_date: addDays(1), complete: false },
    { id: 106, name: 'Internal cleanup', project_id: 14, users: [7], due_date: null, complete: false },
    { id: 107, name: 'Done already', project_id: 11, users: [7], due_date: today, complete: true },
    { id: 108, name: 'Old archived task', project_id: 15, users: [7], due_date: addDays(-400), complete: false },
    { id: 109, name: 'Status says done', project_id: 11, users: [7], due_date: today, complete: false, status_id: 2 },
    { id: 110, name: 'In a done project', project_id: 16, users: [7], due_date: today, complete: false }
  ] };
  if (path === 'projects') return { projects: [
    { id: 11, name: 'Holiday campaign', client_id: 1 }, { id: 12, name: 'Website', client_id: 2 },
    { id: 13, name: 'Winter issue', client_id: 3 }, { id: 14, name: 'Office', client_id: null },
    { id: 15, name: 'Archived project', client_id: 1, active: false },
    { id: 16, name: 'Finished job', client_id: 1, active: true, status_id: 31 }
  ] };
  if (path === 'workflowstatuses') return { workflowstatuses: [{ id: 1, name: 'To do', action: 'backlog' }, { id: 2, name: 'Done', action: 'complete' }] };
  if (path === 'projectstatuses') return { projectstatuses: [{ id: 30, name: 'Active' }, { id: 31, name: 'Done' }] };
  if (path === 'clients') return { clients: [{ id: 1, name: 'Acme Dental' }, { id: 2, name: 'Acme Dental' }, { id: 3, name: 'Fleishigs Magazine' }] };
  return {};
};
// Paymo account B: me = 3; refuses the "users in" filter, so the fallback runs
const B = (path, where) => {
  if (path === 'me') return { users: [{ id: 3, name: 'Yanky' }] };
  if (path === 'company') return { company: { name: 'Tuna Bagel LLC' } };
  if (path === 'tasks') { if (/users in/.test(where)) return { __status: 400 }; return { tasks: [
    { id: 201, name: 'Bonus receipts review', project_id: 21, users: [3], due_date: today, complete: false },
    { id: 202, name: 'Shul newsletter', project_id: 22, users: [3], due_date: addDays(-2), complete: false },
    { id: 203, name: 'Someone else', project_id: 21, users: [4], due_date: today, complete: false }
  ] }; }
  if (path === 'projects') return { projects: [{ id: 21, name: 'Bonus app', client_id: 5 }, { id: 22, name: 'Newsletter', client_id: 6 }] };
  if (path === 'clients') return { clients: [{ id: 5, name: 'Bonus Coupons' }, { id: 6, name: 'Hechel Melech' }] };
  return {};
};

const env = makeEnv({ paymo: { accounts: { 'KEY-AAAAAAAAAA': A, 'KEY-BBBBBBBBBB': B } }, srcDir: require('path').join(__dirname, '..') });
const C = env.ctx;
const fresh = () => { vm.runInContext('delete App', C); };
const api = (a, args) => { fresh(); return C.api(a, args); };

console.log('setup');
ok(/Setup done/.test(C.setup()), 'setup runs');
ok(env.triggers.length === 1 && env.triggers[0].n === 15 && env.triggers[0].getHandlerFunction() === 'syncAll', 'one 15-minute syncAll trigger');
C.setup();
ok(env.triggers.length === 1, 're-running setup keeps one trigger');
eq(env.sheets['Companies'].slice(1).map(r => r[0]), ['Mann Sales', 'Fleishigs', 'Bonus', 'Show and Sell', 'Shul', 'Tuna Bagel', 'Auto Sales'], 'seven companies seeded');
// A sheet set up before Auto Sales existed gets it added once, and a later delete sticks.
env.sheets['Companies'].pop(); Object.keys(env.props).filter(k => /^added:/.test(k)).forEach(k => delete env.props[k]);
C.setup();
eq(env.sheets['Companies'].slice(1).map(r => r[0]).slice(-1), ['Auto Sales'], 'Auto Sales added to an existing sheet');
eq(env.sheets['Companies'].slice(1).slice(-1)[0][3], 7, 'added at the end');
env.sheets['Companies'].pop(); C.setup();
eq(env.sheets['Companies'].length - 1, 6, 'not added again after it is deleted');
env.sheets['Companies'].push(['Auto Sales', '', '', 7]);
ok(env.props.REPORT_SECRET && env.props.REPORT_SECRET.length === 40, 'report secret made');

console.log('login');
ok(api('dashboard', {}).auth === true, 'no token -> must log in');
api('requestPin', { email: 'tunabagelllc@gmail.com' });
const pin = env.mails[env.mails.length - 1].subject.match(/(\d{6})/)[1];
ok(/Daily Dashboard PIN/.test(env.mails[env.mails.length - 1].subject), 'PIN email is branded');
let r = api('verifyPin', { email: 'tunabagelllc@gmail.com', pin });
ok(r.ok && r.data.me.role === 'admin', 'logs in as admin');
const T = r.data.token;

console.log('dashboard before Paymo');
r = api('dashboard', { token: T });
ok(r.ok && r.data.connected === 0 && r.data.companies.length === 7, 'empty dashboard works');

console.log('Paymo keys');
r = api('saveKey', { token: T, slot: 1, key: 'KEY-WRONG-123' });
ok(!r.ok && /did not accept/.test(r.error), 'bad key refused');
r = api('saveKey', { token: T, slot: 1, key: 'KEY-AAAAAAAAAA' });
ok(r.ok && r.data.slots[0].connected && r.data.slots[0].name === 'Mann Sales' && r.data.slots[0].count === 4, 'account 1 connected: 4 of mine due tomorrow or earlier (later, undated, done, archived left out)');
ok(r.data.slots[0].key === '••••AAAA', 'key is masked');
r = api('saveKey', { token: T, slot: 2, key: 'KEY-AAAAAAAAAA' });
ok(!r.ok && /already used/.test(r.error), 'same key twice refused');
r = api('saveKey', { token: T, slot: 2, key: 'KEY-BBBBBBBBBB' });
ok(r.ok && r.data.slots[1].count === 2 && !r.data.slots[1].error, 'account 2 connected using the fallback filter');

console.log('numbers');
r = api('dashboard', { token: T }); let d = r.data;
eq([d.totals.today, d.totals.overdue], [2, 3], 'due today 2, overdue 3');
eq(d.totals.oldestLate, 4, 'oldest is 4 days late');
const co = n => d.companies.find(c => c.name === n);
eq([co('Fleishigs').overdue, co('Fleishigs').accounts], [1, ['Mann Sales']], 'Fleishigs matched by client name');
eq([co('Bonus').today, co('Bonus').accounts], [1, ['Tuna Bagel LLC']], 'Bonus matched by client name from account 2');
eq(d.unassigned.map(t => t.taskId), ['101', '102', '202'], 'unmatched tasks listed (Acme; Hechel Melech)');
ok(d.tasks[0].taskId === '102' && d.tasks[0].late === 4, 'task list starts with the oldest late task');
ok(d.tasks.every(t => t.taskId !== '103' && t.taskId !== '107' && t.taskId !== '105' && t.taskId !== '106' && t.taskId !== '108' && t.taskId !== '109' && t.taskId !== '110'), 'not mine, done (flag or status), done projects, later, undated and archived left out');
ok(d.tasks.some(t => t.taskId === '120' && t.when === 'tomorrow') && d.tomorrow === addDays(1), 'tomorrow task included and marked tomorrow');
eq([d.totals.today, co('Fleishigs').tomorrow], [d.totals.today, 1], 'tomorrow counted on its company, not in Due today');

console.log('assign');
const acme = d.unassigned.find(t => t.taskId === '101');
r = api('assign', { token: T, account: acme.account, taskId: acme.taskId, task: acme.task, clientId: acme.clientId, client: acme.client, projectId: acme.projectId, project: acme.project, company: 'Mann Sales', always: true });
ok(r.ok, 'assign works');
d = r.data;
eq([co('Mann Sales').today, co('Mann Sales').overdue, co('Mann Sales').later], [1, 0, 0], 'client 1 tasks now under Mann Sales');
ok(d.unassigned.some(t => t.taskId === '102'), 'other client (id 2) with the same name still unmatched');
const shul = d.unassigned.find(t => t.taskId === '202');
r = api('assign', { token: T, account: shul.account, taskId: shul.taskId, task: shul.task, company: 'Shul', always: false });
d = r.data;
eq(co('Shul').overdue, 1, 'one-off task assignment');
r = api('assign', { token: T, account: '1', taskId: '102', company: 'Nope', always: false });
ok(!r.ok && /Pick a company/.test(r.error), 'unknown company refused');
fresh(); C.syncAll();
r = api('dashboard', { token: T }); d = r.data;
eq([co('Mann Sales').today, co('Shul').overdue], [1, 1], 'rules survive a sync');
eq(env.sheets['History'].length, 2, 'one history row for today');

console.log('gmail reports');
const post = body => { fresh(); return JSON.parse(C.doPost({ postData: { contents: JSON.stringify(body) } }).text); };
ok(post({ secret: 'nope', email: 'a@b.co', unread: 3, inbox: 9 }).ok === false, 'wrong secret refused');
ok(post({ secret: env.props.REPORT_SECRET, email: 'Yanky@MannSales.co', unread: 14, inbox: 31, company: 'Mann Sales' }).ok, 'report accepted');
ok(post({ secret: env.props.REPORT_SECRET, email: 'yanky@mannsales.co', unread: 12, inbox: 30 }).ok, 'second report updates the same row');
ok(post({ secret: env.props.REPORT_SECRET, email: 'me@gmail.com', unread: 2, inbox: 5 }).ok, 'another inbox');
r = api('dashboard', { token: T }); d = r.data;
eq([co('Mann Sales').inboxes.length, co('Mann Sales').inboxes[0].unread, d.looseInboxes.length], [1, 12, 1], 'inbox under its company, one loose');
eq([d.totals.unread, d.totals.inbox], [14, 35], 'email totals');
r = api('setInbox', { token: T, email: 'me@gmail.com', company: 'Tuna Bagel' });
ok(r.ok, 'link inbox to a company');
r = api('dashboard', { token: T }); d = r.data;
eq([co('Tuna Bagel').inboxes.length, d.looseInboxes.length], [1, 0], 'inbox moved');
// refresh button: ask, the reporter's ping sees it, a report clears it
ok(post({ secret: env.props.REPORT_SECRET, email: 'me@gmail.com', check: true }).refresh === false, 'ping: nothing asked');
r = api('askInbox', { token: T, email: 'me@gmail.com' }); ok(r.ok, 'refresh asked');
ok(!api('askInbox', { token: T, email: 'nobody@gmail.com' }).ok, 'unknown inbox refused');
ok(api('dashboard', { token: T }).data.companies.find(c => c.name === 'Tuna Bagel').inboxes[0].asked > 0, 'dashboard shows it is waiting');
ok(post({ secret: env.props.REPORT_SECRET, email: 'me@gmail.com', check: true }).refresh === true, 'ping: refresh wanted');
eq(env.sheets['Inboxes'].length - 1, 2, 'a ping writes nothing');
ok(post({ secret: env.props.REPORT_SECRET, email: 'me@gmail.com', unread: 3, inbox: 6 }).ok, 'fresh report');
ok(post({ secret: env.props.REPORT_SECRET, email: 'me@gmail.com', check: true }).refresh === false, 'report clears the ask');
ok(post({ secret: 'nope', email: 'me@gmail.com', check: true }).ok === false, 'ping needs the secret');
r = api('dashboard', { token: T }); d = r.data;

console.log('companies');
r = api('getSettings', { token: T });
const list = r.data.companies.map(c => ({ name: c.name, subtitle: c.subtitle, muse: c.muse, was: c.name }));
list[0].name = 'Mann Sales Agency'; list[0].muse = 'https://muse.example/chat/1';
r = api('saveCompanies', { token: T, list });
ok(r.ok && r.data.companies[0].name === 'Mann Sales Agency', 'rename saved');
ok(r.data.rules.some(x => x.company === 'Mann Sales Agency') && r.data.inboxes.find(b => b.email === 'yanky@mannsales.co').company === 'Mann Sales Agency', 'rules and inboxes follow the rename');
r = api('dashboard', { token: T }); d = r.data;
eq([co('Mann Sales Agency').today, co('Mann Sales Agency').muse], [1, 'https://muse.example/chat/1'], 'renamed card keeps tasks and has the Muse link');
list[1].muse = 'javascript:alert(1)';
r = api('saveCompanies', { token: T, list });
ok(!r.ok && /must start with https/.test(r.error), 'unsafe link refused');

console.log('reporter + pages');
r = api('reporterCode', { token: T });
ok(r.ok && r.data.indexOf("var HUB_URL = 'https://script.google.com/macros/s/TEST/exec';") >= 0 && r.data.indexOf(env.props.REPORT_SECRET) >= 0 && r.data.indexOf("var COMPANY = '';") >= 0, 'reporter code filled in');
r = api('reporterCode', { token: T, company: 'shul' });
ok(r.ok && r.data.indexOf("var COMPANY = 'Shul';") >= 0, 'reporter code for one company has its name filled in');
ok(/function tick\(\)/.test(r.data) && /everyMinutes\(1\)/.test(r.data), 'reporter checks every minute for refresh');
ok(!api('reporterCode', { token: T, company: 'Nope Co' }).ok, 'unknown company refused');
fresh(); ok(/Daily Dashboard/.test(C.doGet({}).html), 'page served');
r = api('removeKey', { token: T, slot: 2 });
ok(r.ok && !r.data.slots[1].connected, 'disconnect account 2');
r = api('dashboard', { token: T });
ok(r.data.tasks.every(t => t.account === '1'), 'its tasks are gone');
r = api('dashboard', { token: 'x'.repeat(50) });
ok(r.auth, 'bad token refused');
ok(!/Error|failed/i.test(env.sheets['Log'].slice(1).map(x => x[1]).join(' ').replace(/Paymo \d connected/g, '')), 'no errors logged');


console.log('google tasks, calendar, personal');
{
  const post2 = b => { fresh(); return JSON.parse(C.doPost({ postData: { contents: JSON.stringify(Object.assign({ secret: env.props.REPORT_SECRET }, b)) } }).text); };
  const at = (n, h) => new Date(addDays(n) + 'T' + String(h).padStart(2, '0') + ':00:00-05:00').getTime();
  ok(post2({ email: 'yanky@mannsales.co', unread: 3, version: 2,
    gtasks: [{ id: 'a', title: 'Work GT due', due: today, list: 'L', link: 'https://tasks.google.com/x' }, { id: 'b', title: 'Undated GT', due: '', list: 'L' },
             { id: 'c', title: 'Far GT', due: addDays(9), list: 'L' }, { id: 'd', title: 'Bad link', due: addDays(-1), list: 'L', link: 'javascript:alert(1)' }],
    events: [{ id: 'm1', title: 'Meeting', start: at(0, 23), end: at(0, 23) + 1800000 }, { id: 'm2', title: 'Next week', start: at(6, 10), end: at(6, 11) }, { id: 'm3', title: 'Too far', start: at(9, 10), end: at(9, 11) }] }).ok, 'v2 report with tasks and events accepted');
  ok(post2({ email: 'bestyaakovperl@gmail.com', unread: 11, version: 2, gtasks: [{ id: 'p', title: 'Personal GT', due: today, list: 'Home' }],
    events: [{ id: 'pe', title: 'Family dinner', start: at(0, 23), end: at(0, 23) + 3600000 }, { id: 'dup', title: 'Meeting', start: at(0, 23), end: at(0, 23) + 1800000 }] }).ok, 'personal report accepted');
  r = api('dashboard', { token: T }); d = r.data;
  const gt = d.tasks.filter(t => t.src === 'Google Tasks');
  eq(gt.map(t => t.task).sort(), ['Bad link', 'Undated GT', 'Work GT due'], 'work Google Tasks due by tomorrow (and undated) listed, far ones not');
  ok(gt.find(t => t.task === 'Undated GT').when === 'today' && gt.find(t => t.task === 'Undated GT').noDate, 'undated Google Task shows under today');
  ok(gt.find(t => t.task === 'Bad link').link === 'https://tasks.google.com/' && gt.find(t => t.task === 'Work GT due').link === 'https://tasks.google.com/x', 'unsafe links replaced');
  ok(gt.every(t => t.company === 'Mann Sales Agency'), 'Google Tasks take their inbox company');
  ok(d.tasks.filter(t => t.src === 'Paymo').every(t => /^https:\/\/app\.paymoapp\.com\/#Paymo\.Tasks\//.test(t.link)), 'Paymo tasks link to Paymo');
  ok(!d.tasks.some(t => t.task === 'Personal GT') && d.personal.tasks.length === 1 && d.personal.box.unread === 11, 'personal task and inbox kept apart');
  ok(d.totals.unread === d.companies.reduce((n, c) => n + c.inboxes.reduce((m, b) => m + b.unread, 0), 0) + d.looseInboxes.reduce((n, b) => n + b.unread, 0), 'work unread excludes personal');
  ok(d.events.some(e => e.title === 'Next week') && !d.events.some(e => e.title === 'Too far'), 'calendar covers today through 7 days');
  eq(d.events.filter(e => e.title === 'Meeting').length, 1, 'same meeting on two calendars shows once');
  ok(d.events.find(e => e.title === 'Family dinner').personal, 'personal event marked');
  eq(d.totals.meetings, 1, 'meetings count leaves out personal events');
  ok(post2({ email: 'yanky@mannsales.co', unread: 2, version: 2, gtasks: [], events: [] }).ok, 'empty lists clear the old ones');
  r = api('dashboard', { token: T }); d = r.data;
  ok(!d.tasks.some(t => t.src === 'Google Tasks') && !d.events.some(e => e.title === 'Next week') && d.events.some(e => e.title === 'Family dinner'), 'only that account was cleared');
  r = api('getSettings', { token: T });
  ok(r.data.personal === 'bestyaakovperl@gmail.com' && r.data.oldScripts.indexOf('yanky@mannsales.co') < 0, 'settings show personal Gmail and script versions');
}

console.log('tv link');
{
  r = api('tvLink', { token: T });
  ok(r.ok && /\?tv=[a-f0-9]{64}$/.test(r.data.url) && r.data.tvs === 1, 'TV link made');
  const tvTok = r.data.url.split('?tv=')[1];
  fresh(); let h = C.doGet({ parameter: { tv: tvTok } }).html;
  ok(h.indexOf("localStorage.setItem('dd_token','" + tvTok + "')") >= 0 && h.indexOf("'dd_mode','tv'") >= 0, 'TV link logs the page in and switches to TV view');
  ok(api('dashboard', { token: tvTok }).ok, 'TV token works for the dashboard');
  fresh(); h = C.doGet({ parameter: { tv: 'b'.repeat(64) } }).html;
  ok(h.indexOf('dd_token\',\'b') < 0 && h.indexOf("removeItem('dd_token')") >= 0, 'unknown TV token does not log in');
  fresh(); h = C.doGet({ parameter: { tv: "x');alert(1);//" } }).html;
  ok(h.indexOf('alert(1)') < 0, 'odd values ignored');
  ok(api('tvSignOut', { token: T }).ok && api('dashboard', { token: tvTok }).auth, 'signing out TVs stops the link');
}

console.log('weather');
{
  r = api('dashboard', { token: T });
  ok(r.ok && r.data.weather === null, 'weather service down: dashboard still works, no weather');
  env.cache['wx'] && delete env.cache['wx'];
  env.opts.weather = require('./wxfix');
  for (const k of Object.keys(env.cache)) if (k.indexOf('wx') >= 0) delete env.cache[k];
  r = api('dashboard', { token: T }); const w = r.data.weather;
  ok(w && w.temp === 38 && w.feels === 33 && w.high === 44 && w.low === 31 && w.text === 'Partly cloudy' && w.icon === 'partly', 'current weather and high/low');
  ok(w.hours.length === 4 && /^\d{1,2} (AM|PM)$/.test(w.hours[0].t), 'next 4 two-hour steps');
  ok(env.fetchLog.some(u => /latitude=40&longitude=-74.22.*temperature_unit=fahrenheit/.test(u)), 'asks for Toms River in Fahrenheit');
  const n = env.fetchLog.filter(u => u.indexOf('open-meteo') >= 0).length;
  api('dashboard', { token: T });
  ok(env.fetchLog.filter(u => u.indexOf('open-meteo') >= 0).length === n, 'weather is cached between loads');
}
console.log('check off');
{
  let d = api('dashboard', { token: T }).data;
  const x = d.tasks.find(t => t.src === 'Paymo');
  const n0 = d.tasks.filter(t => t.src === 'Paymo').length;
  r = api('completeTask', { token: T, account: x.account, taskId: x.taskId, done: true });
  const put = env.opts.paymo.puts.slice(-1)[0];
  ok(r.ok && put.path === 'tasks/' + x.taskId && put.body.complete === true, 'marks the task complete in Paymo');
  d = api('dashboard', { token: T }).data;
  ok(!d.tasks.some(t => t.key === x.key) && d.tasks.filter(t => t.src === 'Paymo').length === n0 - 1, 'checked-off task leaves the dashboard');
  r = api('completeTask', { token: T, account: x.account, taskId: x.taskId, done: false });
  ok(r.ok && env.opts.paymo.puts.slice(-1)[0].body.complete === false, 'Undo reopens it in Paymo');
  d = api('dashboard', { token: T }).data;
  ok(d.tasks.some(t => t.key === x.key), 'and it comes back on the dashboard');
  ok(!api('completeTask', { token: T, account: x.account, taskId: x.taskId, done: false }).ok, 'cannot undo twice');
  ok(!api('completeTask', { token: T, account: '3', taskId: x.taskId }).ok && !api('completeTask', { token: T, account: x.account, taskId: 'abc' }).ok, 'bad task refused');
  ok(!api('completeTask', { account: x.account, taskId: x.taskId }).ok, 'needs a login');
  env.opts.paymo.putStatus = 403;
  r = api('completeTask', { token: T, account: x.account, taskId: x.taskId });
  env.opts.paymo.putStatus = 0;
  ok(!r.ok && /did not accept/.test(r.error) && api('dashboard', { token: T }).data.tasks.some(t => t.key === x.key), 'when Paymo refuses, the task stays and you see why');
}
console.log('muse');
{
  r = api('museInfo', { token: T });
  ok(r.ok && /^[a-f0-9]{40}$/.test(r.data.key), 'Muse key made');
  const K = r.data.key;
  ok(!post({ muse: 'screenshot', key: 'nope', image: 'AAAA' }).ok, 'wrong key refused');
  ok(api('museFeed', { token: T }).data.live === false, 'nothing to show at first');
  const big = 'A'.repeat(200000), CO = api('dashboard', { token: T }).data.companies[0].name;
  r = post({ muse: 'screenshot', key: K, image: 'data:image/jpeg;base64,' + big, company: CO.toLowerCase(), note: 'Opening Paymo' });
  ok(r.ok && r.expires === 180, 'screenshot taken, kept 3 minutes');
  let f = api('museFeed', { token: T }).data;
  ok(f.live && f.shot.img === 'data:image/jpeg;base64,' + big && f.shot.company === CO && f.shot.note === 'Opening Paymo' && !f.ask, 'TV gets the whole picture back from chunks');
  ok(!api('museFeed', { token: T, have: f.shot.id }).data.shot.img, 'picture not resent when the TV already has it');
  ok(!post({ muse: 'screenshot', key: K, image: '<script>' }).ok && !post({ muse: 'screenshot', key: K, image: 'A'.repeat(6000001) }).ok, 'bad or huge pictures refused');
  r = post({ muse: 'ask', key: K, question: 'Send the invoice to <b>Acme</b>?', options: ['Yes', 'No', 1, 2, 3, 4, 5, 6] });
  f = api('museFeed', { token: T }).data;
  ok(r.ok && f.ask.q === 'Send the invoice to <b>Acme</b>?' && f.ask.options.length === 6, 'question shows with up to 6 choices');
  const since = f.ask.since;
  post({ muse: 'ask', key: K, question: 'Send the invoice to <b>Acme</b>?' });
  ok(api('museFeed', { token: T }).data.ask.since === since, 'resending the same question keeps the wait time');
  ok(post({ muse: 'done', key: K }).ok && !api('museFeed', { token: T }).data.ask && api('museFeed', { token: T }).data.live, 'done clears the question, screenshot stays');
  ok(post({ muse: 'clear', key: K }).ok && api('museFeed', { token: T }).data.live === false, 'clear removes the panel');
  ok(!api('museFeed', {}).ok, 'needs a login');
  ok(api('newMuseKey', { token: T }).data.key !== K && !post({ muse: 'done', key: K }).ok, 'new key stops the old one');
}
console.log('servers');
{
  let photos = [200, '<h1>Family Photos</h1>'], hits = 0;
  env.opts.sites = u => { hits++; return /adlerfamily/.test(u) ? photos : /ptt/.test(u) ? [200, 'Ten Four'] : [200, 'hi']; };
  const state = () => JSON.parse(env.props.SITE_STATE), age = ms => { const s = state(); s.last -= ms; Object.keys(s.by).forEach(k => s.by[k].at -= ms); env.props.SITE_STATE = JSON.stringify(s); };
  const by = (r, n) => r.list.find(x => x.name === n);
  delete env.props.SITE_STATE;
  let r = api('dashboard', { token: T }).data.sites;
  ok(r.last === 0 && r.list.length === 6 && r.list.every(x => x.up === null), 'six sites, not checked yet; loading the dashboard checks nothing');
  r = api('checkSites', { token: T }).data;
  ok(r.list.every(x => x.up === true && x.at) && hits === 6, 'all up, one request each');
  api('checkSites', { token: T }); ok(hits === 6, 'no second check inside 10 minutes');
  const since = by(r, 'Family photos').since;
  age(11 * 60000); photos = [200, 'Cloudflare login']; hits = 0;
  r = api('checkSites', { token: T }).data;
  ok(by(r, 'Family photos').up === false && /missing/.test(by(r, 'Family photos').why) && hits === 8, 'wrong page counts as down, after three tries');
  ok(by(r, 'CheckBridge').since < by(r, 'Family photos').since + 1 && by(r, 'CheckBridge').up, 'others stay up');
  photos = [530, 'x']; r = api('checkSites', { token: T, now: true }).data;
  ok(by(r, 'Family photos').why === 'Error 530', 'Check now ignores the 10 minutes and shows the error');
  photos = null; r = api('checkSites', { token: T, now: true }).data;
  ok(by(r, 'Family photos').why === 'No answer' && by(r, 'CheckBridge').up === true, 'one dead site does not take the others down');
  age(11 * 60000); hits = 0; api('checkSites', { token: T });
  ok(hits === 5, 'a dead site is skipped until an hour has passed');
  age(61 * 60000); photos = [200, 'family photos']; r = api('checkSites', { token: T }).data;
  ok(by(r, 'Family photos').up === true, 'comes back up');
  age(11 * 60000); fresh(); const before = state().last; C.syncAll();
  ok(state().last > before && Object.values(JSON.parse(env.props.RUNS))[0].n >= 1, 'the timer checks too, and its run time is counted');
  const g = api('getSettings', { token: T }).data;
  ok(g.usage.mailLeft === 100 && g.usage.today.runs >= 1 && g.sites.list.length === 6, 'settings show the limits and the list');
  ok(!api('saveSites', { token: T, list: [{ name: 'X', url: 'javascript:alert(1)' }] }).ok && !api('saveSites', { list: [] }).ok, 'bad address refused; needs a login');
  ok(api('saveSites', { token: T, list: [{ name: 'One', url: 'https://one.com/' }] }).data.sites.list[0].url === 'https://one.com', 'list saved');
  ok(api('saveSites', { token: T, list: [] }).data.sites.list.length === 0, 'an empty list stays empty');
  ok(!api('checkSites', {}).ok, 'checking needs a login');
}
console.log('alerts');
{
  let clock = Date.parse('2026-12-29T17:00:00Z'); const X = vm.runInContext('App', C)._test; C.TEST_CLOCK = () => clock;
  let bad = {}; env.opts.tw = [];
  env.opts.sites = u => { const k = Object.keys(bad).find(x => u.includes(x)); return k ? bad[k] : [200, 'Ten Four Family Photos']; };
  delete env.props.SITES; delete env.props.SITE_STATE;
  const chk = () => api('checkSites', { token: T, now: true }), m = () => env.mails[env.mails.length - 1], tw = env.opts.tw;
  bad = { vercel: [500, ''] }; let n = env.mails.length; chk();
  ok(env.mails.length === n, 'a site already down at the first check sends nothing');
  bad.ptt = [530, '']; chk();
  ok(env.mails.length === n + 1 && m().subject === 'DOWN: Radio server' && m().to === 'tunabagelllc@gmail.com' && tw.length === 0, 'email only, before Twilio is filled in');
  chk(); ok(env.mails.length === n + 1, 'no repeat while it stays down');
  delete bad.ptt; chk(); ok(/^Back up: Radio server/.test(m().subject), 'email when it is back');
  const good = { token: T, email: 'me@x.com', sid: 'AC' + 'a'.repeat(32), from: '(732) 555-0100', to: '848-555-0199' };
  ok(!api('testAlert', { token: T, how: 'call' }).ok && !api('saveAlerts', Object.assign({}, good, { sid: 'nope' })).ok && !api('saveAlerts', Object.assign({}, good, { to: '555' })).ok, 'bad details refused');
  // the login token and the Twilio token share a name in the call, so the page sends the Twilio one as "auth"
  r = api('saveAlerts', Object.assign({ auth: 'b'.repeat(32) }, good));
  ok(r.ok && r.data.alerts.ready && r.data.alerts.to === '+18485550199' && !JSON.stringify(r.data).includes('b'.repeat(32)), 'saved; the Auth Token never comes back');
  bad.ptt = [530, '']; chk();
  const calls = tw.filter(x => /Calls/.test(x.url)), sms = tw.filter(x => /Messages/.test(x.url));
  ok(calls.length === 1 && sms.length === 1 && /Radio server is down/.test(calls[0].o.payload.Twiml) && calls[0].o.payload.To === '+18485550199' && m().to === 'me@x.com', 'down: one call, one text, one email');
  delete bad.ptt; chk();
  ok(tw.filter(x => /Calls/.test(x.url)).length === 1 && tw.filter(x => /Messages/.test(x.url)).length === 2, 'back up: a text, no call');
  let k = 0; const old = env.opts.sites; env.opts.sites = u => /ptt/.test(u) && ++k <= 2 ? [530, ''] : old(u); n = env.mails.length; chk();
  ok(k === 3 && env.mails.length === n, 'a hiccup that clears in 20 seconds sends nothing');
  env.opts.sites = () => null; n = env.mails.length; chk();
  ok(env.mails.length === n, 'nothing sent when Google cannot reach any site');
  env.opts.sites = old; env.opts.twFail = true; bad.ptt = [530, '']; n = env.mails.length; chk();
  ok(env.mails.length === n + 1, 'a Twilio failure does not stop the email');
  ok(/Twilio said: Authenticate/.test(api('testAlert', { token: T, how: 'text' }).error), 'the test button shows what Twilio said');
  ok(!api('saveAlerts', { email: 'x@y.com' }).ok, 'needs a login');
  // quiet times
  const Q = { night: true, from: '00:00', to: '06:00', shabbos: true, after: 15 }, at = t => X.quietAt(Q, Date.parse(t));
  const near = (d, t) => Math.abs(X.sundown(d) - Date.parse(t)) < 90000;
  ok(near('2026-12-21', '2026-12-21T16:34:00-05:00') && near('2026-06-21', '2026-06-21T20:29:00-04:00'), 'sundown in Toms River, winter and summer: ' + new Date(X.sundown('2026-12-21')).toISOString() + ' ' + new Date(X.sundown('2026-06-21')).toISOString());
  ok(at('2026-12-29T23:59:00-05:00') === '' && at('2026-12-30T00:00:00-05:00') === 'night' && at('2026-12-30T05:59:00-05:00') === 'night' && at('2026-12-30T06:00:00-05:00') === '', 'quiet from midnight until 6 AM');
  for (const [f, sa] of [['2027-01-01', '2027-01-02'], ['2026-07-03', '2026-07-04'], ['2027-03-12', '2027-03-13']]) {
    const a = X.sundown(f), b = X.sundown(sa) + 15 * 60000, q = ms => X.quietAt(Q, ms);
    ok(q(a - 1000) === '' && q(a + 1000) === 'shabbos' && q(b - 12 * 3600000) === 'shabbos' && q(b - 1000) === 'shabbos' && q(b + 1000) === '', 'Shabbos ' + f + ' starts and ends on time');
  }
  // Yom Tov: our dates against the Hebrew calendar built into Node, 2026 to 2060
  {
    const H = new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', month: 'long', day: 'numeric' });
    const want = new Set(['1 Tishri', '2 Tishri', '10 Tishri', '15 Tishri', '16 Tishri', '22 Tishri', '23 Tishri', '15 Nisan', '16 Nisan', '21 Nisan', '22 Nisan', '6 Sivan', '7 Sivan']);
    let wrong = 0, n = 0;
    for (let d = Date.UTC(2026, 0, 1); d < Date.UTC(2061, 0, 1); d += 86400000) {
      const o = {}; H.formatToParts(new Date(d)).forEach(p => o[p.type] = p.value);
      const w = want.has(o.day + ' ' + o.month), g = !!X.yomTov(new Date(d).toISOString().slice(0, 10)); if (w) n++; if (w !== g) wrong++;
    }
    ok(wrong === 0 && n === 35 * 13, 'every Yom Tov from 2026 to 2060 matches (' + n + ' days)');
    const Y = Object.assign({ yomtov: true }, Q), q = ms => X.quietAt(Y, ms), noon = d => Date.parse(d + 'T16:00:00Z'), after = d => X.sundown(d) + 15 * 60000;
    ok(X.yomTov('2027-04-22') === 'Pesach' && X.yomTov('2027-10-02') === 'Rosh Hashana' && X.yomTov('2027-06-11') === 'Shavuos', 'known 2027 dates');
    ok(q(X.sundown('2027-04-21') - 1000) === '' && q(X.sundown('2027-04-21') + 1000) === 'shabbos' && q(after('2027-04-22') + 1000) === 'shabbos' && q(after('2027-04-23') + 60000) === 'shabbos', 'Pesach 2027: starts Wednesday at sundown, both days, and on into Shabbos');
    ok(q(after('2027-04-24') - 1000) === 'shabbos' && q(after('2027-04-24') + 1000) === '' && q(noon('2027-04-26')) === '', 'ends Saturday night; Chol Hamoed gets alerts');
    ok(X.quietAt(Object.assign({}, Y, { yomtov: false }), noon('2027-04-22')) === '', 'can be turned off');
    clock = Date.parse('2027-04-20T17:00:00Z'); const h = X.nextHoly(Y, X.yomTov);
    ok(h.name === 'Pesach' && /21/.test(h.from) && /24/.test(h.to), 'next Yom Tov shown through Shabbos: ' + h.from + ' to ' + h.to);
  }
  env.opts.twFail = false; bad = { vercel: [500, ''] }; chk();
  n = env.mails.length; let t = tw.length;
  const same = () => env.mails.length === n && tw.length === t;
  clock = Date.parse('2027-01-01T22:00:00-05:00');
  bad.ptt = [530, '']; chk(); chk(); ok(same(), 'goes down on Shabbos: nothing sent');
  delete bad.ptt; chk(); clock = Date.parse('2027-01-02T18:00:00-05:00'); chk(); ok(same(), 'and back before it ends: still nothing');
  clock = Date.parse('2027-01-04T02:00:00-05:00'); bad.ptt = [530, '']; chk(); ok(same(), 'goes down at 2 AM: nothing sent');
  clock = Date.parse('2027-01-04T06:05:00-05:00'); chk();
  ok(env.mails.length === n + 1 && /^DOWN: Radio/.test(m().subject) && tw.length === t + 2, 'still down at 6 AM: email, text and call');
  chk(); ok(env.mails.length === n + 1, 'only once');
  n = env.mails.length; t = tw.length; clock = Date.parse('2027-01-05T03:00:00-05:00'); delete bad.ptt; chk(); ok(same(), 'comes back at night: held');
  clock = Date.parse('2027-01-05T06:05:00-05:00'); chk(); ok(env.mails.length === n + 1 && /^Back up: Radio/.test(m().subject), 'and sent in the morning');
  r = api('saveAlerts', Object.assign({}, good, { quiet: { night: false, from: '00:00', to: '06:00', shabbos: true, after: '50' } }));
  ok(r.data.alerts.quiet.night === false && r.data.alerts.quiet.after === 50, 'quiet times can be changed');
  ok(api('saveAlerts', good).data.alerts.quiet.after === 50, 'a page without the new boxes keeps them');
  ok(!api('saveAlerts', Object.assign({}, good, { quiet: { from: '', to: '06:00', after: '15' } })).ok, 'an empty time is refused');
}
console.log('\n' + pass + ' passed');
