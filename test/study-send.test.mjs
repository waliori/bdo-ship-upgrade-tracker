// The page's study sends (js/barter/study.js): what the server has not
// confirmed stays in the box and goes again, the study before the run's
// outcome. An outcome under a study the server never got is answered 404 --
// a sailor's runs on 2026-12-01/02 were lost so.
//
// Under node the box is the page's memory; the one on disk is IndexedDB's.

import test from 'node:test';
import assert from 'node:assert/strict';

const had = new Set(), calls = [];
let unread = 0;
let answer = () => 200;
globalThis.fetch = async (url, init) => {
	const gz = init.headers['Content-Encoding'] === 'gzip';
	const stream = gz ? init.body.stream().pipeThrough(new DecompressionStream('gzip')) : init.body.stream();
	const body = JSON.parse(await new Response(stream).text());
	const status = answer(url);
	calls.push({ url, gz, status, body });
	if (!status) throw new TypeError('Failed to fetch');
	if (status === 200 && url === '/api/study') had.add(body.id);
	unread++;
	return { status, ok: status === 200, arrayBuffer: async () => { unread--; return new ArrayBuffer(0); } };
};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
console.warn = () => {};
const { noteLaid, noteSailed } = await import('../js/barter/study.js');
const until = async (f, what) => {
	for (let i = 0; i < 400; i++) { if (f()) return; await new Promise(r => setTimeout(r, 10)); }
	assert.fail(what);
};
const laid = () => noteLaid({ edited: true, planner: 'new', instance: {} }, null);

test('a study lost on the way goes before the outcome, which waits for it', async () => {
	calls.length = 0;
	answer = () => 0;
	const id = laid();
	await until(() => calls.length >= 2, 'tried with keepalive and without');
	noteSailed(id, { partial: true, done: 1 });
	await until(() => calls.length >= 4, 'tried again, the other way');
	assert.ok(calls.every(c => c.url === '/api/study'), 'no outcome ahead of its study');
	assert.ok(calls[0].gz && !calls[2].gz);
	answer = url => (url === '/api/study' || had.has(id) ? 200 : 404);
	noteSailed(id, { partial: false, done: 2 });
	await until(() => calls.some(c => c.url.endsWith('/sailed') && c.status === 200), 'the outcome arrives');
	assert.ok(had.has(id));
	const out = calls.filter(c => c.url.endsWith('/sailed'));
	assert.deepEqual(out.map(c => c.body.done), [2], 'the record alone, in the place of the tick before it');
	const n = calls.length;
	noteSailed(id, { partial: true, done: 3 });
	await until(() => calls.length > n, 'the next');
	await new Promise(r => setTimeout(r, 50));
	assert.equal(calls.length, n + 1, 'nothing confirmed goes twice');
});

test('a server in trouble is tried again by itself', async () => {
	calls.length = 0;
	let first = true;
	answer = () => { if (first) { first = false; return 503; } return 200; };
	const id = laid();
	for (let i = 0; i < 800 && !had.has(id); i++) await new Promise(r => setTimeout(r, 10));
	assert.deepEqual(calls.map(c => c.status), [503, 200]);
});

// Chrome holds a keepalive request's size against the page's 64 KiB until
// its answer is read: ten of 21 KB on the live site, three sent, seven refused.
test('every answer is read to the end', () => {
	assert.ok(calls.length);
	assert.equal(unread, 0);
});
