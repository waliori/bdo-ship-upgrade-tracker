// What every RPIT solver needs and none should write twice.
//
// A solver here works on the instance alone -- never the app's objects --
// and on a plan as the bench reads one: a start (what is bought and what
// is loaded from the home storage) and visits. It judges a plan the way
// the simulator plays it, in robust mode: goods counted as if every
// island paid the least and weighed as if it paid the most, which is
// what a planner that has not seen the board can promise. The objective
// is R − μ·T, silver less the hours at μ silver an hour (see ratio.mjs).
//
// The plan a solver builds says which islands, in what order, and asks
// for as many attempts as each allows; `finish` then makes it one a
// sailor could sail: it buys and loads what the islands will take and
// no more, calls at a wharf where the hold would otherwise stop a climb,
// drops the calls that do nothing, and writes down the attempts that
// were actually made, so that a spare drop keeps what is needed and not
// what was hoped for.

import { simulate, planPolicy } from './simulate.js';
import { layQuests } from '../quest-places.js';

/** The instance's lookups, made once. */
export function indexOf(I) {
	if (I.__index) return I.__index;
	const station = new Map(I.stations.map(s => [s.id, s]));
	const idx = new Map(I.travel.points.map((p, i) => [p, i]));
	const depots = I.depots.map(d => d.id);
	const takers = new Map();
	for (const s of I.stations) takers.set(s.in, [...(takers.get(s.in) || []), s]);
	const dist = (a, b) => I.travel.matrix[idx.get(a)][idx.get(b)];
	const storage = new Map(Object.entries(I.depots.find(d => d.id === I.rules.home).storage || {}));
	const out = { station, idx, depots, takers, dist, storage };
	Object.defineProperty(I, '__index', { value: out, enumerable: false });
	return out;
}

/**
 * Every climb the board allows, from the instance alone: a path of
 * stations, each taking what the one before pays, from a good the ship
 * can have at the start -- a land good it buys, or a good aboard or in
 * the home storage -- to a good a wharf buys. A station with several
 * takers branches. At most `depth` rungs.
 */
export function chainsOf(I, depth = 8) {
	const { takers, storage } = indexOf(I);
	const G = I.goods;
	const startable = g => (G[g] && G[g].level === 0 && G[g].b >= 0 && G[g].cap !== 0) || (I.initial.hold[g] || 0) > 0 || (storage.get(g) || 0) > 0;
	const out = [];
	const walk = (path) => {
		const last = path[path.length - 1];
		// A climb ends where its good sells -- or, on a run for coins, where it
		// is paid in Crow Coins.
		if (G[last.out] && (G[last.out].p > 0 || (I.rules.coinWorth > 0 && last.out === 'Crow Coin') || (I.rules.stock && G[last.out].level > 0))) out.push(path.map(s => s.id));
		if (path.length >= depth) return;
		for (const t of takers.get(last.out) || []) if (!path.includes(t)) walk([...path, t]);
	};
	for (const s of I.stations) if (startable(s.in)) walk([s]);
	return out.map((rungs, k) => ({ id: k, rungs, top: G[indexOf(I).station.get(rungs[rungs.length - 1]).out].level }));
}

/** The instance without rations: what the cargo is laid on. Kept by the
 *  instance, so it is made once. */
export function dry(I) {
	if (!I.__dry) {
		const { rations, ...vehicle } = I.vehicle;
		void rations;
		Object.defineProperty(I, '__dry', { value: { ...I, vehicle }, enumerable: false });
	}
	return I.__dry;
}

/** A plan's value at μ: R − μ·T in robust mode, and the run behind it. */
/**
 * What a sailed run filled of the stock (I.rules.stock: { targets by level,
 * held by good }): Σ level × (min(count after, target) − min(count before,
 * target)), the counts moved by what the islands took and gave and what
 * was sold -- loads and drops only move goods from one store to another.
 */
export function fillOfRun(I, r) {
	const S = I.rules.stock;
	const { station } = indexOf(I);
	const delta = new Map();
	const add = (g, n) => delta.set(g, (delta.get(g) || 0) + n);
	for (const e of r.log) {
		if (e.kind === 'station' && e.a > 0) { add(e.in, -e.a * station.get(e.at).q); add(e.out, e.Y.reduce((x, y) => x + y, 0)); }
		for (const [g, n] of Object.entries(e.sold || {})) add(g, -n);
	}
	let v = 0;
	for (const [g, d] of delta) {
		const lv = I.goods[g] ? I.goods[g].level : 0;
		if (!lv) continue;
		const t = S.items && Object.prototype.hasOwnProperty.call(S.items, g) ? S.items[g] : S.targets[lv] || 0, c0 = S.held[g] || 0;
		v += lv * (Math.min(Math.max(0, c0 + d), t) - Math.min(c0, t));
	}
	return v;
}

// A plan sailed once is not sailed again: half the plans a search judges it
// has judged before (28,000 of 53,000 on a heavy day), and the sailing is
// nearly all the search costs. Kept by the instance, let go with it. The
// run handed back is shared: read, never written.
const KEPT = 4000;
export function sailed(I, plan) {
	if (!I.__sailed) Object.defineProperty(I, '__sailed', { value: new Map(), enumerable: false });
	const key = JSON.stringify([plan.buy, plan.load, plan.bag, plan.store, plan.visits]);
	let r = I.__sailed.get(key);
	if (!r) {
		if (I.__sailed.size >= KEPT) I.__sailed.clear();
		I.__sailed.set(key, r = simulate(I, planPolicy(plan), { mode: 'robust' }));
	}
	return r;
}

export function robustEval(I, plan, mu = 0) {
	const r = sailed(I, plan);
	// A session of so many hours: each hour past it costs more than any
	// hour can earn, so the search pulls a long plan back inside it. Hours
	// under way, as the sailor's order says and chainRun counts them -- the
	// sailing, not the stands at islands and wharves: counted with them, a
	// one-hour order shut out the climb the classic planner sails in it.
	const over = I.rules.hours > 0 ? Math.max(0, (r.underWay ?? r.T) - I.rules.hours) * OVERTIME : 0;
	// The sailor's two rules: nothing taken out of storage only to be put
	// back, nothing carried to the storage twice. A plan that breaks one is
	// worth less than any that does not, whatever it earns.
	const waste = (r.pointless.loadThenDrop + r.pointless.storedTwice) * WASTE;
	// A run for the stock is worth what it fills, as chainRun's stock goal
	// judges it (fillOf): each good counted to its level's target and no
	// further, by its level -- the silver it costs ashore and the Parley
	// only between two that fill alike; or, run for the barter count, its
	// trades first.
	// A run for coins: each coin the exchanges pay outweighs any silver --
	// and, on a stock day that takes the coin trades too, any fill.
	const coins = I.rules.coinWorth > 0 ? r.log.reduce((a, e) => a + (e.kind === 'station' && e.out === 'Crow Coin' ? e.Y.reduce((x, y) => x + y, 0) : 0), 0) * I.rules.coinWorth : 0;
	if (I.rules.stock) {
		const fill = fillOfRun(I, r);
		const cost = r.spent + r.P * 10;
		const f = I.rules.stock.kind === 'trades' ? r.trades * 1e9 + fill * 1e6 - cost / 1e3 : fill * 1e9 - cost;
		// `cost`, what f takes off for the goods and the Parley: of two that
		// fill alike, the one leaving fewer quests out comes before the cheaper
		// (barter-solve.js rankOf, alns.js ties).
		return { f: f - mu * r.T - over - waste + coins, R: r.R, T: r.T, fill, cost: I.rules.stock.kind === 'trades' ? cost / 1e3 : cost, run: r };
	}
	return { f: r.R - mu * r.T - over - waste + coins, R: r.R, T: r.T, run: r };
}
/**
 * The quests a run takes in, laid round its route as the tab lays them
 * (layQuests): how many of those the sailor picked it leaves out, and the
 * hours the stops put in for them add. Null when there are none to lay.
 * A count, not silver: a quest is not weighed against what a run earns or
 * the time it takes (barter-solve.js relocate ranks the three in turn).
 */
export function questsOn(I, r) {
	const Q = I.quests;
	if (!Q || !Q.list || !Q.list.length) return null;
	const { station } = indexOf(I);
	const wharf = new Map([...I.depots, ...(I.supplies || [])].map(d => [d.id, d]));
	const pts = [], trades = [];
	for (const p of Q.lead || []) { pts.push(p); trades.push(0); }
	for (const e of r.log) {
		const p = e.kind === 'start' ? I.start : e.kind === 'station' ? station.get(e.at) : wharf.get(e.at);
		if (!p || !Number.isFinite(p.x)) { if (e.kind === 'station' && !(e.a > 0)) continue; return null; }
		pts.push(p); trades.push(e.kind === 'station' ? e.a || 0 : 0);
	}
	const laid = layQuests(Q.list, pts, { trades, detour: Q.detour, forced: new Set(Q.forced || []), progress: q => (Q.progress || {})[q.id] || 0, legSecs: px => px * Q.mPerPx / I.vehicle.speed + (I.service.leg || 0) + (I.service.depot || 0) });
	const len = xs => xs.slice(1).reduce((a, p, k) => a + Math.hypot(p.x - xs[k].x, p.y - xs[k].y), 0);
	const stops = laid.route.filter(e => e.quest).length;
	const secs = (len(laid.route) - len(pts)) * Q.mPerPx / I.vehicle.speed + stops * ((I.service.depot || 0) + (I.service.leg || 0));
	return { off: laid.off.length, hours: secs / 3600 };
}
const OVERTIME = 1e14;
const WASTE = 1e12;

/** A visit to the end depot that sells what the run made. */
export const endVisit = I => ({ at: I.rules.end, sell: 'spare', drop: 'spare' });

/**
 * The start of a plan whose station visits are given: what is bought
 * ashore and loaded from home. A land good is bought for every attempt
 * that asks for it, up to what the Market lists; a stored good is loaded
 * for what the visits take beyond what the run makes of it before, as
 * far as the hold carries at the start.
 */
export function startOf(I, visits) {
	const { station, storage } = indexOf(I);
	const G = I.goods;
	const buy = {}, load = {}, bag = {};
	const made = new Map(), held = new Map(Object.entries(I.initial.hold));
	const limit = I.rules.pace === 'full' ? I.vehicle.Wdeal : I.vehicle.Wfree;
	let W = Object.entries(I.initial.hold).reduce((a, [g, n]) => a + n * (G[g] ? G[g].w : 0), 0);
	// With a bag, a stored good the hold cannot take at the start rides in
	// it to a wharf call before the island -- every call can bring the
	// bag's goods aboard (simulate.js withBag). Before the first call there
	// is no such wharf, and nothing goes into the bag for those islands;
	// nor when that call is at the harbour itself, where the storage loads
	// them (a bag filled at home to be emptied at home).
	const B = I.vehicle.bag || null;
	let bagW = 0, lastCall = null;
	for (const v of visits) {
		const s = station.get(v.at);
		if (!s) lastCall = v.at;
		// A call that loads at the harbour later: what it brings aboard is
		// not loaded at the start as well.
		if (!s && v.load && v.at === I.rules.home) for (const [g, n] of Object.entries(v.load)) held.set(g, (held.get(g) || 0) + n);
		if (!s || !(v.a > 0)) continue;
		const need = v.a * s.q;
		const have = (held.get(s.in) || 0) + (made.get(s.in) || 0);
		const short = Math.max(0, need - have);
		if (short > 0) {
			if (G[s.in].level === 0) {
				const cap = G[s.in].cap === null ? Infinity : G[s.in].cap;
				const n = Math.min(short, cap - (buy[s.in] || 0));
				if (n > 0) { buy[s.in] = (buy[s.in] || 0) + n; held.set(s.in, (held.get(s.in) || 0) + n); W += n * G[s.in].w; }
			} else {
				const n = Math.min(short, (storage.get(s.in) || 0) - (load[s.in] || 0) - (bag[s.in] || 0), Math.floor((limit - W) / Math.max(G[s.in].w, 1e-9)));
				if (n > 0) { load[s.in] = (load[s.in] || 0) + n; held.set(s.in, (held.get(s.in) || 0) + n); W += n * G[s.in].w; }
				const rest = short - Math.max(0, n);
				if (B && lastCall && lastCall !== I.rules.home && rest > 0) {
					const m = Math.min(rest, (storage.get(s.in) || 0) - (load[s.in] || 0) - (bag[s.in] || 0), Math.floor((B.free - bagW) / Math.max(G[s.in].w, 1e-9)));
					if (m > 0) { bag[s.in] = (bag[s.in] || 0) + m; held.set(s.in, (held.get(s.in) || 0) + m); bagW += m * G[s.in].w; }
				}
			}
		}
		const use = Math.min(need, (held.get(s.in) || 0) + (made.get(s.in) || 0));
		const fromMade = Math.min(use, made.get(s.in) || 0);
		made.set(s.in, (made.get(s.in) || 0) - fromMade);
		held.set(s.in, (held.get(s.in) || 0) - (use - fromMade));
		made.set(s.out, (made.get(s.out) || 0) + v.a * s.ymin);
	}
	return { buy, load, ...(Object.keys(bag).length ? { bag } : {}) };
}

/** The depot that bends the leg from `a` to `b` least. */
/** The wharf of any kind -- a storage's or a supply wharf -- that bends the
 *  leg a → b least: where goods come out of the bag. */
export function nearestWharf(I, a, b) {
	const { depots, dist } = indexOf(I);
	let best = null, bd = Infinity;
	for (const d of [...depots, ...(I.supplies || []).map(x => x.id)]) {
		const x = dist(a, d) + dist(d, b) - dist(a, b);
		if (x < bd) { bd = x; best = d; }
	}
	return best;
}

export function nearestCall(I, a, b) {
	const { depots, dist } = indexOf(I);
	let best = null, bd = Infinity;
	for (const d of depots) {
		const x = dist(a, d) + dist(d, b) - dist(a, b);
		if (x < bd) { bd = x; best = d; }
	}
	return best;
}

/**
 * A plan made sailable from an order of station visits (each asking for
 * `a` attempts, or all the island allows when `a` is missing): the start
 * bought and loaded for them; a wharf call put in before each island the
 * hold would stop, where it pays; calls that do nothing taken out; the
 * attempts written as made. Returns { plan, f, R, T }.
 */
/** What missing one of the islands a plan must deal at costs it: more than
 *  any run earns. */
export const MISSED = 1e15;

/** What `finish` made of an order, kept as `sailed` keeps a run: a third of
 *  the orders a search asks about it has asked about before. */
export function finish(I, stationVisits, mu = 0, { calls = [], must = null } = {}) {
	if (!I.__made) Object.defineProperty(I, '__made', { value: new Map(), enumerable: false });
	const key = JSON.stringify([stationVisits, mu, calls, must, I.rules.hours]);
	let out = I.__made.get(key);
	if (!out) {
		if (I.__made.size >= KEPT) I.__made.clear();
		I.__made.set(key, out = finished(I, stationVisits, mu, { calls, must }));
	}
	return { ...out };
}
function finished(I, stationVisits, mu, { calls, must }) {
	// `must`: islands the plan has to deal at -- the tops of the sailor's own
	// climbs. A plan that misses one is worth less than any that does not,
	// whatever it earns: the search lays the climbs, it does not drop them.
	// The cargo is laid on the day without rations -- calls for supplies
	// change nothing aboard, so where the wharf calls go, what is dropped,
	// what each island deals do not hang on them -- and the refills are put
	// in once, at the end, the fastest set (refuel), and the plan judged
	// with them. Laid with them at every trial, they were most of the cost.
	const Ir = I.vehicle.rations ? dry(I) : I;
	const judgeOn = (J, p) => {
		const e = robustEval(J, p, mu);
		// A run that runs out of rations at sea is no run at all.
		if (e.run.deviations.starved) e.f -= e.run.deviations.starved * MISSED;
		if (must && must.length) {
			const dealt = new Set(e.run.log.filter(x => x.kind === 'station' && x.a > 0).map(x => x.at));
			const missed = must.filter(id => !dealt.has(id)).length;
			if (missed) e.f -= missed * MISSED;
		}
		return e;
	};
	const judge = p => judgeOn(Ir, p);
	const { station, storage } = indexOf(I);
	let visits = stationVisits.map(v => ({ at: v.at, a: v.a ?? station.get(v.at).m }));
	// Calls a caller already had, kept in place: { before: stationId, at }.
	const withCalls = (vs, cs) => {
		const out = [];
		for (const v of vs) {
			for (const c of cs) if (c.before === v.at) out.push({ at: c.at, sell: 'spare', drop: c.drop || 'spare', ...(c.load ? { load: c.load } : {}), ...(c.fromBag ? { fromBag: c.fromBag } : {}) });
			out.push(v);
		}
		return [...out, endVisit(I)];
	};
	let cs = calls.filter(c => visits.some(v => v.at === c.before));
	// A hold recorded past the hull's limit cannot cast off at all, and every
	// plan came out empty (the audit, 2026-12-27): the heaviest goods are
	// left at the harbour first, as far as the islands can deal again.
	{
		// The bag takes its share of it first (simulate.js withBag).
		const spare = I.vehicle.bag ? I.vehicle.bag.free : 0;
		const G = I.goods, lim = (I.rules.pace === 'full' ? I.vehicle.Wdeal : I.vehicle.Wfree) + spare;
		let W = Object.entries(I.initial.hold).reduce((a, [g, n]) => a + n * (G[g] ? G[g].w : 0), 0);
		if (W > I.vehicle.Wmax + spare + 1e-6 && visits.length && !cs.some(c => c.drop)) {
			const drop = {};
			for (const [g, n] of Object.entries(I.initial.hold).filter(([g]) => G[g] && G[g].w > 0).sort((a, b) => G[b[0]].w - G[a[0]].w)) {
				if (W <= lim + 1e-6) break;
				const k = Math.min(n, Math.ceil((W - lim) / G[g].w - 1e-9));
				drop[g] = k; W -= k * G[g].w;
			}
			cs = [{ before: visits[0].at, at: I.rules.home, drop }, ...cs];
		}
	}
	const build = (vs, list) => {
		const all = withCalls(vs, list);
		// What the calls take out of the bag goes into it before casting off.
		const st = startOf(I, all);
		const bag = { ...(st.bag || {}) };
		for (const c of list) for (const [g, n] of Object.entries(c.fromBag || {})) bag[g] = (bag[g] || 0) + n;
		delete st.bag;
		return { ...st, visits: all, ...(Object.keys(bag).length ? { bag } : {}) };
	};
	let plan = build(visits, cs);
	let best = judge(plan);

	for (let round = 0; round < 3; round++) {
		// A call before each island the hold stopped, where it pays.
		let changed = false;
		for (let guard = 0; guard < visits.length; guard++) {
			const log = best.run.log;
			// Stopped by the hold -- or short of a good the home storage still
			// has: the storage can hold more than one trip carries, and the
			// ship goes home for the rest, loading what this island lacks.
			const homeHas = e => e.why === 'goods' && I.goods[e.in] && I.goods[e.in].level > 0 && (storage.get(e.in) || 0) > 0;
			const k = log.findIndex(e => e.kind === 'station' && (e.why === 'weight' || e.why === 'over' || homeHas(e)) && !cs.some(c => c.before === e.at));
			if (k < 0) break;
			const at = log[k].at;
			const prev = log.slice(0, k).reverse().find(e => e.kind === 'station' || e.kind === 'depot');
			const short = homeHas(log[k]);
			const d = short ? I.rules.home : nearestCall(I, prev ? prev.at : 'start', at);
			const s0 = station.get(at);
			const want = { [s0.in]: (log[k].req - log[k].a) * s0.q };
			const trials = [[...cs, { before: at, at: d, ...(short ? { load: want } : {}) }]];
			// Or, with a bag, the goods ride in it from the start and come
			// aboard at the wharf nearest the way -- no sail home for them
			// (the sailor's trick, 2026-09-25).
			// startOf puts them in the bag, the call brings them aboard.
			if (short && I.vehicle.bag) trials.push([...cs, { before: at, at: nearestWharf(I, prev ? prev.at : 'start', at) }]);
			// Or, the hold in the way, a call at the wharf nearest the way --
			// a supply wharf too -- where what the islands ahead do not take
			// goes into the bag and what they do comes out of it.
			if (!short && I.vehicle.bag) {
				const wf = nearestWharf(I, prev ? prev.at : 'start', at);
				if (wf !== d) trials.push([...cs, { before: at, at: wf }]);
			}
			// Or the hold was full of later climbs' goods, loaded at the start
			// as far as it carried them: those left at home and brought aboard
			// on a call there before the first island that takes each -- a
			// climb a trip, as a sailor with a stocked storage sails. At the
			// fast pace the hold cannot grow past its limit, and a climb with
			// the next trips' goods aboard stalled at its first rung
			// (2026-10-08, a four-hour session).
			if (!short && plan.load) {
				const ki = visits.findIndex(v => v.at === at);
				const firstUse = new Map();
				visits.forEach((v, i) => { const s = station.get(v.at); if (s && !firstUse.has(s.in)) firstUse.set(s.in, i); });
				const home = new Map();
				for (const [g, n] of Object.entries(plan.load)) {
					const i = firstUse.get(g);
					if (i === undefined || i <= ki || cs.some(c => c.before === visits[i].at)) continue;
					const b = visits[i].at;
					home.set(b, { ...(home.get(b) || {}), [g]: n });
				}
				if (home.size) trials.push([...cs, ...[...home].map(([before, load]) => ({ before, at: I.rules.home, load }))]);
			}
			let kept = false;
			for (const trial of trials) {
				const p = build(visits, trial);
				const e = judge(p);
				// As much, sooner, is better too: on a day judged at μ = 0 a
				// call to the bag that saves the sail home earned the same and
				// was never kept (14 h where 7 did, the audit 2026-12-27).
				if (e.f > best.f + 1e-6 || (I.vehicle.bag && e.f > best.f - 1e-6 && e.T < best.T - 1e-9)) { cs = trial; plan = p; best = e; changed = true; kept = true; }
			}
			// Kept or not, this island is not asked about again this round.
			if (!kept) cs = [...cs, { before: at, at: d, tried: true }];
		}
		cs = cs.filter(c => !c.tried);
		// A call to sail lighter. No island refused the hold, but a leg sailed
		// over the limit is sailed slower; a call before the island after
		// such a leg -- selling what sells, leaving what nothing ahead takes
		// -- can pay for its own minutes in the legs it quickens.
		{
			const log = best.run.log;
			const slow = [];
			for (let k = 0; k < log.length - 1; k++) {
				const e = log[k], next = log[k + 1];
				if (e.kind === 'station' && next.kind === 'station' && e.W > I.vehicle.Wfree + 1e-6 && !cs.some(c => c.before === next.at)) slow.push({ at: next.at, from: e.at });
			}
			for (const { at, from } of slow.slice(0, 6)) {
				const trial = [...cs, { before: at, at: nearestCall(I, from, at) }];
				const p = build(visits, trial);
				const e = judge(p);
				if (e.f > best.f + 1e-6) { cs = trial; plan = p; best = e; changed = true; }
			}
		}
		// Calls that do nothing, or less than their time, taken out.
		for (const c of [...cs]) {
			const trial = cs.filter(x => x !== c);
			const p = build(visits, trial);
			const e = judge(p);
			if (e.f >= best.f - 1e-6) { cs = trial; plan = p; best = e; changed = true; }
		}
		const done = new Map(best.run.log.filter(e => e.kind === 'station').map(e => [e.at, e.a]));
		// An island that dealt nothing is not sailed to, whatever else is
		// kept: its stop is time for nothing. Tried on its own, since the
		// requests trimmed below can keep goods aboard that a spare drop
		// would otherwise leave, and so may not pay together with it.
		const dead = visits.filter(v => !(done.get(v.at) > 0));
		if (dead.length) {
			const live = visits.filter(v => done.get(v.at) > 0);
			// A call is kept by the island it stands before: one standing
			// before a dead island moves on to the next live one, or it would
			// go with the island.
			const moved = cs.map(c => {
				if (live.some(v => v.at === c.before)) return c;
				const k = visits.findIndex(v => v.at === c.before);
				const next = visits.slice(k + 1).find(v => done.get(v.at) > 0);
				return next ? { ...c, before: next.at } : null;
			}).filter(Boolean);
			const p = build(live, moved);
			const e = judge(p);
			if (e.f >= best.f - 1e-6) { visits = live; cs = moved; plan = p; best = e; changed = true; }
		}
		// The islands the weight stopped short, and what each asked.
		const cut = best.run.log.filter(x => x.kind === 'station' && x.why === 'weight' && x.a < x.req).slice(0, 4).map(x => ({ at: x.at, in: x.in, req: x.req }));
		// The attempts as made.
		const done2 = new Map(best.run.log.filter(e => e.kind === 'station').map(e => [e.at, e.a]));
		const next = visits.map(v => ({ at: v.at, a: done2.get(v.at) ?? 0 })).filter(v => v.a > 0);
		if (next.length !== visits.length || next.some((v, i) => v.a !== visits[i].a)) {
			const p = build(next, cs);
			const e = judge(p);
			if (e.f >= best.f - 1e-6) { visits = next; plan = p; best = e; changed = true; }
		}
		// An island the weight stopped short, fed by an island before it:
		// that one an attempt fewer, the one cut asked a few more. What the
		// first made past the count rode as weight and cut the second, and the
		// attempts as made kept it so -- Kit to Teacup at three, Teacup to Lava
		// at one, where two and three fill more (2026-12-02, a stock day at 116
		// laid at 70). Every island cut is tried and the best kept: the first
		// to gain a little saved a hundred silver of land and left untried the
		// island that had lost five [Level 3]s. Only on a plan that already
		// makes every top it must: one still short of them, made a little
		// better, had its climb taken out as dead a step later and never laid
		// back (three silver days).
		let won = null;
		const dealt = new Set(best.run.log.filter(x => x.kind === 'station' && x.a > 0).map(x => x.at));
		for (const c of best.f > -MISSED / 10 ? cut : []) {
			const k = visits.findIndex(v => v.at === c.at);
			if (k < 0) continue;
			let j = -1;
			for (let i = k - 1; i >= 0; i--) { const s = station.get(visits[i].at); if (s && s.out === c.in) { j = i; break; } }
			if (j < 0 || !(visits[j].a > 1)) continue;
			// A few more, not all it first asked: the goods for all of them
			// would come aboard at the start. And every island that dealt still
			// deals: a lighter climb is no gain that leaves another unsailed.
			for (let more = 1; more <= 4 && visits[k].a + more <= c.req; more++) {
				const trial = visits.map((v, i) => (i === j ? { ...v, a: v.a - 1 } : i === k ? { ...v, a: v.a + more } : v));
				const p = build(trial, cs);
				const e = judge(p);
				const still = new Set(e.run.log.filter(x => x.kind === 'station' && x.a > 0).map(x => x.at));
				if ([...dealt].every(at => still.has(at)) && e.f > (won ? won.e.f : best.f) + 1e-6) won = { trial, p, e };
			}
		}
		if (won) { visits = won.trial; plan = won.p; best = won.e; changed = true; }
		if (!changed) break;
	}
	if (I.vehicle.rations) {
		const unfed = plan;
		plan = refuel(I, unfed);
		best = judgeOn(I, plan);
		// The five wharves nearest a leg's line are where a refill costs least,
		// not always where one can be had: a route the app fed by Abandoned
		// Pier starved here for want of it (2026-10-08). Every wharf, then.
		if (best.run.deviations.starved) {
			const wide = refuel(I, unfed, { near: Infinity });
			const e = judgeOn(I, wide);
			if (e.f > best.f) { plan = wide; best = e; }
		}
	}
	return { plan, f: best.f, R: best.R, T: best.T, cost: best.cost || 0, visits, calls: cs };
}

/**
 * A plan found, with what it loads and brings back unused left ashore, while
 * the run gives up nothing for it. Done once on the search's answer and not on
 * every trial: a rule for the search to avoid the waste gave up whole climbs
 * (2026-11-03, 137 real days: 4 to 8 % of the stock), and trimming as it
 * searched sent it elsewhere for no gain. As many trades in all is not
 * enough: an island may not be left with none while another makes more.
 */
export function trimLoads(I, plan0) {
	return boughtOnly(I, loadLate(I, trimmed(I, dealtOnly(I, plan0))));
}
/**
 * The islands the run sails to and deals nothing at, left out: more climbs
 * ticked than the Parley pays for kept every island of them on the way, up
 * to thirteen, their legs in the run's hours (2026-12-28). What stopped each
 * is kept in `tried`, for the run to say why the climb is cut.
 */
function dealtOnly(I, plan) {
	const e = robustEval(I, plan), { station } = indexOf(I);
	const none = e.run.log.filter(x => x.kind === 'station' && !(x.a > 0));
	if (!none.length) return plan;
	const out = new Set(none.map(x => x.at));
	// Nor what was taken aboard for them alone, which was sold off a storage
	// for want of an island to take it.
	const kept = plan.visits.filter(v => !out.has(v.at)), takes = new Set(kept.filter(v => station.has(v.at)).map(v => station.get(v.at).in));
	const theirs = new Set([...out].map(id => station.get(id).in).filter(g => !takes.has(g)));
	const strip = h => { const c = { ...h }; for (const k of ['buy', 'load', 'bag', 'store', 'fromBag']) if (h[k]) c[k] = Object.fromEntries(Object.entries(h[k]).filter(([g]) => !theirs.has(g))); return c; };
	// Two calls at one wharf with no island left between them are one.
	const visits = [];
	for (const v of kept.map(strip)) {
		const last = visits[visits.length - 1];
		if (last && last.at === v.at && !station.has(v.at)) {
			for (const k of ['load', 'fromBag']) if (v[k]) { last[k] = { ...(last[k] || {}) }; for (const [g, n] of Object.entries(v[k])) last[k][g] = (last[k][g] || 0) + n; }
		} else visits.push(v);
	}
	const less = { ...strip(plan), visits, tried: { ...(plan.tried || {}), ...Object.fromEntries(none.map(x => [x.at, { why: x.why, W: x.W, slotsUsed: x.slotsUsed }])) } };
	const was = robustEval(I, less);
	const sold = e.run.log.reduce((a, x) => a + Object.entries(x.sold || {}).reduce((m, [g, n]) => m + (theirs.has(g) ? n * I.goods[g].p : 0), 0), 0);
	// Judged by what the run brings, not by f: a session's overtime made a few
	// seconds by a longer leg weigh more than an island sailed to for nothing.
	return was.R >= e.R - sold - 1e-6 && (was.fill || 0) >= (e.fill || 0) - 1e-6 && was.T <= e.T + 0.05 && was.run.trades >= e.run.trades && was.run.deviations.starved <= e.run.deviations.starved ? less : plan;
}
/** No more bought ashore than the islands take of it. */
function boughtOnly(I, plan) {
	const e = robustEval(I, plan), used = {};
	for (const x of e.run.log) if (x.kind === 'station' && x.a > 0) used[x.in] = (used[x.in] || 0) + x.a * x.q;
	const over = Object.keys(plan.buy || {}).filter(g => plan.buy[g] > (used[g] || 0) + 1e-9);
	if (!over.length) return plan;
	const cap = (m, left) => Object.fromEntries(Object.entries(m || {}).map(([g, n]) => {
		if (!over.includes(g)) return [g, n];
		const k = Math.min(n, left[g]);
		left[g] -= k;
		return [g, k];
	}).filter(([, n]) => n > 1e-9));
	const full = () => Object.fromEntries(over.map(g => [g, used[g] || 0]));
	const loads = full();
	const less = { ...plan, buy: cap(plan.buy, full()), ...(plan.store ? { store: cap(plan.store, full()) } : {}), visits: plan.visits.map(v => (v.load ? { ...v, load: cap(v.load, loads) } : v)) };
	const was = robustEval(I, less);
	return was.f >= e.f - 1e-6 && was.run.trades >= e.run.trades ? less : plan;
}
function trimmed(I, plan0) {
	let best = robustEval(I, plan0);
	if (!(best.run.pointless.loadedBack > 0)) return plan0;
	// What a wharf loads, and what the sailor's bag gives up at one: nine
	// Lopters Fishnets out of the bag for the one the island lacked came
	// back ashore (2026-12-01).
	const KEYS = ['load', 'fromBag'];
	const copy = h => { const c = { ...h }; for (const k of KEYS) if (h[k]) c[k] = { ...h[k] }; return c; };
	const plan = { ...copy(plan0), visits: plan0.visits.map(v => (KEYS.some(k => v[k]) ? copy(v) : v)) };
	// The biggest cut first: taking one of five can leave a call's spare storing
	// the good twice where taking all five does not.
	const cut = (m, g, was) => {
		for (let n = 0; n < was; n++) {
			m[g] = n;
			const e = robustEval(I, plan);
			if (e.run.pointless.loadedBack < best.run.pointless.loadedBack && e.f >= best.f - 1e-6 && e.run.trades >= best.run.trades && e.run.pointless.emptyVisits <= best.run.pointless.emptyVisits && e.run.deviations.starved <= best.run.deviations.starved) { best = e; return true; }
		}
		m[g] = was;
		return false;
	};
	for (const holder of [plan, ...plan.visits]) for (const key of KEYS) {
		const m = holder[key];
		for (const g of Object.keys(m || {})) {
			if (!(best.run.pointless.loadedBack > 0)) break;
			// First with the islands taking it held to the attempts they made: one
			// the weight stopped at five of ten would deal a sixth once the hold is
			// lighter, for Parley and no gain.
			const asked = plan.visits;
			const made = new Map(best.run.log.filter(e => e.kind === 'station' && e.in === g && e.a > 0).map(e => [e.at, e.a]));
			plan.visits = asked.map(v => (made.has(v.at) ? { ...v, a: made.get(v.at) } : v));
			if (!cut(m, g, m[g])) {
				plan.visits = asked;
				cut(m, g, m[g]);
			}
			if (!(m[g] > 0)) delete m[g];
		}
	}
	return plan;
}

/**
 * What is loaded from the home storage long before an island takes it is
 * loaded at the last call home before that island instead, while the run
 * gives up nothing for it: four Masts and five Urn Pieces rode twenty stops
 * past five calls at Iliya (GodSpeedGT, 2026-11-23). The search never sees
 * it -- a good carried under the limit costs nothing -- so it is laid once,
 * on its answer, as trimLoads is.
 */
function loadLate(I, plan0) {
	const home = I.rules.home;
	if (!plan0.visits.some(v => v.at === home)) return plan0;
	const { station, dist } = indexOf(I);
	const ok = (e, best) => e.f >= best.f - 1e-6 && e.run.trades >= best.run.trades && e.run.deviations.starved <= best.run.deviations.starved && e.run.pointless.loadedBack <= best.run.pointless.loadedBack && e.run.pointless.emptyVisits <= best.run.pointless.emptyVisits;
	let plan = plan0, best = robustEval(I, plan0);
	// Each holder in turn -- the start, then the calls home -- and each good it
	// loads: moved to the last call home before the first island taking it.
	for (let h = -1; h < plan.visits.length; h++) {
		const holder = h < 0 ? plan : plan.visits[h];
		if (h >= 0 && holder.at !== home) continue;
		for (const g of Object.keys(holder.load || {})) {
			const use = plan.visits.findIndex((v, i) => i > h && station.has(v.at) && station.get(v.at).in === g);
			if (use < 0) continue;
			let at = -1;
			for (let i = h + 1; i < use; i++) if (plan.visits[i].at === home) at = i;
			if (at < 0) continue;
			const visits = plan.visits.map((v, i) => (i === at ? { ...v, load: { ...(v.load || {}), [g]: ((v.load || {})[g] || 0) + holder.load[g] } } : v));
			const rest = { ...holder.load };
			delete rest[g];
			const moved = h < 0 ? { ...plan, load: rest, visits } : { ...plan, visits: visits.map((v, i) => (i === h ? { ...v, load: rest } : v)) };
			const e = robustEval(I, moved);
			if (ok(e, best)) { plan = moved; best = e; }
		}
	}
	// What is bought at the start likewise: bought there, as the Market
	// delivers to the harbour's storage, and loaded at the call -- when the
	// run starts at the home storage, where the bought goods land (its
	// wharf a few hundred metres from where the run sets out).
	if (plan.buy && dist('start', home) < 1000) {
		// Bought at a price: a good off the sailor's own pile stays where the
		// pile is.
		for (const g of Object.keys(plan.buy).filter(x => I.goods[x] && I.goods[x].b > 0 && !(I.goods[x].own > 0))) {
			const use = plan.visits.findIndex(v => station.has(v.at) && station.get(v.at).in === g);
			if (use < 0) continue;
			let at = -1;
			for (let i = 0; i < use; i++) if (plan.visits[i].at === home) at = i;
			if (at < 0) continue;
			const n = plan.buy[g];
			const moved = { ...plan, store: { ...(plan.store || {}), [g]: n }, visits: plan.visits.map((v, i) => (i === at ? { ...v, load: { ...(v.load || {}), [g]: ((v.load || {})[g] || 0) + n } } : v)) };
			const e = robustEval(I, moved);
			if (ok(e, best)) { plan = moved; best = e; }
		}
	}
	return plan;
}

/** Whether `id` may stand at position `pos` of `seq`: its good can be had there. */
export function insertOK(I, seq, id, pos) {
	const { station, storage } = indexOf(I);
	const s = station.get(id);
	const g = s.in;
	if (I.goods[g].level === 0 || (I.initial.hold[g] || 0) > 0 || (storage.get(g) || 0) > 0) return true;
	for (let k = 0; k < pos; k++) if (station.get(seq[k].at).out === g) return true;
	return false;
}

/**
 * Calls for supplies put into a plan wherever its ration pool would run
 * low: before the first island the pool would reach under the reserve
 * (or before running dry on the way to a wharf), at the wharf -- a depot
 * or a supply wharf -- that bends the leg least, at the latest leg the
 * pool still reaches it on, and again until the run is fed. The rule the
 * Barter tab lays its refills by (barter/route.js withRations), written
 * against the instance so that it serves any plan: the deployed planner's,
 * which lays its route first and its refills after, and every candidate a
 * search judges, which is how a search weighs its refills as it goes.
 *
 * `chain`: a leg longer than a full pool lasts can only be sailed by way
 * of a second wharf, a call straight after a call. The Barter tab never
 * lays two calls in a row (false: its rule, for the deployed planner);
 * the searches may (true), and a leg it cannot feed otherwise is fed.
 */
export function rationPass(I, plan, { most = 16, chain = true } = {}) {
	const R0 = I.vehicle.rations;
	if (!R0) return plan;
	const { dist, station } = indexOf(I);
	const wharves = [...I.depots.map(d => d.id), ...(I.supplies || []).map(d => d.id)];
	const isWharf = id => wharves.includes(id);
	const off = plan.buy || plan.load ? 1 : 0;
	let visits = plan.visits.slice();
	for (let round = 0; round < most; round++) {
		const r = simulate(I, planPolicy({ ...plan, visits }), { mode: 'robust' });
		const log = r.log.slice(off);
		const floor = R0.full * (R0.reserve || 0);
		// The first visit reached too low: an island under the reserve, or
		// anything after the pool ran dry.
		let bad = -1, lastFull = 0;
		for (let k = 0; k < log.length; k++) {
			// The pool on arrival: after a wharf's fill, less what it filled.
			const e = log[k], into = e.pool - (e.refilled || 0);
			if ((e.kind === 'station' && into < floor - 1e-6) || into <= 1e-6) { bad = k; break; }
			if (e.kind === 'depot' || e.kind === 'supply') lastFull = k + 1;
		}
		if (bad < 0) return { ...plan, visits };
		// Of the legs since the pool was last full, the one to break with a
		// call: the wharf that bends it least, of those the pool reaches.
		// What a metre of sea eats from where the ship stands: its pace and
		// its rate as the simulator sails them, the hold as it leaves.
		const V = I.vehicle;
		const phi = W => (W <= V.Wfree || V.Wmax <= V.Wfree ? 1 : 1 - Math.min(1, (W - V.Wfree) / (V.Wmax - V.Wfree)) * (1 - V.slowAtMax));
		const eatPerMetre = W => (W > V.Wfree + 1e-6 ? R0.perMinuteOver : R0.perMinute) / 60 / (V.speed * phi(W));
		const perMetre = R0.perMinute / 60 / V.speed;
		let best = null;
		for (let j = lastFull; j <= bad; j++) {
			const prevAt = j > 0 ? visits[j - 1].at : 'start', at = visits[j].at;
			if (!chain && (isWharf(prevAt) || isWharf(at))) continue;
			const poolThen = j > 0 ? log[j - 1].pool : (R0.start ?? R0.full);
			const W = j > 0 ? log[j - 1].W : (log[0] ? log[0].W : 0);
			for (const w of wharves) {
				if (w === prevAt || w === at) continue;
				// The leg's lag eats too, as the simulator counts it.
				const reach = dist(prevAt, w) * eatPerMetre(W) + (I.service.leg || 0) * (W > V.Wfree + 1e-6 ? R0.perMinuteOver : R0.perMinute) / 60;
				if (reach > poolThen + 1e-6) continue;
				const bend = dist(prevAt, w) + dist(w, at) - dist(prevAt, at);
				// What is still aboard on arrival is thrown away by the fill:
				// counted as the sea it would have sailed, so the latest call
				// the pool allows is preferred unless an earlier lies that much
				// more on the way.
				const waste = (poolThen - reach) / perMetre;
				const cost = bend + waste;
				if (!best || cost < best.cost - 1e-6) best = { cost, j, w };
			}
		}
		if (!best) return { ...plan, visits };
		const call = I.depots.some(d => d.id === best.w) ? { at: best.w, sell: 'spare', drop: 'spare' } : { at: best.w };
		visits = [...visits.slice(0, best.j), call, ...visits.slice(best.j)];
		void station;
	}
	return { ...plan, visits };
}

/**
 * The calls for supplies a fixed route needs, chosen exactly: the fewest
 * minutes that keep the pool above the reserve at every island and above
 * empty everywhere -- the fixed-route charging problem of electric-vehicle
 * routing, which this is. A call for supplies changes nothing aboard, so
 * the weight on every leg, and with it the pace and what a minute eats,
 * is the route's own whatever the calls; what is left is a shortest path
 * over where the pool was last filled: the start, every call the route
 * already makes (each fills it), and on each leg the few wharves that bend
 * it least, one after another where a leg is longer than a full pool
 * lasts. Returns the plan with those calls in (supply-only calls it
 * already had taken out first), or, when no calls can feed it, the plan
 * as rationPass leaves it.
 */
export function refuel(I, plan, { near = 5 } = {}) {
	const R0 = I.vehicle.rations;
	if (!R0) return plan;
	const V = I.vehicle;
	const { dist } = indexOf(I);
	const depotIds = new Set(I.depots.map(d => d.id));
	const supplyIds = new Set((I.supplies || []).map(d => d.id));
	const wharves = [...depotIds, ...supplyIds];
	// A call that only fills the pool: a supply wharf, or a depot visited
	// with nothing to sell, leave or load.
	const fillOnly = v => !(v.fromBag && Object.keys(v.fromBag).length) && (supplyIds.has(v.at) || (depotIds.has(v.at) && !v.sell && !v.drop && !(v.load && Object.keys(v.load).length)));
	const visits = plan.visits.filter(v => !fillOnly(v));
	const base = { ...plan, visits };
	// The route sailed once, for the weight leaving each point.
	const off = plan.buy || plan.load ? 1 : 0;
	const once = sailed(I, base);
	const log = once.log.slice(off);
	const startW = off ? once.log[0].W : (log[0] ? log[0].W : 0);
	const phi = W => (W <= V.Wfree || V.Wmax <= V.Wfree ? 1 : 1 - Math.min(1, (W - V.Wfree) / (V.Wmax - V.Wfree)) * (1 - V.slowAtMax));
	// The points of the route; leg k arrives at visit k, from point k - 1
	// (the start before the first). The weight a leg is sailed at is the
	// hold as its first point left it.
	const n = visits.length;
	const at = k => (k < 0 ? 'start' : visits[k].at);
	const W = k => (k <= 0 ? startW : log[k - 1].W);
	const secPerM = k => 1 / (V.speed * phi(W(k)));
	const eatPerS = k => (W(k) > V.Wfree + 1e-6 ? R0.perMinuteOver : R0.perMinute) / 60;
	// A leg sailed d metres, as the simulator times it: its sailing and the
	// lag every leg has; and what that eats.
	const lag = I.service.leg || 0;
	const legSecs = (k, d) => (d > 0 ? d * secPerM(k) + lag : 0);
	const isCall = k => depotIds.has(visits[k].at);
	const isle = k => !depotIds.has(visits[k].at) && !supplyIds.has(visits[k].at);
	const keep = R0.full * (1 - (R0.reserve || 0)), full = R0.full;
	// Candidate wharves on each leg: those that bend it least.
	const cands = [];
	for (let k = 0; k < n; k++) {
		const a = at(k - 1), b = at(k);
		cands[k] = wharves.filter(w => w !== a && w !== b).map(w => ({ w, bend: dist(a, w) + dist(w, b) - dist(a, b) })).sort((x, y) => x.bend - y.bend).slice(0, near).map(x => x.w);
	}
	// Nodes: where the pool was last filled. { k, x }: standing at x with
	// visit k the next on the route; the start is { k: 0, x: 'start' }, a
	// call of the route's own at visit j is { k: j + 1, x: at(j) }, a call
	// for supplies before visit k is { k, x: w, fill: true }.
	const nodes = [{ k: 0, x: 'start', fill: false }];
	for (let k = 0; k < n; k++) {
		for (const w of cands[k]) nodes.push({ k, x: w, fill: true });
		if (isCall(k)) nodes.push({ k: k + 1, x: at(k), fill: false, call: k });
	}
	const goal = nodes.length;   // past the last visit
	// From node u to node v: sail on from u along the route to v; feasible
	// when no call of the route's own lies between (it fills, and is a node
	// of its own), the islands are reached above the reserve and v above
	// empty. Its cost is the minutes sailed, and a call's for a new call.
	const edge = (u, v) => {
		let x = u.x, eat = 0, secs = 0;
		const upto = v === null ? n : v.call !== undefined ? v.call : v.k;
		for (let k = u.k; k < upto; k++) {
			if (isCall(k)) return null;
			const t = legSecs(k, dist(x, at(k)));
			eat += t * eatPerS(k); secs += t;
			if (eat > (isle(k) ? keep : full) + 1e-6) return null;
			x = at(k);
		}
		if (v === null) return { secs };
		const k = v.call !== undefined ? v.call : v.k;
		const tgt = v.call !== undefined ? at(v.call) : v.x;
		if (v.call === undefined && upto !== v.k) return null;
		const t = legSecs(k, dist(x, tgt));
		eat += t * eatPerS(k); secs += t;
		if (eat > full + 1e-6) return null;
		return { secs: secs + (v.fill ? I.service.depot : 0) };
	};
	// Shortest path; nodes are few (a handful a leg), so a plain Dijkstra.
	const distTo = new Array(goal + 1).fill(Infinity), prev = new Array(goal + 1).fill(-1), done = new Array(goal + 1).fill(false);
	distTo[0] = 0;
	for (;;) {
		let u = -1;
		for (let i = 0; i <= goal; i++) if (!done[i] && distTo[i] < Infinity && (u < 0 || distTo[i] < distTo[u])) u = i;
		if (u < 0 || u === goal) break;
		done[u] = true;
		const U = nodes[u];
		for (let i = 0; i < goal; i++) {
			if (done[i] || i === u) continue;
			const Vn = nodes[i];
			// Only forward: a later visit, or a second call on the same leg.
			if (Vn.k < U.k || (Vn.call === undefined && Vn.k === U.k && !U.fill && U.call === undefined && U.x !== 'start')) continue;
			if (Vn.call !== undefined && Vn.call < U.k) continue;
			if (Vn.fill && U.fill && Vn.k === U.k && Vn.x === U.x) continue;
			const e = edge(U, Vn);
			if (e && distTo[u] + e.secs < distTo[i] - 1e-9) { distTo[i] = distTo[u] + e.secs; prev[i] = u; }
		}
		const e = edge(U, null);
		if (e && distTo[u] + e.secs < distTo[goal] - 1e-9) { distTo[goal] = distTo[u] + e.secs; prev[goal] = u; }
	}
	if (!(distTo[goal] < Infinity)) return rationPass(I, base);
	// The calls for supplies on the path, put in before the visit each stands before.
	const fills = [];
	for (let i = prev[goal]; i > 0; i = prev[i]) if (nodes[i].fill) fills.unshift(nodes[i]);
	const out = [];
	for (let k = 0; k < n; k++) {
		for (const f of fills) if (f.k === k) out.push({ at: f.x });
		out.push(visits[k]);
	}
	return { ...plan, visits: out };
}
