// The client, driven in a real browser.
//
// Mostly the sync half, plus the few things about the app itself that
// only a rendered page can answer.
//
// Everything the server can be tested against is covered in
// sync.test.mjs; this covers what only the page can answer -- that the
// signed-out app is unchanged, that a signed-in one pushes what you
// type, that a second browser picks it up, and that two browsers editing
// the same account end at a question rather than at silent data loss.
//
// Discord is stood in for by minting the session cookie with the server's
// own signing code, exactly as sync.test.mjs does. Every line of client
// code past the redirect is the real one.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { RELEASE } from '../js/about.js';

// Wherever this machine keeps a Chrome. CHROME= overrides it.
const CHROME = [
	process.env.CHROME,
	'/opt/pw-browsers/chromium',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
	'/etc/profiles/per-user/' + (process.env.USER || '') + '/bin/google-chrome',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean).find(p => fs.existsSync(p));

// The bar the app is judged up by. It is drawn one of two ways -- a row
// of chips, or, on a phone, the one line that opens the sheet -- and
// either of them means the shell has rendered.
const POUCH_READY = '#pouch .pouch-item, #pouch .pouch-peek';

// Nothing to drive. These are the only tests that need a browser, so a
// machine without one should report them skipped and let the rest of the
// suite speak -- not fail with a puppeteer stack trace.
if (!CHROME) {
	test('the browser tests need a Chrome -- set CHROME=/path/to/chrome', { skip: true }, () => {});
	process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sail-browser-'));

process.env.NODE_ENV = 'test';
process.env.DISCORD_CLIENT_ID = 'test-client';
process.env.DISCORD_CLIENT_SECRET = 'test-secret';
process.env.TURSO_DATABASE_URL = `file:${path.join(dir, 'tracker.db')}`;
process.env.SESSION_SECRET = 'test-secret-key-for-signing-sessions';

// Market prices from a recorded answer, never the live Market, so a run
// plans the same on any day (see server/market.js).
process.env.MARKET_FIXTURE = new URL('./fixtures/market.json', import.meta.url).href;
const app = (await import('../server.js')).default;
const { startSession } = await import('../server/session.js');
const { upsertUser, getSave } = await import('../server/db.js');

const server = app.listen(0);
await new Promise(resolve => server.once('listening', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const browser = await puppeteer.launch({
	executablePath: CHROME,
	args: ['--no-sandbox', '--disable-dev-shm-usage']
});

test.after(async () => {
	await browser.close();
	server.close();
	fs.rmSync(dir, { recursive: true, force: true });
});

/** The Set-Cookie the server would have written after a Discord callback. */
function sessionCookie(id) {
	const written = [];
	startSession({ append: (name, value) => written.push(value) }, id);
	const [pair] = written[0].split(';');
	const eq = pair.indexOf('=');
	return { name: pair.slice(0, eq), value: decodeURIComponent(pair.slice(eq + 1)) };
}

/**
 * A fresh page, optionally already signed in as `id`.
 *
 * Nothing off this machine is allowed to load. The web fonts and the
 * tour's CDN script are no part of what is being tested, and waiting on
 * them turns every page load into a timeout -- so every external request
 * is refused at the door and recorded, which is also how the sign-in
 * test sees where Discord would have been sent.
 */
async function open({ signedIn = null, hash = '', storage = null } = {}) {
	const context = await browser.createBrowserContext();
	const page = await context.newPage();
	const external = [];

	await page.setRequestInterception(true);
	page.on('request', req => {
		if (req.url().startsWith(base) || req.url().startsWith('data:')) return req.continue();
		external.push(req.url());
		req.abort().catch(() => { /* the page may already be gone */ });
	});
	page.on('pageerror', err => { throw err; });

	if (signedIn) {
		const c = sessionCookie(signedIn);
		await context.setCookie({ ...c, domain: '127.0.0.1', path: '/' });
	}

	// These pages model a player who has already seen the first-run tour
	// and read the release notes. While either is up the app deliberately
	// holds every push -- the tour's example data must never reach a save
	// -- so an auto-started one would wedge each sync test on a dialog
	// nobody is there to dismiss. This was invisible while the tour's
	// library came from a CDN this harness blocks; vendoring the library
	// made the tour actually start. The tests about the first run plant
	// their own storage and say what they expect.
	await page.evaluateOnNewDocument((planted, release) => {
		try {
			if (planted) {
				localStorage.clear();
				for (const [k, v] of Object.entries(planted)) localStorage.setItem(k, v);
				return;
			}
			localStorage.setItem('bdo_ship_upgrade-tour_completed', 'true');
			localStorage.setItem('bdo-tracker/release', release);
		} catch { /* then a dialog may open, and only those tests mind */ }
	}, storage, RELEASE);

	await page.goto(base + hash, { waitUntil: 'domcontentloaded' });
	await page.waitForSelector(POUCH_READY, { timeout: 15000 });
	return { page, context, external };
}

const chip = page => page.$eval('#account', el => el.textContent.trim()).catch(() => '');

/**
 * A fresh account, so no test can be disturbed by another's leftovers.
 *
 * They would be: a page being closed flushes any queued push, so a
 * context closed at the end of one test can land a write while the next
 * is already reading. Sharing an account across tests makes that a
 * flake; one account each makes it impossible.
 */
let accounts = 2000;
async function account(username = 'Captain') {
	const id = String(++accounts);
	await upsertUser({ id, username, avatar: null });
	return id;
}

/**
 * Wait until `id`'s stored save satisfies `check`.
 *
 * Pushes are debounced by a couple of seconds, so a fixed sleep here
 * would either be flaky or slow. Watching the database directly is both
 * exact and the thing the test actually cares about.
 */
async function storedUntil(id, check, what, timeout = 15000) {
	const deadline = Date.now() + timeout;
	for (;;) {
		const save = await getSave(id);
		if (save && check(JSON.parse(save.payload))) return save;
		if (Date.now() > deadline) assert.fail(`timed out waiting for ${what}`);
		await new Promise(r => setTimeout(r, 150));
	}
}

/** Wait for something, or fail saying what never happened. */
async function until(page, fn, what, timeout = 8000) {
	try {
		await page.waitForFunction(fn, { timeout, polling: 100 });
	} catch {
		assert.fail(`timed out waiting for ${what}`);
	}
}

const setStock = (page, item, qty) => page.evaluate(async (i, q) => {
	const store = await import('/js/state.js');
	store.setStock(i, q);
}, item, qty);

const readStock = (page, item) => page.evaluate(async i => {
	const store = await import('/js/state.js');
	return store.getStock(i);
}, item);

test('the pouch carries Sangpyeong Coins once a build wants them', async () => {
	const { page, context } = await open();

	const chips = () => page.$$eval('#pouch .pouch-k', els => els.map(e => e.textContent.trim()));

	// A Carrack has no use for them, so the bar does not carry them.
	assert.ok(!(await chips()).includes('Sangpyeong Coins'));

	// A Panokseon wants 300 Finely Polished Pine Plywood, and the only
	// recipe for that is 10 Sangpyeong Coins each.
	await page.evaluate(async () => {
		const store = await import('/js/state.js');
		store.addTarget('Panokseon', 1);
	});
	await until(page,
		() => [...document.querySelectorAll('#pouch .pouch-k')].some(e => e.textContent.trim() === 'Sangpyeong Coins'),
		'the Sangpyeong chip');

	const need = await page.$eval(
		'#pouch .pouch-item:has(.pouch-k)',
		() => {
			const chip = [...document.querySelectorAll('#pouch .pouch-item')]
				.find(el => el.querySelector('.pouch-k').textContent.trim() === 'Sangpyeong Coins');
			return chip.querySelector('.pouch-need').textContent.trim();
		}
	);
	assert.match(need, /3,000/);
	await context.close();
});

test('a toast is readable over an open dialog', async () => {
	// The answer to what you just did is usually raised from inside a
	// dialog -- "written to the game file", "could not reach the
	// clipboard" -- so a toast behind the dialog is an answer nobody
	// sees.
	const { page, context } = await open();

	await page.evaluate(async () => {
		const { openDialog, toast } = await import('/js/dialogs.js');
		openDialog('<h2>Something</h2><p>' + 'x'.repeat(400) + '</p>');
		toast('written');
	});
	await until(page, () => !document.getElementById('toast').hidden, 'the toast');

	const onTop = await page.evaluate(() => {
		const el = document.getElementById('toast');
		const b = el.getBoundingClientRect();
		const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
		return { covered: !el.contains(hit), text: el.textContent.trim(), tag: hit && hit.className };
	});
	assert.equal(onTop.text, 'written');
	assert.ok(!onTop.covered, `the dialog is over the toast (${onTop.tag})`);
	await context.close();
});

test('signed out, the app offers sign-in and nothing else changes', async () => {
	const { page, context } = await open();
	await until(page, () => document.querySelector('#account button'), 'the sign-in button');

	assert.match(await chip(page), /Sign in/);
	// The tracker itself is untouched: the pouch and tabs still render.
	assert.ok(await page.$(POUCH_READY));
	assert.ok(await page.$('#tabs'));
	await context.close();
});

test('the sign-in button goes to Discord, carrying where to come back to', async () => {
	const { page, context, external } = await open();
	await until(page, () => document.querySelector('#account button'), 'the sign-in button');

	// Follow the click for real. It leaves for /auth/discord, which
	// redirects on to discord.com -- and that is where the page's
	// interceptor stops it, so the test never depends on Discord being up.
	const started = page.waitForRequest(r => r.url().includes('/auth/discord?to='), { timeout: 8000 });
	await page.click('#account button');
	// The button asks first now; the dialog's Continue is the real door.
	await page.waitForSelector('#dialog [data-go]', { timeout: 8000 });
	await page.click('#dialog [data-go]');
	assert.match(new URL((await started).url()).search, /^\?to=%2F/);

	const deadline = Date.now() + 8000;
	while (!external.some(u => u.startsWith('https://discord.com/')) && Date.now() < deadline) {
		await new Promise(r => setTimeout(r, 100));
	}
	const sent = external.find(u => u.startsWith('https://discord.com/'));
	assert.ok(sent, 'the sign-in never reached Discord');

	const url = new URL(sent);
	assert.equal(url.origin + url.pathname, 'https://discord.com/oauth2/authorize');
	assert.equal(url.searchParams.get('scope'), 'identify');
	assert.equal(url.searchParams.get('client_id'), 'test-client');
	assert.ok(url.searchParams.get('state'), 'no CSRF state was sent');

	await context.close();
});

test('signing in pushes what is here, and a second browser adopts it', async () => {
	const id = await account();

	const first = await open({ signedIn: id });
	await until(first.page, () => document.querySelector('.account-chip.idle'), 'the first pull');
	assert.match(await chip(first.page), /Captain/);

	// Nothing stored yet, so this browser's copy becomes the first save.
	await setStock(first.page, 'Tidal Black Stone', 400);
	await storedUntil(id, s => s.stock['Tidal Black Stone'] === 400, 'the first push to land');
	await first.context.close();

	// A different browser, empty, signing into the same account: it takes
	// what is stored without needing to ask.
	const second = await open({ signedIn: id });
	await until(second.page, () => document.querySelector('.account-chip.idle'), 'the pull to settle');
	assert.equal(await readStock(second.page, 'Tidal Black Stone'), 400);
	await second.context.close();
});

test('a change on one browser reaches the other', async () => {
	const id = await account();
	const first = await open({ signedIn: id });
	await until(first.page, () => document.querySelector('.account-chip.idle'), 'the first pull');
	await setStock(first.page, 'Tidal Black Stone', 400);
	await storedUntil(id, s => s.stock['Tidal Black Stone'] === 400, 'the initial save');

	const second = await open({ signedIn: id });
	await until(second.page, () => document.querySelector('.account-chip.idle'), 'the second pull');

	await setStock(first.page, 'Tidal Black Stone', 555);
	await storedUntil(id, s => s.stock['Tidal Black Stone'] === 555, 'the push to land');

	// The other tab checks when it becomes visible again.
	await second.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await until(second.page, async () => {
		const store = await import('/js/state.js');
		return store.getStock('Tidal Black Stone') === 555;
	}, 'the other browser to pick the change up');

	await first.context.close();
	await second.context.close();
});

test('two browsers editing at once end at a question, not at lost data', async () => {
	const id = await account();
	const first = await open({ signedIn: id });
	await until(first.page, () => document.querySelector('.account-chip.idle'), 'the first pull');
	await setStock(first.page, 'Cobalt Ingot', 1);
	await storedUntil(id, s => s.stock['Cobalt Ingot'] === 1, 'the initial save');

	const second = await open({ signedIn: id });
	await until(second.page, () => document.querySelector('.account-chip.idle'), 'the second pull');

	// Both now hold the same revision. The first push wins; the second is
	// refused and must ask rather than overwrite.
	await setStock(first.page, 'Cobalt Ingot', 100);
	await storedUntil(id, s => s.stock['Cobalt Ingot'] === 100, 'the winning push');

	await setStock(second.page, 'Cobalt Ingot', 999);
	await until(second.page,
		() => document.querySelector('#dialog:not([hidden]) [data-keep-local]'),
		'the conflict dialog');

	assert.match(await second.page.$eval('#dialog', el => el.textContent), /Two copies of your inventory/);

	// Nothing was changed by merely asking.
	assert.equal(await readStock(second.page, 'Cobalt Ingot'), 999);

	// Keeping this browser's copy pushes it over the top of the other.
	await second.page.click('[data-keep-local]');
	await storedUntil(id, s => s.stock['Cobalt Ingot'] === 999, 'the resolved push to land');

	await first.context.close();
	await second.context.close();
});

test('the guided tour never syncs its example data', async () => {
	const id = await account();
	const mine = await open({ signedIn: id });
	await until(mine.page, () => document.querySelector('.account-chip.idle'), 'the first pull');
	await setStock(mine.page, 'Void Sea Crystal', 7);
	await storedUntil(id, s => s.stock['Void Sea Crystal'] === 7, 'the real inventory to save');

	// The tour swaps in worked-through data without saving it. Meanwhile
	// another device saves something. Neither the demo may be pushed, nor
	// may it be offered as "your copy" against what is stored.
	await mine.page.evaluate(async () => {
		const store = await import('/js/state.js');
		store.applyTransient(JSON.stringify({
			stock: { 'Void Sea Crystal': 99999, 'Moon Scale Plywood': 12345 },
			targets: [],
			strategy: {}
		}));
	});

	const other = await open({ signedIn: id });
	await until(other.page, () => document.querySelector('.account-chip.idle'), 'the other pull');
	await setStock(other.page, 'Void Sea Crystal', 8);
	await storedUntil(id, s => s.stock['Void Sea Crystal'] === 8, 'the other push');

	// A tab coming back into view pulls. During the tour it must not.
	await mine.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await new Promise(r => setTimeout(r, 4000));

	assert.equal(
		await mine.page.$eval('#dialog', el => el.hidden), true,
		'the tour was interrupted by a sync conflict'
	);
	const stored = JSON.parse((await getSave(id)).payload);
	assert.equal(stored.stock['Void Sea Crystal'], 8, 'the demo data was pushed');
	assert.ok(!('Moon Scale Plywood' in stored.stock), 'the demo data reached the server');

	await mine.context.close();
	await other.context.close();
});

test('taking the other copy is undoable', async () => {
	const id = await account();
	const mine = await open({ signedIn: id });
	await until(mine.page, () => document.querySelector('.account-chip.idle'), 'the first pull');

	await setStock(mine.page, 'Seaweed Stalk', 12);
	await storedUntil(id, s => s.stock['Seaweed Stalk'] === 12, 'the first push');

	// Another browser gets there first, so this one is offered the choice.
	const other = await open({ signedIn: id });
	await until(other.page, () => document.querySelector('.account-chip.idle'), 'the other pull');
	await setStock(other.page, 'Seaweed Stalk', 77);
	await storedUntil(id, s => s.stock['Seaweed Stalk'] === 77, 'the other push');

	await setStock(mine.page, 'Seaweed Stalk', 34);
	await until(mine.page,
		() => document.querySelector('#dialog:not([hidden]) [data-keep-remote]'),
		'the conflict dialog');

	await mine.page.click('[data-keep-remote]');
	await until(mine.page, async () => {
		const store = await import('/js/state.js');
		return store.getStock('Seaweed Stalk') === 77;
	}, 'the stored copy to be taken');

	// The copy that lost is one Undo away, which is the promise the
	// dialog makes.
	const back = await mine.page.evaluate(async () => {
		const store = await import('/js/state.js');
		store.undo();
		return store.getStock('Seaweed Stalk');
	});
	assert.equal(back, 34);

	await mine.context.close();
	await other.context.close();
});

/**
 * The tour points at things that are there, on a desk and on a phone.
 *
 * Worth a test because the way it breaks is silent: a renamed class
 * leaves the step pointing at nothing, and Driver.js answers a selector
 * that matches nothing by centring the popover -- which still reads as a
 * perfectly good tour to whoever wrote it. `.crew-ship` outlived the
 * markup it named by a week that way. And a phone breaks it a second
 * way: the element is in the page but not on the screen -- the tab row
 * is hidden there, the chart's panel folded -- or it is on the screen
 * under the step's own sheet.
 *
 * So the real tour is walked, Next by Next, and at every step that has
 * a target the highlighted element must be drawn, inside the screen,
 * and clear of the popover. Each step is given time to land: a repaint
 * behind a tab change is the tour's to recover from (it looks again),
 * and what is asserted is where it ends up.
 */
const FURNISHED = JSON.stringify({
	v: 2,
	stock: {
		'Violent Wave Plywood': 120,
		"Violent Sea Monster's Scale": 400,
		"Saltwater Crocodile's Scale": 400,
		"Violent Sea Monster's Bone": 300,
		'Starlight Hardener': 300,
		'Tidal Black Stone': 300,
		'+4 Epheria Carrack: Toro Sail': 1,
		'Crow Coin': 3000,
		Silver: 42000000
	},
	targets: [
		{ id: 'a', item: "Epheria Carrack: Advance (Chiro's Cannon)", qty: 1, active: true },
		{ id: 'b', item: "Epheria Carrack: Advance (Chiro's Sail)", qty: 1, active: true }
	],
	strategy: {},
	history: [],
	settings: {}
});

/** Where step `n` of the tour stands once it has settled, read in the page. */
const stepAt = (page, n) => page.evaluate(async want => {
	const wait = ms => new Promise(r => setTimeout(r, ms));
	let last = null;
	for (let t = 0; t < 60; t++) {
		await wait(150);
		const pop = document.querySelector('.driver-popover');
		const progress = pop && pop.querySelector('.driver-popover-progress-text');
		if (!progress || !progress.textContent.startsWith(`${want} `)) continue;
		const el = document.querySelector('.driver-active-element');
		const p = pop.getBoundingClientRect();
		const title = pop.querySelector('.driver-popover-title').textContent;
		if (!el || el.id === 'driver-dummy-element') {
			last = { title, centred: true };
			if (t > 6) return last;
			continue;
		}
		const r = el.getBoundingClientRect();
		// The part of the target on the screen, and how much of it the
		// popover is over.
		const top = Math.max(r.top, 0);
		const bottom = Math.min(r.bottom, window.innerHeight);
		const over = Math.max(0, Math.min(r.right, p.right) - Math.max(r.left, p.left))
			* Math.max(0, Math.min(bottom, p.bottom) - Math.max(top, p.top));
		last = {
			title,
			connected: el.isConnected,
			drawn: r.width > 0 && r.height > 0,
			onScreen: r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth,
			covered: over > 16,
			focusInside: pop.contains(document.activeElement)
		};
		if (last.connected && last.drawn && last.onScreen && !last.covered) return last;
	}
	return last;
}, n);

const VIEWPORTS = [
	['a wide screen', { width: 1440, height: 900 }],
	['a phone', { width: 390, height: 844, isMobile: true, hasTouch: true }]
];

for (const [where, size] of VIEWPORTS) {
	test(`every step of the guided tour shows its target, clear of the popover, on ${where}`, async () => {
		const mine = await open({
			storage: { 'bdo-tracker/v2': FURNISHED, 'bdo_ship_upgrade-tour_completed': 'true', 'bdo-tracker/release': RELEASE }
		});
		await mine.page.setViewport(size);
		// Let the icon mapping and the barter catalogue land, so a screen
		// is not measured while it is still filling in.
		await new Promise(r => setTimeout(r, 2500));
		await mine.page.evaluate(async () => {
			const { guidedTour } = await import('/js/guided-tour.js');
			await guidedTour.startTour();
		});
		const total = await mine.page.evaluate(async () => {
			const { guidedTour } = await import('/js/guided-tour.js');
			return guidedTour.list.length;
		});
		assert.ok(total >= 10 && total <= 15, `the tour is short: ${total} steps`);

		const wrong = [];
		let centred = 0;
		for (let n = 1; n <= total; n++) {
			const got = await stepAt(mine.page, n);
			if (!got) wrong.push(`step ${n} never came up`);
			else if (got.centred) centred += 1;
			else {
				for (const k of ['connected', 'drawn', 'onScreen']) if (!got[k]) wrong.push(`${n} ${got.title}: not ${k}`);
				if (got.covered) wrong.push(`${n} ${got.title}: the popover is over its target`);
				// A repaint under the step can drop the focus for a moment;
				// the tour hands it back within its half-second check, and that
				// return is what is asked of it.
				const back = got.focusInside || await mine.page.waitForFunction(() => {
					const pop = document.querySelector('.driver-popover');
					return !!pop && pop.contains(document.activeElement);
				}, { timeout: 2000, polling: 100 }).then(() => true, () => false);
				if (!back) wrong.push(`${n} ${got.title}: the focus is not in the popover`);
			}
			await mine.page.evaluate(() => document.querySelector('.driver-popover-next-btn').click());
		}
		assert.deepEqual(wrong, [], 'these steps do not show what they talk about');
		assert.equal(centred, 1, 'only the welcome stands in the middle of the screen');

		// Finished: the real save is on screen and on the disk, untouched.
		await new Promise(r => setTimeout(r, 1200));
		const after = await mine.page.evaluate(async () => {
			const store = await import('/js/state.js');
			return {
				up: !!document.querySelector('.driver-popover'),
				transient: store.isTransient(),
				plywood: store.getStock('Violent Wave Plywood'),
				valor: store.getTargets().some(t => t.id === 'demo-1'),
				disk: JSON.parse(localStorage.getItem('bdo-tracker/v2')).stock['Violent Sea Monster\'s Bone']
			};
		});
		assert.deepEqual(after, { up: false, transient: false, plywood: 120, valor: false, disk: 300 });
		await mine.context.close();
	});

	test(`closing the guided tour part-way puts the real save back, on ${where}`, async () => {
		const mine = await open({
			storage: { 'bdo-tracker/v2': FURNISHED, 'bdo_ship_upgrade-tour_completed': 'true', 'bdo-tracker/release': RELEASE },
			hash: '#inventory'
		});
		await mine.page.setViewport(size);
		await new Promise(r => setTimeout(r, 2000));
		await mine.page.evaluate(async () => {
			const { guidedTour } = await import('/js/guided-tour.js');
			await guidedTour.startTour();
		});
		// Into the Barter tab's Load step and the chart's panel, then away
		// with Escape -- the keyboard's way out. Keys go to the page in
		// front, so this one is brought there.
		await mine.page.bringToFront();
		for (let n = 1; n <= 11; n++) {
			await stepAt(mine.page, n);
			await mine.page.keyboard.press('ArrowRight');
		}
		const onMap = await stepAt(mine.page, 12);
		assert.ok(onMap, 'the arrow keys walk the tour');
		await mine.page.keyboard.press('Escape');
		await new Promise(r => setTimeout(r, 1200));
		const after = await mine.page.evaluate(async () => {
			const store = await import('/js/state.js');
			return {
				up: !!document.querySelector('.driver-popover'),
				transient: store.isTransient(),
				bone: store.getStock('Violent Sea Monster\'s Bone'),
				targets: store.getTargets().map(t => t.id).join(','),
				view: document.body.dataset.view,
				step: localStorage.getItem('barter-step')
			};
		});
		assert.deepEqual(after, { up: false, transient: false, bone: 300, targets: 'a,b', view: 'inventory', step: null },
			'the save, the tab and the Barter step are back as they were');
		await mine.context.close();
	});
}

/**
 * The Barter steps of the tour show a run, and the run leaves nothing.
 *
 * The hold and the clock used to be shown on an empty Load step -- "0 /
 * 20 slots" and the clock's chips with no clock -- because the example
 * held no run. It holds one now: a board read today, chains ticked, and
 * for the clock step the run cast off. All of it is the tour's: the
 * save, the Barter tab's memory, the step it was on and the clock the
 * sailor had running must be what they were, however the tour ends --
 * Finish, Escape, or a reload in the middle -- and the example's clock
 * must never ring, notify, or hand a chime to the server, even when
 * its stops fall due.
 */
const REAL_RUN = () => {
	const save = JSON.parse(FURNISHED);
	const now = Date.now();
	save.profile = {
		barterCount: 1200,
		views: {
			barter: { goal: 'stock', port: 1, board: { day: '2026-09-30', answers: [] }, routes: { key: 'x', ids: [] } },
			// A clock of the sailor's own, an hour from its first stop.
			timer: { startedAt: now - 60000, seconds: 7200, label: 'My own run', chimed: false, marks: [{ at: 3600, label: 'Far Isle', hold: 45, k: 0 }, { at: 7200, label: 'Home', hold: 120, k: 1 }], done: 0, reached: 0, legAt: 0, of: 2 }
		}
	};
	return {
		'bdo-tracker/v2': JSON.stringify(save),
		'bdo_ship_upgrade-tour_completed': 'true',
		'bdo-tracker/release': RELEASE,
		'barter-step': 'plan'
	};
};

/** What the tour must leave as it found it, read in the page. */
const realState = page => page.evaluate(async () => {
	const store = await import('/js/state.js');
	const { viewNow } = await import('/js/barter/view.js');
	const { V } = await import('/js/barter/state.js');
	const { timerNow } = await import('/js/sail-timer.js');
	// The market's cache and the tour's own "seen it" are not the save.
	// Each stored text read as JSON where it is, so a difference shows
	// where it is; and the stored text itself too, to the byte.
	const read = text => { try { return JSON.parse(text); } catch { return text; } };
	const keys = Object.keys(localStorage).filter(k => !/market|tour_completed/.test(k)).sort();
	return {
		storage: Object.fromEntries(keys.map(k => [k, read(localStorage.getItem(k))])),
		bytes: keys.map(k => `${k}=${localStorage.getItem(k)}`).join('\n'),
		view: store.getView('barter'),
		timer: timerNow(),
		memory: JSON.parse(JSON.stringify({ ...viewNow(), step: V.step, readSig: V.readSig }))
	};
});

/** Count anything that would make a sound, show a notification or reach the push server. */
const listenForChimes = page => page.evaluate(() => {
	window.__rang = { push: 0, sound: 0, notes: 0 };
	const fetched = window.fetch;
	window.fetch = (url, opts) => {
		if (/\/api\/(push|discord-dm)/.test(String(url))) window.__rang.push += 1;
		return fetched(url, opts);
	};
	const Ctor = window.AudioContext || window.webkitAudioContext;
	if (Ctor) {
		const osc = Ctor.prototype.createOscillator;
		Ctor.prototype.createOscillator = function () {
			window.__rang.sound += 1;
			return osc.call(this);
		};
	}
	if (window.Notification) {
		const Note = window.Notification;
		window.Notification = function (...args) {
			window.__rang.notes += 1;
			return new Note(...args);
		};
		window.Notification.permission = Note.permission;
	}
});

/** Walk the tour by Next to the step with this id, and say where it stands. */
async function walkTo(page, id) {
	const at = await page.evaluate(async want => {
		const { guidedTour } = await import('/js/guided-tour.js');
		return guidedTour.list.findIndex(s => s.id === want) + 1;
	}, id);
	assert.ok(at > 0, `the tour has a ${id} step`);
	for (let n = 1; n < at; n++) {
		await stepAt(page, n);
		await page.evaluate(() => document.querySelector('.driver-popover-next-btn').click());
	}
	return stepAt(page, at);
}

/** The hold and the clock steps, read off what they highlight. */
async function holdAndClock(page) {
	const hold = await walkTo(page, 'hold');
	const gauge = await page.evaluate(() => (document.querySelector('.driver-active-element .hold-gauge') || {}).textContent || '');
	await page.evaluate(() => document.querySelector('.driver-popover-next-btn').click());
	const clockStep = await stepAt(page, await page.evaluate(async () => {
		const { guidedTour } = await import('/js/guided-tour.js');
		return guidedTour.list.findIndex(s => s.id === 'clock') + 1;
	}));
	const clock = await page.evaluate(async () => {
		// Looked up each time: a repaint may draw the clock afresh.
		const el = () => document.querySelector('.driver-active-element');
		const text = () => ((el() && el().querySelector('[data-timer-clock]')) || {}).textContent || '';
		const running = () => !!(el() && el().matches('.sail-timer.running'));
		// Waited for, not sampled once: on a busy machine the repaint is late.
		const until = async ok => { for (let i = 0; i < 100 && !ok(); i++) await new Promise(r => setTimeout(r, 150)); return ok(); };
		const runs = await until(() => running() && text());
		const first = text();
		await until(() => text() && text() !== first);
		return { running: !!runs, first, then: text() };
	});
	return { hold, gauge, clockStep, clock };
}

for (const [where, size] of VIEWPORTS) {
	test(`the tour's hold and clock show a real run, and Finish and Escape leave the real one, on ${where}`, async () => {
		for (const end of ['finish', 'escape']) {
			const mine = await open({ storage: REAL_RUN(), hash: '#barter' });
			await mine.page.setViewport(size);
			await new Promise(r => setTimeout(r, 2500));
			const before = await realState(mine.page);
			await listenForChimes(mine.page);
			await mine.page.evaluate(async () => {
				const { guidedTour } = await import('/js/guided-tour.js');
				await guidedTour.startTour();
			});
			const got = await holdAndClock(mine.page);
			assert.ok(got.hold && !got.hold.centred, 'the hold step has its target');
			assert.match(got.gauge, /[1-9][\d,.\s]* \/ [\d,.\s]+ LT/, `the hold weighs something: ${got.gauge}`);
			assert.match(got.gauge, /[1-9]\d* \/ \d+ slots/, `the hold has slots taken: ${got.gauge}`);
			assert.ok(got.clock.running, 'the clock step shows a clock that is running');
			assert.match(got.clock.first, /stop 1 of \d+/, `the clock is making for the first stop: ${got.clock.first}`);
			assert.notEqual(got.clock.first, got.clock.then, 'and it counts');
			// The example's stops fall due: three hours on, as a tab coming
			// back from sleep finds them. Nothing may ring.
			await mine.page.evaluate(async () => {
				const real = Date.now;
				Date.now = () => real() + 3 * 3600 * 1000;
				document.dispatchEvent(new Event('visibilitychange'));
				await new Promise(r => setTimeout(r, 400));
				Date.now = real;
			});
			if (end === 'escape') {
				await mine.page.bringToFront();
				await mine.page.keyboard.press('Escape');
			} else {
				const total = await mine.page.evaluate(async () => (await import('/js/guided-tour.js')).guidedTour.list.length);
				const at = await mine.page.evaluate(async () => (await import('/js/guided-tour.js')).guidedTour.list.findIndex(s => s.id === 'clock') + 1);
				for (let n = at; n <= total; n++) {
					await stepAt(mine.page, n);
					await mine.page.evaluate(() => document.querySelector('.driver-popover-next-btn').click());
				}
			}
			await new Promise(r => setTimeout(r, 1500));
			const rang = await mine.page.evaluate(() => ({ ...window.__rang, up: !!document.querySelector('.driver-popover') }));
			assert.deepEqual(rang, { push: 0, sound: 0, notes: 0, up: false }, `${end}: the example's clock rang, notified or reached the server`);
			assert.deepEqual(await realState(mine.page), before, `${end}: the save, the Barter tab and the clock are as they were`);
			await mine.context.close();
		}
	});
}

// Reloaded at the clock on a desk, and at the chart on a phone, where the
// tour has unfolded the chart's panel and that preference is written down.
for (const [where, size, at] of [['a wide screen', { width: 1440, height: 900 }, 'clock'], ['a phone', { width: 390, height: 844, isMobile: true, hasTouch: true }, 'map']]) {
	test(`a reload at the tour's ${at} step on ${where} comes back to the real save, run, clock and preferences`, async () => {
		// Planted by hand rather than through open(), which plants its
		// storage again on every load: the reload must read what the tour
		// left on the disk. Planted once, before the page's first look.
		const mine = await open({ hash: '#barter' });
		await mine.page.setViewport(size);
		await mine.page.evaluateOnNewDocument(planted => {
			if (window.sessionStorage.getItem('planted')) return;
			window.sessionStorage.setItem('planted', '1');
			localStorage.clear();
			for (const [k, v] of Object.entries(planted)) localStorage.setItem(k, v);
		}, REAL_RUN());
		await mine.page.reload({ waitUntil: 'domcontentloaded' });
		await mine.page.waitForSelector(POUCH_READY, { timeout: 15000 });
		await new Promise(r => setTimeout(r, 2500));
		// The keys put back after a reload are the ones the screens use.
		const keys = await mine.page.evaluate(async () => {
			const { TOUR_KEYS } = await import('/js/tour-leftovers.js');
			const { STEP_KEY } = await import('/js/barter/state.js');
			const { STORE_KEY } = await import('/js/map/state.js');
			return [STEP_KEY, STORE_KEY].every(k => TOUR_KEYS.includes(k));
		});
		assert.ok(keys, 'the step and the chart keys are among those put back');
		const before = await realState(mine.page);
		await mine.page.evaluate(async () => {
			const { guidedTour } = await import('/js/guided-tour.js');
			await guidedTour.startTour();
		});
		const got = await holdAndClock(mine.page);
		assert.ok(got.clock.running, 'the tour got as far as the running clock');
		if (at === 'map') {
			await mine.page.evaluate(() => document.querySelector('.driver-popover-next-btn').click());
			const map = await stepAt(mine.page, await mine.page.evaluate(async () => (await import('/js/guided-tour.js')).guidedTour.list.findIndex(s => s.id === 'map') + 1));
			assert.ok(map && !map.centred, 'the tour got as far as the chart');
			const wrote = await mine.page.evaluate(() => localStorage.getItem('bdo-tracker/map-view'));
			assert.ok(wrote, 'the chart wrote its panel down mid-tour, as it does');
		}
		await mine.page.reload({ waitUntil: 'domcontentloaded' });
		await mine.page.waitForSelector(POUCH_READY, { timeout: 15000 });
		await new Promise(r => setTimeout(r, 2500));
		// The tab's memory is read afresh by a reload, which fills in fields
		// the first read had left at their defaults; what was kept is what
		// is compared.
		const after = await realState(mine.page);
		delete after.memory;
		delete before.memory;
		assert.deepEqual(after, before, 'the reload is back on the real save, Barter view, clock and preferences');
		assert.equal(await mine.page.evaluate(() => window.sessionStorage.getItem('bdo-tracker/tour-running')), null, 'and the note is gone');
		await mine.context.close();
	});
}

/**
 * What greets someone on the way in, and in what order.
 *
 * Three things want that first moment and only one may have it, so the
 * rules are worth pinning down: a shared link outranks both, the release
 * notes come before the tour, and a browser that has never seen the app
 * at all is not shown a list of what changed in a version it never had.
 */
const SAVE = JSON.stringify({ v: 2, stock: { 'Violent Wave Plywood': 40 }, targets: [], strategy: {}, history: [], settings: {} });
const RETURNING = { 'bdo-tracker/v2': SAVE, 'bdo_ship_upgrade-tour_completed': 'true' };

/** What is on the screen a moment after the page settles. */
async function greeting(page) {
	await new Promise(r => setTimeout(r, 2600));
	return page.evaluate(() => ({
		dialog: document.querySelector('#dialog:not([hidden]) h2')?.textContent || null,
		// A release opens on at least one section in the open, pictured or
		// not; one folded whole under "everything else" says nothing.
		open: document.querySelectorAll('#dialog .news .news-item').length,
		tour: !!document.querySelector('.driver-popover'),
		release: localStorage.getItem('bdo-tracker/release')
	}));
}

test('a browser that has seen an older version is shown what changed', async () => {
	const mine = await open({ storage: RETURNING });
	const got = await greeting(mine.page);
	assert.equal(got.dialog, "What's new");
	assert.equal(got.tour, false, 'the tour does not fight the notes');
	assert.ok(got.open >= 1, 'the release opens on a section, not folded whole');
	assert.equal(got.release, RELEASE, 'and they are not offered twice');
	await mine.context.close();
});

test('having read them, it is not shown them again', async () => {
	const mine = await open({ storage: { ...RETURNING, 'bdo-tracker/release': RELEASE } });
	const got = await greeting(mine.page);
	assert.equal(got.dialog, null);
	assert.equal(got.tour, false);
	await mine.context.close();
});

test('a browser with nothing in it gets the tour, not a list of what it never had', async () => {
	const mine = await open({ storage: {} });
	const got = await greeting(mine.page);
	assert.equal(got.dialog, null, 'no release notes for a first-ever visit');
	assert.equal(got.tour, true);
	assert.equal(got.release, RELEASE, 'and they do not surface tomorrow as news');
	await mine.context.close();
});

test('the notes hand over to the tour when they are closed', async () => {
	// A save, but the tour never taken: the notes come first, then it.
	const mine = await open({ storage: { 'bdo-tracker/v2': SAVE } });
	assert.equal((await greeting(mine.page)).dialog, "What's new");
	await mine.page.click('#dialog [data-close]');
	await until(mine.page, () => document.querySelector('.driver-popover'), 'the tour to follow');
	await mine.context.close();
});

for (const link of ['#share/abc', '#trace/abc', '#ship/abc', '#map/abc']) {
	test(`a shared link (${link}) outranks the notes and the tour`, async () => {
		// Nothing in storage at all: this is someone else's link, opened
		// by a player who has never been here. They came to see one
		// thing, and a dialog over it is in the way.
		const mine = await open({ storage: {}, hash: link });
		const got = await greeting(mine.page);
		assert.equal(got.dialog, null, 'no dialog over a shared link');
		assert.equal(got.tour, false, 'no tour over a shared link');
		assert.equal(got.release, null, 'and the notes still wait under More');
		await mine.context.close();
	});
}
