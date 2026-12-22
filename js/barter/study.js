// The study of the planners, from the page's side.
//
// Every plan the tab proposes goes to the server with the day as the
// planner saw it and how it found the plan (the `study` barter-solve.js
// sends back with its answer), and the run sailed on it goes after it
// under the same id, tick by tick and as recorded -- so what a planner promised and what the
// day gave can be read together, and any planner run on that day again
// (server/study.js, tools/rpit/study/). Sent gzipped, in idle time: nothing
// the sailor sees waits on it. Each is written to a box in the browser
// (IndexedDB) first and leaves it only when the server says it has it, so a
// send that fails, a page closed or a day offline costs time, not the study.

import { V } from './state.js';
import * as store from '../state.js';
import { me, onAccount } from '../sync.js';
import { RELEASE } from '../release.js';

/** How many proposals' ids are remembered, to find the one cast off. */
const KEEP = 12;

/** A plan proposed: sent, and its id kept under the climbs it ticks. */
export function noteFound(result, { layout = null, day = null, port = null } = {}) {
	if (!result || !result.study || !result.best) return;
	// Nothing the study does may reach the tab: a study that cannot be
	// written is not written.
	try {
		const id = uuid();
		const key = keyOf(result.best.ids);
		V.studies = [...(V.studies || []).filter(s => s.key !== key).slice(-(KEEP - 1)), { id, key }];
		send('/api/study', { id, at: Date.now(), release: RELEASE, device: store.getSetting('sync.device', null), layout: layout === null || layout === undefined ? null : String(layout), day, port, ...result.study });
	} catch (e) {
		lost(e);
	}
}

/**
 * The run cast off, when it is not a proposal as found -- climbs ticked by
 * hand, stops moved or taken off -- sent as a study of its own, `of` the
 * proposal's when there is one; its id, for the outcome to go under, or
 * null when the proposal's own study stands.
 */
export function noteLaid(laid, of, { layout = null, day = null, port = null } = {}) {
	if (!laid || !laid.edited) return null;
	try {
		const id = uuid();
		send('/api/study', { id, at: Date.now(), release: RELEASE, device: store.getSetting('sync.device', null), layout: layout === null || layout === undefined ? null : String(layout), day, port, of: of || null, ...laid });
		return id;
	} catch (e) {
		lost(e);
		return null;
	}
}

/** A search that failed -- threw, or never answered -- with the day it
 *  failed on, so it can be run again. */
export function noteFailed(study) {
	if (!study || !study.instance) return;
	try {
		send('/api/study', { id: uuid(), at: Date.now(), release: RELEASE, device: store.getSetting('sync.device', null), day: V.board ? V.board.day : null, port: V.port || null, ...study });
	} catch (e) {
		lost(e);
	}
}

/** The study whose plan ticks these climbs, if one was proposed. */
export function studyOf(ids) {
	const key = keyOf(ids);
	const s = (V.studies || []).find(x => x.key === key);
	return s ? s.id : null;
}

/** The run under the study of the plan it sailed: as far as it went
 *  (`partial`), each send replacing the last, and the record at the end. */
export function noteSailed(id, outcome) {
	try {
		if (id) send(`/api/study/${id}/sailed`, outcome);
	} catch (e) {
		lost(e);
	}
}

const keyOf = ids => (ids || []).map(String).sort().join('|');

const uuid = () => (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
	? crypto.randomUUID()
	: 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

const lost = e => console.warn('study not sent:', e && e.message ? e.message : e);

/* ---- the box ---- */

const DB = 'bdo-studies', BOX = 'box';
/** How many wait at most, how long, and how often one the server refuses
 *  outright (not a failure on the way) is tried. */
const MOST = 60, DAYS = 14, REFUSED = 20;
const SOON = 5000, LATE = 600_000;

// Where IndexedDB is missing or refused (a private window), the page's
// memory: no worse than a send that is tried once.
const memory = new Map();
let opening = null;
const open = () => opening || (opening = new Promise((resolve, reject) => {
	const req = indexedDB.open(DB, 1);
	req.onupgradeneeded = () => req.result.createObjectStore(BOX, { keyPath: 'path' });
	req.onsuccess = () => {
		req.result.onclose = () => { opening = null; };
		resolve(req.result);
	};
	req.onerror = () => reject(req.error);
}).catch(e => { opening = null; throw e; }));

/** One transaction on the box: settled when it is on disk. */
async function tx(mode, work) {
	const d = await open();
	return new Promise((resolve, reject) => {
		const t = d.transaction(BOX, mode);
		const req = work(t.objectStore(BOX));
		t.oncomplete = () => resolve(req && req.result);
		t.onerror = t.onabort = () => reject(t.error);
	});
}

async function put(e) {
	try {
		await tx('readwrite', s => s.put(e));
		memory.delete(e.path);
	} catch {
		memory.set(e.path, e);
	}
}

/** Taken out, unless a newer one was put under the same path meanwhile;
 *  `next` written in its place when there is one. */
async function settle(e, next = null) {
	const held = memory.get(e.path);
	if (held && held.stamp === e.stamp) { if (next) memory.set(e.path, next); else memory.delete(e.path); }
	await tx('readwrite', s => {
		const req = s.get(e.path);
		req.onsuccess = () => {
			if (!req.result || req.result.stamp !== e.stamp) return;
			if (next) s.put(next); else s.delete(e.path);
		};
	}).catch(() => {});
}

async function waiting() {
	const kept = await tx('readonly', s => s.getAll()).catch(() => []);
	return [...new Map([...kept, ...memory.values()].map(e => [e.path, e])).values()].sort((a, b) => a.at - b.at);
}

// A study waits under its own id, an outcome under its study's: the next
// outcome takes the last one's place.
function send(path, body) {
	const id = body.id || path.split('/')[3];
	const who = me();
	const e = { path: body.id ? `/api/study#${id}` : path, id, url: path, json: JSON.stringify(body), at: Date.now(), stamp: uuid(), tries: 0, who: who ? who.id : null };
	put(e).then(() => {
		if (typeof requestIdleCallback === 'function') requestIdleCallback(flush, { timeout: 5000 });
		else setTimeout(flush, 0);
	});
}

let flushing = false, again = false, failures = 0, timer = null;

/** Everything waiting, sent in turn: studies before the outcomes under
 *  them, each out of the box once the server has it. */
async function flush() {
	if (flushing) { again = true; return; }
	flushing = true;
	clearTimeout(timer);
	let failed = false;
	try {
		do {
			again = false;
			failed = await sweep();
		} while (again);
	} catch (e) {
		failed = true;
		lost(e);
	} finally {
		flushing = false;
	}
	failures = failed ? failures + 1 : 0;
	if (failed) timer = setTimeout(flush, Math.min(LATE, SOON * 2 ** (failures - 1)));
}

/** Whether anything is left to try again. */
async function sweep() {
	const all = await waiting();
	const isStudy = e => e.url === '/api/study';
	const sailed = new Set(all.filter(e => !isStudy(e)).map(e => e.id));
	// Too many, and the oldest proposals nobody sailed go first.
	const spare = [...all].sort((a, b) => (sailed.has(a.id) - sailed.has(b.id)) || a.at - b.at).slice(0, Math.max(0, all.length - MOST));
	const drop = new Set([...spare, ...all.filter(e => Date.now() - e.at > DAYS * 86_400_000)]);
	for (const e of drop) await settle(e);
	const unsent = new Set();
	let left = false;
	for (const e of [...all.filter(isStudy), ...all.filter(e => !isStudy(e))]) {
		if (drop.has(e)) continue;
		// Another account's on this browser: kept for its sailor.
		const now = me();
		if (e.who && (!now || now.id !== e.who)) { if (isStudy(e)) unsent.add(e.id); continue; }
		// Its study is not there yet: the outcome would be answered 404.
		if (!isStudy(e) && unsent.has(e.id)) { left = true; continue; }
		let status = 0;
		try {
			status = await post(e);
		} catch (err) {
			lost(err);
		}
		if (status >= 200 && status < 300) { await settle(e); continue; }
		if (status) lost(`${e.url} answered ${status}`);
		if (isStudy(e)) unsent.add(e.id);
		const refused = [400, 404, 413, 415].includes(status);
		const tries = e.tries + 1, no = (e.no || 0) + (refused ? 1 : 0);
		if (no >= REFUSED) { await settle(e); continue; }
		await settle(e, { ...e, tries, no });
		left = true;
		if (status === 429) break;
	}
	return left;
}

/** The server's answer. Every other try goes plain, in case it is the
 *  gzip something on the way will not have. */
async function post(e) {
	let blob = new Blob([e.json], { type: 'application/json' });
	const gz = e.tries % 2 === 0 && typeof CompressionStream === 'function';
	if (gz) blob = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
	// `keepalive` lets the send outlive the page, under the browsers' limit
	// on what such a request may carry; one the browser refuses goes the
	// ordinary way, as sync.js sends the save. A request that hangs is given
	// up, or it would hold the rest of the box behind it.
	const go = keepalive => fetch(e.url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) }, body: blob, keepalive, ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(30_000) } : {}) });
	const res = blob.size < 60000 ? await go(true).catch(() => go(false)) : await go(false);
	// Read to the end, though nothing in it is wanted: Chrome counts a
	// keepalive request against the page's 64 KiB until its answer is read or
	// collected, and three studies left unread had the next ones refused.
	await res.arrayBuffer().catch(() => {});
	return res.status;
}

// What the last visit left goes when the page opens, when the account is
// known, when the network is back and when the tab is looked at again.
if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
	const wake = () => { failures = 0; flush(); };
	setTimeout(wake, SOON);
	onAccount(wake);
	window.addEventListener('online', wake);
	document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
}
