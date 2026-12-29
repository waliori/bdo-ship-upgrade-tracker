// A route written to a file and read back is the same route: the calls
// threaded between the islands keep what they are for.

import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage ??= { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => delete mem[k] };

test('a route file keeps its own stops, ration calls, fetches and quests', async () => {
	const { mv } = await import('../js/map/state.js');
	const R = await import('../js/map/route.js');
	const { npcById } = await import('../js/barter_npcs.js');
	mv.stops = [...npcById.keys()].slice(0, 3);
	mv.stopsPick = mv.mapPick || '';
	mv.runStash = R.readStash([
		[1, 'Iliya Island', '', 100, 200, [], 0, 0, [], 'own'],
		[2, 'Velia', '', 300, 400, [], 0, 0, [], 'rations'],
		[3, 'Port Epheria', '', 500, 600, [], 0, 0, ['margoria'], 'fetch']
	]);
	const shape = () => mv.runStash.map(c => [c.i, c.own, c.rations, c.fetch, c.quests]);
	const before = shape();
	const file = R.exportRoute();
	mv.stops = []; mv.runStash = [];
	R.importRoute(file);
	assert.deepEqual(shape(), before);
});

test('the trades and the goods of a hand-made route survive a file, a link and a kept name', async () => {
	const { mv } = await import('../js/map/state.js');
	const R = await import('../js/map/route.js');
	const { npcById } = await import('../js/barter_npcs.js');
	const A = '[Level 4] Panacea', B = '[Level 5] Golden Fish Scale';
	const ids = [...npcById.keys()].slice(0, 2);
	const set = () => {
		mv.stops = [...ids]; mv.stopsPick = mv.mapPick || '';
		mv.runTrades = R.readTrades([[ids[0], A, '1', B, '1', 1, 1, 4]]);
		mv.runStash = R.readStash([[1, 'Iliya Island', '', 100, 200, [[A, 3]], 0, 0, [], 'own', [[B, 2]]]]);
	};
	const shape = () => JSON.stringify([mv.runTrades, mv.runStash.map(c => [c.drops, c.takes])]);
	set();
	const want = shape();
	assert.match(want, /"times":4/);
	const file = R.exportRoute();
	mv.stops = []; mv.runTrades = {}; mv.runStash = [];
	R.importRoute(file);
	assert.equal(shape(), want, 'the file');
	set();
	const link = JSON.parse(JSON.stringify(R.routeObject()));
	mv.stops = []; mv.runTrades = {}; mv.runStash = [];
	R.applyMapObject(link);
	assert.equal(shape(), want, 'the link');
	assert.equal(JSON.stringify(R.readStash(R.stashRowsOf(mv.runStash))), JSON.stringify(mv.runStash), 'the browser\'s own copy');
});

test('a file from before 1.7.4 gives the sailor back their own stops', async () => {
	const { mv } = await import('../js/map/state.js');
	const R = await import('../js/map/route.js');
	const { npcById } = await import('../js/barter_npcs.js');
	const call = { after: 0, at: 'Velia', x: 68885, y: 68455, sells: 0, silver: 0 };
	R.importRoute(JSON.stringify({ kind: 'barter-route', stops: [{ npc: [...npcById.keys()][0] }], calls: [{ ...call, name: 'Croix', leaves: [] }, { ...call, name: 'Dario', leaves: [{ item: '[Level 4] Panacea', n: 2 }] }] }));
	assert.deepEqual(mv.runStash.map(c => c.own), [true, false]);
});

test('a route file with nonsense in it is bounded, and one stop past sixty is said to be dropped', async () => {
	const R = await import('../js/map/route.js');
	const { mv } = await import('../js/map/state.js');
	const { reverseMapRoute } = await import('../js/map/actions.js');
	const { npcById } = await import('../js/barter_npcs.js');
	const ids = [...npcById.keys()];
	const trade = { give: '[Level 1] Naval Ration', giveText: '1', item: '[Level 2] Big Stone Slab', recvText: '2', recv: -5, giveN: -1e30, times: 1e300 };
	R.importRoute(JSON.stringify({ kind: 'barter-route', stops: [{ npc: ids[0], trade }], calls: [null, { after: 0, name: 'W', x: 1, y: 1, leaves: [null] }] }));
	assert.deepEqual([mv.runTrades[ids[0]].recv, mv.runTrades[ids[0]].giveN, mv.runTrades[ids[0]].times], [1, 1, 999]);
	assert.equal(mv.runStash.length, 1);
	const r = R.importRoute(JSON.stringify({ kind: 'barter-route', stops: ids.slice(0, 70).map(npc => ({ npc })) }));
	assert.deepEqual([r.stops, r.dropped], [60, 10]);
	// Two stops of the sailor's own between the same islands turn round too.
	const own = name => [1, name, 'Velia', 1, 1, [], 0, 0, [], 'own', []];
	mv.stops = ids.slice(0, 2);
	mv.runStash = R.readStash([own('First'), own('Second')]);
	const doc = globalThis.document;
	globalThis.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
	reverseMapRoute();
	globalThis.document = doc;
	assert.deepEqual(mv.runStash.map(c => c.name), ['Second', 'First']);
});

test('a 2-3 island counts whole goods, and a hand-made route is told from a planned run', async () => {
	const { mv } = await import('../js/map/state.js');
	const R = await import('../js/map/route.js');
	const { npcById } = await import('../js/barter_npcs.js');
	const [a, b] = [...npcById.keys()];
	const row = (id, recvText, recv, item = '[Level 3] Scout Binoculars') => [id, '[Level 2] Big Stone Slab', '1', item, recvText, recv, 1, 1];
	const t = R.readTrades([row(a, '2-3', 2.5), row(b, '90-200', 145, 'Crow Coin')]);
	assert.deepEqual([t[a].recv, t[b].recv], [2, 145], 'half a good was weighed in the hold (Liara, 2026-12-29)');
	assert.equal(R.readTrades([row(a, '2-3', 3)])[a].recv, 3, 'what the sailor said stays');
	// A run's link: a trade at every island and no stop of the sailor's own.
	const link = (x, w = []) => { R.applyMapObject({ r: [a, b], x, w }); return mv.planned; };
	const own = [0, 'Dario', 'Iliya Island', 1, 1, [], 0, 0, [], 'own', []];
	assert.equal(link([row(a, '2', 2), row(b, '2', 2)]), true);
	assert.equal(link([row(a, '2', 2)]), false);
	assert.equal(link([row(a, '2', 2), row(b, '2', 2)], [own]), false);
});
