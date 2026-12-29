// A run recorded after the board was said refreshed: what it traded was
// traded on the board it cast off on.
//
// What can go wrong: the run's used attempts written onto the new board,
// whose islands have all their attempts, and the run logged under the
// new board's layout.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import * as store from '../js/state.js';
import * as game from '../js/barter_game.js';
import { useGame } from '../js/barter-layouts.js';
import { setCombos, setBarterData } from '../js/ui-state.js';
import { barterKey } from '../js/clock.js';
import { V } from '../js/barter/state.js';
import { boardNow, boardSig } from '../js/barter/board.js';
import { recordTrip, sailKey, stopKey, planOfSail } from '../js/barter/sail.js';
import { barterAction } from '../js/barter/actions.js';
import { matSig, noteMatUsed } from '../js/barter/material.js';

// A record leaves timers behind (the toast, the study's next try): the file
// is done when its tests are, not half a minute later.
test.after(() => { setTimeout(() => process.exit(process.exitCode || 0), 200); });

// The record's toast and its study, without a page or a server.
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
globalThis.document = { getElementById: () => ({ classList: { add() {}, remove() {} }, hidden: true, innerHTML: '' }), querySelector: () => null, querySelectorAll: () => [] };
const record = useGame(game);
setCombos(record);
setBarterData(JSON.parse(await readFile(new URL('../js/all_barter.json', import.meta.url), 'utf8')));

test('a run stranded by "Refreshed in game" is recorded on the board it sailed, not on the one read since', () => {
	const isle = 58958;
	const [A, B] = record.combos.filter(c => c.offers.some(o => o[0] === isle));
	const said = c => c.offers.map(o => ({ npcId: o[0], give: o[1], recv: o[3] }));
	V.board = { day: barterKey(), answers: said(A), own: false };
	assert.equal(boardNow().combo.id, A.id);
	const o = A.offers.find(x => x[0] === isle);
	const stop = { npcId: isle, npc: 'Biapin', give: o[1], giveN: 1, giveText: '1', item: o[3], recv: 2, recvMin: 2, recvMax: 2, recvText: '2', times: 3, parley: 1000, weightAfter: 0, level: 2, chain: 0 };
	V.port = 1002;
	// Cast off on A, as barter-sail writes it.
	V.sail = { key: sailKey(), port: 1002, done: [], seen: {}, got: {}, kept: [], stops: [stop, { ...stop, npcId: 58959 }], loaded: [], bagLoaded: [], bagFromHold: [], weightStart: 0, bought: [], cost: 0, goal: 'silver', layout: String(A.id), boardOf: boardSig() };
	V.sail.done.push(stopKey(stop, 0, V.sail.stops));
	// The board said refreshed, and the new one read before the run is recorded.
	barterAction('barter-board-clear', { dataset: {} }, () => {});
	V.board = { ...V.board, answers: said(B) };
	assert.equal(boardNow().combo.id, B.id);
	const on = V.sail;
	recordTrip(planOfSail(on), null, on);
	const runs = store.getProfile('runs', []);
	assert.equal(runs[runs.length - 1].layout, String(A.id), 'logged under the layout it sailed');
	assert.deepEqual(V.board.used || {}, {}, 'the new board keeps every attempt');
});

test('a material list cleared under a run does not take that run\'s attempts', () => {
	const said = { npcId: 58958, give: 'Pine Plywood', recv: 'Sea Crystal' };
	V.sail = null;
	V.matBoard = { day: barterKey(), answers: [said], on: [], used: {} };
	const stop = { npcId: 58958, give: said.give, item: said.recv, times: 2 };
	const on = { done: [stopKey(stop, 0, [stop])], matOf: matSig() };
	noteMatUsed({ stops: [stop] }, on);
	assert.deepEqual(V.matBoard.used, { 58958: 2 }, 'on its own list they count');
	V.sail = { goal: 'material', done: [], stops: [] };
	barterAction('barter-mat-clear', { dataset: {} }, () => {});
	V.matBoard.answers = [said];
	V.sail = null;
	noteMatUsed({ stops: [stop] }, on);
	assert.deepEqual(V.matBoard.used, {}, 'the new list keeps every attempt');
});

test('a run whose plan changed under it is gone on with, not only recorded or dropped', async () => {
	const { stranded, sailing, resumeRun } = await import('../js/barter/sail.js');
	V.goal = 'stock'; V.port = 1002; V.routes = { key: 'k', ids: ['a', 'b'] };
	const isle = id => ({ npcId: id, npc: 'X', give: '[Level 1] Naval Ration', giveN: 1, item: '[Level 2] Big Stone Slab', recv: 2, recvMin: 2, recvMax: 2, times: 1 });
	V.sail = { key: sailKey(), goal: 'stock', port: 1002, stops: [isle(58958), isle(58959)], done: ['n58958'], seen: {} };
	assert.ok(sailing() && !stranded());
	// A goal pressed to look, another harbour, a chain unticked.
	V.goal = 'silver'; V.port = 1001; V.routes = { key: 'k', ids: ['a'] };
	assert.ok(!sailing() && stranded());
	assert.equal(resumeRun(), true);
	assert.ok(sailing() && !stranded());
	assert.deepEqual([V.goal, V.port, V.sail.done.length], ['stock', 1002, 1]);
	V.sail = null;
});

test('a record undone brings the run back, its stops ticked', () => {
	const isle = 58958;
	const stop = { npcId: isle, npc: 'Biapin', give: '[Level 1] Naval Ration', giveN: 1, giveText: '1', item: '[Level 2] Big Stone Slab', recv: 2, recvMin: 2, recvMax: 2, recvText: '2', times: 3, parley: 1000, weightAfter: 0, level: 2, chain: 0 };
	V.goal = 'stock'; V.port = 1002;
	V.sail = { key: sailKey(), port: 1002, goal: 'stock', done: [], seen: {}, got: {}, kept: [], stops: [stop], loaded: [], bagLoaded: [], bagFromHold: [], weightStart: 0, bought: [], cost: 0, boardOf: boardSig() };
	V.sail.done.push(stopKey(stop, 0, V.sail.stops));
	const on = V.sail;
	recordTrip(planOfSail(on), null, on);
	assert.equal(V.sail, null);
	assert.equal(store.getView('barter').sail ?? null, null);
	store.undo();
	assert.deepEqual(store.getView('barter').sail.done, on.done, 'the run is there again');
});

// The run as it is sailed: skips, late ticks and Undo, on the hold itself.
const A = '[Level 1] Naval Ration', B = '[Level 2] Big Stone Slab', C = '[Level 3] Ancient Orders';
const deal = (npcId, give, item) => ({ npcId, npc: 'X', give, giveN: 1, giveText: '1', item, recv: 1, recvMin: 1, recvMax: 1, recvText: '1', times: 2, parley: 1000, weightAfter: 0, level: 2, chain: 0 });
async function afloat() {
	const view = await import('../js/barter/view.js');
	const flushView = () => { view.persist(); view.flushView(); };
	V.sail = null;
	for (const g of [A, B, C]) store.setStockAt(g, '', 0);
	store.setStockAt(A, '', 2);
	store.setStockAt(C, 'Velia', 0);
	V.goal = 'stock'; V.port = 1002; V.routes = { key: 'k', ids: [] };
	const stops = [deal(58958, A, B), deal(58959, B, C)];
	V.sail = { key: sailKey(), port: 1002, goal: 'stock', done: [], seen: {}, got: {}, kept: [], stops, loaded: [], bagLoaded: [], bagFromHold: [], weightStart: 0, bought: [], cost: 0, boardOf: boardSig() };
	flushView();
	const held = () => [A, B, C].map(g => store.stockAt(g, '') + store.stockAt(g, store.ABOARD));
	const tick = k => { const key = stopKey(stops[k], k, stops); V.sail.done = V.sail.done.includes(key) ? V.sail.done.filter(x => x !== key) : [...V.sail.done, key]; flushView(); };
	return { held, tick, stops, flushView };
}

test('one Undo takes back the tick with its goods', async () => {
	const { held, tick } = await afloat();
	tick(0);
	assert.deepEqual(held(), [0, 2, 0]);
	store.undo();
	assert.deepEqual(held(), [2, 0, 0]);
	assert.deepEqual(store.getView('barter').sail.done, [], 'the stop is no longer ticked');
	assert.equal(store.getView('barter').sail.stops.length, 2, 'the run itself stays');
	V.sail = null;
});

test('a stop ticked before the one that pays its goods makes none and loses none', async () => {
	const { held, tick, flushView } = await afloat();
	store.setStockAt(B, 'Velia', 5);
	tick(1);
	assert.equal(store.stockAt(B, 'Velia'), 5, 'the storage ashore is left alone');
	const n = store.getState().history.length;
	flushView();
	assert.equal(store.getState().history.length, n, 'what waits is not written again at every press');
	tick(0);
	assert.deepEqual(held(), [0, 0, 2]);
	assert.equal(store.stockAt(B, 'Velia'), 5);
	tick(0); tick(1);
	assert.deepEqual(held(), [2, 0, 0], 'both ticks taken back');
	store.setStockAt(B, 'Velia', 0);
	V.sail = null;
});

test('an island passed over is still passed over after a reload', async () => {
	const { stops, flushView } = await afloat();
	V.sail.skipped = [stopKey(stops[0], 0, stops)];
	flushView();
	assert.deepEqual(store.getView('barter').sail.skipped, V.sail.skipped);
	assert.ok(V.skipped.has(stopKey(stops[0], 0, stops)));
	assert.equal(planOfSail(V.sail).stops[1].times, 0, 'nothing to hand over at the next');
	V.sail = null;
	assert.equal(V.skipped.size, 0, 'the skips go with the run');
});

test('everything put back takes the rewards of the quests handed in on the way', async () => {
	const { claimOn, abandonRun } = await import('../js/barter/sail.js');
	const { quests } = await import('../js/quests.js');
	const { rewardOf } = await import('../js/screen-quests.js');
	const q = quests.find(x => { const r = rewardOf(x); return r && Object.keys(r).length; });
	await afloat();
	const [item] = Object.keys(rewardOf(q)), before = store.getStock(item);
	claimOn(V.sail, [q], 'x');
	assert.ok(store.getStock(item) > before);
	abandonRun('back');
	assert.equal(store.getStock(item), before);
	assert.ok(!(q.id in (store.getProfile('questsDone', {}) || {})));
});

test('goods the hold lacked and a storage gave go back to that storage, not into the hold (2026-12-28)', async () => {
	const { held, tick } = await afloat();
	store.setStockAt(A, '', 0);
	store.setStockAt(A, 'Velia', 3);
	store.setStockAt(A, 'Iliya Island', 2);
	tick(0);
	const ashore = () => ['Velia', 'Iliya Island'].map(t => store.stockAt(A, t));
	assert.equal(ashore()[0] + ashore()[1], 3, 'two handed over, off the storages');
	tick(0);
	assert.deepEqual([held()[0], ...ashore()], [0, 3, 2]);
	V.sail = null;
	for (const t of ['Velia', 'Iliya Island']) store.setStockAt(A, t, 0);
});

test('nothing to do on the way, nothing to cast off for', async () => {
	const { canCastOff } = await import('../js/barter/sail.js');
	const home = { wharf: { at: 'Velia', name: 'x' }, dropped: [] };
	V.shownPlan = { stops: [home] };
	assert.equal(canCastOff(), false);
	V.shownPlan = { stops: [{ npcId: 58958, times: 1 }, home] };
	assert.equal(canCastOff(), true);
	V.shownPlan = { stops: [{ quest: true, quests: [] }, home] };
	assert.equal(canCastOff(), true, 'a quest is reason enough');
	V.shownPlan = { rough: true, stops: [{ npcId: 58958 }] };
	assert.equal(canCastOff(), false);
	V.shownPlan = null;
});

test('goods packed for a board since refreshed are not the next run\'s to put back (2026-12-28)', async () => {
	const { packApply } = await import('../js/barter/packing.js');
	const good = '[Level 1] Fertile Soil', from = { id: 1002, name: 'Iliya Island' };
	V.sail = null; V.goal = 'silver';
	V.board = { day: barterKey(), answers: [], own: false, fresh: true, freshAt: 1 };
	V.packLog = { delta: {}, moves: [] };
	store.setStockAt(good, from.name, 20);
	packApply([{ key: `l|${good}`, item: good, n: 5 }], true, from);
	packApply([{ key: `l|${good}`, item: good, n: 2 }], true, from);
	assert.equal(V.packLog.moves.reduce((a, m) => a + m.n, 0), 7, 'one board, one log');
	barterAction('barter-board-clear', { dataset: {} }, () => {});
	packApply([{ key: `l|${good}`, item: good, n: 3 }], true, from);
	assert.equal(V.packLog.moves.reduce((a, m) => a + m.n, 0), 3, 'only what was packed for this board');
});

test('a good taken off the pile and bought besides: each row its own tick, bought once, and Undo takes the note back too (2026-12-28)', async () => {
	const { packApply, packedNow, packingOf, boughtHere } = await import('../js/barter/packing.js');
	const good = 'Copper Ingot', from = { id: 1002, name: 'Iliya Island' }, silver = () => store.getStock('Silver');
	V.sail = null; V.packLog = { delta: {}, moves: [] };
	const isle = 58958, combo = record.combos.find(c => c.offers.some(o => o[0] === isle));
	V.board = { day: barterKey(), answers: combo.offers.map(o => ({ npcId: o[0], give: o[1], recv: o[3] })), own: false };
	store.setStock(good, 40); store.setStock('Silver', 1e6);
	const plan = { stops: [], taken: [{ item: good, n: 40, left: 0 }], bought: [{ item: good, n: 60, each: 100, total: 6000, how: 'market' }] };
	const p = packingOf(plan, from, []), [buy] = p.market, [own] = p.storage;
	packApply([own], true, from);
	assert.ok(packedNow(own) && !packedNow(buy), 'the pile aboard is not the purchase');
	packApply([buy], true, from);
	assert.deepEqual([store.getStock(good), store.stockAt(good, store.ABOARD), silver(), boughtHere(good)], [100, 100, 994000, 60]);
	assert.ok(packedNow(own) && packedNow(buy));
	packApply([own], false, from);
	assert.ok(!packedNow(own) && packedNow(buy), 'the pile put back, the purchase stays');
	store.undo(); store.undo();
	assert.deepEqual([store.getStock(good), silver()], [40, 1e6]);
	const { packLog } = store.getView('barter') || {};
	assert.equal(((packLog || {}).delta || {})[good] || 0, 0, 'and the note went with it');
});
