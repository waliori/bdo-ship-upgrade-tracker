// One thing queued twice is made once.
//
// A sailor queues the four parts a Carrack is built from, and the Carrack:
// the parts were planned for their own builds and then again inside the
// ship, so the list asked for the materials of eight (ccjmne, 2026-12-28).

import test from 'node:test';
import assert from 'node:assert/strict';

import { plan, remainingCost } from '../js/planner.js';

const recipes = { Ship: { Hull: 1, Part: 1 }, Part: { Plank: 10 }, Big: { Ship: 1, Nail: 5 } };
const t = (item, qty = 1) => ({ id: item, item, qty });
const run = (targets, stock = {}) => plan({ stock, targets, recipes });

test('a part queued beside the ship that uses it is planned once, whichever is on top', () => {
	for (const targets of [[t('Part'), t('Ship')], [t('Ship'), t('Part')]]) {
		const p = run(targets);
		assert.deepEqual(p.missing, { Plank: 10, Hull: 1 });
		assert.equal(p.toCraft.Part, 1);
		assert.deepEqual(p.targets.map(x => x.item), targets.map(x => x.item), 'the queue keeps its order');
		// Each build still says all it waits for.
		assert.equal(p.targets.find(x => x.item === 'Part').missingUnits, 10);
		assert.equal(p.targets.find(x => x.item === 'Ship').missingUnits, 11);
	}
});

test('a part held covers its build and the ship, and the ship may be crafted with it', () => {
	const p = run([t('Ship'), t('Part')], { Part: 1 });
	assert.deepEqual(p.missing, { Hull: 1 });
	assert.equal(p.reserved.Part, 1);
	assert.deepEqual(p.reservedBy.Part.map(h => [h.targetId, h.via, h.qty]), [['Ship', 'Ship', 1]]);
	assert.equal(p.targets[1].tree.fromStock, 1);
});

test('a unit is shared once: two ships and one part queued still make two parts', () => {
	const p = run([t('Part'), t('Ship', 2)]);
	assert.equal(p.toCraft.Part, 2);
	assert.equal(p.missing.Plank, 20);
	assert.equal(run([t('Part', 3), t('Ship')]).toCraft.Part, 3);
});

test('two builds of the same thing are two, and a chain of ships is one chain', () => {
	assert.equal(plan({ recipes, targets: [{ id: 'a', item: 'Part', qty: 1 }, { id: 'b', item: 'Part', qty: 1 }] }).toCraft.Part, 2);
	const p = run([t('Big'), t('Ship'), t('Part')]);
	assert.deepEqual(p.missing, { Plank: 10, Hull: 1, Nail: 5 });
	assert.equal(p.targets[0].missingUnits, 16);
});

test('the bill of the ship still carries the part queued apart', () => {
	const ctx = { coins: { Plank: 3, Hull: 7 } };
	const p = run([t('Part'), t('Ship')]);
	assert.equal(remainingCost(p.targets[1].tree, ctx).coins, 37);
});
