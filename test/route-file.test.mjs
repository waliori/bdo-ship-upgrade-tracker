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
