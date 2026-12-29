// The run for a material: every island ticked, sailed as one route.
//
// What can go wrong: islands sailed in the order they were ticked
// rather than the order that is shortest; a give loaded before the
// harbour that keeps it is called at; a hold loaded past what it
// carries, or a run that gives up on gives the hold could carry in
// two departures; a run that keeps dealing after the want is met, or
// stops short of it when the islands could pay more.

import test from 'node:test';
import assert from 'node:assert/strict';

import { tour, materialRun } from '../js/barter-material.js';

// A sea of our own: five islands in a row east of Velia, a wharf at
// Velia and another far to the north, and an exchange at each island
// that takes a [Level 5] for a few Scales. Ticked in a scrambled
// order, so the route has to be found, not read off.
const L5 = '[Level 5] Faded Gold Dragon Figurine';
const L4 = '[Level 4] Amethyst Fragment';
const BAR = 'Gold Bar 100G';
const PLY = 'Ship Material Nobody Sells';   // a give that is neither a trade good nor a land good
const SALT = 'Rock Salt Ingot';
const L7 = '[Level 7] Crystal Ball of Fortune';
const SCALE = "Violent Sea Monster's Scale";
const REEF = 'Bright Reef Piece';
const npcs = [
	{ id: 1, name: 'A', at: 'Isle A', x: 1000, y: 0 },
	{ id: 2, name: 'B', at: 'Isle B', x: 2000, y: 0 },
	{ id: 3, name: 'C', at: 'Isle C', x: 3000, y: 0 },
	{ id: 4, name: 'D', at: 'Isle D', x: 4000, y: 0 },
	{ id: 5, name: 'E', at: 'Isle E', x: 5000, y: 0 }
];
const npcById = new Map(npcs.map(n => [n.id, n]));
const velia = { id: 1, name: 'Velia', x: 0, y: 0 };
const veliaWharf = { name: 'Croix', kind: 'wharf', at: 'Velia', x: 0, y: 0 };
const northWharf = { name: 'Nord', kind: 'wharf', at: 'Iliya Island', x: 3000, y: -3000 };
const hold = { free: 3000, deal: 4000, max: 5000 };   // three Figurines without slowing, four to barter
const pick = (npcId, item = SCALE, { tries = 2, give = L5, giveN = 1, recv = '3-5' } = {}) => {
	const [lo, hi] = recv.split('-').map(Number);
	return { npcId, npc: npcById.get(npcId).name, item, give, giveN, giveText: String(giveN), recv: (lo + (hi || lo)) / 2, recvMin: lo, recvMax: hi || lo, recvText: recv, tries };
};
const names = stops => stops.map(s => (s.wharf ? `${s.wharf.at}${s.loads && s.loads.length ? `+${s.loads.map(l => l.n).join('/')}` : ''}${s.dropped && s.dropped.length ? `-${s.dropped.map(d => d.n).join('/')}` : ''}` : s.npc));

test('the tour is the shortest way, from a start when given and from the best end when not', () => {
	const pts = [npcs[3], npcs[0], npcs[4], npcs[1], npcs[2]];   // D A E B C
	assert.deepEqual(tour(pts, { start: velia }).map(i => pts[i].name), ['A', 'B', 'C', 'D', 'E']);
	// Without a start the row is walked from one end or the other.
	const free = tour(pts).map(i => pts[i].name).join('');
	assert.ok(free === 'ABCDE' || free === 'EDCBA', free);
	// Made to end near a wharf off E, the free path has to finish at E.
	assert.equal(tour(pts, { end: { x: 5000, y: -3000 } }).map(i => pts[i].name).join(''), 'ABCDE');
	assert.equal(tour(pts, { end: { x: 1000, y: -3000 } }).map(i => pts[i].name).join(''), 'EDCBA');
});

test('every island ticked is one route from the harbour, in the order that is shortest, whatever the order ticked or the material', () => {
	const picks = [pick(4), pick(1, REEF), pick(5), pick(2), pick(3, REEF)];
	const plan = materialRun({ picks, wants: { [SCALE]: 99, [REEF]: 99 }, reach: 'all', stock: { [L5]: 10 }, hold: { free: 20000, deal: 25000, max: 30000 }, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(names(plan.stops), ['A', 'B', 'C', 'D', 'E']);
	assert.equal(plan.islands, 5);
	assert.equal(plan.trades, 10);
	assert.equal(plan.calls, 0);
	assert.equal(plan.got.get(SCALE).min, 18, 'three islands, two tries, three at the least');
	assert.equal(plan.got.get(REEF).min, 12);
	// The hold lightens by a Figurine a trade and the Scales weigh nothing.
	assert.deepEqual(plan.stops.map(s => s.weightAfter), [8000, 6000, 4000, 2000, 0]);
});

test('for the wants the run deals what the want takes and no more; for every island it deals every attempt', () => {
	const picks = [pick(1), pick(2), pick(3)];
	const wanted = materialRun({ picks, wants: { [SCALE]: 7 }, reach: 'want', stock: { [L5]: 10 }, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(wanted.trades, 3, 'seven scales at three a trade is three trades');
	assert.equal(wanted.got.get(SCALE).min, 9);
	assert.equal(wanted.waits.get(SCALE), 0);
	const all = materialRun({ picks, wants: { [SCALE]: 7 }, reach: 'all', stock: { [L5]: 10 }, hold: { free: 20000, deal: 25000, max: 30000 }, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(all.trades, 6);
	// The give short: the run is laid out all the same, with the five
	// Figurines it lacks assumed to be got first and put in Velia's
	// storage, where the first stop loads them.
	const short = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 1 }, hold: { free: 20000, deal: 25000, max: 30000 }, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(short.trades, 6);
	assert.deepEqual(names(short.stops), ['Velia+5', 'A', 'B', 'C']);
	assert.equal(short.missing.length, 1);
	assert.equal(short.missing[0].give, L5);
	assert.equal(short.missing[0].n, 5);
	assert.equal(short.missing[0].kind, 'good');
	assert.equal(short.waits.get(SCALE), 99 - 18);
	// Planned only with what is held, it deals once and goes home.
	const held = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 1 }, assume: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(held.trades, 1);
	assert.equal(held.missing[0].n, 5);
	assert.equal(held.waits.get(SCALE), 96);
	// Without a harbour the lack is assumed aboard from the start.
	const adrift = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: {}, hold: { free: 20000, deal: 25000, max: 30000 }, start: null, npcById });
	assert.equal(adrift.trades, 6);
	assert.equal(adrift.calls, 0);
	assert.equal(adrift.weightStart, 6000, 'six Figurines aboard, to be got first');
});

test('a run loads each departure up to the limit -- a wharf puts no more aboard -- and goes back to the harbour for the gives that did not fit', () => {
	// Ten Figurines in Velia's storage, five islands taking two each:
	// ten thousand weight against a hold of three thousand. The barter
	// ceiling (four) is not what a wharf loads to, whatever the pace.
	const picks = [pick(1), pick(2), pick(3), pick(4), pick(5)];
	const base = { picks, wants: { [SCALE]: 99 }, reach: 'all', dock: { [L5]: 10 }, hold, start: velia, startWharf: veliaWharf, npcById };
	for (const pace of ['full', 'fast']) {
		const run = materialRun({ ...base, pace });
		assert.deepEqual(names(run.stops), ['Velia+2', 'A', 'Velia+2', 'B', 'Velia+2', 'C', 'Velia+2', 'D', 'Velia+2', 'E'], pace);
		assert.equal(run.returns, 4);
		assert.equal(run.trades, 10);
		assert.equal(run.noRoom.length, 0);
		assert.ok(run.stops.every(s => s.weightAfter <= hold.free), 'never loaded past the limit');
	}
});

test('a run leaves what it will not spend in storage when the room is wanted; one island heavier than the hold deals as many times as fit', () => {
	// A [Level 7] aboard that no island takes, and gives for two islands
	// at the harbour: the ball goes ashore so the gives come aboard.
	const picks = [pick(1), pick(2)];
	const plan = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: { [L7]: 1 }, dock: { [L5]: 4 }, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(names(plan.stops), ['Velia+2-1', 'A', 'Velia+2', 'B'], 'the ball ashore, two Figurines a departure');
	assert.deepEqual(plan.stops[0].dropped, [{ item: L7, n: 1 }]);
	assert.equal(plan.weightStart, 2000);
	assert.equal(plan.stops[0].weightAfter, 2000);
	// An island with six attempts at a Figurine each: the hold loads
	// three, so it deals three and says three stayed ashore.
	const heavy = materialRun({ picks: [pick(1, SCALE, { tries: 6 })], wants: { [SCALE]: 99 }, reach: 'all', dock: { [L5]: 6 }, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(names(heavy.stops), ['Velia+3', 'A']);
	assert.equal(heavy.stops[1].times, 3);
	assert.equal(heavy.noRoom[0].n, 3);
});

test('a give kept at another harbour is called for before the island that takes it, and not at all when calls are off', () => {
	// The Figurine only at Iliya's storage, north of C: the run sails
	// the islands fed from aboard, calls north, then deals the rest.
	const picks = [pick(1), pick(2), pick(3), pick(4)];
	const stores = [{ town: 'Iliya Island', wharf: northWharf, goods: { [L5]: 4 } }];
	const plan = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 4 }, stores, hold, start: velia, startWharf: veliaWharf, npcById });
	// Four aboard already -- over the limit, which is allowed: they were
	// not loaded now -- then Iliya's four, two at a time.
	assert.equal(plan.calls, 2);
	assert.equal(plan.trades, 8);
	const seq = names(plan.stops);
	assert.deepEqual(seq, ['A', 'B', 'Iliya Island+2', 'C', 'Iliya Island+2', 'D']);
	assert.ok(plan.stops.every(s => s.weightAfter <= hold.free), 'no call loads past the limit');
	// The harbour's goods are a stop's loads, so the trip records the move.
	assert.deepEqual(plan.stops[2].loads, [{ item: L5, n: 2 }]);
	const off = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 4 }, stores, calls: false, assume: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(off.calls, 0);
	assert.equal(off.trades, 4);
	assert.equal(off.missing[0].n, 4, 'the four at Iliya are missing to a run that will not call there');
});

test('without a start harbour the run begins at the island that makes the shortest way, and the storage of no harbour is loaded', () => {
	const picks = [pick(3), pick(1), pick(2)];
	const plan = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 6 }, dock: { [L5]: 6 }, hold: { free: 20000, deal: 25000, max: 30000 }, start: null, startWharf: null, npcById });
	const seq = names(plan.stops).join('');
	assert.ok(seq === 'ABC' || seq === 'CBA', seq);
	assert.equal(plan.trades, 6, 'the storage of a harbour not sailed from is not aboard');
	assert.equal(plan.calls, 0);
});

test('the start harbour comes first: its storage is loaded and what the run will not spend left there before casting off, and no island is sailed twice', () => {
	// A Figurine aboard for A, two at Velia for B and C, and a Ball
	// aboard that nothing takes: one departure, the harbour first.
	const picks = [pick(1), pick(2), pick(3)];
	const plan = materialRun({ picks: picks.map(x => ({ ...x, tries: 1 })), wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 1, [L7]: 1 }, dock: { [L5]: 2 }, hold: { free: 3000, deal: 3000, max: 4000 }, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(names(plan.stops), ['Velia+2-1', 'A', 'B', 'C']);
	assert.equal(plan.returns, 0);
	assert.equal(plan.weightPeak, 3000, 'what the run sails with, not what sat aboard at the pier');
	assert.equal(plan.weightStart, 3000);
});

test('a give that is no trade good comes out of the bags or the shop: gold bars are bought before casting off and priced, a material short is said to be one', () => {
	const bars = [pick(1, REEF, { give: BAR, recv: '1' }), pick(2, REEF, { give: BAR, recv: '1' })];
	const prices = { [BAR]: { each: 10000000, how: 'fixed' } };
	const plan = materialRun({ picks: bars, wants: { [REEF]: 99 }, reach: 'all', bags: { [BAR]: 1 }, prices, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(names(plan.stops), ['A', 'B'], 'no call: nothing to load at the harbour');
	assert.equal(plan.trades, 4);
	assert.deepEqual(plan.bought, [{ item: BAR, n: 3, each: 10000000, how: 'fixed', total: 30000000 }], 'one from the bags, three bought');
	assert.equal(plan.cost, 30000000);
	assert.deepEqual(plan.missing, []);
	// Four gold bars aboard at three quarters of an LT each, handed over
	// two at each island.
	assert.deepEqual(plan.stops.map(s => s.weightAfter), [1.5, 0], 'the bars weighed, and gone by the end');
	// With buying off, the bars are to get first, and said to be a land good.
	const off = materialRun({ picks: bars, wants: { [REEF]: 99 }, reach: 'all', bags: { [BAR]: 1 }, buy: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(off.trades, 4);
	assert.deepEqual(off.bought, []);
	assert.equal(off.missing[0].kind, 'land');
	assert.equal(off.missing[0].n, 3);
	// A material for a material, out of the bags: a shortfall is a material to find, not a good to climb for or a thing to buy.
	const salt = materialRun({ picks: [pick(1, SALT, { give: PLY, giveN: 2, recv: '1', tries: 3 })], wants: { [SALT]: 99 }, reach: 'all', bags: { [PLY]: 3 }, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(salt.trades, 3);
	assert.equal(salt.missing[0].kind, 'material');
	assert.equal(salt.missing[0].n, 3, 'six handed over, three in the bags');
	assert.equal(salt.calls, 0, 'a material in the bags is not loaded at a wharf');
});

test('a give kept where the run cannot load it -- a town without a wharf, or a harbour when calls are off -- is short, and the run says where it sits', () => {
	const picks = [pick(1, REEF, { give: L4 })];
	const stores = [{ town: 'Heidel', wharf: null, goods: { [L4]: 5 } }, { town: 'Iliya Island', wharf: northWharf, goods: { [L4]: 1 } }];
	const plan = materialRun({ picks, wants: { [REEF]: 99 }, reach: 'all', stores, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(plan.trades, 2, 'the one at Iliya, called for, and one got first');
	assert.equal(plan.calls, 2, 'Velia for the one to get first, Iliya for the one kept there');
	assert.equal(plan.missing[0].kind, 'good');
	assert.equal(plan.missing[0].n, 1);
	assert.deepEqual(plan.missing[0].heldAt, [{ town: 'Heidel', n: 5 }]);
	const off = materialRun({ picks, wants: { [REEF]: 99 }, reach: 'all', stores, calls: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(off.trades, 2);
	assert.equal(off.missing[0].n, 2);
	assert.deepEqual(off.missing[0].heldAt, [{ town: 'Heidel', n: 5 }, { town: 'Iliya Island', n: 1 }]);
	assert.deepEqual(names(off.stops), ['Velia+2', 'A'], 'both brought to Velia first, then loaded');
});

test('the islands can be taken best payers first, or the rich ones with the middling ones near them, rather than by the shortest way', () => {
	// A pays the least and E the most; the shortest way from Velia is A first.
	const picks = [pick(1, SCALE, { recv: '60-80' }), pick(2, SCALE, { recv: '300-400' }), pick(3, SCALE, { recv: '150-200' }), pick(4, SCALE, { recv: '310-390' }), pick(5, SCALE, { recv: '350-450' })];
	const base = { picks, wants: { [SCALE]: 99999 }, reach: 'all', stock: { [L5]: 10 }, hold: { free: 20000, deal: 25000, max: 30000 }, start: velia, startWharf: veliaWharf, npcById };
	const isles = run => names(run.stops).filter(n => !n.includes('+'));
	const rich = materialRun({ ...base, order: 'rich' });
	assert.deepEqual(isles(rich), ['E', 'B', 'D', 'C', 'A'], 'by what each pays, most first');
	const tiers = materialRun({ ...base, order: 'tiers' });
	const t = isles(tiers);
	// C pays middling and lies among the rich ones, so it is taken on the
	// way; A pays little and comes last.
	assert.deepEqual(t, ['B', 'C', 'D', 'E', 'A'], t.join(' '));
	const short = materialRun({ ...base });
	assert.equal(short.trades, rich.trades, 'the same trades, another order');
});

test('a run taken up again at sea starts at the island the ship is at, with what is aboard, and calls home only for the rest', () => {
	// Two Figurines aboard, four more at Velia; the ship is at C.
	const picks = [pick(1), pick(2), pick(3)];
	const at = npcById.get(3);
	const run = materialRun({ picks, wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 2 }, dock: { [L5]: 4 }, hold: { free: 20000, deal: 25000, max: 30000 }, start: velia, startWharf: veliaWharf, npcById, at });
	const seq = names(run.stops);
	assert.notEqual(seq[0], 'Velia+4', `no call at home before the first island: ${seq.join(' > ')}`);
	assert.ok(!run.stops[0].wharf, 'the first stop is an island, dealt from what is aboard');
	assert.ok(seq.some(n => n.startsWith('Velia')), `home for the rest: ${seq.join(' > ')}`);
	assert.equal(run.trades, 6);
});

// A [Level 5] does not stack: each one is a slot of the hold (owner's
// rule, 2026-10-01). Ten Figurines in the harbour's storage for five
// islands, a hold that carries all ten by weight and has four slots:
// four go aboard a departure, and the run comes back for the rest.
test('a departure is loaded to the hold’s slots as well as its weight: a [Level 5] a slot', () => {
	const picks = [pick(1), pick(2), pick(3), pick(4), pick(5)];
	const plan = materialRun({ picks, wants: { [SCALE]: 999 }, reach: 'all', dock: { [L5]: 10 }, hold: { free: 20000, deal: 25000, max: 30000, slots: 4 }, start: velia, startWharf: veliaWharf, npcById });
	const calls = plan.stops.filter(s => s.wharf && s.loads.length);
	assert.ok(calls.length >= 3, `three departures at least: ${names(plan.stops).join(' ')}`);
	for (const s of calls) assert.ok(s.slotsAfter <= 4, `a call loads to the slots: ${s.slotsAfter}`);
	assert.ok(plan.slotsPeak <= 4);
	assert.equal(plan.trades, 10, 'every attempt still made');
	const free = materialRun({ picks, wants: { [SCALE]: 999 }, reach: 'all', dock: { [L5]: 10 }, hold: { free: 20000, deal: 25000, max: 30000 }, start: velia, startWharf: veliaWharf, npcById });
	assert.equal(free.stops.filter(s => s.wharf && s.loads.length).length, 1, 'without slots, one departure');
});

test('a land good the Market lists none of is not bought, and a wanted material is never spent for another (ccjmne, #16)', () => {
	// Two islands that swap Rock Salt for Plywood and Plywood for Rock
	// Salt, both wanted, neither on the Market: the run bought a hundred
	// of each, traded them for each other and came home as it left.
	const WOOD = 'Island Tree Coated Plywood';
	const swap = [pick(1, WOOD, { give: SALT, giveN: 50, recv: '50' }), pick(2, SALT, { give: WOOD, giveN: 50, recv: '50' })];
	const none = { [SALT]: { each: 6000, how: 'market', stock: 0 }, [WOOD]: { each: 6000, how: 'market', stock: 0 } };
	const plan = materialRun({ picks: swap, wants: { [WOOD]: 100, [SALT]: 97 }, bags: { [SALT]: 3 }, prices: none, assume: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(plan.bought, [], 'nothing bought the Market does not list');
	assert.equal(plan.trades, 0, 'no swap of one wanted material for the other');
	// Listed, still never bought to be handed over for the other.
	const listed = { [SALT]: { each: 6000, how: 'market', stock: 500 }, [WOOD]: { each: 6000, how: 'market', stock: 500 } };
	const both = materialRun({ picks: swap, wants: { [WOOD]: 100, [SALT]: 97 }, bags: { [SALT]: 3 }, prices: listed, assume: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(both.bought, []);
	assert.equal(both.trades, 0);
	// A listed land good that is not wanted is still bought, up to the listing.
	const one = materialRun({ picks: [swap[0]], wants: { [WOOD]: 100 }, reach: 'want', prices: { [SALT]: { each: 6000, how: 'market', stock: 60 } }, assume: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(one.bought.map(b => [b.item, b.n]), [[SALT, 50]], 'one trade of fifty, within the sixty listed');
});

test('goods held but not paid for by the Parley are not said to be missing', () => {
	const plan = materialRun({ picks: [pick(1)], wants: { [SCALE]: 99 }, reach: 'all', stock: { [L5]: 10 }, hold, start: velia, startWharf: veliaWharf, npcById, parley: { budget: 1, costOf: () => 1000 } });
	assert.equal(plan.trades, 0);
	assert.equal([...(plan.missing || [])].length, 0);
});

test('a wanted material is not asked for so as to be handed over for another, and what the Market does not sell is not bought unpriced', () => {
	const WOOD = 'Island Tree Coated Plywood';
	const swap = [pick(1, WOOD, { give: SALT, giveN: 50, recv: '50' }), pick(2, SALT, { give: WOOD, giveN: 50, recv: '50' })];
	const both = materialRun({ picks: swap, wants: { [WOOD]: 100, [SALT]: 97 }, prices: {}, assume: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual([...both.missing], [], 'neither is something to get first for the other');
	// Rock Salt for something else: a price never seen because the Market
	// never sold one is not a good the shop has without limit.
	const none = { [SALT]: { each: 0, how: 'unpriced', stock: 0 } };
	const one = materialRun({ picks: [swap[0]], wants: { [WOOD]: 100 }, prices: none, assume: false, hold, start: velia, startWharf: veliaWharf, npcById });
	assert.deepEqual(one.bought, []);
	assert.equal([...one.missing].length, 1, 'said as something to get first');
});
