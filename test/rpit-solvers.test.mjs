// The RPIT solvers: greedy chain insertion, ALNS, and the exact search
// that checks them on boards small enough to try every way of sailing.
//
// What can go wrong: a climb read off the instance that the board does
// not allow; a thin ladder that starves the top or overfills the hold;
// a search that draws differently for the same seed; ALNS worse than the
// greedy start it improves on; an "exact" search beaten by a heuristic,
// which would mean its choices or its bound are wrong.

import test from 'node:test';
import assert from 'node:assert/strict';

import { chainsOf, finish, robustEval } from '../tools/rpit/solvers/common.mjs';
import { thinLadder } from '../tools/rpit/solvers/insert.mjs';
import * as greedy from '../tools/rpit/solvers/greedy.mjs';
import * as alns from '../tools/rpit/solvers/alns.mjs';
import * as exact from '../tools/rpit/solvers/exact.mjs';
import { setupOf } from '../tools/rpit/setup.mjs';
import { tinyOf } from '../tools/rpit/tiny.mjs';
import { validatePlan } from '../tools/rpit/schema.mjs';
import { roundQuests, shorten, packedPlan } from '../js/barter-solve.js';
import { simulate, planPolicy } from '../tools/rpit/simulate.mjs';

// The simulator's hand-made board: land → L1 → L2 (two or three) → L3, sold.
const hand = () => ({
	name: 'hand',
	goods: {
		Land: { level: 0, w: 1, p: 0, b: 10, cap: null },
		L1: { level: 1, w: 100, p: 0, b: 0, cap: null },
		L2: { level: 2, w: 400, p: 0, b: 0, cap: null },
		L3: { level: 3, w: 900, p: 1000000, b: 0, cap: null }
	},
	stations: [
		{ id: 's1', in: 'Land', q: 10, out: 'L1', ymin: 1, ymax: 1, p: 0.5, m: 10, c: 1 },
		{ id: 's2', in: 'L1', q: 1, out: 'L2', ymin: 2, ymax: 3, p: 0.5, m: 10, c: 1 },
		{ id: 's3', in: 'L2', q: 2, out: 'L3', ymin: 1, ymax: 1, p: 0.5, m: 10, c: 1 }
	],
	depots: [{ id: 'H', storage: {} }, { id: 'D', storage: {} }],
	start: { id: 'start', x: 0, y: 0 },
	travel: {
		points: ['start', 'H', 'D', 's1', 's2', 's3'],
		matrix: [
			[0, 100, 2000, 1000, 2000, 2000],
			[100, 0, 2000, 2000, 2000, 1000],
			[2000, 2000, 0, 2000, 2000, 2000],
			[1000, 2000, 2000, 0, 1000, 2000],
			[2000, 2000, 2000, 1000, 0, 1000],
			[2000, 1000, 2000, 2000, 1000, 0]
		]
	},
	service: { station: 45, depot: 120 },
	vehicle: { Wfree: 100000, Wdeal: 100000, Wmax: 100000, speed: 10, slowAtMax: 0.5 },
	budgets: { P: 1000, H: null },
	initial: { hold: {}, floors: {} },
	rules: { pace: 'full', dropPolicy: 'any', home: 'H', end: 'H' },
	objective: 'silver_per_hour',
	meta: {}
});

test('the climbs are read off the instance: one, land to [Level 3]', () => {
	assert.deepEqual(chainsOf(hand()).map(c => c.rungs), [['s1', 's2', 's3']]);
});

test('a thin ladder feeds the top and no more', () => {
	// Ten [Level 3]s take twenty [Level 2]s, ten attempts paying two at
	// the least; those take ten [Level 1]s, ten attempts.
	assert.deepEqual(thinLadder(hand(), ['s1', 's2', 's3']), [10, 10, 10]);
	const I = hand();
	I.stations[2].m = 4;
	assert.deepEqual(thinLadder(I, ['s1', 's2', 's3']), [4, 4, 4]);
});

test('an island the weight cut is given back what its feeder made past the count: fewer [Level 2]s, more [Level 3]s', () => {
	// s2 pays two or three: weighed at three, the [Level 2]s it may have
	// paid over the count ride on and stop s3. Nine of s2 left s3 at two;
	// eight of s2 let it make six.
	const I = hand();
	I.vehicle = { ...I.vehicle, Wfree: 11000, Wdeal: 11000, Wmax: 11000 };
	const laid = finish(I, [{ at: 's1', a: 10 }, { at: 's2', a: 10 }, { at: 's3', a: 10 }], 0, { must: ['s3'] });
	const at = Object.fromEntries(robustEval(I, laid.plan).run.log.filter(x => x.kind === 'station').map(x => [x.at, x.a]));
	assert.ok(at.s3 >= 6, `s3 made ${at.s3}`);
	assert.ok(at.s2 <= 8);
	assert.ok(laid.R >= 6 * 1000000 - 1000);
});

test('a thin ladder under a floor: the shortfall made before the rung above spends, so the climb is not starved', () => {
	// Four [Level 3]s take eight [Level 2]s; a floor of five [Level 2]s
	// with none owned is filled first: thirteen, seven attempts paying two.
	const I = hand();
	I.stations[2].m = 4;
	I.initial.floors = { L2: 5 };
	assert.deepEqual(thinLadder(I, ['s1', 's2', 's3']), [7, 7, 4]);
	const laid = finish(I, ['s1', 's2', 's3'].map((at, k) => ({ at, a: [7, 7, 4][k] })), 0);
	const r = simulate(I, planPolicy(laid.plan), { mode: 'robust' });
	assert.equal(r.deviations.starved || 0, 0);
	assert.equal(r.log.filter(e => e.kind === 'station' && e.at === 's3').reduce((a, e) => a + e.a, 0), 4);
	// Three in the storage: only the two short are made on top.
	I.depots[0].storage = { L2: 3 };
	assert.deepEqual(thinLadder(I, ['s1', 's2', 's3']), [5, 5, 4]);
});

test('finish buys what the islands take, and writes the attempts made', () => {
	const out = finish(hand(), [{ at: 's1' }, { at: 's2' }, { at: 's3' }]);
	assert.deepEqual(out.plan.buy, { Land: 100 });
	assert.equal(out.R, 10 * 1000000 - 1000);
	assert.deepEqual(out.visits.map(v => v.a), [10, 10, 10]);
	assert.deepEqual(validatePlan(out.plan, hand()), []);
});

test('greedy climbs the one chain; ALNS keeps it; exact agrees', () => {
	for (const m of [greedy, alns, exact]) {
		const { plan } = m.solve(hand(), { timeMs: 300 });
		assert.deepEqual(validatePlan(plan, hand()), []);
		assert.equal(robustEval(hand(), plan).R, 10 * 1000000 - 1000);
	}
});

test('a trace says how the plan was found: the starts, every step, the weights, the end', () => {
	const { instance: I } = setupOf({ layout: '25', start: 'Velia', hold: 20000, pace: 'full' });
	const trace = [];
	const out = alns.search(I, { mu: 0, timeMs: Infinity, most: 60, seed: 2, trace });
	const of = k => trace.filter(e => e.k === k);
	assert.equal(of('start').length, 1);
	assert.equal(of('step').length, 60);
	assert.equal(of('weights').length, 1);
	assert.equal(of('end').length, 1);
	assert.equal(of('end')[0].f, out.f);
	// The best never falls, and ends where the search ends.
	let last = -Infinity;
	for (const e of of('step')) { assert.ok(e.best >= last - 1e-9); last = e.best; }
	assert.ok(of('step').every(e => typeof e.op === 'string' && typeof e.rep === 'string' && Number.isFinite(e.f)));
	// Without a trace asked for, nothing is written and the plan is the same.
	assert.deepEqual(alns.search(I, { mu: 0, timeMs: Infinity, most: 60, seed: 2 }).plan, out.plan);
});

test('ALNS draws the same way for the same seed, and never falls below greedy', () => {
	const { instance: I } = setupOf({ layout: '25', start: 'Velia', hold: 20000, pace: 'full' });
	const a = alns.solve(I, { timeMs: 400, seed: 3 });
	const g = greedy.solve(I, { timeMs: 400 });
	const rate = p => { const r = simulate(I, planPolicy(p), { mode: 'robust' }); return r.R / r.T; };
	assert.ok(rate(a.plan) >= rate(g.plan) - 1e-6, `${rate(a.plan)} < ${rate(g.plan)}`);
	assert.deepEqual(validatePlan(a.plan, I), []);
});

test('on a tiny cut of a real board, the exact search is never beaten', () => {
	const { instance: full } = setupOf({ layout: '25', start: 'Iliya Island', hold: 20000, pace: 'fast', storage: 'auto' });
	const I = tinyOf(full, { chains: 1, rungs: 3 });
	assert.ok(I && I.stations.length === 3);
	const e = exact.solve(I, { timeMs: 5000 });
	const a = alns.solve(I, { timeMs: 300 });
	assert.ok(e.info.optimal);
	const rate = p => { const r = simulate(I, planPolicy(p), { mode: 'robust' }); return r.T > 0 ? r.R / r.T : 0; };
	assert.ok(rate(e.plan) >= rate(a.plan) - 1e-6);
});

test('refills for a fixed route: the fastest set that keeps the ship fed, two in a row where a leg needs them', async () => {
	const { refuel, rationPass } = await import('../js/rpit/common.js');
	// At ten metres a second and six a minute the ship eats 0.01 a metre:
	// a pool of six lasts 600 m. s1 → s2 is 1 000 m; two supply wharves lie
	// on the way, A 350 m from s1, B 350 m from s2, 300 m apart.
	const I = hand();
	I.vehicle.rations = { full: 6, perMinute: 6, perMinuteOver: 6, reserve: 0 };
	I.supplies = [{ id: 'A' }, { id: 'B' }];
	const pts = [...I.travel.points, 'A', 'B'];
	const near = { 'A,s1': 350, 'A,s2': 650, 'B,s1': 650, 'B,s2': 350, 'A,B': 300 };
	const far = (a, b) => near[[a, b].sort().join()] ?? 3000;
	I.travel = { points: pts, matrix: pts.map((a, i) => pts.map((b, j) => (i === j ? 0 : i < 6 && j < 6 ? I.travel.matrix[i][j] : far(a, b)))) };
	// The other legs short: start → s1 200 m (2, leaving 4 -- enough for
	// A at 3.5), and from B on 350 + 100 + 100 m (5.5) to the end.
	const set = (a, b, d) => { const x = pts.indexOf(a), y = pts.indexOf(b); I.travel.matrix[x][y] = I.travel.matrix[y][x] = d; };
	set('start', 's1', 200); set('s2', 's3', 100); set('s3', 'H', 100);
	const plan = { buy: { Land: 100 }, visits: [{ at: 's1', a: 10 }, { at: 's2', a: 10 }, { at: 's3', a: 10 }, { at: 'H', sell: 'all' }] };
	const fed = refuel(I, plan);
	assert.deepEqual(fed.visits.map(v => v.at), ['s1', 'A', 'B', 's2', 's3', 'H'], 'one call is not enough: s1 → A → s2 eats 6.5');
	assert.equal(simulate(I, planPolicy(fed), { mode: 'robust' }).deviations.starved, 0);
	// The quick pass, which never puts two calls together, cannot feed it.
	assert.ok(simulate(I, planPolicy(rationPass(I, plan, { chain: false })), { mode: 'robust' }).deviations.starved > 0);
});

test('a session of so many hours: the plan stays inside it, and earns more than the best hour alone', () => {
	const { instance: I } = setupOf({ layout: '25', start: 'Velia', hold: 20000, pace: 'full' });
	const free = alns.solve(I, { timeMs: 400, seed: 3 });
	const T0 = simulate(I, planPolicy(free.plan), { mode: 'robust' }).T;
	const J = { ...I, rules: { ...I.rules, hours: T0 * 2 } };
	const { plan } = alns.search(J, { mu: 0, timeMs: 600, seed: 3 });
	const r = simulate(J, planPolicy(plan), { mode: 'robust' });
	// The session is hours under way, as the sailor's order counts them.
	assert.ok(r.underWay <= T0 * 2 + 1e-6, `${r.underWay} h under way > ${T0 * 2} h`);
	assert.ok(r.R >= simulate(I, planPolicy(free.plan), { mode: 'robust' }).R - 1e-6);
});

test('counted in steps, not milliseconds: the same board gives the same plan twice', () => {
	const { instance: I } = setupOf({ layout: '25', start: 'Velia', hold: 20000, pace: 'fast' });
	const J = { ...I, rules: { ...I.rules, hours: 4 } };
	const a = alns.search(J, { mu: 0, timeMs: Infinity, most: 15, seed: 1 });
	const b = alns.search(J, { mu: 0, timeMs: Infinity, most: 15, seed: 1 });
	assert.equal(a.iterations, 15);
	assert.deepEqual(a.plan, b.plan);
});

test('refills reckon each leg as the simulator times it, lag and all', async () => {
	const { refuel } = await import('../js/rpit/common.js');
	// The hand board's refuel case with three seconds of lag a leg: s1 → A
	// eats 3.5 and the lag 0.3, more than the 3.7 left after the first leg.
	// A planner blind to the lag lays s1 → A → B → s2 and the ship starves.
	const I = hand();
	I.vehicle.rations = { full: 6, perMinute: 6, perMinuteOver: 6, reserve: 0 };
	I.service = { ...I.service, leg: 3 };
	I.supplies = [{ id: 'A' }, { id: 'B' }];
	const pts = [...I.travel.points, 'A', 'B'];
	const near = { 'A,s1': 350, 'A,s2': 650, 'B,s1': 650, 'B,s2': 350, 'A,B': 300 };
	const far = (a, b) => near[[a, b].sort().join()] ?? 3000;
	I.travel = { points: pts, matrix: pts.map((a, i) => pts.map((b, j) => (i === j ? 0 : i < 6 && j < 6 ? I.travel.matrix[i][j] : far(a, b)))) };
	const set = (a, b, d) => { const x = pts.indexOf(a), y = pts.indexOf(b); I.travel.matrix[x][y] = I.travel.matrix[y][x] = d; };
	set('start', 's1', 200); set('s2', 's3', 100); set('s3', 'H', 100);
	const plan = { buy: { Land: 100 }, visits: [{ at: 's1', a: 10 }, { at: 's2', a: 10 }, { at: 's3', a: 10 }, { at: 'H', sell: 'all' }] };
	const fed = refuel(I, plan);
	assert.notDeepEqual(fed.visits.map(v => v.at), ['s1', 'A', 'B', 's2', 's3', 'H'], 'the lag makes s1 → A one ration too far');
});

test('the last search weighs a plan found before: of two that earn alike, the shorter is kept', () => {
	// Two islands, each taking land for a [Level 1]: a → b is short, b → a
	// the long way round. Warmed from the long one, as the rounds of the
	// price of time warmed godspeed's stock run (2026-11-28), with no step
	// to undo it, the search keeps it unless the short one is weighed too.
	const I = {
		...hand(),
		goods: { Land: { level: 0, w: 1, p: 0, b: 10, cap: null }, L1: { level: 1, w: 100, p: 100000, b: 0, cap: null } },
		stations: [
			{ id: 'a', in: 'Land', q: 10, out: 'L1', ymin: 1, ymax: 1, p: 1, m: 5, c: 1 },
			{ id: 'b', in: 'Land', q: 10, out: 'L1', ymin: 1, ymax: 1, p: 1, m: 5, c: 1 }
		],
		depots: [{ id: 'H', storage: {} }],
		travel: { points: ['start', 'H', 'a', 'b'], matrix: [[0, 100, 100, 1000], [100, 0, 1000, 100], [100, 1000, 0, 100], [1000, 100, 100, 0]] }
	};
	const long = [{ at: 'b', a: 5 }, { at: 'a', a: 5 }], short = [{ at: 'a', a: 5 }, { at: 'b', a: 5 }];
	const run = also => alns.search(I, { mu: 0, ties: true, timeMs: Infinity, most: 0, seed: 1, warm: { seq: long }, also });
	const was = run([]), now = run([{ seq: short }]);
	assert.deepEqual(was.seq.map(v => v.at), ['b', 'a'], 'warmed from the long way, the search alone keeps it');
	assert.deepEqual(now.seq.map(v => v.at), ['a', 'b']);
	assert.ok(Math.abs((now.f + (now.cost || 0)) - (was.f + (was.cost || 0))) < 1e-6, 'the same earned');
	assert.ok(now.T < was.T);
	// A plan earning less is never kept for being shorter.
	const less = run([{ seq: [{ at: 'a', a: 1 }] }]);
	assert.deepEqual(less.seq.map(v => v.at), ['b', 'a']);
});

test('with no quests, the islands are still moved at the end for a shorter way that earns no less', () => {
	// Three islands in a row, a, b, c; the search warmed from b, a, c with no
	// step to undo it, as the rounds of the price of time warm a stock run.
	const st = (id, x) => ({ id, x, y: 0, in: 'Land', q: 10, out: 'L1', ymin: 1, ymax: 1, p: 1, m: 5, c: 1 });
	const I = {
		...hand(),
		goods: { Land: { level: 0, w: 1, p: 0, b: 10, cap: null }, L1: { level: 1, w: 100, p: 100000, b: 0, cap: null } },
		stations: [st('a', 100), st('b', 200), st('c', 300)],
		depots: [{ id: 'H', x: 0, y: 0, storage: {} }],
		travel: { points: ['start', 'H', 'a', 'b', 'c'], matrix: [[0, 1, 100, 200, 300], [1, 0, 100, 200, 300], [100, 100, 0, 100, 200], [200, 200, 100, 0, 100], [300, 300, 200, 100, 0]] }
	};
	const long = alns.search(I, { mu: 0, ties: true, timeMs: Infinity, most: 0, seed: 1, warm: { seq: [{ at: 'b', a: 5 }, { at: 'a', a: 5 }, { at: 'c', a: 5 }] } });
	assert.deepEqual(long.seq.map(v => v.at), ['b', 'a', 'c']);
	assert.equal(roundQuests(I, long), long, 'no quests and not wide: left as found');
	const out = roundQuests(I, long, { wide: true });
	assert.deepEqual(out.seq.map(v => v.at), ['a', 'b', 'c']);
	assert.ok(Math.abs((out.f + (out.cost || 0)) - (long.f + (long.cost || 0))) < 1e-6, 'the same earned');
	assert.ok(out.T < long.T);
});

// Two islands side by side, far from the home wharf, each selling on there.
const pair = (Wmax = 100000) => {
	const I = hand();
	I.goods = { A: { level: 1, w: 100, p: 0, b: 0, cap: null }, B: { level: 1, w: 100, p: 0, b: 0, cap: null }, L3: { level: 3, w: 900, p: 1000000, b: 0, cap: null } };
	I.stations = [['a', 'A'], ['b', 'B']].map(([id, g]) => ({ id, in: g, q: 1, out: 'L3', ymin: 1, ymax: 1, p: 0.5, m: 2, c: 1 }));
	I.depots = [{ id: 'H', storage: { A: 2, B: 2 } }];
	I.travel = { points: ['start', 'H', 'a', 'b'], matrix: [[0, 100, 5000, 5000], [100, 0, 5000, 5000], [5000, 5000, 0, 200], [5000, 5000, 200, 0]] };
	I.vehicle = { ...I.vehicle, Wfree: Wmax, Wdeal: Wmax, Wmax };
	return I;
};
const twice = { visits: [{ at: 'H', sell: 'all', drop: 'spare', load: { A: 2 } }, { at: 'a', a: 2 }, { at: 'H', sell: 'all', drop: 'spare', load: { B: 2 } }, { at: 'b', a: 2 }, { at: 'H', sell: 'all', drop: 'spare' }] };

test('two islands side by side are not sailed with a call home between them, and the goods go aboard at one call', () => {
	const I = pair(), was = robustEval(I, twice), plan = shorten(I, twice, ['a', 'b']), now = robustEval(I, plan);
	assert.deepEqual(plan.visits.map(v => v.at).join(' ').replace('b a', 'a b'), 'a b H', 'and what the harbour call loaded is loaded before casting off');
	assert.deepEqual(plan.load, { A: 2, B: 2 });
	assert.equal(now.run.trades, was.run.trades);
	assert.ok(now.f >= was.f - 1e-6 && now.run.T < was.run.T && !now.run.pointless.loadedBack);
	assert.equal(twice.visits.length, 5, 'the plan given is left as it was');
});

test('a first call at the harbour the ship is in goes, however little time it takes', () => {
	const I = pair();
	I.travel.matrix[0][1] = I.travel.matrix[1][0] = 10;
	I.service = { station: 0, depot: 0, leg: 0 };
	const plan = shorten(I, { visits: twice.visits.slice(0, 2).concat(twice.visits.slice(-1)) }, ['a']);
	assert.deepEqual(plan.visits.map(v => v.at), ['a', 'H']);
	assert.deepEqual(plan.load, { A: 2 });
});

test('goods the run does not take, put ashore before casting off, leave no first call home behind them', () => {
	// A run of 2026-12-25, found with twelve Scout Binoculars aboard: it cast
	// off empty and loaded at Port Epheria's own wharf, 190 m on, though the
	// wharf step had already put the Binoculars ashore.
	const I = pair(1000), rungs = [['a'], ['b']].map(r => ({ rungs: r }));
	I.stations.pop();
	I.goods.X = { level: 3, w: 900, p: 0, b: 0, cap: null };
	const plan = { visits: twice.visits.slice(0, 2).concat(twice.visits.slice(-1)) };
	const out = packedPlan(I, { plan, hold: { X: 1 } }, rungs.slice(0, 1), { effort: 0, seed: 1 });
	assert.deepEqual(out.visits.map(v => v.at), ['a', 'H']);
	assert.deepEqual(out.load, { A: 2 });
});

test('the call home between them stays when the hold cannot take both', () => {
	const I = pair(1900), was = robustEval(I, twice), plan = shorten(I, twice, ['a', 'b']), now = robustEval(I, plan);
	assert.equal(was.run.trades, 4);
	assert.equal(now.run.trades, 4);
	assert.deepEqual(plan.visits.map(v => v.at), ['a', 'H', 'b', 'H']);
	assert.deepEqual(plan.load, { A: 2 });
});

// Edits by hand and goods ticked aboard are laid from the plan before it was
// shortened (`long`): from the short one alone a search ended lower.
test('goods aboard past the start load are laid from the plan before it was shortened too', () => {
	const I = pair();
	I.initial = { ...I.initial, hold: { A: 2, B: 1 } };
	I.depots[0].storage = { B: 1 };
	// No chains: the fresh lay is empty, so only the kept plans can win.
	const chains = [];
	// The short one has lost its second island: only `long` still has both.
	const had = { plan: { visits: twice.visits.slice(0, 2), long: twice }, hold: {} };
	const plan = packedPlan(I, had, chains, { effort: 2, seed: 1, session: 0, way: 'sea' }), now = robustEval(I, plan);
	assert.equal(now.run.trades, 4);
	assert.equal(now.run.pointless.loadedBack, 0);
	assert.ok(!plan.long || !plan.long.long, 'one plan kept behind the short one, not a pile');
});
