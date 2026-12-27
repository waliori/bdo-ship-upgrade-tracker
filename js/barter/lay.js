// The run for the chains ticked: which planner lays it, and on which thread.
//
// A few islands are laid between two frames. A dozen take a second, fifty
// ten, and the page used to stand still for all of it -- at a tick, at a
// good packed, and once a card under How to sail it, five of them, at every
// press under sail: six seconds a stop on Asteli's save (2026-12-27). So a long one is drawn at once from a quick laying, marked
// `rough`, while a worker of its own lays it in full; the answer is kept
// and the tab drawn again. Where there is no worker it is laid here, once
// the page has said so. (Under sail the checklist is the run cast off, planOfSail: no
// laying moves it.)

import { currentShip, rationDrain } from '../ship.js';
import { drainRate } from '../rations.js';
import { chainRun as classicRun } from '../barter-chains.js';
import { solveRun, unsupported, askOf, memosOf, rememberFound } from '../barter-solve.js';
import { T } from '../i18n.js';
import { working, workHere } from '../loading.js';
import { supplies, preLegHours } from './route.js';
import { spawnWorker, redrawSoon } from './search.js';

// The planner: the new one (barter-solve.js), unless this browser's storage
// says 'classic' -- chainRun and the beam search, kept to fall back on and
// to compare against. `planner-hours` is the comparison harness's session.
const sessionHours = () => { try { return Number(localStorage.getItem('bdo-tracker/planner-hours')) || 0; } catch { return 0; } };
// The hours left for the chains once the sail to the goods is made; none
// given stays none. A quarter hour at least, so a session is never zero.
export const afterPreLeg = h => (h > 0 ? Math.max(h - preLegHours(), 0.25) : 0);
export const newPlanner = () => { try { return localStorage.getItem('bdo-tracker/planner') !== 'classic'; } catch { return true; } };
// The ship's rations ride along, so its refills are laid with the run.
export const withShip = o => {
	const me = currentShip(), d = rationDrain(me);
	return { ...o, rations: me.rations > 0 ? { full: me.rations, perMinute: drainRate(d), perMinuteOver: drainRate(d, { overweight: true }) } : null, supplies, session: afterPreLeg(sessionHours() || (o.orders && o.orders.hours) || 0) };
};

// The answers, by what was asked; and what is still to ask, the last wanted
// first -- what the page shows now is what it asked for last.
const laid = new Map();
const KEEP = 32, WAITING = 8;
let queue = [], busy = null, worker = null, lost = false;

const copyOf = run => ({ ...run, stops: run.stops.map(s => ({ ...s })) });
function done(key, run) {
	laid.set(key, run);
	if (laid.size > KEEP) laid.delete(laid.keys().next().value);
}
// What is being laid, said for as long as it is.
function say() {
	const out = [busy, ...queue].filter(Boolean);
	working('run', !lost && out.some(j => j.main), T('Working out your run…'));
	working('figures', !lost && out.some(j => !j.main), T('Working out the other figures…'));
}
// No worker, or one that failed on the job in hand: this thread lays it.
function gaveUp() {
	if (worker) worker.terminate();
	worker = null;
	lost = true;
	if (busy) queue.push(busy);
	busy = null;
	next();
}
function layHere(job) {
	workHere(job.main ? T('Working out your run…') : T('Working out the other figures…'), () => {
		if (busy !== job) return;
		busy = null;
		let run;
		try {
			run = solveRun(job.w);
		} catch (err) {
			// The quick laying is a run to sail all the same.
			console.error(err);
			run = quick(job.w);
		}
		done(job.key, run);
		if (job.main || !queue.length) redrawSoon();
		next();
	});
}
const quick = w => solveRun({ ...w, byHand: false, effort: 1 });
function next() {
	if (busy || !queue.length) return say();
	if (lost) { say(); busy = queue.pop(); return layHere(busy); }
	worker = worker || spawnWorker();
	if (!worker) return gaveUp();
	busy = queue.pop();
	say();
	const job = busy;
	worker.onmessage = evt => {
		if (busy !== job) return;
		const { result } = evt.data || {};
		// A laying that throws in the worker is laid here, where it is seen.
		if (!result) return gaveUp();
		busy = null;
		if (result.kept) rememberFound(result.kept);
		done(job.key, result.run);
		// Drawn again once nothing more is owed, or each card's answer in turn
		// would redraw the tab under the sailor's hand; the run itself at once.
		if (job.main || !queue.length) redrawSoon();
		next();
	};
	worker.onerror = gaveUp;
	try { worker.postMessage({ planner: 'lay', opts: job.w, near: memosOf(job.day) }); } catch { gaveUp(); }
}
function ask(key, day, w, main) {
	if (busy && busy.key === key) return;
	const was = queue.find(j => j.key === key);
	queue = queue.filter(j => j !== was);
	queue.push(was || { key, day, w, main });
	if (queue.length > WAITING) queue.shift();
	// The run on the screen does not wait behind a card's figure or behind
	// the run before the last tick: what is being laid goes back in line.
	if (main && busy && !lost) {
		const back = busy;
		busy = null;
		worker.terminate();
		worker = null;
		if (!back.main) queue.unshift(back);
	}
	next();
}

/** The run for these options, laid here and now whatever it takes: for the
 *  short trip, which weighs a few islands many ways at once. */
export function layNow(o) {
	const w = withShip(o);
	return !newPlanner() || unsupported(w).length ? classicRun(o) : solveRun(w);
}

/** The run for these options, `rough` when the full laying is still out --
 *  or null then, for a figure that can wait: a first draft of its own for
 *  each card held the page a second. */
export function layRun(o, { wait = false } = {}) {
	const w = withShip(o);
	if (!newPlanner() || unsupported(w).length) return classicRun(o);
	if (typeof document === 'undefined') return solveRun(w);
	const { key, day, long } = askOf(w);
	if (laid.has(key)) return copyOf(laid.get(key));
	if (!long) return solveRun(w);
	ask(key, day, w, !!o.byHand);
	if (wait) return null;
	return { ...quick(w), rough: true };
}
