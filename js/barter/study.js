// The study of the planners, from the page's side.
//
// Every plan the tab proposes goes to the server with the day as the
// planner saw it and how it found the plan (the `study` barter-solve.js
// sends back with its answer), and the run sailed on it goes after it
// under the same id, tick by tick and as recorded -- so what a planner promised and what the
// day gave can be read together, and any planner run on that day again
// (server/study.js, tools/rpit/study/). Sent gzipped, in idle time, and
// forgotten if it fails: nothing the sailor sees waits on it.

import { V } from './state.js';
import * as store from '../state.js';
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
	} catch {
		// Left unsent.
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
	} catch {
		return null;
	}
}

/** A search that failed -- threw, or never answered -- with the day it
 *  failed on, so it can be run again. */
export function noteFailed(study) {
	if (!study || !study.instance) return;
	try {
		send('/api/study', { id: uuid(), at: Date.now(), release: RELEASE, device: store.getSetting('sync.device', null), day: V.board ? V.board.day : null, port: V.port || null, ...study });
	} catch {
		// Left unsent.
	}
}

/** The study whose plan ticks these climbs, if one was proposed. */
export function studyOf(ids) {
	const key = keyOf(ids);
	const s = (V.studies || []).find(x => x.key === key);
	return s ? s.id : null;
}

/** The run under the study of the plan it sailed: as far as it went
 *  (`partial`), each send replacing the last, and the record at the end.
 *  A study the server has not confirmed goes again first: an outcome
 *  under an id it never got is answered 404 and lost. */
export function noteSailed(id, outcome) {
	try {
		if (!id) return;
		const study = unsent.get(id);
		send(`/api/study/${id}/sailed`, outcome, study ? () => post('/api/study', study).then(ok => { if (ok) unsent.delete(id); }) : null);
	} catch {
		// Left unsent.
	}
}

const keyOf = ids => (ids || []).map(String).sort().join('|');

const uuid = () => (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
	? crypto.randomUUID()
	: 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

/** The studies sent and not yet confirmed, by id, for an outcome to send
 *  again before itself. Kept for the page's life only.
 *  ponytail: lost on a reload; keep them in the sail's saved state if
 *  studies still go missing. */
const unsent = new Map();

function send(path, body, first = null) {
	if (path === '/api/study') {
		unsent.set(body.id, body);
		if (unsent.size > KEEP) unsent.delete(unsent.keys().next().value);
	}
	const go = () => (first ? first() : Promise.resolve())
		.then(() => post(path, body))
		.then(ok => { if (ok && path === '/api/study') unsent.delete(body.id); })
		.catch(e => console.warn('study not sent', path, e && e.message));
	if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 5000 });
	else setTimeout(go, 0);
}

/** Whether the server took it. */
async function post(path, body) {
	let blob = new Blob([JSON.stringify(body)], { type: 'application/json' });
	let gz = false;
	if (typeof CompressionStream === 'function') {
		blob = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
		gz = true;
	}
	// `keepalive` lets the send outlive the page, under the browsers' limit
	// on what such a request may carry; a keepalive the browser refuses goes
	// the ordinary way, as sync.js sends the save.
	const go = keepalive => fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) }, body: blob, keepalive });
	const res = blob.size < 60000 ? await go(true).catch(() => go(false)) : await go(false);
	return res.ok;
}
