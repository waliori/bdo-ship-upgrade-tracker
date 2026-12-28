// The new planner laid as the Barter tab lays it (solveRun), on a real
// board: the sailor's own edits from the wharf step are kept as chainRun
// keeps them.
//
// What can go wrong: an island taken off the route still sailed; a trip
// order or a moved stop undone by the planner's own search; the chain way
// threading climbs together.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { npcById, ports } from '../js/barter_npcs.js';
import { wharves } from '../js/wharves.js';
import { chains } from '../js/barter-chains.js';
import { boardData } from '../js/barter-board.js';
import { PLAIN_ORDERS } from '../js/barter-orders.js';
import { useGame } from '../js/barter-layouts.js';
import { solveRun, askOf, newPropose } from '../js/barter-solve.js';
import { trimLoads, robustEval } from '../js/rpit/common.js';

const barterData = JSON.parse(await readFile(new URL('../js/all_barter.json', import.meta.url), 'utf8'));
const combos = useGame(await import('../js/barter_game.js')).combos;
const stashes = ['Velia', 'Iliya Island', "Oquilla's Eye"].map(at => wharves.find(w => w.kind === 'wharf' && w.at === at));

// barter-route.test's board: layout 34, a stocked storage, six climbs to [Level 7].
const d34 = boardData(combos.find(c => c.id === '34'), barterData, npcById);
const stock = { "[Level 5] Statue's Tear": 3, '[Level 4] Old Chest with Gold Coins': 6 };
const dock = { '[Level 5] Supreme Gold Candlestick': 6, '[Level 5] 102 Year Old Golden Herb': 4, '[Level 5] Golden Fish Scale': 3, '[Level 4] Old Chest with Gold Coins': 30, '[Level 4] Bronze Candlestick': 18 };
const want = ['[Level 5] Supreme Gold Candlestick', '[Level 5] 102 Year Old Golden Herb', "[Level 5] Statue's Tear", '[Level 5] Golden Fish Scale', '[Level 4] Old Chest with Gold Coins', '[Level 4] Bronze Candlestick'];
const all = chains(d34, stock, dock).filter(c => c.top === 7 && c.from !== 'land');
const chosen = want.map(w => all.find(c => c.item === w)).filter(Boolean);
const base = { chosen, stock, dock, hold: { free: 20889, deal: 26111, max: 35500 }, parley: { bar: 674128, perTrade: 10512 }, npcById, start: ports.find(p => p.name === 'Iliya Island'), stashes, pace: 'steady', orders: { ...PLAIN_ORDERS, way: 'sea', sell: 7 } };
const isles = r => r.stops.filter(s => s.npcId && s.times > 0).map(s => s.npcId);

test('an island taken off the route is not sailed, and its climb stops before it', () => {
	const run = solveRun(base);
	const off = run.stops.find(s => s.npcId && s.times > 0).npcId;
	const without = solveRun({ ...base, skipIsles: [off] });
	assert.ok(!isles(without).includes(off));
	const c = chosen.find(x => x.rungs.some(r => r.npcId === off));
	const k = c.rungs.findIndex(r => r.npcId === off);
	for (const r of c.rungs.slice(k)) assert.ok(!isles(without).includes(r.npcId), `${r.npc} above the island taken off`);
	if (k === 0) assert.ok(without.skippedWhole.some(x => x.id === c.id));
	// What was laid goes with the run, for the study: the edit named.
	assert.equal(without.laid.from, 'tick');
	assert.ok(without.laid.edited && without.laid.changed.skip.includes(off) && without.laid.instance && without.laid.plan.visits.length);
});

test('a trip order set is sailed as set, and a stop moved moves on the route that was shown', () => {
	const run = solveRun(base);
	assert.ok(run.lots.length >= 2, 'two trips or more');
	const keyOf = (r, lot) => lot.map(k => r.order[k].id).sort().join('+');
	const keys = run.lots.map(lot => keyOf(run, lot));
	const flipped = solveRun({ ...base, tripOrder: [keys[keys.length - 1]] });
	const first = flipped.stops.find(s => s.npcId && s.times > 0);
	const lastTrip = run.lots[run.lots.length - 1].map(k => run.order[k].id);
	assert.ok(lastTrip.includes(flipped.order[first.chain].id), 'the trip named first is sailed first');
	// One stop moved a place sooner, past a neighbour of another climb in its trip.
	const was = isles(run);
	const chainAt = id => run.stops.find(s => s.npcId === id).chain;
	const lotAt = id => run.lots.findIndex(l => l.includes(chainAt(id)));
	const i = was.findIndex((id, k) => k > 0 && chainAt(id) !== chainAt(was[k - 1]) && lotAt(id) === lotAt(was[k - 1]));
	assert.ok(i > 0, 'a stop whose neighbour before it is of another climb, in the same trip');
	const now = isles(solveRun({ ...base, nudge: { [was[i]]: -1 } }));
	assert.deepEqual([...now].sort(), [...was].sort(), 'every island still sailed');
	assert.ok(now.indexOf(was[i]) < now.indexOf(was[i - 1]), 'the stop moved ahead of its neighbour');
});

test('the chain way sails each climb whole before the next', () => {
	const run = solveRun({ ...base, orders: { ...base.orders, way: 'chain' } });
	const seen = [];
	for (const s of run.stops.filter(x => x.npcId && x.times > 0)) {
		if (seen[seen.length - 1] !== s.chain) {
			assert.ok(!seen.includes(s.chain), `climb ${s.chain} picked up again after another`);
			seen.push(s.chain);
		}
	}
});

test('a climb that cashes in for Crow Coins is laid, and its coins counted; the coin goal proposes the most coins', async () => {
	const { newPropose } = await import('../js/barter-solve.js');
	const withCoins = chains(d34, stock, dock, null, 0, true);
	const coin = withCoins.find(c => c.pays === 'coin' && c.from !== 'land');
	assert.ok(coin, 'a coin climb on the board');
	const run = solveRun({ ...base, chosen: [coin] });
	assert.ok(run.coins > 0, 'coins counted');
	assert.equal(run.coins, run.stops.filter(s => s.item === 'Crow Coin').reduce((a, s) => a + s.times * s.recvMin, 0));
	const found = newPropose({ ...base, aim: { kind: 'coins' } }, withCoins.filter(c => c.from !== 'land'));
	assert.equal(found.best.kind, 'coins');
	assert.ok(found.best.value > 0 && found.best.value === found.best.run.coins);
});

test('the bag is tried where a run goes home for a later trip\'s goods, and kept only where it pays', () => {
	// On this board every trip ends at the harbour to sell, so the goods
	// for the next come aboard on a call made anyway: the bag goes unused,
	// as chainRun leaves it, and the run is no worse for having one.
	const plain = solveRun(base);
	const bagged = solveRun({ ...base, bag: { free: 20000, slots: 10 } });
	assert.ok(bagged.net >= plain.net - 1e-6 && bagged.hours <= plain.hours + 1e-6);
	// Followed stop by stop: nothing comes out of the bag that was not put in,
	// at the harbour or at an earlier wharf.
	const inBag = new Map();
	for (const l of [...bagged.bagLoaded, ...bagged.bagFromHold]) inBag.set(l.item, (inBag.get(l.item) || 0) + l.n);
	for (const s of bagged.stops) {
		for (const l of s.toBag || []) inBag.set(l.item, (inBag.get(l.item) || 0) + l.n);
		for (const l of s.fromBag || []) { assert.ok((inBag.get(l.item) || 0) >= l.n - 1e-9, `${l.item} out of the bag but never put in`); inBag.set(l.item, inBag.get(l.item) - l.n); }
	}
});

test('the bag carries a later trip so the ship does not sail home for it (ccjmne, 2026-12-27)', () => {
	// The same board: three trips home to load without the bag; with it the
	// planner moved goods hold <-> bag at no wharf at all.
	const plain = solveRun(base);
	const bagged = solveRun({ ...base, bag: { free: 20000, slots: 10 } });
	assert.ok(bagged.stops.some(s => (s.toBag || []).length || (s.fromBag || []).length), 'the bag is used at a wharf');
	assert.ok(bagged.bagPeak > 0 && !bagged.bagNote);
	assert.ok(bagged.net >= plain.net - 1e-6 && bagged.hours < plain.hours - 0.25, `${bagged.hours} h with the bag, ${plain.hours} h without`);
	const home = r => r.stops.filter(s => s.wharf && s.wharf.at === 'Iliya Island' && (s.loads || []).length).length;
	assert.ok(home(bagged) < home(plain));
});

test('the worker answers for the new planner, and the plan it found, remembered on the page, is the run laid', async () => {
	const { handleRequest } = await import('../js/barter-worker.js');
	const { rememberFound } = await import('../js/barter-solve.js');
	const msg = structuredClone({ id: 7, planner: 'new', opts: base, chains: all.filter(c => c.from !== 'land') });
	const out = handleRequest(msg);
	assert.equal(out.id, 7);
	assert.ok(!out.error, out.error);
	const best = out.result.best;
	assert.ok(best && best.ids.length && out.result.kept.ids);
	rememberFound(structuredClone(out.result.kept));
	const { cutOf, cutAt } = await import('../js/barter-short.js');
	// Ticked as the tab ticks them: whole climbs, and climbs cut short by their cut ids.
	const ticked = best.ids.map(id => { const { base: b, k } = cutOf(id); const c = all.find(x => x.id === b); return k >= 0 ? cutAt(c, k) : c; });
	assert.ok(ticked.every(Boolean));
	assert.equal(solveRun({ ...base, chosen: ticked }).net, best.run.net);
});

test('a chain taken off the plan found: the rest is never laid worse than afresh, and stays put while packing', async () => {
	const { newPropose, rememberFound } = await import('../js/barter-solve.js');
	const { cutOf, cutAt } = await import('../js/barter-short.js');
	const found = newPropose(base, all);
	rememberFound(found.kept);
	const picks = found.best.ids.map(id => { const { base: b, k } = cutOf(id); const c = all.find(x => x.id === b); return k >= 0 ? cutAt(c, k) : c; });
	assert.ok(picks.length >= 2, 'the day has a chain to take off');
	for (const gone of picks) {
		const left = picks.filter(c => c !== gone);
		const hand = solveRun({ ...base, chosen: left, byHand: true });
		assert.ok(hand.net >= solveRun({ ...base, chosen: left }).net, 'no worse than the lay from nothing');
		assert.deepEqual(isles(solveRun({ ...base, chosen: [...left].reverse(), byHand: true })), isles(hand), 'the same plan, whatever the order of the ticks');
	}
});

test('the plan found is the plan laid whatever order the chains come in: the sailor ticking the list does not move it', async () => {
	const { newPropose, rememberFound } = await import('../js/barter-solve.js');
	const { cutOf, cutAt } = await import('../js/barter-short.js');
	const aim = { kind: 'fill', targets: { 1: 40, 2: 40, 3: 40, 4: 40, 5: 20, 6: 20 }, held: Object.entries({ ...stock, ...dock }) };
	// Floors, as a stock's presets have them: the keys follow the chains' order.
	const opts = { ...base, aim, orders: { ...PLAIN_ORDERS, floors: { 3: 1, 4: 1, 5: 1 } } };
	const found = newPropose(opts, all);
	rememberFound(found.kept);
	const picks = found.best.ids.map(id => { const { base: b, k } = cutOf(id); const c = all.find(x => x.id === b); return k >= 0 ? cutAt(c, k) : c; });
	assert.ok(picks.length > 1 && picks.every(Boolean));
	// The search's day is built in the order of its picks, the page's in the order of the board.
	const trips = run => run.stops.filter(x => x.npcId).map(x => [x.npcId, x.times]);
	assert.deepEqual(trips(solveRun({ ...opts, chosen: [...picks].reverse() })), trips(solveRun({ ...opts, chosen: picks })));
	assert.deepEqual(trips(solveRun({ ...opts, chosen: picks })), trips(found.best.run));
});

test('goods ticked aboard that the plan found loads at a later call are not loaded again, and every climb still reaches its top', async () => {
	const { newPropose, rememberFound } = await import('../js/barter-solve.js');
	const { cutOf, cutAt } = await import('../js/barter-short.js');
	const found = newPropose(base, all);
	rememberFound(found.kept);
	const picks = found.best.ids.map(id => { const { base: b, k } = cutOf(id); const c = all.find(x => x.id === b); return k >= 0 ? cutAt(c, k) : c; });
	const later = found.kept.plan.visits.slice(1).find(v => v.load && Object.keys(v.load).some(g => !(found.kept.plan.load || {})[g]));
	assert.ok(later, 'a good the plan loads at a later call');
	const g = Object.keys(later.load).find(x => !(found.kept.plan.load || {})[x]), n = later.load[g];
	// Ticked aboard before casting off, as an earlier proposal had it.
	const run = solveRun({ ...base, chosen: picks, stock: { ...stock, [g]: (stock[g] || 0) + n }, dock: { ...dock, [g]: dock[g] - n } });
	const loaded = [...run.loaded, ...run.stops.flatMap(s => s.loads || [])].filter(l => l.item === g).reduce((a, l) => a + l.n, 0);
	assert.equal(loaded, 0, `${g} loaded again`);
	const tops = run.stops.filter(s => s.npcId && s.level === 7);
	assert.ok(tops.length >= found.best.run.stops.filter(s => s.npcId && s.level === 7).length, 'every climb still reaches its top');
});

test('the plan found survives a reload, and a later search of the same day does not move the plan being packed', async () => {
	const { newPropose, rememberFound, foundFor } = await import('../js/barter-solve.js');
	const { cutOf, cutAt } = await import('../js/barter-short.js');
	const found = newPropose(base, all);
	const trips = run => run.stops.filter(x => x.npcId).map(x => [x.npcId, x.times]);
	const picks = found.best.ids.map(id => { const { base: b, k } = cutOf(id); const c = all.find(x => x.id === b); return k >= 0 ? cutAt(c, k) : c; });
	rememberFound(JSON.parse(JSON.stringify(found.kept)));
	const saved = foundFor(found.best.ids);
	assert.ok(saved);
	assert.deepEqual(trips(solveRun({ ...base, chosen: picks })), trips(found.best.run));
	// The same day asked again, its plan empty so a move would show.
	rememberFound({ ...saved, plan: { visits: [{ at: base.home }] } });
	assert.equal(foundFor(found.best.ids), saved);
	// Another day is another plan.
	const other = { ...saved, day: 'another day' };
	rememberFound(other);
	assert.equal(foundFor(found.best.ids), other);
});

test('the stock goal: the run proposed fills the stock -- each good to its level\'s target, as chainRun\'s fillOf counts it', async () => {
	const { newPropose } = await import('../js/barter-solve.js');
	const { fillOf } = await import('../js/barter-optimizer.js');
	const { levelOf } = await import('../js/barter.js');
	const targets = { 1: 40, 2: 40, 3: 40, 4: 40, 5: 20, 6: 20 };
	const held = Object.entries({ ...stock, ...dock });
	const aim = { kind: 'fill', targets, held };
	const found = newPropose({ ...base, aim }, all);
	assert.equal(found.best.kind, 'stock');
	// The study goes back with the answer: the day whole, and the trace.
	assert.equal(found.study.planner, 'new');
	assert.ok(found.study.instance.stations.length > 0 && found.study.instance.travel.matrix.length > 0);
	assert.ok(found.study.trace.some(e => e.k === 'round') && found.study.trace.some(e => e.k === 'step'));
	assert.deepEqual(found.study.ids, found.best.ids);
	JSON.stringify(found.study);
	assert.ok(found.best.value > 0, 'something filled');
	// The app's own count of the same run agrees.
	const app = fillOf(found.best.run, { targetOf: g => targets[levelOf(g)] || 0, held: new Map(held), stock });
	assert.ok(app >= found.best.value - 1e-6, `fillOf ${app} against ${found.best.value}`);
});

test('a run loaded at one port finishes at the storage asked for', () => {
	const velia = stashes.find(w => w.at === 'Velia');
	const run = solveRun({ ...base, prefer: velia });
	const last = run.stops[run.stops.length - 1];
	assert.ok(run.stops.some(s => s.npcId), 'the run sails');
	assert.equal(last.wharf && last.wharf.at, 'Velia', 'the last call is the storage asked for');
	assert.notEqual(base.start.name, 'Velia', 'and it is not where the run set out from');
});

test('a storage chosen to finish at is the only one called at besides home (ccjmne, #15)', () => {
	// He keeps everything at Iliya; the run dropped at Velia on the way.
	// Layout 1, four climbs from land goods to [Level 5] and up: left
	// alone it calls at Oquilla's Eye and Velia too.
	const iliya = stashes.find(w => w.at === 'Iliya Island');
	const d1 = boardData(combos.find(c => c.id === '1'), barterData, npcById);
	const land = chains(d1, {}, {}).filter(x => x.from === 'land' && x.top >= 5).slice(0, 4);
	const run = { chosen: land, stock: {}, dock: {}, hold: { free: 18000, deal: 25000, max: 30000 }, parley: { bar: 900000, perTrade: 10512 }, npcById, start: ports.find(p => p.name === 'Iliya Island'), stashes, pace: 'full', orders: { ...PLAIN_ORDERS, way: 'sea', sell: 5 } };
	const free = solveRun(run), pinned = solveRun({ ...run, prefer: iliya });
	const callsAt = r => r.stops.filter(s => s.wharf).map(s => s.wharf.at);
	assert.ok(callsAt(free).some(a => a !== 'Iliya Island'), `left alone the run calls elsewhere: ${callsAt(free)}`);
	assert.ok(callsAt(pinned).length >= 1);
	assert.deepEqual([...new Set(callsAt(pinned))], ['Iliya Island'], 'every call at the storage asked for');
	assert.ok(isles(pinned).length >= isles(free).length - 1, 'the run still sails its climbs');
});

test('the search weighs the quests the run takes in: none more left out, a shorter way with them, as much earned', async () => {
	// Liara, 2026-11-22: the quest stops went in after the islands were laid,
	// and her run went out to Nineshark early, back south, and to Candidum and
	// Oquilla's Eye at the very end.
	const { quests } = await import('../js/quests.js');
	const { layQuests } = await import('../js/quest-places.js');
	const { seaDist } = await import('../js/barter-route.js');
	const live = quests.filter(q => /daily|weekly/.test(q.repeat) && !q.monster);
	// What the tab posts (questLayer): plain data, for the worker too.
	const layer = { list: live.map(q => ({ id: q.id, at: q.at, ...(q.barters ? { barters: q.barters } : {}) })), lead: [], detour: 8000, forced: [], progress: {} };
	const way = run => {
		const pts = [base.start, ...run.stops.map(s => s.wharf || npcById.get(s.npcId))];
		const laid = layQuests(live, pts.map(p => ({ x: p.x, y: p.y })), { trades: [0, ...run.stops.map(s => s.times || 0)] });
		let len = 0;
		for (let k = 1; k < laid.route.length; k++) len += seaDist(laid.route[k - 1], laid.route[k]);
		return { len, off: laid.off.length };
	};
	const plain = solveRun({ ...base, byHand: true });
	const round = solveRun({ ...base, byHand: true, quests: layer });
	assert.ok(round.net >= plain.net * 0.999, `as much earned (${round.net} against ${plain.net})`);
	const a = way(round), b = way(plain);
	assert.ok(a.off <= b.off, 'no quest more left out');
	assert.ok(a.len < b.len - 1, `a shorter way with the quests in (${Math.round(a.len)} against ${Math.round(b.len)}): this board's plan zig-zags past them`);
	const chain = solveRun({ ...base, byHand: true, quests: layer, orders: { ...base.orders, way: 'chain' } });
	assert.deepEqual(isles(chain), isles(solveRun({ ...base, byHand: true, orders: { ...base.orders, way: 'chain' } })), 'the chain way is left as it is');
});

test('each stop costs its own exchange\'s Parley: a Crow Coin trade more than a trade for goods', () => {
	const coin = chosen[0].rungs[0];
	const dear = chosen.map(c => ({ ...c, rungs: c.rungs.map(r => (r === coin ? { ...r, parleyBase: 21650 } : r)) }));
	const run = solveRun({ ...base, chosen: dear });
	const rate = base.parley.perTrade / 14286;
	const at = run.stops.find(s => s.npcId === coin.npcId && s.times > 0);
	assert.ok(at, 'the dearer island is sailed');
	assert.equal(at.parley, at.times * Math.floor(21650 * rate));
	for (const s of run.stops.filter(x => x.npcId && x.times > 0 && x !== at)) assert.equal(s.parley, s.times * Math.floor((s.parleyBase || 14286) * rate));
});

test('a run ticked on another board does not seed this one: the same ticks lay the same run (the audit, 2026-12-27)', async () => {
	const { setupOf } = await import('../tools/rpit/setup.mjs');
	// A page of its own, that has laid nothing before.
	const { solveRun: alone } = await import('../js/barter-solve.js?alone');
	const tick = (id, lay = solveRun) => {
		const S = setupOf({ layout: id, start: 'Iliya Island', home: 'Iliya Island', hold: 4894, pace: 'fast', storage: 'auto', rations: false });
		const picked = S.app.chainsAll.filter(c => c.from === 'dock' && c.rungs.length >= 2).slice(0, 2);
		return lay({ ...S.app.opts, chosen: picked, bag: null, byHand: true });
	};
	const first = tick('13', alone);
	// Layout 16's two stored climbs, ticked first, laid layout 13's at 300M
	// where a page that had ticked nothing laid them at 200M.
	tick('16');
	const after = tick('13');
	assert.equal(after.net, first.net);
	assert.deepEqual(isles(after), isles(first));
});

test('a climb the hold\'s slots shut out says so, not "nothing to hand over" (the audit, 2026-12-27)', async () => {
	const { setupOf } = await import('../tools/rpit/setup.mjs');
	const { levelOf } = await import('../js/barter.js');
	const S = setupOf({ layout: '25', start: 'Velia', home: 'Velia', hold: 20000, pace: 'full', storage: 'auto', rations: false });
	// A stored [Level 4] to [Level 5] and up: each unit made takes a slot.
	const c = S.app.chainsAll.find(x => x.from === 'dock' && levelOf(x.rungs[0].give) === 4 && x.rungs.length >= 2);
	// One slot is enough for one unit at a time, and that is sailed.
	const one = solveRun({ ...S.app.opts, hold: { ...S.app.opts.hold, slots: 1 }, chosen: [c] });
	assert.equal(one.cut.length, 0);
	assert.ok(one.stops.filter(s => s.npcId).every(s => s.times === 1));
	// None to give at all: said.
	const run = solveRun({ ...S.app.opts, hold: { ...S.app.opts.hold, slots: 0.5 }, chosen: [c] });
	assert.equal(run.cut.length, 1);
	assert.equal(run.cut[0].why, 'slots');
});

test('a long run is asked of the worker, and what it answers is the run the page then lays without a search', async () => {
	const { layFor, askOf, memosOf, rememberFound, solveRun: page } = await import('../js/barter-solve.js?page');
	const worker = await import('../js/barter-solve.js?worker');
	const many = [];
	const on = new Set();
	for (const c of chains(d34, stock, dock).filter(x => x.from !== 'land').sort((a, b) => b.rungs.length - a.rungs.length)) {
		if (c.rungs.some(r => on.has(r.npcId))) continue;
		c.rungs.forEach(r => on.add(r.npcId));
		many.push(c);
	}
	assert.ok(on.size > 5, `${on.size} islands`);
	const opts = { ...base, chosen: many, byHand: true };
	const asked = askOf(opts);
	assert.equal(asked.long, true);
	assert.equal(askOf({ ...opts, chosen: many.slice(0, 1) }).long, false, 'one climb is laid between two frames');
	const { run, kept } = worker.layFor(structuredClone(opts), memosOf(asked.day));
	assert.ok(run.net > 0 && kept && kept.hand);
	rememberFound(structuredClone(kept));
	assert.equal(askOf(opts).long, false, 'and known, it is not asked again');
	const t = performance.now();
	const again = page(opts);
	assert.ok(performance.now() - t < 150);
	assert.equal(again.net, run.net);
	assert.deepEqual(isles(again), isles(run));
	void layFor;
});

test('a climb the hold does not carry whole is laid as far as it does: two trips of a Sailboat, not one unit each (ccjmne, 2026-12-27)', async () => {
	const { setupOf } = await import('../tools/rpit/setup.mjs');
	const S = setupOf({ layout: '13', start: 'Iliya Island', home: 'Iliya Island', hold: 4894, pace: 'fast', storage: 'auto', rations: false });
	const picked = S.app.chainsAll.filter(c => c.from === 'dock' && c.rungs.length >= 2).slice(0, 2);
	for (const seed of [1, 2, 3]) {
		const run = solveRun({ ...S.app.opts, chosen: picked, bag: null, seed });
		assert.ok(run.net >= 400e6, `${run.net / 1e6}M; 200M before, one [Level 7] a climb where the hold carries two`);
	}
});

test('without a worker the search answers from its starts alone, soon', async () => {
	const { newPropose } = await import('../js/barter-solve.js');
	const light = newPropose(base, all, { light: true }), full = newPropose(base, all);
	assert.ok(light.best && light.best.value > 0);
	assert.ok(full.best.value >= light.best.value - 1e-6);
});

test('a run ends at its wharf with nothing of it left in the hold: shortened, it still unloads (2026-12-27)', async () => {
	const { setupOf } = await import('../tools/rpit/setup.mjs');
	const { newPropose } = await import('../js/barter-solve.js');
	for (const layout of ['13', '16', '34', '7A']) {
		const S = setupOf({ layout, start: 'Iliya Island', home: 'Iliya Island', hold: 11500, pace: 'fast', storage: 'auto', rations: false });
		const targets = { 1: 40, 2: 40, 3: 40, 4: 40 }, held = Object.entries(S.app.opts.dock);
		const best = newPropose({ ...S.app.opts, orders: { ...S.app.opts.orders, sell: 5 }, aim: { kind: 'fill', targets, held } }, S.app.chainsAll).best;
		if (!best) continue;
		const last = best.run.stops[best.run.stops.length - 1];
		assert.ok(last.wharf, `layout ${layout} ends at ${last.npc}`);
		assert.deepEqual(best.run.kept.map(k => k.item), [], `layout ${layout}`);
	}
});

test('a floor counts what is held in every storage, as the wharf step lays its route from the hold alone', () => {
	// Every row ticked but one: the route is laid with no harbour to load
	// from, and everything else the sailor owns is still theirs.
	const aboard = { '[Level 4] Old Chest with Gold Coins': 6 };
	const one = chains(d34, aboard, {}).filter(c => c.item === '[Level 4] Old Chest with Gold Coins' && c.from !== 'land').slice(0, 1);
	const opts = { ...base, chosen: one, stock: aboard, dock: {}, orders: { ...base.orders, floors: { 4: 20 } } };
	assert.equal(isles(solveRun(opts)).length, 0, 'six held, twenty kept: nothing to trade');
	const rich = solveRun({ ...opts, owned: { '[Level 4] Old Chest with Gold Coins': 300 } });
	assert.ok(isles(rich).length > 0, 'three hundred held, twenty kept: the six aboard are traded');
});

test('the key a laying is kept by changes with everything the laying depends on', () => {
	const key = o => askOf({ ...base, byHand: true, ...o }).key, was = key({});
	assert.equal(key({}), was);
	assert.notEqual(key({ orders: { ...base.orders, sell: 5 } }), was, 'what a wharf sells');
	assert.notEqual(key({ orders: { ...base.orders, pause: { isle: 600, call: 600 } } }), was, 'the minutes a stop takes');
	assert.notEqual(key({ parley: { ...base.parley, rate: 0.9 } }), was, 'the Parley each island takes');
	assert.notEqual(key({ orders: { ...base.orders, landFrom: 'stock' } }), was, 'where the land goods come from');
	// The order the chains were ticked in is not a difference: the plan the
	// search found would be thrown away at every tick.
	assert.equal(key({ chosen: chosen.slice().reverse() }).replace(/^.*?"\[\[/, ''), was.replace(/^.*?"\[\[/, ''));
});

test('the floor that stops a climb is said with what is really held', () => {
	const good = '[Level 4] Old Chest with Gold Coins', one = all.filter(c => c.item === good).slice(0, 1);
	const run = solveRun({ ...base, chosen: one, stock: {}, dock: { [good]: 10 }, orders: { ...base.orders, floors: { 4: 10 } } });
	const cut = run.cut.find(c => c.why === 'floor');
	assert.ok(cut);
	assert.deepEqual([cut.floor, cut.owned], [10, 10]);
});

test('trips are moved on a run that calls at an island it deals nothing at', () => {
	for (const bar of [30000, 60000, 120000, 240000]) {
		const o = { ...base, parley: { ...base.parley, bar } }, run = solveRun(o);
		const keys = run.lots.map(l => l.map(k => run.order[k].id).sort().join('+')).reverse();
		assert.doesNotThrow(() => solveRun({ ...o, tripOrder: keys }));
	}
});

test('a bag never costs a day its earnings', () => {
	for (const way of ['chain', 'sea']) {
		const o = { ...base, orders: { ...base.orders, way } };
		const without = newPropose(o, chosen).best, withBag = newPropose({ ...o, bag: { free: 6900, slots: 42 } }, chosen).best;
		assert.ok(withBag.value >= without.value * 0.998, `${way}: ${withBag.value} < ${without.value}`);
	}
});

test('climbs the Parley does not pay for: no island is sailed to for nothing, nothing bought or loaded for one (2026-12-28)', () => {
	// The plan of a full bar, trimmed for a bar that pays for a few trades.
	const long = solveRun(base).laid, buys = { ...long.plan, buy: { ...(long.plan.buy || {}) } };
	for (const bar of [15000, 60000, 240000]) {
		const I = { ...long.instance, budgets: { P: bar, H: null } };
		const plan = trimLoads(I, buys), was = robustEval(I, buys).run, run = robustEval(I, plan).run;
		const idle = r => r.log.filter(e => e.kind === 'station' && !(e.a > 0)).length;
		assert.ok(idle(was) > 0, 'the case is one');
		assert.equal(idle(run), 0, `Parley ${bar}`);
		assert.equal(run.trades, was.trades, 'and the trades are the same');
		assert.ok(run.T < was.T, 'in less time');
		const takes = new Set(plan.visits.map(v => (I.stations.find(s => s.id === v.at) || {}).in));
		for (const g of Object.keys(plan.load || {})) assert.ok(takes.has(g), `${g} loaded for no island`);
	}
	const run = solveRun({ ...base, parley: { ...base.parley, bar: 60000 } });
	assert.ok(run.cut.some(c => c.why === 'parley'), 'the climbs left out say it was the Parley');
});

test('the shore goods kept go first and the rest is bought, in the same run (ccjmne, 2026-12-28)', () => {
	const c = chains(d34, {}, {}).filter(x => x.from === 'land' && x.top === 7)[0], one = c.rungs[0].giveN;
	const run = (own, stock, landFrom = 'buy') => solveRun({ ...base, stock: {}, dock: {}, chosen: [c], orders: { ...base.orders, landFrom }, prices: { [c.item]: { each: 1000, how: 'market', stock } }, land: new Map([[c.item, own]]) });
	const all = run(0, 1e7), wants = all.bought[0].n;
	assert.ok(wants >= one && !all.taken.length);
	const some = run(4, 1e7);
	assert.deepEqual([some.taken[0].n, some.taken[0].left, some.bought[0].n], [4, 0, wants - 4]);
	assert.equal(some.cost, (wants - 4) * 1000);
	assert.equal(some.trades, all.trades);
	const dry = run(one, 0);
	assert.ok(dry.trades > 0, 'none on the Market, one trade kept: it starts');
	assert.deepEqual([dry.bought, dry.cost, dry.taken[0].n], [[], 0, one]);
	const shop = run(one, 0, 'market');
	assert.equal(shop.trades, 0, 'told to buy it all, it cannot start');
	assert.deepEqual([shop.cut[0].why, shop.cut[0].listed, shop.cut[0].held], ['market', 0, one]);
	assert.ok(!run(one, 1e7, 'market').taken.length);
});
