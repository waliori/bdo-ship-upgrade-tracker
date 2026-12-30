// A run as it is recorded, and the keys a run's edits are kept under.
//
// What can go wrong: a 2-3 island always written into the Inventory as
// 3, so the counts drift up run after run; or a route edited on the
// wharf filed under a key the profile cuts short, so the edits are lost
// on the next reload once three chains are ticked.

import test from 'node:test';
import assert from 'node:assert/strict';

import { halfEven, digest, tripOf, stopKey, planOfSail } from '../js/barter/sail.js';
import { VIEW_NS } from '../js/barter/view.js';
import { readView } from '../js/profile-shape.js';

test('a half rounds to the even whole, so a guessed range is wrong both ways', () => {
	assert.equal(halfEven(2.5), 2);
	assert.equal(halfEven(3.5), 4);
	assert.equal(halfEven(7.5), 8);
	assert.equal(halfEven(2.4), 2);
	assert.equal(halfEven(2.6), 3);
	assert.equal(halfEven(-2.5), -2);
	assert.equal(halfEven(5), 5);
});

test('a stop paying 2-3 that nobody said is recorded at the middle, rounded once', () => {
	const stopAt = times => ({ npcId: 58922, npc: 'X', give: '[Level 1] Raft Toy', giveN: 1, item: '[Level 2] Filtered Drinking Water', recvMin: 2, recvMax: 3, times });
	const record = times => {
		const stops = [stopAt(times)];
		return tripOf({ stops }, { done: [stopKey(stops[0], 0, stops)], seen: {} }, null).delta;
	};
	// One trade: 2.5, which used to be written as 3 every time.
	assert.equal(record(1)['[Level 2] Filtered Drinking Water'], 2);
	assert.equal(record(1)['[Level 1] Raft Toy'], -1);
	// Three: 7.5, the half going the other way.
	assert.equal(record(3)['[Level 2] Filtered Drinking Water'], 8);
	// Two: 5, exactly.
	assert.equal(record(2)['[Level 2] Filtered Drinking Water'], 5);
	// What the island was seen to pay is what is written.
	const stops = [stopAt(1)];
	const said = tripOf({ stops }, { done: [stopKey(stops[0], 0, stops)], seen: { 58922: 3 } }, null).delta;
	assert.equal(said['[Level 2] Filtered Drinking Water'], 3);
});

test('a route edit’s key outlives the profile’s cut at any number of chains', () => {
	const ids = Array.from({ length: 8 }, (_, i) => `land:[Level 1] Good Number ${i}>${i}`);
	const key = digest(`2026-10-01|31|${ids.join(',')}|sea`);
	assert.ok(key.length <= 40, `${key} is short`);
	assert.equal(key, digest(`2026-10-01|31|${ids.join(',')}|sea`), 'the same run, the same key');
	assert.notEqual(key, digest(`2026-10-01|31|${ids.slice(1).join(',')}|sea`));
	const back = readView(VIEW_NS, { routeEdit: { key, skip: [58922], nudge: {}, trips: [] } });
	assert.equal(back.routeEdit.key, key, 'read back whole, so the edits are found again');
});

test('what an island paid past the run’s count is left at the next storage call, not carried to the end', () => {
	// GodSpeedGT's layout 19: Ryubio pays 2-3 Masts and the run counted 2.
	const isle = (npcId, give, item, times) => ({ npcId, npc: 'X', give, giveText: '1', giveN: 1, item, recv: 2, recvMin: 2, recvMax: 3, recvText: '2-3', times });
	const iliya = { wharf: { name: 'Dario', at: 'Iliya Island', x: 0, y: 0 }, dropped: [{ item: '[Level 2] Pirate Ship Mast', n: 3 }, { item: '[Level 3] Scout Binoculars', n: 3 }], loads: [] };
	const stops = [
		isle(58967, '[Level 1] Dried Blue Rose', '[Level 2] Pirate Ship Mast', 4),
		isle(58928, '[Level 2] Pirate Ship Mast', '[Level 3] Scout Binoculars', 5),
		iliya,
		isle(58970, '[Level 3] Scout Binoculars', '[Level 4] Solidified Lava', 7),
		{ ...iliya, dropped: [{ item: '[Level 4] Solidified Lava', n: 14 }] }
	];
	const keys = stops.map((s, k) => stopKey(s, k, stops));
	const sail = (done, seen) => ({ stops, done: keys.slice(0, done), seen });
	const left = (plan, k) => Object.fromEntries(plan.stops[k].dropped.map(d => [d.item, d.n]));
	// Said 3 a trade: 12 Masts, 5 to Marcini, so the call leaves 7, not 3.
	const said = planOfSail(sail(0, { 58967: 3, 58928: 2 }));
	assert.equal(left(said, 2)['[Level 2] Pirate Ship Mast'], 7);
	assert.equal(left(said, 2)['[Level 3] Scout Binoculars'], 3);
	assert.deepEqual(left(said, 4), { '[Level 4] Solidified Lava': 14 }, 'left once, at the first call');
	// Into storage as the Inventory takes it, so the hold is back to the run's.
	const on = sail(3, { 58967: 3, 58928: 2 });
	const trip = tripOf(planOfSail(on), on, null);
	assert.equal(trip.moves.filter(m => m.item === '[Level 2] Pirate Ship Mast' && m.to).reduce((a, m) => a + m.n, 0), 7);
	assert.equal((trip.delta['[Level 2] Pirate Ship Mast'] || 0) - 7, 0, 'nothing of the Masts left aboard');
	// Not said and not sailed yet: the run's own counts.
	assert.equal(left(planOfSail(sail(0, {})), 2)['[Level 2] Pirate Ship Mast'], 3);
});

test('a stop ticked moves the clock to the next stop of the run being sailed, not of the run laid again on screen', async () => {
	const { markDone, runMarks } = await import('../js/barter/sail.js');
	const { V } = await import('../js/barter/state.js');
	const { legsOf } = await import('../js/barter/route.js');
	const { startTimer, timerNow, stopTimer } = await import('../js/sail-timer.js');
	const isle = (npcId, give, item) => ({ npcId, npc: 'X', give, giveN: 1, item, recv: 1, recvMin: 1, recvMax: 1, times: 5, parley: 0, weightAfter: 0, level: 5, chain: 0, quests: [] });
	const rameda = isle(58905, '[Level 4] Green Salt Lump', '[Level 5] Portrait of the Ancient');
	const narvo = isle(58922, '[Level 4] Stolen Pirate Dagger', '[Level 5] Elixir of Youth');
	const baremi = { quest: true, place: { name: 'Baremi Island', who: 'Serapu', x: 74000, y: 61000 }, weightAfter: 0, chain: -1, quests: [] };
	const stops = [rameda, baremi, narvo];
	const on = { stops, done: [stopKey(rameda, 0, stops)], loaded: [] };
	const sailed = planOfSail(on);
	startTimer(0, 'run', runMarks(sailed, legsOf(sailed.stops)), stops.length);
	// The page lays the run again from the Inventory on every redraw: the
	// same islands, in another order (2026-12-01: the clock at Velia, stop
	// 27 of 27, with the cockpit at a quest stop, stop 6).
	const was = V.shownPlan;
	V.shownPlan = { ...sailed, stops: [narvo, rameda, baremi] };
	try {
		markDone(on, stopKey(baremi, 1, stops));
		assert.equal(timerNow().done, 1, 'Baremi passed, on the way to Narvo');
	} finally {
		V.shownPlan = was;
		stopTimer();
	}
});

test('fewer trades than planned, or an island passed by: the stops ahead trade, bag and sell what there is', async () => {
	const isle = (npcId, give, item, times, over = {}) => ({ npcId, npc: `n${npcId}`, give, giveN: 1, item, recv: 1, recvMin: 1, recvMax: 1, times, parley: times * 100, chain: 0, ...over });
	const L5 = '[Level 5] Golden Fish Scale', L6 = '[Level 6] Kamasylvian Sculpture', L7 = '[Level 7] Sausan Military Supply', L4 = '[Level 4] Green Salt Lump';
	const stops = [
		isle(1, L4, L5, 5), isle(2, L5, L6, 5),
		{ wharf: { name: 'Abandoned Pier', at: 'Abandoned Pier', x: 0, y: 0 }, dropped: [], loads: [], toBag: [{ item: L6, n: 2 }], bagOnly: true },
		{ wharf: { name: 'Velia', at: 'Velia', x: 0, y: 0 }, dropped: [], loads: [], fromBag: [{ item: L6, n: 2 }] },
		isle(3, L6, L7, 5),
		{ wharf: { name: 'Iliya Island', at: 'Iliya Island', x: 0, y: 0 }, dropped: [], loads: [], sale: { n: 5, total: 500, items: [{ item: L7, n: 5, total: 500 }] } }
	];
	const run = (over = {}) => planOfSail({ stops, done: [], seen: {}, did: {}, ...over }).stops;
	assert.deepEqual(run().filter(s => s.npcId).map(s => s.times), [5, 5, 5], 'as planned, as planned');
	// Four [Level 5]s handed over of five: four trades from there on, four sold,
	// and the fifth left at the first storage.
	const four = run({ done: ['n1', 'n2'], did: { 2: 4 } });
	assert.deepEqual(four.filter(s => s.npcId).map(s => s.times), [5, 4, 4]);
	assert.equal(four[5].sale.n, 4);
	assert.equal(four[5].sale.total, 400);
	assert.equal(four[4].parley, 400);
	assert.deepEqual(four[3].dropped, [{ item: L5, n: 1 }]);
	// One trade only: the one there is stays aboard, and nothing is bagged.
	const one = run({ done: ['n1', 'n2'], did: { 2: 1 } });
	assert.deepEqual(one[2].toBag, []);
	assert.deepEqual(one[3].fromBag, []);
	assert.equal(one[4].times, 1);
	// Passed by: nothing after it has anything to hand over.
	const none = run({ done: ['n1'], skipped: ['n2'] });
	assert.equal(none[4].times, 0);
	assert.equal(none[5].sale, null);
	assert.deepEqual(none[2].toBag, []);
});

test('a shore good bagged at a wharf leaves the ship\'s hold for the bag, and comes back to it', async () => {
	const store = await import('../js/state.js');
	const wharf = (at, over) => ({ wharf: { name: at, at, x: 0, y: 0 }, dropped: [], loads: [], ...over });
	const stops = [wharf('Iliya Island', { toBag: [{ item: 'Wool', n: 60 }] }), wharf('Velia', { fromBag: [{ item: 'Wool', n: 60 }] })];
	const keys = stops.map((s, k) => stopKey(s, k, stops));
	const moves = done => tripOf({ stops }, { done }, null).moves;
	assert.deepEqual(moves([keys[0]]), [{ item: 'Wool', from: store.ABOARD, to: store.BAG, n: 60 }]);
	assert.deepEqual(moves(keys)[1], { item: 'Wool', from: store.BAG, to: store.ABOARD, n: 60 });
});

test('the hold at a stop ahead counts every stop on the way there (ccjmne, 2026-12-29)', async () => {
	const store = await import('../js/state.js');
	const { holdsAlong } = await import('../js/barter/sail.js');
	const L1 = '[Level 1] Naval Ration', L2 = '[Level 2] Big Stone Slab', L3 = '[Level 3] Scout Binoculars', L4 = "[Level 4] Pirate's Key";
	const isle = (npcId, give, item, times) => ({ npcId, npc: `n${npcId}`, give, giveN: 1, item, recv: 2, recvMin: 2, recvMax: 3, times, parley: 0, chain: 0 });
	const stops = [
		isle(58967, L1, L2, 2),
		isle(58928, L2, L3, 4),
		{ wharf: { name: 'Dario', at: 'Iliya Island', x: 0, y: 0 }, dropped: [{ item: L3, n: 6 }], loads: [] },
		isle(58970, L3, L4, 2)
	];
	store.setStock(L1, 2);
	try {
		const on = { done: [], seen: {} };
		const read = m => Object.fromEntries([...m].filter(([, n]) => n));
		const at = holdsAlong({ stops, loaded: [] }, on).map(h => [read(h.before), read(h.after)]);
		assert.deepEqual(at, [
			[{ [L1]: 2 }, { [L2]: 4 }],
			[{ [L2]: 4 }, { [L3]: 8 }],
			[{ [L3]: 8 }, { [L3]: 2 }],
			[{ [L3]: 2 }, { [L4]: 4 }]
		], 'each stop starts from what the one before it left, at the least each pays');
		// Said to pay three, and a stop passed by.
		assert.deepEqual(read(holdsAlong({ stops, loaded: [] }, { done: [], seen: { 58967: 3 } })[1].before), { [L2]: 6 });
		assert.deepEqual(read(holdsAlong({ stops, loaded: [] }, on, k => k === 0)[0].after), { [L2]: 4 }, 'its own trade is still what a stop shows');
	} finally { store.setStock(L1, 0); }
});

test('what the harbour loads is aboard from the cast-off, not from the first tick (ccjmne, 2026-12-29)', async () => {
	const L2 = '[Level 2] Big Stone Slab', L3 = '[Level 3] Scout Binoculars';
	const stops = [{ npcId: 58928, npc: 'X', give: L2, giveN: 1, item: L3, recv: 2, recvMin: 2, recvMax: 2, times: 2 }];
	const trip = tripOf({ stops, loaded: [{ item: L2, n: 2 }] }, { done: [], seen: {} }, { name: 'Velia' });
	assert.deepEqual(trip.moves, [{ item: L2, from: 'Velia', to: '', n: 2 }]);
	assert.deepEqual(trip.delta, {});
});
