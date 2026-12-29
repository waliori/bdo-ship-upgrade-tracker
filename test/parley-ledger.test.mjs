// The Parley bar, stop by stop.

import test from 'node:test';
import assert from 'node:assert/strict';
import { parleyLedger } from '../js/parley-ledger.js';

const stop = (parley, times = 1) => ({ npcId: 1, parley, times });

test('the bar counts down from what it holds, a wharf costs nothing', () => {
	const { rows, spent, end } = parleyLedger([stop(100000), { wharf: {} }, stop(250000)], { held: 600000 });
	assert.deepEqual(rows.map(r => [r.before, r.spent, r.after, r.short]), [[600000, 100000, 500000, 0], [500000, 0, 500000, 0], [500000, 250000, 250000, 0]]);
	assert.equal(spent, 350000);
	assert.equal(end, 250000);
	assert.equal(rows[2].pct, 25);
});

test('nought held means a full bar', () => {
	assert.equal(parleyLedger([stop(1)], {}).rows[0].before, 1000000);
});

test('a voucher goes in as soon as the run is going to need it, not at the last moment', () => {
	// Two stops of 200,000 against a bar of 300,000: the run needs a
	// quarter it has not got, so the voucher is drawn at the first stop
	// rather than the second. It costs nothing to draw it early -- there
	// is room for the whole quarter either way -- and it starts the
	// two-hour cooldown two stops sooner, which is the whole point.
	const { rows, vouchersUsed, vouchersLeft } = parleyLedger([stop(200000), stop(200000)], { held: 300000, vouchers: 2, minutesAt: () => 0 });
	assert.deepEqual(rows.map(r => r.voucher), [true, false]);
	assert.equal(rows[0].before, 300000, 'the bar as it stood, before the quarter went back');
	assert.equal(rows[0].after, 350000);
	assert.equal(rows[1].after, 150000);
	assert.equal(vouchersUsed, 1, 'one was all the run wanted');
	assert.equal(vouchersLeft, 1);
});

test('a run that finishes on its own bar draws no voucher at all', () => {
	const { rows, vouchersUsed, end } = parleyLedger([stop(200000), stop(200000)], { held: 1000000, vouchers: 3, minutesAt: () => 0 });
	assert.deepEqual(rows.map(r => r.voucher), [false, false], 'nothing is spent on a run that does not need it');
	assert.equal(vouchersUsed, 0);
	assert.equal(end, 600000);
});

test('a voucher goes in the moment a whole quarter fits, and never into a fuller bar', () => {
	// Three stops of a quarter, a half and the rest, against a full bar
	// the run will outspend. Nothing is drawn at the first -- a quarter
	// into a full bar throws most of it away -- and at the second, with
	// exactly 250,000 gone, the whole of it fits and in it goes.
	const { rows } = parleyLedger([stop(250000), stop(250000), stop(600000)], { held: 1000000, vouchers: 2, minutesAt: () => 0 });
	assert.deepEqual(rows.map(r => r.voucher), [false, true, false]);
	assert.equal(rows[1].before, 750000);
	assert.equal(rows[1].after, 750000, 'a quarter back, a quarter spent');
	assert.equal(rows[2].after, 150000);
	// A bar that is full at the only stop there is takes nothing.
	const full = parleyLedger([stop(1200000)], { vouchers: 3 });
	assert.equal(full.rows[0].voucher, false);
	assert.equal(full.rows[0].short, 200000);
});

test('the sailor can keep their vouchers, and then the run is simply short', () => {
	const keep = parleyLedger([stop(200000), stop(200000)], { held: 300000, vouchers: 2, use: false, minutesAt: () => 0 });
	assert.deepEqual(keep.rows.map(r => r.voucher), [false, false]);
	assert.equal(keep.vouchersUsed, 0);
	assert.equal(keep.short, 100000, 'the second stop is a hundred thousand short without one');
	assert.equal(keep.vouchersLeft, 0, 'none were counted as available to the run');
});

test('a stop that cannot be paid for waits out the cooldown, and the rest of the run comes later', () => {
	const at = [0, 30, 60, 70];
	const { rows, waited, short } = parleyLedger([stop(900000), stop(200000), stop(300000), stop(100000)], { held: 1000000, vouchers: 3, minutesAt: k => at[k] });
	assert.equal(rows[1].voucher, true, 'the first voucher, at thirty minutes');
	assert.equal(rows[2].wait, 90, 'the next one is ninety minutes off, and the ship waits for it');
	assert.equal(rows[2].voucher, true, 'then it goes in');
	assert.equal(rows[2].short, 0, 'and the stop is paid for');
	assert.equal(rows[2].delay, 90);
	assert.equal(rows[3].delay, 90, 'every stop after comes that much later');
	assert.equal(rows[3].wait, 0);
	assert.equal(waited, 90);
	assert.equal(short, 0);
	// Nothing to wait for when there are no vouchers left to wait for.
	const none = parleyLedger([stop(1200000)], { held: 1000000, vouchers: 0 });
	assert.equal(none.rows[0].wait, 0);
});

test('the second voucher waits two hours, and a stop that comes sooner waits with it', () => {
	const at = [0, 30, 60, 150];
	const { rows, short, waited } = parleyLedger([stop(900000), stop(200000), stop(200000), stop(200000)], { held: 1000000, vouchers: 3, minutesAt: k => at[k] });
	assert.deepEqual(rows.map(r => [r.voucher, r.wait, r.after]), [
		[false, 0, 100000],
		[true, 0, 150000],       // 30 min: the first voucher
		[true, 90, 200000],      // 60 min: the cooldown has 90 min to run; the ship waits, and draws
		[false, 0, 0]            // 150 + 90 min: paid from the bar
	]);
	assert.equal(short, 0);
	assert.equal(waited, 90);
});

test('the first voucher goes in before casting off, so its cooldown runs on the way to the first island', () => {
	// Fifteen minutes to the first stop, two hours more to the second: drawn at
	// the first island, the next one was fifteen minutes short of ready.
	const at = [15, 125];
	const { rows, waited } = parleyLedger([stop(200000), stop(400000)], { held: 210000, vouchers: 2, minutesAt: k => at[k] });
	assert.deepEqual(rows.map(r => r.voucher), [true, true]);
	assert.equal(waited, 0);
});

test('with no voucher to come the bar is dry, and every barter after it stands', () => {
	const { rows, short, spent, dryAt, end } = parleyLedger([stop(900000), stop(200000), stop(200000), { wharf: {} }, stop(100000)], { held: 1000000, vouchers: 0 });
	assert.deepEqual(rows.map(r => [r.dry, r.short, r.after]), [
		[false, 0, 100000],
		[true, 100000, 0],       // the bar runs out here
		[true, 200000, 0],       // and nothing after it is paid for
		[false, 0, 0],           // a wharf call costs nothing and stands as it is
		[true, 100000, 0]
	]);
	assert.equal(dryAt, 1);
	assert.equal(short, 400000);
	assert.equal(spent, 1000000);
	assert.equal(end, 0);
});

test('a wait put in as a stop stands for its minutes, and the stop after it pays', () => {
	const at = [0, 30, 60, 60, 70];
	const { rows, waited, short } = parleyLedger([stop(900000), stop(200000), { wait: 90 }, stop(300000), stop(100000)], { held: 1000000, vouchers: 3, minutesAt: k => at[k] });
	assert.deepEqual(rows.map(r => [r.voucher, r.wait, r.hold]), [[false, 0, 0], [true, 0, 0], [true, 0, 90], [false, 0, 0], [false, 0, 0]]);
	assert.equal(rows[3].short, 0);
	assert.equal(rows[4].delay, 90);
	assert.equal(waited, 90);
	assert.equal(short, 0);
});

test('a run under way counts the vouchers said drawn, not the ones planned, and a bar read off the window', () => {
	// Your 2026-09-28 run: 571,884 held, 31 islands at 21,613, a voucher
	// planned on the first. Passed without drawing it, the bar is the
	// game's 9,946 before the 27th trade, and the voucher comes there.
	const stops = Array.from({ length: 31 }, () => ({ parley: 21613 }));
	const plan = parleyLedger(stops, { held: 571884, vouchers: 22 });
	assert.equal(plan.rows[0].drawn, 1, 'planned on the first stop');
	const passed = k => (k < 26 ? 0 : undefined);
	const real = parleyLedger(stops, { held: 571884, vouchers: 22, said: passed });
	assert.equal(real.rows[26].before, 9946);
	assert.equal(real.rows[26].drawn, 1, 'drawn at the stop the bar cannot pay');
	// Said drawn at the first: as planned.
	assert.equal(parleyLedger(stops, { held: 571884, vouchers: 22, said: k => (k === 0 ? 1 : k < 26 ? 0 : undefined) }).rows[26].before, 259946);
	// The bar read off the window before stop 26 overrides the count.
	const fixed = parleyLedger(stops, { held: 571884, vouchers: 22, said: passed, fix: { k: 26, bar: 12000 } });
	assert.equal(fixed.rows[26].before, 12000);
	assert.equal(fixed.rows[25].after, 9946, 'the stops before it are as they were');
});

test('a trade the bar could not pay for was paid by a voucher nobody said, and the run goes on being counted', () => {
	const stops = Array.from({ length: 8 }, () => ({ parley: 100000 }));
	// Five stops traded, none said to have drawn one, on a bar of 150,000.
	const l = parleyLedger(stops, { held: 150000, vouchers: 9, minutesAt: k => k * 10, said: k => (k < 5 ? 0 : undefined) });
	assert.equal(l.dryAt, -1);
	assert.deepEqual(l.rows.slice(0, 5).map(r => r.after), [50000, 200000, 100000, 0, 150000]);
	assert.equal(l.rows.slice(0, 5).reduce((a, r) => a + r.drawn, 0), 2);
	// With none left to draw, the trade still happened: the bar is empty, not dry.
	const none = parleyLedger(stops, { held: 150000, vouchers: 0, said: k => (k < 3 ? 0 : undefined) });
	assert.deepEqual(none.rows.slice(0, 3).map(r => r.after), [50000, 0, 0]);
	assert.equal(none.dryAt, 3);
});
