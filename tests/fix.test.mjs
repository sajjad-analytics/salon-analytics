// «فایل اصلاح»: corrects named bookings and settings in place; everything else on the phone stays. Synthetic data only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'docs/index.html'), 'utf8');
const block = n => html.split(`/* ${n} START */`)[1].split(`/* ${n} END */`)[0];
const {RC, FX} = new Function(block('PILOT-CORE') + block('RETURN-CORE') + block('FIX-CORE') + ';return {RC,FX}')();
const K = 'k', T = '2026-12-25';
const state = () => ({v: 1, customers: {}, bookings: [
  {id: 'a', status: 'done', amount: 12000000, services: ['ped'], pct: 65, name: 'الف'}, {id: 'b', status: 'booked', amount: null, services: ['gel']},
  {id: 'c', status: 'booked', amount: 530000, services: ['gel']}, {id: 'new', status: 'booked', amount: null, services: ['s1']}],
  settings: {sharePct: 65, services: [{id: 'gel', label: 'ژل', min: 30, price: 0}, {id: 'ped', label: 'پدیکور', min: 30, price: 0}, {id: 's1', label: 'خدمت جدید', min: 30, price: 0}, {id: 's2', label: 'خدمت جدید', min: 30, price: 0}, {id: 's3', label: 'خدمت جدید', min: 30, price: 0}]}});
const fix = x => Object.assign({kind: 'daftar-fix', v: 1, app: K, bookings_fix: [
  {id: 'a', if: {status: 'done', amount: 12000000}, set: {amount: 1500000}}, {id: 'b', if: {status: 'booked'}, set: {status: 'done', amount: 860000}}, {id: 'c', if: {status: 'booked'}, set: {status: 'cancel'}}],
  services_fix: [{id: 'ped', if: {min: 30}, set: {min: 40}}, {id: 's2', if: {label: 'خدمت جدید'}, set: {label: 'ترک عمیق', min: 60}}, {id: 's3', if: {label: 'خدمت جدید'}, remove: true}, {id: 's1', if: {label: 'خدمت جدید'}, remove: true}]}, x);

test('only a file made for this app is a correction file', () => {
  assert.equal(FX.isFix(fix(), K), true); assert.equal(FX.isFix(fix({app: 'other'}), K), false); assert.equal(FX.isFix({bookings: []}, K), false); assert.equal(FX.isFix(null, K), false);
});
test('named mistakes are corrected; every other booking is untouched', () => {
  const s = state(), before = JSON.stringify(s.bookings[3]), r = FX.apply(s, fix(), T, 9);
  assert.deepEqual(s.bookings.map(b => [b.status, b.amount]), [['done', 1500000], ['done', 860000], ['cancel', 530000], ['booked', null]]);
  assert.equal(s.bookings[1].pct, 65, 'a visit closed by the file gets her share'); assert.equal(s.bookings[0].name, 'الف');
  assert.equal(JSON.stringify(s.bookings[3]), before);
  assert.deepEqual(s.settings.services.map(x => [x.label, x.min]), [['ژل', 30], ['پدیکور', 40], ['خدمت جدید', 30], ['ترک عمیق', 60]], 'an unused empty service goes, one in use stays');
  assert.deepEqual([r.done, r.skipped], [6, 1]);
});
test('what she already corrected herself, or deleted, is left as she made it; a second run changes nothing', () => {
  const s = state(); s.bookings[0].amount = 1400000; s.bookings.splice(1, 1);
  FX.apply(s, fix(), T, 9); assert.equal(s.bookings[0].amount, 1400000); assert.equal(s.bookings.length, 3);
  const once = JSON.stringify(s); assert.equal(FX.apply(s, fix(), T, 10).done, 0); assert.equal(JSON.stringify(s), once);
});
test('new prices wait for their day, then apply once and can be changed afterwards', () => {
  const s = state(); FX.apply(s, fix({prices: {from: '2026-12-26', by: {ped: 1400000, gel: 650000}}}), T, 9);
  assert.equal(s.settings.services[1].price, 0); assert.equal(FX.duePrices(s, T), false);
  assert.equal(FX.duePrices(s, '2026-12-26'), true); assert.equal(s.settings.services[1].price, 1400000); assert.equal(s.settings.services[0].price, 650000);
  s.settings.services[1].price = 1500000; assert.equal(FX.duePrices(s, '2026-12-27'), false); assert.equal(s.settings.services[1].price, 1500000);
});
test('the return list comes with it, and answers already given stay', () => {
  const p = {phone: '09120000001', name: 'ساختگی', alts: [], last: '2026-11-01', visits: 2, kind: 'gel', hold: false, note: ''}, f = fix({ret: {people: [p], salon: 'نمونه'}}), s = state();
  FX.apply(s, f, T, 9); assert.equal(s.ret.settings.salon, 'نمونه'); assert.equal(Object.keys(s.ret.people).length, 1);
  RC.setNoMsg(s.ret, p, true); s.ret.settings.salon = 'دیگر'; FX.apply(s, f, T, 10);
  assert.equal(s.ret.people[p.phone].noMsg, true); assert.equal(s.ret.settings.salon, 'دیگر');
});
test('a newer corrected list replaces visits; opening the older file again does not bring the old ones back', () => {
  const p = x => Object.assign({phone: '09120000001', name: 'ساختگی', alts: [], last: '2026-11-20', visits: 3, kind: 'ped', hold: false, note: ''}, x), s = state();
  const old = fix({ret: {people: [p()], salon: 'نمونه'}}), neu = fix({ret: {v: 2, replace: true, people: [p({last: '2026-10-20', visits: 1, kind: 'gel', what: 'gel'})]}});
  assert.equal(FX.apply(s, old, T, 9).list, true); assert.equal(FX.apply(s, neu, T, 10).list, true);
  const got = () => { const x = s.ret.people['09120000001']; return [x.last, x.visits, x.kind, x.what] };
  assert.deepEqual(got(), ['2026-10-20', 1, 'gel', 'gel']); assert.equal(FX.apply(s, old, T, 11).list, false); assert.deepEqual(got(), ['2026-10-20', 1, 'gel', 'gel']);
});
