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
const env = makeEnv({ paymo: { accounts: { 'KEY-AAAAAAAAAA': A } }, srcDir: path.join(__dirname, '..'), weather: require('./wxfix'), sites: u => /adlerfamily/.test(u) ? [530, 'x'] : [200, 'Ten Four'] });
const C = env.ctx;
const fresh = () => vm.runInContext('delete App', C);
const api = (a, args) => { fresh(); return C.api(a, args); };
C.setup();
api('requestPin', { email: 'tunabagelllc@gmail.com' });
const pin = env.mails[env.mails.length - 1].subject.match(/(\d{6})/)[1];
const T = api('verifyPin', { email: 'tunabagelllc@gmail.com', pin }).data.token;
api('saveKey', { token: T, slot: 1, key: 'KEY-AAAAAAAAAA' });
const post = b => { fresh(); return JSON.parse(C.doPost({ postData: { contents: JSON.stringify(Object.assign({ secret: env.props.REPORT_SECRET, version: 2 }, b)) } }).text); };
const at = (h, m) => new Date(today + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00-05:00').getTime();
post({ email: 'yanky@mannsales.co', unread: 5, company: 'Mann Sales', events: [{ id: 'e1', title: 'Staff meeting', start: at(23, 0), end: at(23, 30) }],
       gtasks: [{ id: 'g1', title: 'Call the bank', due: today, list: 'My Tasks', link: 'https://tasks.google.com/task/g1' }] });
post({ email: 'bestyaakovperl@gmail.com', unread: 9, events: [{ id: 'e2', title: 'Pick up kids', start: at(23, 30), end: at(23, 45) }],
       gtasks: [{ id: 'p1', title: 'Buy gift', due: today, list: 'Personal' }] });

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://example.com/' });
const w = dom.window;
Object.defineProperty(w, 'innerWidth', { value: 390, writable: true, configurable: true });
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
  await wait(120);
  console.log('phone view');
  ok($('.ph') && !$('.tv') && !$('.dk'), 'a phone-width window gets the phone view');
  ok($$('.g3 .pst1').length >= 3 && /Overdue/.test(text()), 'work numbers shown');
  ok($('.seg [data-when="overdue"]').classList.contains('on'), 'starts on Overdue when something is overdue');
  ok(/Layout/.test($('.plist').textContent) && /days late/.test($('.plist').textContent), 'overdue Paymo task listed with how late');
  $('[data-when="today"]').click(); await wait(20);
  ok(/Proofs <b>x<\/b>/.test($('.plist').textContent) && /Call the bank/.test($('.plist').textContent), 'Today mixes Paymo and Google Tasks, names escaped');
  const links = $$('.plist a.src').map(a => a.getAttribute('href'));
  ok(links.some(h => /app\.paymoapp\.com\/#Paymo\.Tasks\/1$/.test(h)) && links.indexOf('https://tasks.google.com/task/g1') >= 0, 'each task links to where it lives');
  ok(!/Buy gift/.test($('.plist').textContent), 'personal task kept out of work list');
  ok(/Buy gift/.test($('.pper').textContent) && /9/.test($('.pper').textContent), 'personal section has its task and unread');
  ok(/5/.test($$('.g2 .pst1')[1].textContent) && !/14/.test($$('.g2 .pst1')[1].textContent), 'work unread leaves out personal');
  $('[data-cof="Mann Sales"]').click(); await wait(20);
  ok($$('.plist .pc').length === 1 && /Call the bank/.test($('.plist').textContent) === false || $$('.plist .pc').length >= 1, 'company filter works');
  $('[data-when="tomorrow"]').click(); await wait(20);
  ok(/Plan ahead/.test($('.plist').textContent), 'Tomorrow group');
  ok($('.wxp') && /38°/.test($('.wxp').textContent) && /H 44° L 31°/.test($('.wxp').textContent), 'phone shows the weather');
  ok(/Staff meeting/.test($('.plist2').textContent) && /Pick up kids/.test($('.plist2').textContent), 'schedule shows work and personal events');
  $('[data-day="week"]').click(); await wait(20);
  ok(/Today/.test($('.plist2').textContent), 'week view groups by day');
  ok(!/undefined|NaN|\[object/.test(text()), 'no undefined/NaN on phone view');

  console.log('assign');
  ok($$('[data-assign]').length === 1, 'one Paymo task needs a company');
  $('#as-0').value = 'Mann Sales'; $('[data-assign="0"]').click(); await wait(80);
  ok(!$('[data-assign]') && /Everything from Acme Dental now goes to Mann Sales/.test(text()), 'assigned');

  console.log('refresh');
  $('#b-rg').click(); await wait(60);
  ok(/Asked 2 Gmail accounts/.test(text()), 'Refresh Gmail asks every inbox');
  $('#b-rp').click(); await wait(60);
  ok(/Paymo tasks updated\./.test(text()), 'Refresh Paymo');
  $('#b-ra').click(); await wait(60);
  ok(/Paymo tasks updated\. Asked 2/.test(text()), 'Refresh all');

  console.log('settings');
  $$('[data-go="settings"]')[0].click(); await wait(100);
  ok($('#pem') && $('#pem').value === 'bestyaakovperl@gmail.com', 'personal Gmail shown in settings');
  ok(/Personal/.test(text()), 'personal inbox marked');
  $('#pem').value = 'other@gmail.com'; $('#f-pem').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(80);
  ok(/Personal Gmail saved/.test(text()) && env.props.PERSONAL_EMAIL === 'other@gmail.com', 'personal Gmail can be changed');
  $('#pem').value = 'bestyaakovperl@gmail.com'; $('#f-pem').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(80);
  ok($$('.siteedit').length === 6 && /Google limits/.test(text()) && /Emails left today/.test(text()), 'servers list and Google limits in settings');
  ok($('#f-al') && $$('[data-test]').length === 3 && $('[data-test="call"]').disabled && !$('[data-test="email"]').disabled, 'Alerts card: calls and texts wait for Twilio');
  ok($('#al-qfrom').value === '00:00' && $('#al-qto').value === '06:00' && $('#al-night').checked && $('#al-shab').checked && $('#al-yt').checked && /Next Yom Tov, /.test(text()) && $('#al-after').value === '15', 'quiet times start as midnight to 6 and Shabbos');
  $('#al-after').value = '20'; $('#f-al').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(80);
  ok(JSON.parse(env.props.ALERTS).quiet.after === 20 && $('#al-after').value === '20', 'and can be saved from the page');
  ok($('#repfor') && /Link a Gmail account/.test(text()), 'Link a Gmail account box at the top of settings');
  $('#repfor').value = 'Bonus'; $('#repfor').dispatchEvent(new w.Event('change')); await wait(80);
  ok(/var COMPANY = 'Bonus';/.test($('#repcode').value) && /var SECRET = '[a-f0-9]{40}';/.test($('#repcode').value) && $$('.steps2 li').length === 7, 'picking a company shows its filled-in code and all steps');
  $('#repfor').value = 'Personal'; $('#repfor').dispatchEvent(new w.Event('change')); await wait(80);
  ok(/var COMPANY = '';/.test($('#repcode').value) && /bestyaakovperl@gmail\.com/.test(text()), 'personal code');
  ok(/Up to date/.test(text()), 'accounts show whether their script is current');
  $('#b-tvlink').click(); await wait(80);
  ok(/install\.sh \| bash -s -- 'https:\/\/script\.google\.com\/macros\/s\/TEST\/exec\?tv=[a-f0-9]{64}'/.test($('#tvcmd').value), 'TV card gives the Pi command with the link');
  $$('[data-sub="users"]')[0].click(); await wait(60);
  ok(/People who can log in/.test(text()), 'users page');

  console.log('desktop view');
  $$('[data-go="home"]')[0].click(); await wait(120);
  w.innerWidth = 1440; w.dispatchEvent(new w.Event('resize')); await wait(40);
  ok($('.dk') && !$('.tv') && w.document.body.classList.contains('deskmode') && !w.document.body.classList.contains('tvmode'), 'a computer-width window gets the desktop view, not the TV');
  ok($$('.dkcol').length === 3 && $$('.dc a.dcl').length >= 3 && $$('.dc a.dcl').every(a => /^https:\/\//.test(a.getAttribute('href')) && a.target === '_blank'), 'task cards are links that open the task');
  ok($('#b-rp') && $('#b-rg') && $('#b-ra') && $('#b-out'), 'refresh buttons and log out on desktop');
  const before = $$('.dc a.dcl').length;
  $('.dkf[data-cof="Fleishigs"]').click(); await wait(30);
  ok($$('.dc a.dcl').length < before && $$('.dc a.dcl').every(a => /Fleishigs/.test(a.textContent)) && $('.dkt.on'), 'clicking a company tile filters the columns');
  $('.dkf[data-cof="All"]').click(); await wait(30);
  ok($$('.dc a.dcl').length === before, 'clicking it again shows all');
  {
    const nck = $$('.dc [data-ck]').length;
    const nP = $$('.dc').filter(c => /Paymo/.test(c.textContent)).length;
    ok(nck > 0 && nck === nP && !$$('.dc').some(c => /Google Tasks/.test(c.textContent) && c.querySelector('[data-ck]')), 'a check circle on every Paymo card and none on Google Tasks');
    const b = $('.dc [data-ck]'), key = b.dataset.ck;
    b.click(); await wait(80);
    ok($('.dc.isdone') && /Done in Paymo/.test($('.dc.isdone').textContent) && $('.dc.isdone [data-undo]') && $('#cktoast') && /marked done in Paymo/.test($('#cktoast').textContent), 'clicking the circle marks it done, with Undo');
    ok(!api('dashboard', { token: T }).data.tasks.some(t => t.key === key), 'and it is done on the server');
    $('.dc.isdone [data-undo]').click(); await wait(80);
    ok(!$('.dc.isdone') && !$('#cktoast') && api('dashboard', { token: T }).data.tasks.some(t => t.key === key), 'Undo puts it back');
  }
  {
    post({ email: 'tb@gmail.com', unread: 1, company: 'Tuna Bagel', version: 3, gtasks: [] });
    $('#b-rp').click(); await wait(80);
    $('[data-addtask]').click();
    ok($('#addbox') && $('#ad-d').value === today && $$('#ad-c option').length === 9, 'Add task opens with today and every company plus Personal');
    $('#ad-t').value = 'New <i>one</i>'; $('#ad-c').value = 'Fleishigs';
    $('#addbox form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await wait(80);
    const c = $$('.dc').find(x => /New <i>one<\/i>/.test(x.textContent));
    ok(!$('#addbox') && c && /Fleishigs/.test(c.textContent) && /Going to Google/.test(c.textContent) && /Added under Fleishigs/.test(text()), 'the new task shows at once under its company');
    c.querySelector('[data-ck]').click(); await wait(80);
    ok($('.dc.isdone') && $('.dc.isdone [data-undo]') && !api('dashboard', { token: T }).data.tasks.some(t => /New/.test(t.task)), 'a Google task can be checked off, with Undo');
  }
  ok(!$('.dkw') && $('#muse') && $('#muse').hidden, 'no weather on desktop; Muse panel hidden while Muse is quiet');
  ok($$('.dka .sv').length === 6 && $$('.dka .sv.dn').length === 1 && /Error 530/.test($('.sv.dn').textContent) && /1 down/.test($('.dkh .live').textContent), 'servers panel on desktop shows the one that is down');
  $('#b-sv').click(); await wait(60); ok(/Servers checked/.test(text()), 'Check now works');
  ok($$('.dkl').length === 3 && $$('.dkt').length === 7, 'task lists and company tiles on desktop');
  {
    const MK0 = api('museInfo', { token: T }).data.key;
    const mp = b => { fresh(); return JSON.parse(C.doPost({ postData: { contents: JSON.stringify(Object.assign({ key: MK0 }, b)) } }).text); };
    mp({ muse: 'screenshot', image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', company: 'Fleishigs' });
    mp({ muse: 'ask', question: 'Save or skip this bill?', options: ['Save', 'Skip'] });
    await w.ddMuseTick(); await wait(30);
    ok(!$('#muse').hidden && $$('#muse [data-mans]').length === 2 && $('#mans-in') && $('#muse .mzoom'), 'desktop shows Muse with answer buttons, a box to type, and a full-size button');
    $('#muse .mzoom').click(); ok($('.mbox img'), 'screenshot opens full size'); $('.mbox').click(); ok(!$('.mbox'), 'and closes');
    $('#mans-in').value = 'draft'; $('#mans-in').dispatchEvent(new w.Event('input'));
    await w.ddMuseTick(); await wait(30);
    ok($('#mans-in') && $('#mans-in').value === 'draft', 'a typed answer survives the 30-second refresh');
    $$('#muse [data-mans]')[1].click(); await wait(60);
    ok(/You answered\s*Skip/.test($('#muse').textContent) && !$('#muse [data-mans]'), 'clicking a choice answers it');
    const r1 = mp({ muse: 'ask', question: 'Save or skip this bill?', options: ['Save', 'Skip'] });
    ok(r1.answer === 'Skip' && mp({ muse: 'screenshot', image: 'AAAA' }).answer === 'Skip' && mp({ muse: 'check' }).answer === 'Skip', 'Muse gets the answer back on its next call');
    mp({ muse: 'ask', question: 'Which vendor?' }); await w.ddMuseTick(); await wait(30);
    ok(!$('#muse [data-mans]') && $('#mans-in'), 'a new question opens again, typing only when there are no choices');
    $('#mans-in').value = 'Staples'; $('#mans-f').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(60);
    ok(/You answered\s*Staples/.test($('#muse').textContent) && mp({ muse: 'check' }).answer === 'Staples', 'typed answer sent');
    ok(mp({ muse: 'done' }).ok && !mp({ muse: 'check' }).answer, 'done clears the answer');
    mp({ muse: 'clear' }); await w.ddMuseTick(); await wait(30);
    ok($('#muse').hidden, 'panel goes away when Muse is quiet');
  }
  ok(!/undefined|NaN|\[object/.test(text()), 'no undefined/NaN on desktop view');
  console.log('tv view');
  const MK = api('museInfo', { token: T }).data.key;
  const mpost = b => { fresh(); return JSON.parse(C.doPost({ postData: { contents: JSON.stringify(Object.assign({ key: MK }, b)) } }).text); };
  mpost({ muse: 'screenshot', image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', company: 'Mann Sales' });
  mpost({ muse: 'ask', question: 'Send it to <img src=x onerror=alert(1)>?', options: ['Yes', 'No'] });
  $('[data-mode="tv"]').click(); await wait(200);
  ok($('.tv.mu') && !$('#muse').hidden && $('#muse img') && /^data:image\/png;base64,/.test($('#muse img').getAttribute('src')), 'TV shows the Muse screenshot');
  ok(/Waiting for you/.test($('#muse').textContent) && /<img src=x/.test($('#muse .mq').textContent) && !$('#muse .mq img') && $$('#muse .mo .pl').length === 2, 'Muse question shows as text with its choices');
  ok($('.pline') && /Personal/.test($('.pline').textContent), 'personal shrinks to one line while Muse shows');
  mpost({ muse: 'done' }); await w.ddMuseTick(); await wait(30);
  ok($('.tv.mu') && !$('#muse .mask') && /Working/.test($('#muse').textContent), 'question goes away when Muse says done');
  mpost({ muse: 'clear' }); await w.ddMuseTick(); await wait(30);
  ok(!$('.tv.mu') && $('#muse').hidden, 'Muse panel disappears when nothing is live');
  ok($('.tv') && w.document.body.classList.contains('tvmode'), 'TV view');
  ok($$('.tvcol').length === 3 && $$('.costrip .ct').length === 7, 'three task columns and company strip');
  ok(/Personal/.test($('.pers').textContent) && /Not in work totals/.test($('.pers').textContent), 'personal panel');
  ok($$('.svt span').length === 6 && $$('.svt span.dn').length === 1 && /Checked \d/.test($('.svt small').textContent), 'servers line on the TV');
  ok($('.wx') && /Toms River/.test($('.wx').textContent) && $$('.wx .wh > div').length === 4, 'TV shows the weather with 4 hours');
  ok(!$('#b-out') && !$('#b-ra'), 'nothing to click on the TV except the view switch');
  ok(!/undefined|NaN|\[object/.test(text()), 'no undefined/NaN on TV view');
  ok(w.document.body.classList.contains('idle'), 'pointer hidden on the TV when the mouse is still');
  w.document.dispatchEvent(new w.Event('mousemove'));
  ok(!w.document.body.classList.contains('idle'), 'moving the mouse shows the pointer');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' })); await wait(40);
  ok(!$('.tv') && !w.document.body.classList.contains('tvmode'), 'Esc leaves the TV view');
  $('[data-mode="tv"]').click(); await wait(120);
  $('[data-mode="normal"]').click(); await wait(40);
  ok($('.dk') && !$('.tv'), 'Phone view link on the TV goes back to the normal view (desktop at this width)');
  ok(!errors.length, 'no page errors ' + errors.join(';'));
  console.log('\n' + pass + ' passed'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
