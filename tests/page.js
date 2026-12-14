// Runs the website (index.html) in jsdom against the real server code in the fake Apps Script.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { makeEnv } = require('./mock');
let pass = 0;
function ok(c, m) { assert.ok(c, m); pass++; console.log('  ok -', m); }

const TOMORROW = (() => { const d = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const A = (p, w) => ({
  me: { users: [{ id: 7, name: 'Yanky Perl' }] }, company: { company: { name: 'Mann Sales' } },
  tasks: { tasks: [{ id: 1, name: 'Proofs <b>x</b>', project_id: 11, users: [7], due_date: today }, { id: 2, name: 'Layout', project_id: 12, users: [7], due_date: '2026-01-02' }, { id: 3, name: 'Plan ahead', project_id: 12, users: [7], due_date: TOMORROW }] },
  projects: { projects: [{ id: 11, name: 'Campaign', client_id: 1 }, { id: 12, name: 'Issue', client_id: 2 }] },
  clients: { clients: [{ id: 1, name: 'Acme Dental' }, { id: 2, name: 'Fleishigs' }] }
}[p] || {});
const env = makeEnv({ paymo: { accounts: { 'KEY-AAAAAAAAAA': A } }, srcDir: path.join(__dirname, '..') });
const C = env.ctx;
const fresh = () => vm.runInContext('delete App', C);
const api = (a, args) => { fresh(); return C.api(a, args); };
C.setup();
api('requestPin', { email: 'tunabagelllc@gmail.com' });
const pin = env.mails[env.mails.length - 1].subject.match(/(\d{6})/)[1];
const T = api('verifyPin', { email: 'tunabagelllc@gmail.com', pin }).data.token;
api('saveKey', { token: T, slot: 1, key: 'KEY-AAAAAAAAAA' });
fresh(); C.doPost({ postData: { contents: JSON.stringify({ secret: env.props.REPORT_SECRET, email: 'yanky@mannsales.co', unread: 5, inbox: 20, company: 'Mann Sales' }) } });

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://example.com/' });
const w = dom.window;
w.localStorage.setItem('dd_token', T);
w.google = { script: { run: (function mk(s, f) {
  return { withSuccessHandler: h => mk(h, f), withFailureHandler: h => mk(s, h),
    api: (a, args) => setTimeout(() => { try { s(JSON.parse(JSON.stringify(api(a, args)))); } catch (e) { (f || console.error)(e); } }, 0) };
})() } };
w.scrollTo = () => {};
const errors = [];
w.addEventListener('error', e => errors.push(e.message));
html.replace(/<script>([\s\S]*?)<\/script>/g, (m, code) => { w.eval(code); return ''; });
const wait = (ms) => new Promise(r => setTimeout(r, ms || 30));
const $ = s => w.document.querySelector(s), $$ = s => Array.from(w.document.querySelectorAll(s));
const text = () => w.document.getElementById('app').textContent;

(async () => {
  await wait(80);
  console.log('home');
  ok(/Due today/.test(text()) && $$('.tile').length === 4, 'four tiles (no inbox total)');
  ok(!/in inbox|· 20 inbox/.test(text()) && /5 unread/.test(text()), 'Gmail shows unread only');
  ok($$('[data-gmail]').length === 6 && !w.document.querySelector('[data-gmail="Mann Sales"]'), 'Link a Gmail account on each card without one');
  ok($$('[data-ask]').length === 1, 'refresh button next to the inbox');
  const rows = () => $$('#app table tbody tr').filter(r => !r.querySelector('select')).map(r => r.querySelector('th').firstChild.textContent.trim());
  ok($$('.chips2 button').length === 9 && rows().length === 3 && $$('.tgroup').length === 3, 'filter chips: All + 7 companies + Needs a company; three groups, all tasks shown');
  $$('.chips2 button').find(b => /^Fleishigs/.test(b.textContent)).click(); await wait(10);
  ok(rows().length === 2 && rows()[0] === 'Layout' && rows()[1] === 'Plan ahead' && /Fleishigs · 1 overdue · 0 today · 1 tomorrow/.test(text()), 'Fleishigs chip: its overdue and tomorrow tasks');
  ok(/days late/.test($$('.g-red tbody th')[0].textContent) && /Plan ahead/.test($('.g-gry').textContent) && /Nothing due today\./.test(text()), 'tasks land in the right group, empty group says so');
  $$('.chips2 button').find(b => /^Needs a company/.test(b.textContent)).click(); await wait(10);
  ok(rows().length === 1 && /Proofs/.test(rows()[0]), 'Needs a company chip');
  $$('.co .pick').find(b => /Bonus/.test(b.textContent)).click(); await wait(10);
  ok($$('.co.on').length === 1 && /Nothing overdue\./.test(text()) && /Nothing due tomorrow\./.test(text()), 'clicking a company tile filters (empty)');
  $$('.co .pick').find(b => /Bonus/.test(b.textContent)).click(); await wait(10);
  ok($$('.co.on').length === 0 && rows().length === 3, 'clicking it again shows all');
  ok($$('.co').length === 7, 'seven company cards');
  ok(/Needs a company/.test(text()) && $$('[data-assign]').length === 1, 'one task needs a company');
  ok(!/<b>/.test(text()) || $$('b').every(b => b.textContent !== 'x'), 'task names are escaped');
  ok(/Proofs <b>x<\/b>/.test(text()), 'escaped name shown as text');
  const fl = $$('.co').find(c => /Fleishigs/.test(c.textContent));
  ok(/1\s*Overdue/.test(fl.textContent.replace(/\s+/g, ' ')), 'Fleishigs card shows its overdue task');
  const ms = $$('.co').find(c => /Mann Sales/.test(c.textContent));
  ok(/yanky@mannsales\.co/.test(ms.querySelector('.ur').title) && /5 unread/.test(ms.textContent), 'Mann Sales card shows its inbox');
  ok(ms.querySelector('a.mz.add[aria-label^="Add a Muse AI link"]'), 'admin sees "Add a Muse AI link"');
  ok(!/undefined|NaN|\[object/.test(text()), 'no undefined/NaN on home');

  console.log('assign');
  $('#as-0').value = 'Mann Sales';
  $('[data-assign="0"]').click();
  await wait(60);
  ok(!$('[data-assign]') && /Everything from Acme Dental now goes to Mann Sales/.test(text()), 'assigned, section gone');
  const ms2 = $$('.co').find(c => /Mann Sales/.test(c.textContent));
  ok(/1\s*Today/.test(ms2.textContent.replace(/\s+/g, ' ')), 'Mann Sales now has the task');

  console.log('settings');
  $$('[data-go="settings"]')[0].click();
  await wait(80);
  ok(/Paymo accounts/.test(text()) && /Mann Sales/.test(text()), 'settings shows the connected account');
  ok($$('[data-cf="name"]').length === 7, 'seven companies to edit');
  $('#cm-0').value = 'https://muse.example/c/1';
  $('#b-coadd').click(); await wait(10);
  ok($$('[data-cf="name"]').length === 8 && $('#cm-0').value === 'https://muse.example/c/1', 'add a row keeps typed values');
  $('#cn-7').value = 'Dealership';
  $('#f-co').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await wait(80);
  ok(/Companies saved/.test(text()) && $$('[data-cf="name"]').length === 8, 'companies saved');
  ok(/yanky@mannsales\.co/.test(text()), 'gmail account listed');
  $('#b-rep').click(); await wait(60);
  ok(/Copying was blocked|copied/.test(text()), 'reporter copy gives feedback');
  $$('[data-sub="users"]')[0].click(); await wait(60);
  ok(/People who can log in/.test(text()), 'users page');
  $$('[data-go="home"]')[0].click(); await wait(80);
  const ms3 = $$('.co').find(c => /Mann Sales/.test(c.textContent));
  ok(ms3.querySelector('a.muse').getAttribute('href') === 'https://muse.example/c/1', 'Muse button opens the saved link');
  ok($$('.co').length === 8, 'new company card shows');
  console.log('refresh buttons');
  ok($('#b-rp') && $('#b-rg') && $('#b-ra'), 'three refresh buttons');
  $('#b-rg').click(); await wait(60);
  ok(/Asked 1 Gmail account for fresh counts/.test(text()) && Object.keys(env.props).some(k => k.indexOf('ask:') === 0), 'Refresh Gmail asks every inbox');
  $('#b-rp').click(); await wait(60);
  ok(/Paymo tasks updated\./.test(text()), 'Refresh Paymo');
  $('#b-ra').click(); await wait(60);
  ok(/Paymo tasks updated\. Asked 1 Gmail account/.test(text()), 'Refresh all does both');
  ok(!errors.length, 'no page errors ' + errors.join(';'));
  console.log('\n' + pass + ' passed'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
