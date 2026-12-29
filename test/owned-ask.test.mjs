// What the sailor sails with, and what the inventory says they hold.
//
// ccjmne sailed a Caravel the inventory did not hold, and the queue planned
// a second one from scratch without a word (2026-12-28).

import test from 'node:test';
import assert from 'node:assert/strict';

const store = await import('../js/state.js');
const { unrecorded } = await import('../js/ship.js');
const { readProfile } = await import('../js/profile-shape.js');

const HULL = 'Epheria Caravel';
const { partStats } = await import('../js/part_stats.js');
const part = Object.keys(partStats).find(p => p.startsWith('Epheria Caravel'));
const plus = `+10 ${part}`;
const set = (stock, profile) => store.adopt({ stock, targets: [], strategy: {}, profile });

test('the hull sailed and the parts the queue would make again are asked about', () => {
	set({}, { crewShip: HULL, fitted: { [HULL]: { cannon: plus } } });
	assert.deepEqual(unrecorded({ [plus]: 1 }), [HULL, plus]);
	assert.deepEqual(unrecorded({}), [HULL], 'a part nothing is making again is left alone');
	set({ [HULL]: 1, [plus]: 1 }, { crewShip: HULL, fitted: { [HULL]: { cannon: plus } } });
	assert.deepEqual(unrecorded({ [plus]: 1 }), []);
});

test('"Not yet" is kept with the save, and no hull chosen asks nothing', () => {
	set({}, { crewShip: HULL, notMine: [HULL] });
	assert.deepEqual(store.getProfile('notMine'), [HULL]);
	assert.deepEqual(unrecorded({ [HULL]: 1 }), []);
	set({}, {});
	assert.deepEqual(unrecorded({ [HULL]: 1 }), []);
	assert.deepEqual(readProfile({ notMine: [HULL, 3, ''] }).notMine, [HULL]);
});
