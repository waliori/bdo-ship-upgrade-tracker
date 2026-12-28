// The run search, off the main thread.
//
// propose() is a beam search over a board's chains, each set laid out
// exactly by chainRun, and it runs again whenever anything it reads
// changes -- the stock included, so every count typed into the hold
// used to stall the page for as long as the search took. Here it runs
// in a module worker: the Barter tab posts what propose() takes, this
// answers with what it returns, and the tab draws in the meantime.
//
// The protocol is one message each way. In: { id, chains, opts, ship,
// seed, timeCap, width, depth, budgetMs } -- exactly propose()'s
// arguments under an id the tab chose, `budgetMs` defaulting to a
// second and a half so a stale answer is never long in coming. Out:
// { id, result } with propose()'s { proposals, best, partial }, or
// { id, error } with the message of whatever threw, so the tab can
// fall back to searching on its own thread.
//
// Everything propose() imports is pure -- tables and arithmetic, no
// document, no storage -- which is what lets this file import it as
// the page does. handleRequest is the whole of the worker's logic,
// exported so a test can call it without a Worker.

import { propose } from './barter-optimizer.js';
import { newPropose, layFor } from './barter-solve.js';

/** The search a request asks for: the classic beam search, or -- `planner:
 *  'new'` -- the new planner over { opts, chains, session }; `light` on the
 *  page's own thread, where the starts alone answer. */
export function answer({ planner, ...args }) {
	if (planner === 'lay') return layFor(args.opts, args.near || []);
	if (planner === 'new') return newPropose(args.opts, args.chains, { session: args.session || 0, light: !!args.light });
	// The classic search carries a study of its own -- what it proposed and
	// how long it took -- so a sailor still on it is in the comparison too.
	const t0 = performance.now();
	const out = propose(args);
	return { ...out, study: { planner: 'classic', session: args.timeCap || 0, proposals: out.proposals.map(p => ({ kind: p.kind, ids: p.ids, value: p.value, hours: p.hours })), ms: performance.now() - t0 } };
}

export const DEFAULT_BUDGET_MS = 1500;

/** One request answered: the reply to post back for the message in. */
export function handleRequest(msg) {
	const { id = null, budgetMs = DEFAULT_BUDGET_MS, ...args } = msg || {};
	try {
		return { id, result: answer({ ...args, budgetMs }) };
	} catch (err) {
		// The new planner's failure carries the day it failed on (newPropose).
		return { id, error: String(err && err.message || err), study: (err && err.study) || null };
	}
}

// Wired only inside a worker: a test imports this file from Node, where
// there is no `self` to listen on, and the page never imports it at all.
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof document === 'undefined') {
	self.onmessage = evt => self.postMessage(handleRequest(evt.data));
}
