// The page's study sends (js/barter/study.js): a study the server never
// got goes again before the run's outcome, or the outcome is answered 404
// and lost -- a sailor's two runs on 2026-12-01/02 were, every tick.

import test from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
let failStudy = 2;
globalThis.fetch = async (path, init) => {
	calls.push({ path, keepalive: init.keepalive });
	if (path === '/api/study' && failStudy > 0) { failStudy--; throw new TypeError('Failed to fetch'); }
	return { ok: true };
};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { noteLaid, noteSailed } = await import('../js/barter/study.js');
const idle = () => new Promise(r => setTimeout(r, 300));

test('a laid study lost on the way is sent again before the outcome, once', async () => {
	console.warn = () => {};
	const id = noteLaid({ edited: true, planner: 'new', instance: {} }, null);
	await idle();
	// The first try failed twice: with keepalive and the ordinary way.
	failStudy = 0;
	assert.deepEqual(calls.map(c => c.path), ['/api/study', '/api/study']);
	noteSailed(id, { partial: true });
	await idle();
	assert.deepEqual(calls.slice(2).map(c => c.path), ['/api/study', `/api/study/${id}/sailed`]);
	noteSailed(id, { partial: true });
	await idle();
	assert.deepEqual(calls.slice(4).map(c => c.path), [`/api/study/${id}/sailed`]);
});
