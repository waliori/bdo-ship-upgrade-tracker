// What the day is for, changed: the chains the search ticked for the last
// purpose are the search's to tick again.
//
// What can go wrong: a goal changed and the old goal's chains sailed; the
// sailor's own ticks taken from them.

import test from 'node:test';
import assert from 'node:assert/strict';

import { V } from '../js/barter/state.js';
import { barterAction } from '../js/barter/actions.js';

const set = ids => { V.sail = null; V.proposed = { ...V.proposed, best: { ids: ['a', 'b'] } }; V.routes = { key: 'today', ids }; V.routesAuto = ''; V.goal = 'stock'; };
const press = (act, data = {}, value = '') => { try { barterAction(act, { dataset: data, value, getAttribute: () => null }, () => {}); } catch { /* drawing, without a page */ } };

test('a goal changed gives the search its own ticks back, and leaves the sailor theirs', () => {
	for (const [act, data, value] of [['barter-goal', { id: 'silver' }], ['barter-hours', {}, '2'], ['barter-way', {}, 'sea'], ['barter-port', {}, '1002'], ['barter-vouchers', {}, 'keep']]) {
		set(['b', 'a']);
		press(act, data, value);
		assert.equal(V.routesAuto, 'today', `${act}: the search's ticks`);
		set(['a', 'c']);
		press(act, data, value);
		assert.equal(V.routesAuto, '', `${act}: ticked by hand`);
	}
});
