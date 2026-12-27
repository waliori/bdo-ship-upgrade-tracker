// The service worker never files one deploy's code into another's cache.
//
// sw.js runs here in a bare context with fetch and the caches played by
// hand: a page that came from the network naming a newer deploy than
// this worker's must not leave its modules in this worker's cache, or an
// offline start finds half of one deploy and half of the other.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function worker(build) {
	const filed = [];
	const ctx = {
		self: { addEventListener() {}, registration: { waiting: null }, clients: {} },
		location: { origin: 'http://x' },
		caches: {
			open: async () => ({ put: async req => { filed.push(typeof req === 'string' ? req : req.url); } }),
			match: async () => undefined,
			keys: async () => []
		},
		fetch: async req => new Response('x', { status: 200, headers: { 'X-Build': build(req.url) } }),
		Response, Request, URL, setTimeout, clearTimeout, Promise, Map
	};
	vm.createContext(ctx);
	vm.runInContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8').replace("'__BUILD__'", "'old'"), ctx);
	return { ctx, filed };
}

const settle = () => new Promise(r => setTimeout(r, 10));

test('a page from a newer deploy files nothing in the old deploy\'s cache', async () => {
	const { ctx, filed } = worker(() => 'new');
	await ctx.navigate({ request: { url: 'http://x/', mode: 'navigate' }, resultingClientId: 'page' });
	await ctx.code({ url: 'http://x/js/ui.js' }, vm.runInContext("modes.get('page')", ctx));
	await settle();
	assert.equal(vm.runInContext("modes.get('page')", ctx), 'other');
	assert.deepEqual(filed, []);
});

test('the same deploy is still filed on the way past', async () => {
	const { ctx, filed } = worker(() => 'old');
	await ctx.navigate({ request: { url: 'http://x/', mode: 'navigate' }, resultingClientId: 'page' });
	await ctx.code({ url: 'http://x/js/ui.js' }, vm.runInContext("modes.get('page')", ctx));
	await settle();
	assert.deepEqual(filed, ['http://x/', 'http://x/js/ui.js']);
});
