// How fast a build is actually moving.
//
// Each day a build is in the queue, the units it has covered are noted
// once; the pace is the change over the last fortnight. The
// diary rides in the profile, so it syncs with the save and a phone and
// a desktop agree on the pace -- written quietly, since nobody typed it
// and nobody would want to undo it.

import * as store from './state.js';
import { T } from './i18n.js';
import { F } from './fmt.js';

const WINDOW_DAYS = 14;
const KEEP_DAYS = 30;
const DAY = 86400e3;

const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const read = () => store.getProfile('progress', {}) || {};

/**
 * Note where every queued build stands today. Called on each repaint;
 * writes only when a figure changed, and forgets builds that left the
 * queue (a paused one has not) and days older than a month.
 */
export function recordProgress(targets, now = Date.now()) {
	const was = read();
	const day = today(now);
	const next = {};
	let dirty = false;
	for (const t of targets || []) {
		if (!t.id || !(t.totalUnits > 0)) continue;
		const covered = Math.max(0, t.totalUnits - t.missingUnits);
		const entry = { ...(was[t.id] || {}) };
		for (const d of Object.keys(entry)) if (daysBetween(d, day) > KEEP_DAYS) { delete entry[d]; dirty = true; }
		if (entry[day] !== covered) { entry[day] = covered; dirty = true; }
		next[t.id] = entry;
	}
	// A paused build is still in the queue, only not in the plan: its
	// diary is kept, or pausing it for one repaint wiped its pace
	// (2026-12-27). Only a build gone from the queue is forgotten.
	const queued = new Set(store.getTargets().map(q => q.id));
	for (const id of Object.keys(was)) {
		if (next[id] || !queued.has(id)) continue;
		const entry = { ...was[id] };
		for (const d of Object.keys(entry)) if (daysBetween(d, day) > KEEP_DAYS) { delete entry[d]; dirty = true; }
		if (Object.keys(entry).length) next[id] = entry;
	}
	if (Object.keys(was).some(id => !next[id])) dirty = true;
	if (dirty) store.setProfileQuiet('progress', Object.keys(next).length ? next : null);
}

/**
 * The pace of one build: units a day over the window, and the days
 * they cover. Null until there are two different days to compare;
 * `perDay` 0 when nothing has moved.
 */
export function paceOf(target, now = Date.now()) {
	const entry = read()[target.id];
	if (!entry) return null;
	const day = today(now);
	const days = Object.keys(entry).filter(d => d !== day && daysBetween(d, day) <= WINDOW_DAYS).sort();
	if (!days.length) return null;
	const first = days[0];
	const span = daysBetween(first, day);
	if (span < 1) return null;
	const covered = Math.max(0, target.totalUnits - target.missingUnits);
	const perDay = Math.max(0, (covered - entry[first]) / span);
	return { perDay, span };
}

/** What the last days brought, in the units the card counts in. How long
 *  the rest takes is To Get's to say: units spread over the pace read "81
 *  days" beside its 6, ten thousand saps weighing what one rare part does. */
export function paceText(target, now = Date.now()) {
	const p = paceOf(target, now);
	if (!p || target.missingUnits <= 0) return '';
	const n = Math.round(p.perDay * p.span);
	if (n <= 0) return p.span === 1 ? T('no progress in the last day') : T('no progress in the last {n} days', { n: p.span });
	return p.span === 1 ? T('+{n} in the last day', { n: F(n) }) : T('+{n} in the last {days} days', { n: F(n), days: p.span });
}

/** Forget everything: what was covered jumped for a reason that is no pace. */
export function resetPace() {
	store.setProfileQuiet('progress', null);
}
