// What an audit of the player's own data turned up (2026-12-28): each of
// these failed before.

import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
	store: new Map(),
	getItem(k) { return this.store.has(k) ? this.store.get(k) : null; },
	setItem(k, v) { this.store.set(k, String(v)); },
	removeItem(k) { this.store.delete(k); }
};
globalThis.window = { addEventListener() {}, dispatchEvent() { return true; } };
globalThis.document = { addEventListener() {}, visibilityState: 'visible' };

const store = await import('../js/state.js');
const { slimShape } = await import('../js/share.js');
const { oneEach } = await import('../js/quest-today.js');
const { quests } = await import('../js/quests.js');

test('a save read back is the save written, empty storage notes and all', () => {
	store.adopt({ stock: { Steel: 5, 'Zinc Ingot': 2 }, targets: [], strategy: {}, profile: { stash: { Steel: { Velia: 5 }, 'Zinc Ingot': { Velia: 2 } } } });
	store.setStock('Zinc Ingot', 0);
	store.flush();
	const was = JSON.stringify(store.saveShape());
	store.init();
	assert.equal(JSON.stringify(store.saveShape()), was);
});

test('a copy taken in holds no more ashore than there is, and only counts that can be', () => {
	store.adopt({ stock: { Steel: 2, 'Zinc Ingot': Infinity }, targets: [{ item: 'Steel', qty: Infinity }], strategy: {}, profile: { stash: { Steel: { Velia: 50 } } } });
	assert.equal(store.getProfile('stash').Steel.Velia, 2);
	assert.ok(Number.isSafeInteger(store.getStock('Zinc Ingot')));
	assert.ok(Number.isSafeInteger(store.getTargets()[0].qty));
	store.adopt({ stock: [4, 5], targets: [], strategy: {} });
	assert.deepEqual(store.getAllStock(), {});
});

test('a plan shared leaves the sailor\'s own records out', () => {
	const own = { questsDone: { a: 'x' }, questProgress: {}, questGave: {}, tally: { runs: 1 }, special: {}, measured: {}, shipPace: {}, boardLog: [] };
	assert.deepEqual(Object.keys(slimShape({ stock: {}, profile: { ...own, crewShip: 'Epheria Caravel' } }).profile), ['crewShip']);
});

test('the good handed to a quest last time is remembered', () => {
	store.adopt({ stock: {}, targets: [], strategy: {}, profile: { questGave: { support: '[Level 3] Old Hourglass' } } });
	assert.deepEqual(store.getProfile('questGave'), { support: '[Level 3] Old Hourglass' });
});

test('of a set the game gives one a day of, one is ticked, and none once the day is spent', () => {
	const hunts = quests.filter(q => q.group);
	assert.ok(hunts.length > 1);
	assert.equal(oneEach(quests).filter(q => q.group).length, new Set(hunts.map(q => q.group)).size);
	assert.equal(oneEach(hunts.slice(1), q => q === hunts[0], quests).filter(q => q.group === hunts[0].group).length, 0);
	assert.equal(oneEach(quests).filter(q => !q.group).length, quests.filter(q => !q.group).length);
});

test('attempts are counted whatever language their label was kept in', async () => {
	const { attemptsFor } = await import('../js/screen-workshop.js');
	const base = 'Epheria Caravel: Brass Figurehead', stone = 'Tidal Black Stone';
	store.adopt({ stock: { [stone]: 100, [base]: 1 }, targets: [], strategy: {}, profile: {} });
	store.applyDelta({ [stone]: -2, [base]: -1, [`+1 ${base}`]: 1 }, 'enhance', `${base} a atteint +1`);
	store.applyDelta({ [stone]: -3 }, 'enhance', `Tentative ratée à +2 ${base}`);
	store.applyDelta({ [`+1 ${base}`]: -1, [base]: 1, [stone]: -1 }, 'enhance', `${base} est tombée à +0`);
	assert.deepEqual(attemptsFor(base, stone), { won: 1, lost: 2, stones: 6 });
});
