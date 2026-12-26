// «وقت برگشت»: who is due for a reminder today. Pure rules (RETURN-CORE in docs/index.html), synthetic data only.
// Run: node --test tests/*.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'docs/index.html'), 'utf8');
const block = n => html.split(`/* ${n} START */`)[1].split(`/* ${n} END */`)[0];
const {PC, RC} = new Function(block('PILOT-CORE') + block('RETURN-CORE') + ';return {PC,RC}')();

const T = '2026-12-26'; // Saturday, 5 Dey 1405
const ago = n => PC.addDaysIso(T, -n);
const LAB = {gel: 'ژل پا', ped: 'پدیکور', pla: 'پلاژن', th: 'کاشت شصت', other: 'ریمو'};
const lab = id => LAB[id] || id;
let seq = 0;
const bk = (customer, date, status = 'done', services = ['gel'], x = {}) => Object.assign({id: 'b' + ++seq, customer, date, time: '10:00', status, services, name: '', amount: 500000, created: 1}, x);
const ph = i => '0912000' + String(i).padStart(4, '0');
const HEAD = ['ردیف', 'نام مشتری', 'شماره تلفن', 'شماره‌های دیگر', 'آخرین مراجعه (شمسی)', 'تعداد مراجعه', 'گروه خدمت', 'گروه', 'یادداشت بازبینی'];
const seed = (rows, ret = RC.newRet(1)) => { const r = RC.readRows([HEAD, ...rows]); assert.deepEqual(r.errors, []); RC.importList(ret, r.people, 1); return ret };
const jal = iso => { const p = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC'}).formatToParts(new Date(iso + 'T12:00:00Z')); const g = t => p.find(x => x.type === t).value; return `${parseInt(g('year'))}/${g('month')}/${g('day')}` };
const row = (i, days, visits, kind, arm = 'پیام', x = {}) => [i, x.name || 'مشتری ' + i, ph(i), x.alts || '', jal(ago(days)), visits, kind, arm, x.note || ''];
const run = (ret, bookings = [], today = T) => RC.plan(ret, bookings, {}, today, lab);
const why = (ret, bookings, phone, today = T) => run(ret, bookings, today).all.find(p => p.phone === phone).why;

test('due day and last day by last service and number of visits', () => {
  const at = (days, v, k) => why(seed([row(1, days, v, k)]), [], ph(1));
  assert.deepEqual([34, 35, 90, 91].map(d => at(d, 1, 'ژل')), ['before', 'due', 'due', 'after']);
  assert.deepEqual([34, 35].map(d => at(d, 4, 'ژل')), ['before', 'due']);
  assert.deepEqual([44, 45, 120, 121].map(d => at(d, 2, 'پدیکور')), ['before', 'due', 'due', 'after']);
  assert.deepEqual([59, 60, 120, 121].map(d => at(d, 1, 'پدیکور')), ['before', 'due', 'due', 'after']);
});

test('what the last foot service was, from the labels; work that is not on the feet counts as nothing', () => {
  const w = (...l) => RC.whatOf(l);
  assert.deepEqual([w('ژل پا'), w('ژل پا', 'کاشت شصت'), w('لاکژل پا'), w('ژل پا', 'ریمو')], ['gel', 'gel', 'gel', 'gel']);
  assert.deepEqual([w('پدیکور'), w('پدیکور ترک عمیق'), w('پدیکور', 'پلاژن'), w('پدیکور', 'مانیکور')], ['ped', 'ped', 'ped', 'ped']);
  assert.deepEqual([w('ژل پا', 'پدیکور'), w('پدیکورولاک ژل'), w('پدیکور', 'ژل پا', 'کاشت شصت')], ['both', 'both', 'both']);
  assert.deepEqual([w('ارتونیل'), w('پلاژن'), w('ناخن تو گوشت'), w('تخلیه ناخن'), w('ژل پا', 'ناخن تو گوشت'), w('یک خدمت تازه'), w()], Array(7).fill('other'));
  assert.deepEqual([w('مانیکور'), w('ریمو'), w('ریمو کاشت ناخن'), w('فروش کرم دست ساز'), w('لاک'), w('لاک ژل دست'), w('پلاژن دست'), w('لاین زانو'), w('ترمیم ناخن'), w('فیشیال صورت')], Array(10).fill(''));
  assert.deepEqual([w('پلاژن دست و پا'), w('کاشت شصت پا'), w('لاک ژل پا')], ['other', 'other', 'gel']);
  assert.equal(RC.kindOf(['ژل پا']), 'gel'); assert.equal(RC.kindOf(['ژل پا', 'پدیکور']), 'ped'); assert.equal(RC.kindOf(['ارتونیل']), 'ped');
});

test('a manicure or a cream does not restart the foot cycle; two services booked apart on one day are read together', () => {
  const ret = seed([row(1, 50, 2, 'پدیکور')]);
  const p = run(ret, [bk(ph(1), ago(3), 'done', ['other'])]).all[0];
  assert.deepEqual([p.last, p.visits, p.what, p.why], [ago(50), 2, 'ped', 'due']);
  assert.equal(run(RC.newRet(1), [bk(ph(5), ago(50), 'done', ['other'])]).all.length, 0, 'only non-foot work: nobody to remind');
  for (const s of [['gel', 'ped'], ['ped', 'gel']]) assert.equal(run(RC.newRet(1), s.map(x => bk(ph(6), ago(50), 'done', [x]))).all[0].what, 'both');
});

test('a corrected list wins even with an earlier visit; a person with no foot service leaves the list but keeps group and answers', () => {
  const ret = seed([row(1, 40, 3, 'ژل'), row(2, 40, 2, 'پدیکور', 'مقایسه'), row(3, 50, 2, 'پدیکور')]);
  RC.setNoMsg(ret, {phone: ph(3)}, true);
  RC.importList(ret, [{phone: ph(1), last: ago(70), visits: 1, kind: 'ped', what: 'both'}, {phone: ph(2), last: '', visits: 0, kind: 'ped', what: ''}, {phone: ph(3), last: ago(50), visits: 2, kind: 'ped', what: 'other'}, {phone: ph(4), last: '', visits: 0}].map(x => Object.assign({name: '', alts: [], note: ''}, x)), 2, true);
  const v = run(ret), by = i => v.all.find(p => p.phone === ph(i));
  assert.deepEqual([by(1).last, by(1).visits, by(1).what, by(1).why], [ago(70), 1, 'both', 'due']);
  assert.equal(by(2), undefined); assert.equal(by(3).why, 'nomsg'); assert.equal(ret.people[ph(4)], undefined);
  const back = run(ret, [bk(ph(2), ago(36), 'done', ['gel'])]).all.find(p => p.phone === ph(2)); assert.deepEqual([back.what, back.visits, back.why], ['gel', 1, 'hold']);
});

test('a new «انجام شد» restarts the cycle by itself: last visit, count and service move forward', () => {
  const ret = seed([row(1, 100, 1, 'پدیکور')]);
  assert.equal(why(ret, [], ph(1)), 'due');
  const b = [bk(ph(1), ago(36), 'done', ['gel'])];
  const p = run(ret, b).all[0];
  assert.deepEqual([p.last, p.visits, p.kind, p.why], [ago(36), 2, 'gel', 'due']);
  assert.equal(why(ret, [bk(ph(1), ago(3))], ph(1)), 'before');
});

test('bookings already inside the list are not counted twice; two bookings on one day are one visit', () => {
  const ret = seed([row(1, 40, 3, 'ژل')]);
  assert.equal(run(ret, [bk(ph(1), ago(40)), bk(ph(1), ago(70))]).all[0].visits, 3);
  assert.equal(run(seed([row(1, 90, 1, 'ژل')]), [bk(ph(1), ago(40)), bk(ph(1), ago(40), 'done', ['ped'])]).all[0].visits, 2);
});

test('customers who are only in the app join by themselves', () => {
  const p = run(RC.newRet(1), [bk(ph(7), ago(50), 'done', ['ped']), bk(ph(7), ago(110), 'done', ['ped'])]).all[0];
  assert.deepEqual([p.phone, p.visits, p.kind], [ph(7), 2, 'ped']);
  assert.ok(['due', 'hold'].includes(p.why));
  assert.equal(run(RC.newRet(1), [bk('', ago(50)), bk('@page', ago(50))]).all.length, 0, 'no mobile number, nobody to message');
});

test('a booking today or later takes the person off; cancelled and no-show do not', () => {
  const ret = seed([row(1, 40, 2, 'ژل')]);
  assert.equal(why(ret, [bk(ph(1), T, 'booked')], ph(1)), 'future');
  assert.equal(why(ret, [bk(ph(1), ago(-3), 'booked')], ph(1)), 'future');
  assert.equal(why(ret, [bk(ph(1), ago(-3), 'cancel'), bk(ph(1), ago(2), 'noshow')], ph(1)), 'due');
});

test('a past booking still «رزرو» is not a visit: the person waits until it is closed', () => {
  const ret = seed([row(1, 40, 2, 'ژل')]), open = bk(ph(1), ago(5), 'booked');
  assert.equal(why(ret, [open], ph(1)), 'open');
  assert.equal(why(ret, [Object.assign({}, open, {status: 'noshow'})], ph(1)), 'due');
  assert.equal(why(ret, [Object.assign({}, open, {status: 'done'})], ph(1)), 'before');
  assert.equal(why(ret, [bk(ph(1), ago(50), 'booked')], ph(1)), 'due', 'older than the last visit: no matter');
  assert.deepEqual(RC.openBookings([open, bk(ph(2), T, 'booked'), bk(ph(3), ago(1))], T).map(b => b.id), [open.id]);
});

test('one message per cycle; a new visit opens the next cycle', () => {
  const ret = seed([row(1, 40, 2, 'ژل')]), p = run(ret).due[0];
  RC.send(ret, p, T, 10);
  assert.equal(why(ret, [], ph(1)), 'sent');
  assert.equal(why(ret, [], ph(1), PC.addDaysIso(T, 40)), 'sent');
  const later = PC.addDaysIso(T, 50);
  assert.equal(why(ret, [bk(ph(1), PC.addDaysIso(T, 10))], ph(1), later), 'due', 'came back after the message, due again 40 days later');
  RC.unsend(ret, ph(1), T, 11);
  assert.equal(why(ret, [], ph(1)), 'due'); assert.equal(ret.sends.length, 1, 'kept in the record'); assert.equal(ret.sends[0].void, true);
});

test('«پیام نده», «بعداً» and «آمده بود»', () => {
  const ret = seed([row(1, 40, 2, 'ژل'), row(2, 40, 2, 'ژل'), row(3, 40, 2, 'ژل')]);
  RC.setNoMsg(ret, {phone: ph(1)}, true, 1); assert.equal(why(ret, [], ph(1)), 'nomsg');
  RC.setNoMsg(ret, {phone: ph(1)}, false, 1); assert.equal(why(ret, [], ph(1)), 'due');
  RC.snooze(ret, {phone: ph(2)}, PC.addDaysIso(T, 7), 1);
  assert.equal(why(ret, [], ph(2)), 'snooze'); assert.equal(why(ret, [], ph(2), PC.addDaysIso(T, 7)), 'due');
  RC.came(ret, {phone: ph(3)}, ago(3), 1);
  const p = run(ret).all.find(x => x.phone === ph(3)); assert.deepEqual([p.last, p.visits, p.why], [ago(3), 3, 'before']);
});

test('answer «نه» stops messages for good; a wrong number is taken off too', () => {
  const ret = seed([row(1, 40, 2, 'ژل'), row(2, 40, 2, 'ژل')]);
  RC.send(ret, run(ret).due.find(p => p.phone === ph(1)), T, 1); RC.reply(ret, ph(1), T, 'stop', 2);
  RC.send(ret, run(ret).due.find(p => p.phone === ph(2)), T, 1); RC.reply(ret, ph(2), T, 'failed', 2);
  const b = [bk(ph(1), PC.addDaysIso(T, 5)), bk(ph(2), PC.addDaysIso(T, 5))], d = PC.addDaysIso(T, 45);
  assert.equal(why(ret, b, ph(1), d), 'nomsg'); assert.equal(why(ret, b, ph(2), d), 'badphone');
  RC.reply(ret, ph(1), T, 'booked', 3); assert.equal(why(ret, b, ph(1), d), 'due', 'a corrected answer lifts the stop');
});

test('comparison group: from the list, else 1 in 5 by number; never in the due list, only counted', () => {
  const ret = seed([row(1, 40, 2, 'ژل', 'مقایسه'), row(2, 40, 2, 'ژل', 'پیام')]), v = run(ret);
  assert.deepEqual(v.due.map(p => p.phone), [ph(2)]); assert.equal(v.holdDue, 1);
  let n = 0; for (let i = 0; i < 5000; i++) if (RC.holdOf(ph(i))) n++;
  assert.ok(n > 900 && n < 1100, 'about one in five: ' + n);
  assert.equal(RC.holdOf(ph(3)), RC.holdOf(ph(3)));
});

test('daily cap counts what was already sent today; freshest first', () => {
  const ret = seed([...Array(30)].map((_, i) => row(i + 1, 35 + i, 2, 'ژل'))); ret.settings.cap = 4;
  let v = run(ret); assert.deepEqual(v.due.map(p => p.d), [35, 36, 37, 38]); assert.equal(v.waiting, 30);
  RC.send(ret, v.due[0], T, 1); v = run(ret);
  assert.deepEqual([v.due.length, v.sentToday, v.total, v.waiting], [3, 1, 4, 29]);
  assert.equal(run(ret, [], PC.addDaysIso(T, 1)).due.length, 4);
});

test('one person with two numbers is one person', () => {
  const ret = seed([row(1, 80, 2, 'ژل', 'پیام', {alts: ph(901) + ' / ' + ph(902)})]);
  const v = run(ret, [bk(ph(902), ago(4))]); assert.equal(v.all.length, 1); assert.equal(v.all[0].why, 'before');
  assert.equal(run(ret, [bk(ph(901), ago(-1), 'booked')]).all[0].why, 'future');
});

test('Esfand and the first days of Farvardin: no invitations, unless switched off', () => {
  assert.equal(RC.paused({pauseEsfand: true}, 12, 1), true); assert.equal(RC.paused({pauseEsfand: true}, 1, 5), true);
  assert.equal(RC.paused({pauseEsfand: true}, 11, 30), false); assert.equal(RC.paused({pauseEsfand: true}, 1, 6), false);
  assert.equal(RC.paused({pauseEsfand: false}, 12, 10), false);
});

test('importing again refreshes visits and never loses answers, sends or groups', () => {
  const ret = seed([row(1, 60, 1, 'ژل', 'مقایسه'), row(2, 60, 1, 'ژل')]);
  RC.setNoMsg(ret, {phone: ph(2)}, true, 1);
  seed([row(1, 10, 2, 'پدیکور', 'پیام'), row(2, 90, 1, 'ژل'), row(3, 40, 1, 'ژل')], ret);
  const by = i => ret.people[ph(i)];
  assert.deepEqual([by(1).last, by(1).visits, by(1).kind, by(1).hold], [ago(10), 2, 'ped', true]);
  assert.deepEqual([by(2).last, by(2).noMsg], [ago(60), true]); assert.ok(by(3));
});

test('list file: missing columns, bad rows and repeated numbers are reported, not guessed', () => {
  assert.deepEqual(RC.readRows([['نام مشتری', 'آخرین مراجعه (شمسی)']]).missing, ['شماره تلفن', 'تعداد مراجعه', 'گروه خدمت']);
  const r = RC.readRows([HEAD, row(1, 40, 2, 'ژل'), row(1, 50, 2, 'ژل'), [3, 'ب', '', jal(ago(5)), '', 1, 'ژل', '', ''], [4, 'پ', ph(4), '', 'نامعلوم', 1, 'ژل', '', ''], [5, 'ت', ph(5), '', jal(ago(5)), 1, 'رنگ', '', '']]);
  assert.deepEqual(['ژل', 'پدیکور', 'پدیکور و ژل', 'درمانی'].map(k => RC.readRows([HEAD, row(1, 40, 2, k)]).people[0]).map(p => [p.kind, p.what]), [['gel', 'gel'], ['ped', 'ped'], ['ped', 'both'], ['ped', 'other']]);
  assert.equal(r.people.length, 1); assert.equal(r.dupes.length, 1); assert.deepEqual(r.errors.map(e => e.line), [4, 5, 6]);
});

test('one message text: it names the last foot service and the time since; no name leaves a clean greeting', () => {
  const ret = RC.newRet(1); ret.settings.salon = 'نمونه';
  const m = p => RC.message(ret, Object.assign({name: 'خانم سارا آزمون', kind: 'ped', what: 'ped', d: 61, visits: 3}, p), ['شنبه', 'یکشنبه']);
  assert.equal(m({}), 'سلام سارا جان، مژگانم، پدیکوریست سالن نمونه. تقویمم رو نگاه می‌کردم، دیدم دو ماه از پدیکورت گذشته و وقتشه. شنبه و یکشنبه وقت دارم، خواستی بگو برات نگه دارم. اگه پیام نمی‌خوای، بنویس «پیام نده».');
  assert.ok(m({kind: 'gel', what: 'gel', d: 35}).includes('بیشتر از یه ماه از ژل پات گذشته')); assert.ok(m({what: 'both'}).includes('از پدیکور و ژل پات گذشته'));
  assert.ok(m({what: 'other'}).includes('از آخرین مراجعه‌ت گذشته')); assert.ok(m({kind: 'gel', what: undefined}).includes('از ژل پات'), 'a list imported before this version');
  assert.ok(m({name: ''}).startsWith('سلام، ')); for (const w of ['gel', 'ped', 'both', 'other']) assert.ok(!/\[|undefined/.test(m({what: w})));
  assert.deepEqual([34, 44, 45, 59, 60, 74, 75, 89, 90, 104, 105, 120].map(RC.agoOf), ['بیشتر از یه ماه', 'بیشتر از یه ماه', 'یه ماه و نیم', 'یه ماه و نیم', 'دو ماه', 'دو ماه', 'دو ماه و نیم', 'دو ماه و نیم', 'سه ماه', 'سه ماه', 'بیشتر از سه ماه', 'بیشتر از سه ماه']);
  ret.settings.tpl = {gel: 'متن قدیمی', ped1: 'متن قدیمی', ped2: 'متن قدیمی'}; assert.ok(!m({}).includes('قدیمی'), 'the three texts of the last version are not used any more');
  ret.settings.tpl = {all: 'سلام [نام]'}; assert.equal(m({}), 'سلام سارا');
});

test('unusual amount: compared with the same services in the app; quiet when there is nothing to compare', () => {
  const b = [1000000, 1200000, 1200000, 1500000].map((a, i) => bk(ph(i), ago(i + 5), 'done', ['ped'], {amount: a}));
  const g = [530000, 530000, 610000].map((a, i) => bk(ph(i), ago(i + 9), 'done', ['gel'], {amount: a}));
  const all = [...b, ...g], odd = (v, s) => RC.oddAmount(v, s, all, () => 0);
  assert.equal(odd(12000000, ['ped']), 1200000); assert.equal(odd(15000, ['ped']), 1200000); assert.equal(odd(9600000, ['gel']), 530000);
  assert.equal(odd(1500000, ['ped']), 0); assert.equal(odd(424000, ['gel']), 0);
  assert.equal(odd(17300000, ['gel', 'ped']), 1730000, 'a pair never done before: the two added up');
  assert.equal(odd(9000000, ['pla']), 0); assert.equal(RC.oddAmount(9000000, ['pla'], all, () => 1800000), 1800000, 'falls back to the price list');
  assert.equal(odd(15, ['pla']), -1, 'far too small whatever the service');
});

test('calendar file: repeats at 10:00 every day but Friday, starting on a working day', () => {
  const c = RC.ics('2026-12-25', 'https://example.test/', 1e12); // a Friday
  assert.match(c, /DTSTART:20261226T100000\r\n/); assert.match(c, /RRULE:FREQ=WEEKLY;BYDAY=SA,SU,MO,TU,WE,TH\r\n/);
  assert.match(c, /BEGIN:VALARM/); assert.ok(c.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
});

test('restoring a backup without this list keeps the one on the phone', () => {
  const cur = {ret: {people: {}, x: 1}}, inc = {bookings: []};
  assert.equal(PC.restoreState(cur, inc, {}).ret.x, 1);
  assert.equal(PC.restoreState(cur, {bookings: [], ret: {x: 2}}, {}).ret.x, 2);
});
