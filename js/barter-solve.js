// The run, laid by the new planner, in the shape the Barter tab reads.
//
// chainRun (barter-chains.js) lays a run with rules: every attempt the
// pace allows at every rung, a wharf call whenever the hold is in the
// way. The planner in js/rpit/ lays it by search instead -- which climbs,
// how many attempts at each island, in what order, and which calls pay --
// judged on silver an hour by the same simulator the bench scores with
// (see tools/rpit/). This module is the bridge: it takes what chainRun
// takes, writes the day down as that planner's instance, solves it, and
// turns the plan back into a run -- stops, trips, sales, what was left and
// why a climb stopped -- so that every screen that reads a run reads this
// one unchanged.
//
// Stage 1 of the replacement: the silver run. What chainRun does and this
// does not yet -- the bag, the coin and stock goals, the sailor's route
// edits -- is refused here, loudly, rather than laid wrong (`unsupported`).
//
// Pure: no DOM, no store; the worker can run it.

import { levelOf, PARLEY, COIN } from './barter.js';
import { cutAt } from './barter-short.js';
import { weightOf, sellOf, stacks } from './barter-plan.js';
import { sellable, floorOf, PLAIN_ORDERS } from './barter-orders.js';
import { seaDist } from './barter-route.js';
import { METRES_PER_PX, speedMs, BAND_MEASURED } from './sailing.js';

// The tab times a leg at the middle of the speed's measured band: the
// mean of the quick end and the slow, a shade slower than the speed itself.
const MID_PACE = (1 / (1 + BAND_MEASURED) + 1 / (1 - BAND_MEASURED)) / 2;
import { simulate, planPolicy } from './rpit/simulate.js';
import { finish, indexOf, chainsOf, fillOfRun, trimLoads, robustEval, questsOn, MISSED, startOf } from './rpit/common.js';
import { withChain, reorder, serial, asWhole, overHold } from './rpit/insert.js';
import { maximiseRate } from './rpit/ratio.js';
import { search } from './rpit/alns.js';
import { TT } from './i18n.js';
import { layQuests } from './quest-places.js';

/** What the new planner cannot lay yet, for these options; empty when it can. */
export function unsupported(opts = {}) {
	const out = [];
	return out;
}

/**
 * The day as the planner's instance, from chainRun's options. Returns
 * { I, rowOf, chains } -- the instance; each island's exchange row as the
 * board gives it (payouts seen this run folded in); and the chosen chains
 * as climbs of station ids, in the order given.
 */
// A supply wharf's point: its place, or with its own name beside it where
// two wharves share the place -- Abandoned Pier is Purio and Torio, four
// kilometres apart, and one id for both had the ship fill up at one and be
// timed to the other (2026-10-08).
// A run for coins is judged on the coins it brings back, the silver only
// between two that bring the same, as chainRun's coin goal judges them: a
// coin here is worth more than any run's silver (a few billion), and less
// than the sailor's rules -- a hundred coins are not worth storing a good
// twice, nor ten thousand an hour past the session (common.js).
const COIN_WORTH = 1e10;

const supplyId = (list, w) => (list.filter(x => x.at === w.at).length > 1 ? `${w.at} (${w.name})` : w.at);

export function instanceOf(opts) {
	const { chosen = [], stock = {}, dock = {}, hold, parley, npcById, stashes = [], prefer = null, pace = 'full', orders = PLAIN_ORDERS, prices = {}, seen = {}, keep = [], land = new Map(), ship = null } = opts;
	// A run that sails from no harbour starts at the first storage wharf:
	// the instance needs a point to start from, and that is one a sailor
	// calls at anyway.
	const start = opts.start || stashes[0];
	// A payout the sailor saw replaces the range, as chainRun counts it.
	const fix = r => (seen[r.npcId] > 0 ? { ...r, recv: seen[r.npcId], recvMin: seen[r.npcId], recvMax: seen[r.npcId], recvText: String(seen[r.npcId]), rangeMin: r.rangeMin ?? r.recvMin, rangeMax: r.rangeMax ?? r.recvMax } : r);
	const rowOf = new Map();
	for (const c of chosen) for (const r of c.rungs) if (!rowOf.has(String(r.npcId))) rowOf.set(String(r.npcId), fix(r));
	const rows = [...rowOf.values()];
	// Each exchange its own Parley, as chainRun charges it: the game's base
	// for it at the sailor's rate.
	const rate = parley.rate > 0 ? parley.rate : parley.perTrade / PARLEY.perGreatOceanTrade;
	// Where each island lies on the chart, for the quests laid round the route.
	const at = r => { const n = npcById.get(r.npcId); return n ? { x: n.x, y: n.y } : {}; };
	const stations = rows.map(r => ({ id: String(r.npcId), name: r.npc, in: r.give, q: r.giveN, out: r.item, ymin: r.recvMin, ymax: r.recvMax, p: 0.5, m: r.tries, c: r.parleyBase > 0 ? Math.floor(r.parleyBase * rate) : parley.perTrade, ...at(r) }));

	const fromPile = orders.landFrom === 'stock', pileFirst = !fromPile && orders.landFrom !== 'market';
	const goods = {};
	const names = new Set([...rows.flatMap(r => [r.give, r.item]), ...Object.keys(stock), ...Object.keys(dock)]);
	for (const name of names) {
		const level = levelOf(name) ?? 0;
		const price = level ? null : prices[name];
		// Shore goods from the sailor's own pile cost nothing and run out at
		// the pile; bought ones cost the Market's price and run out at its
		// listing, where it gave one.
		// By default both: `own` of them free, off the pile, the rest bought.
		const own = level || !pileFirst ? 0 : land.get(name) || 0;
		const cap = level ? null : fromPile ? (land.get(name) || 0) : price && Number.isFinite(price.stock) ? price.stock + own : null;
		goods[name] = {
			level,
			w: weightOf(name) || 0,
			p: level && sellable(name, orders) && !keep.includes(name) ? sellOf(name) || 0 : 0,
			b: level || fromPile ? 0 : (price && price.each) || 0,
			cap,
			...(own > 0 ? { own } : {}),
			stack: stacks(name)
		};
	}
	const floors = {};
	// A floor is about everything the sailor holds, wherever it lies (chainRun's
	// `owned`): what is in neither the hold nor the harbour counts towards it.
	// Laid from the hold alone, the wharf step's route kept the few goods just
	// ticked aboard, 1,800 more ashore, and dropped their trades (2026-12-28).
	const away = name => (opts.owned ? Math.max(0, (opts.owned[name] || 0) - (stock[name] || 0) - (dock[name] || 0)) : 0);
	for (const name of names) { const f = floorOf(name, orders) - away(name); if (f > 0) floors[name] = f; }

	// Home: the start harbour's storage when it has one, else the storage
	// nearest it. The dock goods are the start harbour's, loaded at the start.
	const home = stashes.find(w => w.at === start.name) || stashes.reduce((a, w) => (!a || seaDist(start, w) < seaDist(start, a) ? w : a), null);
	// A storage chosen to finish at is the only one the run calls at
	// besides home, as chainRun always had it: the new planner called
	// wherever was nearest, and a sailor who keeps everything at Iliya
	// was sent to drop at Velia (ccjmne, #15).
	const calls = prefer ? stashes.filter(w => w.at === prefer.at || w === home) : stashes;
	const depots = calls.map(w => ({ id: w.at, x: w.x, y: w.y, storage: w === home ? { ...dock } : {} }));
	// The wharves that fill the ration pool and trade nothing: every
	// supply wharf that is not a storage the run calls at (opts.supplies,
	// barter/route.js) -- the storages left out still sell rations.
	const supplyWharfs = opts.rations ? (opts.supplies || []).filter(w => !calls.some(x => x.at === w.at)) : [];
	const objs = [start, ...calls, ...supplyWharfs, ...rows.map(r => npcById.get(r.npcId))];
	const points = ['start', ...calls.map(w => w.at), ...supplyWharfs.map(w => supplyId(supplyWharfs, w)), ...rows.map(r => String(r.npcId))];
	const matrix = objs.map(a => objs.map(b => (a === b ? 0 : seaDist(a, b) * METRES_PER_PX)));
	// Leg by leg as the app sails and times them: straight from one stop to
	// the next, never by way of a third (the bench's instances take the
	// shortest way round; a run laid on those came out longer in the tab).

	const pause = orders.pause || { isle: 0, call: 0 };
	const I = {
		name: 'live', goods, stations, depots, ...(supplyWharfs.length ? { supplies: supplyWharfs.map(w => ({ id: supplyId(supplyWharfs, w), x: w.x, y: w.y })) } : {}),
		start: { id: 'start', x: start.x, y: start.y },
		travel: { points, matrix },
		// What every leg costs beyond the sailing, as the tab times it.
		service: { station: pause.isle || 0, depot: pause.call || 0, leg: ship && ship.lag > 0 ? ship.lag : 0 },
		vehicle: { Wfree: hold.free, Wdeal: hold.deal ?? hold.free, Wmax: hold.max ?? hold.deal ?? hold.free, speed: (ship && ship.speed > 0 ? speedMs(ship.speed, ship.cal) : speedMs(100)) / MID_PACE, slowAtMax: 0.5, ...(Number.isFinite(hold.slots) && hold.slots > 0 ? { slots: hold.slots } : {}), ...(opts.rations ? { rations: { reserve: 0.1, ...opts.rations } } : {}), ...(opts.bag && opts.bag.free > 0 ? { bag: { free: opts.bag.free, slots: Number.isFinite(opts.bag.slots) ? opts.bag.slots : Infinity } } : {}) },
		// The bar as it stands, and the vouchers apart: each comes on its own
		// cooldown, so a bar and four vouchers are not one bigger bar.
		budgets: parley.vouchers > 0 && parley.held > 0
			? { P: parley.held, H: null, vouchers: { n: parley.vouchers, each: PARLEY.voucher, max: PARLEY.max, cooldownH: 2 } }
			: { P: parley.bar, H: null },
		initial: { hold: { ...stock }, floors },
		// `way` only so a plan kept for one way of sailing is not handed to another.
		rules: { pace, way: orders.way || 'sea', dropPolicy: 'any', home: home.at, end: prefer ? prefer.at : home.at, underWaySpeed: ship && ship.speed > 0 ? speedMs(ship.speed, ship.cal) : speedMs(100), ...(opts.aim && (opts.aim.kind === 'coins' || opts.aim.coins) ? { coinWorth: COIN_WORTH } : {}), ...(opts.aim && opts.aim.targets ? { stock: { kind: opts.aim.kind, targets: opts.aim.targets, ...(opts.aim.items ? { items: opts.aim.items } : {}), held: Object.fromEntries(opts.aim.held || []) } } : {}) },
		objective: 'silver_per_hour',
		// The quests the run takes in, weighed by the search's last pass.
		...(opts.quests && opts.quests.list.length ? { quests: { ...opts.quests, mPerPx: METRES_PER_PX } } : {}),
		meta: {}
	};
	const chains = chosen.map((c, k) => ({ id: k, rungs: c.rungs.map(r => String(r.npcId)), top: c.top }));
	return { I, rowOf, chains, home, supplyWharfs };
}

/**
 * The plan for the chosen chains: every island of theirs, in the order and
 * with the attempts and calls that make the most silver inside the
 * session (with none, however long it takes). `effort` as chainRun takes
 * it: 0 the chains' thin ladders in a quick order, 1 the route searched,
 * 2 the search over attempts, order and calls (ALNS).
 *
 * Judged an hour at a time, as it was, it thinned every island's trades
 * and threaded the trips together: the run the search proposed, laid
 * again once its goods were ticked aboard, came out at half the silver
 * (2026-10-07, real boards).
 */
export function planFor(I, chains, how = {}) {
	return shortOf(I, findFor(I, chains, how), chains);
}
// The same before it is shortened, for a laying that has another to weigh it
// against: the better is picked first and only that one shortened, or an edit
// of a 56-stop run held the page 8 s.
function findFor(I, chains, { effort = 2, seed = 1, session = 0, way = 'sea' } = {}) {
	const must = chains.map(c => c.rungs[c.rungs.length - 1]);
	I.rules.hours = session > 0 ? session : CLEAR;
	// Three ways to start: the climbs threaded together by the shortest
	// route; one after another as ticked; one after another, the best
	// first -- a trip each, which a stocked storage and a small hold need.
	const solo = new Map(chains.map(c => [c.id, finish(I, c.rungs.map(at => ({ at })), 0).f]));
	const best1st = chains.slice().sort((a, b) => solo.get(b.id) - solo.get(a.id));
	// The chain way -- the sailor's order, "chain after chain" -- sails each
	// climb whole before the next: the climbs one after another, and no
	// search that would thread them together.
	// Each climb asked for as the hold carries it, and, where that is less
	// than its islands allow, whole as well.
	const ways = overHold(I, chains) ? [I, asWhole(I)] : [I];
	// With a bag, laid as if without one too (see seek).
	if (I.vehicle.bag) { const { bag, ...vehicle } = I.vehicle; void bag; ways.push({ ...I, vehicle }); }
	const tried = ways.map(J => {
		let seq = [];
		for (const c of chains) seq = withChain(J, seq, c.rungs);
		const starts = way === 'chain' ? [serial(J, seq, chains), serial(J, seq, best1st)] : [reorder(J, seq, { effort: Math.min(effort, 2) }), serial(J, seq, chains), serial(J, seq, best1st)];
		return starts.map(s => finish(J, s, 0, { must })).sort((a, b) => b.f - a.f)[0];
	});
	if (effort < 2 || way === 'chain') return { plan: trimLoads(I, tried.sort((a, b) => b.f - a.f)[0].plan), asIs: true };
	const laid = ways.map((J, k) => search(J, { mu: 0, ties: true, timeMs: Infinity, most: WORK, seed, pool: chains, fixed: true, warm: { seq: tried[k].visits, calls: tried[k].calls } }));
	return roundOf(I, laid.map(x => ({ x, r: rankOf(I, x.plan, must) })).reduce((a, b) => (better(b.r, a.r) ? b : a)).x, chains);
}

// How many ways `shorten` sails at most, counted and not timed, as WORK is.
// A run ticked by hand is laid on the page's own thread: on the heaviest real
// days (58 stops) a thousand keep it to 3 s and give up 2 % of the way that
// four thousand find. A proposal is searched in the worker and has them all.
const PAGE = 1000, WORKER = 4000;

/**
 * The plan as it will be sailed, its stops tried in every other place: one
 * to three together, islands and wharf calls alike, either way round, and
 * the shorter way kept while the run gives up nothing -- what it earns and
 * fills, the trades, the quests, the cost, and no load brought back. The run
 * still ends at its wharf, unloaded: its last call moved up the way saved two
 * minutes and left the last islands' goods in the hold, on a quarter of the
 * real days (2026-12-27). The
 * passes before it lay the calls afresh round every island they move, and so
 * never see the plan's own calls in another order: of 1,513 plans laid on the
 * real days, 681 had such a way, 8 min shorter at the middle (2026-12-02).
 */
export function shorten(I, plan0, must = [], most = PAGE) {
	const { idx, dist } = indexOf(I);
	const gap = (a, b) => (idx.has(a) && idx.has(b) ? dist(a, b) : 0);
	// Judged in the order of what it costs to ask: the quests last, and only
	// of a way that could still be the shorter one.
	const look = (p, than, by = 1 / 120) => {
		const e = robustEval(I, p), dealt = new Set(e.run.log.filter(x => x.kind === 'station' && x.a > 0).map(x => x.at)), cost = e.cost || 0;
		const t = { earn: e.f + cost - (must.filter(id => !dealt.has(id)).length + (e.run.deviations.starved || 0)) * MISSED, cost, trades: e.run.trades, waste: e.run.pointless, dealt, off: 0, hours: e.T, left: Object.entries(e.run.hold).reduce((a, [g, n]) => a + (I.goods[g] && I.goods[g].level > 0 ? n : 0), 0) };
		if (than && !(t.hours < than.hours - by && t.earn >= than.earn - 1e-6 && t.cost <= than.cost + 1e-6 && t.trades >= than.trades && t.left <= than.left + 1e-6
			&& Object.keys(than.waste).every(k => t.waste[k] <= than.waste[k]) && [...than.dealt].every(id => dealt.has(id)))) return null;
		const q = questsOn(I, e.run);
		if (q) { t.off = q.off; t.hours += q.hours; }
		return than && !(t.off <= than.off && t.hours < than.hours - by) ? null : t;
	};
	let plan = plan0, cur = look(plan0);
	// A first call at the harbour the ship is in is no call: what it loads
	// is loaded before casting off. It was the run's first stop, a minute
	// at the wharf to take what the wharf step could have (2026-12-27).
	// However little it saves: a ship that spends no time at a wharf kept it.
	const castOff = () => {
		const v = plan.visits[0];
		if (!v || v.at !== I.rules.home || plan.visits.length < 2) return;
		const load = { ...(plan.load || {}) }, store = { ...(plan.store || {}) };
		for (const [g, n] of Object.entries(v.load || {})) {
			// Bought to be stored for that very call: it stays aboard.
			const kept = Math.min(n, store[g] || 0);
			if (kept > 0) { store[g] -= kept; if (!(store[g] > 1e-9)) delete store[g]; }
			if (n - kept > 1e-9) load[g] = (load[g] || 0) + n - kept;
		}
		const p = { ...plan, load, ...(plan.store ? { store } : {}), visits: plan.visits.slice(1) }, t = look(p, cur, -1e-9);
		if (t) { plan = p; cur = t; }
	};
	castOff();
	// What failed between the same two stops is not tried there again until
	// nothing else is left, and then everything is, once more.
	const failed = new Set();
	let stale = false, looks = 0;
	for (let guard = 0; guard < 80; guard++) {
		const V = plan.visits, moves = [];
		const way = vs => { let d = 0, from = 'start'; for (const v of vs) { d += gap(from, v.at); from = v.at; } return d; };
		const now = way(V);
		const last = V.length && !I.stations.some(s => s.id === V[V.length - 1].at) ? 1 : 0;
		for (let len = 1; len <= 3; len++) for (let i = 0; i + len <= V.length - last; i++) {
			const rest = [...V.slice(0, i), ...V.slice(i + len)], b = V.slice(i, i + len);
			for (let j = 0; j <= rest.length - last; j++) for (const blk of len > 1 ? [b, b.slice().reverse()] : [b]) {
				if (j === i && blk === b) continue;
				const visits = oneStop(I, [...rest.slice(0, j), ...blk, ...rest.slice(j)]), d = way(visits);
				if (d < now - 1) moves.push({ visits, d, key: `${V[i - 1] ? V[i - 1].at : ''}|${blk.map(v => v.at)}|${rest[j - 1] ? rest[j - 1].at : ''}|${rest[j] ? rest[j].at : ''}` });
			}
		}
		moves.sort((a, b) => a.d - b.d);
		let next = null;
		for (const m of moves) {
			if (failed.has(m.key)) continue;
			if (looks++ >= most) return plan;
			const p = { ...plan, visits: m.visits }, t = look(p, cur);
			if (t) { next = { p, t }; break; }
			failed.add(m.key);
		}
		if (!next) {
			if (!stale) break;
			failed.clear();
			stale = false;
			continue;
		}
		stale = true;
		plan = next.p;
		cur = next.t;
		castOff();
	}
	return plan;
}
// The plan found, shortened as it was and as laid round the quests, the better
// kept: each way down ends where no one move helps, and the one laid round the
// quests ended 13 km longer than the other with the same quests in.
const roundOf = (I, found, chains) => {
	const round = roundQuests(I, found, { pool: chains, fixed: true });
	return { plan: trimLoads(I, round.plan), other: round.plan === found.plan ? null : found.plan };
};
const shortOf = (I, { plan, other, asIs }, chains) => {
	if (asIs) return plan;
	const must = chains.map(c => c.rungs[c.rungs.length - 1]);
	const a = laidShort(I, plan, must);
	if (!other) return a;
	const b = laidShort(I, other, must);
	return better(rankOf(I, b, must), rankOf(I, a, must)) ? { ...b, long: longOf(a) } : a;
};
// Two calls running at one wharf are one, loading what both did: two units
// waiting at Iliya had a run sail home between two islands beside each other,
// 17 min of 72, for want of taking them the call before.
const oneStop = (I, visits) => {
	const { station } = indexOf(I), out = [];
	const sum = (a, b) => { const o = { ...a }; for (const [g, n] of Object.entries(b)) o[g] = (o[g] || 0) + n; return o; };
	for (const v of visits) {
		const was = out[out.length - 1];
		if (!was || was.at !== v.at || station.has(v.at)) { out.push(v); continue; }
		const one = { ...was, ...v };
		for (const k of ['load', 'fromBag']) if (was[k] && v[k]) one[k] = sum(was[k], v[k]);
		out[out.length - 1] = one;
	}
	return out;
};
// Trimmed and shortened in turn until neither finds more: a load cut can free
// a shorter way, and the other way about. `long` is the plan before it was
// shortened: what a later laying starts from. Started from the short one, the
// search ended lower on 127 of 1,179 edits by hand (2026-12-02), and a hold
// with more aboard than planned had goods carried to the storage twice.
const longOf = plan => plan.long || plan;
const laidShort = (I, plan0, must, most) => {
	const { long: _, ...bare } = plan0;
	const first = trimLoads(I, bare);
	let plan = first;
	for (let k = 0; k < 4; k++) {
		const q = shorten(I, plan, must, most);
		if (q === plan) break;
		plan = trimLoads(I, q);
	}
	return plan === first ? plan : { ...plan, long: first };
};

/**
 * The plan found, its islands laid round the quests the run takes in. The
 * search moves an island to where it adds the least sailing and never sees
 * the quest stops laid after it, so the zig-zags the quests make are left
 * to this pass (Liara, 2026-11-22). Nothing when there are no quests.
 *
 * `wide`: then, quests or none, the islands moved again, wider, for a
 * shorter way that earns, fills and quests no less. The rounds of the price
 * of time hand the last search a long laying it does not always undo (a
 * stock run buying its land goods, godspeed 2026-11-28); 687 server days
 * replayed against the round-0 tie alone: none earns, fills or quests
 * less, 53 shorter (median -3.3 %), no more time. Ranked as rankOf ranks,
 * the cost before the hours: shorter but dearer is no better.
 */
export function roundQuests(I, found, { pool, fixed = false, wide = false } = {}) {
	if (!found.plan) return found;
	const chains = pool || chainsOf(I), must = fixed ? chains.map(c => c.rungs[c.rungs.length - 1]) : [];
	const out = I.quests && I.quests.list && I.quests.list.length ? relocate(I, found, chains, must) : found;
	if (!wide) return whileThere(I, out, chains, must);
	// Twice, the calls going with their islands and the calls free to stay,
	// the better kept: each takes the first move that ranks higher, and the
	// second's moves led some days to a longer way the first never took.
	const go = relocate(I, out, chains, must, { rounds: 8, short: 48, tries: 12 });
	const stay = relocate(I, out, chains, must, { rounds: 8, short: 48, tries: 12, stay: true });
	return whileThere(I, go.rank && stay.rank && better(stay.rank, go.rank) ? stay : go, chains, must);
}

/**
 * An island at a wharf the run calls at anyway, dealt at that call when its
 * goods are aboard by then, not on a sail back later: Priko is 71 m from the
 * Iliya wharf, and the run carried its five Teas past two calls there, out to
 * Haemo and back, to sell five [Level 7]s at one more call where the first
 * would have sold ten (2026-12-01). On the chart the two ways are the same to
 * a metre, so no move that has to shorten the way ever tries it. Kept when
 * the run earns, quests and costs no less and is not a minute longer.
 */
const NEAR = 500;
function whileThere(J, found, chains, must) {
	if (!found.plan || !found.seq || !(found.calls || []).length) return found;
	const { station } = indexOf(J);
	const P = J.travel.points, M = J.travel.matrix, ix = new Map(P.map((p, i) => [p, i]));
	const gap = (a, b) => (ix.has(a) && ix.has(b) ? M[ix.get(a)][ix.get(b)] : Infinity);
	const climbsOf = id => chains.filter(c => c.rungs.includes(id));
	let cur = { ...found, rank: found.rank || rankOf(J, found.plan, must) };
	const fits = (r, c) => r.hours <= c.hours + 1 / 60 && r.earn >= c.earn - 1e-6 && r.off <= c.off && r.cost <= c.cost + 1e-6;
	for (let guard = 0; guard < 8; guard++) {
		const seq = cur.seq, calls = cur.calls || [];
		let moved = false;
		for (let k = seq.length - 1; k > 0 && !moved; k--) {
			if (!station.has(seq[k].at)) continue;
			for (const c of calls) {
				const p = seq.findIndex(v => v.at === c.before);
				if (p < 0 || p >= k || gap(seq[k].at, c.at) > NEAR) continue;
				// The rungs below it dealt before the call, the rungs above after it.
				const order = [...seq.slice(0, p), seq[k], ...seq.slice(p, k), ...seq.slice(k + 1)];
				const pos = new Map(order.map((v, i) => [v.at, i]));
				if (!climbsOf(seq[k].at).every(ch => ch.rungs.every((r, j, rs) => !j || !pos.has(r) || !pos.has(rs[j - 1]) || pos.get(rs[j - 1]) < pos.get(r)))) continue;
				const out = finish(J, order, 0, { calls, must });
				const rank = rankOf(J, out.plan, must);
				if (!fits(rank, cur.rank)) continue;
				cur = { seq: out.visits, calls: out.calls, plan: out.plan, f: out.f, R: out.R, T: out.T, cost: out.cost, rank };
				moved = true;
				break;
			}
		}
		if (!moved) break;
	}
	return cur;
}

// Two calls at one wharf before one island are one call, loading what both did.
const oneCall = (xs, c) => {
	const k = xs.findIndex(x => x.at === c.at && x.before === c.before);
	if (k < 0) return [...xs, c];
	const sum = (a, b) => { if (!a && !b) return undefined; const o = { ...(a || {}) }; for (const [g, n] of Object.entries(b || {})) o[g] = (o[g] || 0) + n; return o; };
	const was = xs[k], load = sum(was.load, c.load), fromBag = sum(was.fromBag, c.fromBag);
	return xs.map((x, i) => (i === k ? { ...was, ...(load ? { load } : {}), ...(fromBag ? { fromBag } : {}) } : x));
};
/**
 * The islands moved, a block of one to three at a time, where the quest
 * stops make the way shorter or take more quests in. The search puts an
 * island back where it adds least sailing, knowing nothing of the stops
 * laid round it after, so it never finds these. Each climb keeps its
 * order; a move is laid again for real and kept when it ranks higher
 * (rankOf: earnings, then quests, then hours). Only the moves shortest without the quests
 * are laid with them, and only the best of those for real: laid on every
 * move, a run with a dozen hunts took fifty seconds (2026-11-22).
 */
function relocate(J, found, chains, must, { rounds = 4, short = 48, tries = 6, stay: free = false } = {}) {
	const Q = J.quests && J.quests.list && J.quests.list.length ? J.quests : null;
	if (found.seq.length < 3) return found;
	const { station } = indexOf(J);
	const wharf = new Map([...J.depots, ...(J.supplies || [])].map(d => [d.id, d]));
	const pointOf = at => station.get(at) || wharf.get(at);
	const lay = Q && { detour: Q.detour, forced: new Set(Q.forced || []), progress: q => (Q.progress || {})[q.id] || 0, legSecs: px => px * Q.mPerPx / J.vehicle.speed + (J.service.leg || 0) + (J.service.depot || 0) };
	const lead = (Q && Q.lead) || [];
	const len = xs => xs.slice(1).reduce((a, p, k) => a + Math.hypot(p.x - xs[k].x, p.y - xs[k].y), 0);
	// The route a move makes with the calls where they stood, before it is
	// laid again for real: its points, and the trades made at each.
	const route = (order, calls) => {
		const pts = [...lead, J.start], trades = pts.map(() => 0);
		for (const v of order) {
			for (const c of calls) if (c.before === v.at) { pts.push(pointOf(c.at)); trades.push(0); }
			pts.push(pointOf(v.at)); trades.push(v.a || 0);
		}
		return pts.some(p => !p || !Number.isFinite(p.x)) ? null : { pts, trades };
	};
	const look = r => { if (!Q) return len(r.pts); const laid = layQuests(Q.list, r.pts, { ...lay, trades: r.trades }); return laid.off.length * 1e9 + len(laid.route); };
	const climbsOf = id => chains.map((c, k) => (c.rungs.includes(id) ? k : -1)).filter(k => k >= 0);
	let cur = { ...found, rank: rankOf(J, found.plan, must) };
	for (let round = 0; round < rounds; round++) {
		const seq = cur.seq, calls = cur.calls || [], n = seq.length;
		const climbs = seq.map(v => climbsOf(v.at));
		const keeps = idx => {
			const last = new Map();
			for (const i of idx) for (const k of climbs[i]) { if ((last.get(k) ?? -1) > i) return false; last.set(k, i); }
			return true;
		};
		const here = route(seq, calls);
		if (!here) return cur;
		const now = look(here);
		const moves = [];
		for (let size = 1; size <= 3; size++) {
			for (let i = 0; i + size <= n; i++) {
				const rest = [...Array(n).keys()].filter(k => k < i || k >= i + size);
				const block = [...Array(size).keys()].map(k => i + k);
				// A call goes with the island it stands before, or stays where it
				// was, before the island after the block: Starry Midnight Port
				// moved beside Grándiha took its Iliya call along, and the way
				// out to it and back to Iliya stayed (2026-12-01).
				const inBlock = new Set(block.map(k => seq[k].at)), after = i + size < n ? seq[i + size].at : null;
				const stay = free && after && calls.some(c => inBlock.has(c.before))
					? calls.map(c => (inBlock.has(c.before) ? { ...c, before: after } : c)).reduce(oneCall, [])
					: null;
				for (let j = 0; j <= rest.length; j++) {
					if (j === i) continue;
					const idx = [...rest.slice(0, j), ...block, ...rest.slice(j)];
					if (!keeps(idx)) continue;
					const order = idx.map(k => seq[k]);
					for (const cs of stay ? [calls, stay] : [calls]) {
						const r = route(order, cs);
						if (r) moves.push({ order, calls: cs, r, plain: len(r.pts) });
					}
				}
			}
		}
		moves.sort((a, b) => a.plain - b.plain);
		const hopeful = moves.slice(0, short).map(m => ({ ...m, cost: look(m.r) })).filter(m => m.cost < now - 1).sort((a, b) => a.cost - b.cost).slice(0, tries);
		let moved = false;
		for (const m of hopeful) {
			const out = finish(J, m.order, 0, { calls: m.calls, must });
			const rank = rankOf(J, out.plan, must);
			if (!better(rank, cur.rank)) continue;
			cur = { seq: out.visits, calls: out.calls, plan: out.plan, f: out.f, R: out.R, T: out.T, cost: out.cost, rank };
			moved = true;
			break;
		}
		if (!moved) break;
	}
	return cur;
}

/**
 * A run in chainRun's shape from a plan, sailed robust -- counted at the
 * least an island pays and weighed at the most, as chainRun counts -- so
 * that the numbers the tab shows are the ones the plan can promise.
 */
export function runOf(I, plan, { chosen, rowOf, stashes, parley, prices = {}, orders = PLAIN_ORDERS, land = new Map(), supplies = [] }) {
	const r = simulate(I, planPolicy(plan), { mode: 'robust' });
	const wharfOf = new Map([...supplies.map(w => [supplyId(supplies, w), w]), ...stashes.map(w => [w.at, w])]);
	const inChain = new Map();
	chosen.forEach((c, k) => c.rungs.forEach(x => { const id = String(x.npcId); if (!inChain.has(id)) inChain.set(id, []); inChain.get(id).push(k); }));
	const G = I.goods;
	const fromPile = orders.landFrom === 'stock';

	// Each island stop belongs to the climb it serves: of the chains through
	// it, the one whose rung below was dealt last -- or, at a foot, the first.
	const stops = [], sold = [], stashed = [];
	const dealtAt = new Map();   // station id -> index in stops
	let chainNow = 0, weightStart = 0, peak = 0;
	const lotStarts = [];        // stop index of each home reload
	for (const e of r.log) {
		if (e.kind === 'start') { weightStart = e.W; peak = e.W; continue; }
		peak = Math.max(peak, e.W);
		if (e.kind === 'station') {
			if (!(e.a > 0)) continue;
			const ks = inChain.get(e.at) || [0];
			let k = ks[0], best = -1;
			for (const kk of ks) {
				const rs = chosen[kk].rungs, j = rs.findIndex(x => String(x.npcId) === e.at);
				const below = j > 0 ? dealtAt.get(String(rs[j - 1].npcId)) : undefined;
				if (below !== undefined && below > best) { best = below; k = kk; }
			}
			chainNow = k;
			dealtAt.set(e.at, stops.length);
			const row = rowOf.get(e.at);
			// Each exchange at its own Parley, as the plan was laid: a Crow Coin
			// trade costs more than a trade for goods.
			const each = I.stations.find(s => s.id === e.at)?.c ?? parley.perTrade;
			stops.push({ ...row, times: e.a, parley: e.a * each, level: levelOf(row.give) || 0, weightAfter: e.W, chain: k });
			continue;
		}
		if (e.kind !== 'depot' && e.kind !== 'supply') continue;
		const wharf = wharfOf.get(e.at);
		// A call that only fills the ration pool is the tab's own refill
		// stop, laid by the planner and kept as laid (`fixed`).
		// The bag: what comes out of it for the islands, or to be sold or
		// left here, and what goes into it.
		const fetched = Object.entries({ ...(e.unbagged || {}), ...(e.fetched || {}) }).map(([item]) => ({ item, n: ((e.unbagged || {})[item] || 0) + ((e.fetched || {})[item] || 0) }));
		const parked = Object.entries(e.parked || {}).map(([item, n]) => ({ item, n }));
		// What may be aboard past the count: any more than `n` left here.
		const shed = Object.entries(e.shed || {}).map(([item, n]) => ({ item, n }));
		if (!fetched.length && !parked.length && !shed.length && (e.kind === 'supply' || (!Object.keys(e.sold).length && !Object.keys(e.dropped).length && !Object.keys(e.loaded).length && e.refilled > 0))) {
			stops.push({ wharf: { name: wharf.name, at: wharf.at, x: wharf.x, y: wharf.y }, dropped: [], loads: [], weightAfter: e.W, chain: chainNow, refill: true, fixed: true });
			continue;
		}
		// A supply wharf keeps no storage: only the bag and the hold there.
		const stop = { wharf, dropped: [], weightAfter: e.W, chain: chainNow, ...(e.kind === 'supply' ? { bagOnly: true } : {}) };
		const items = Object.entries(e.sold).map(([item, n]) => ({ item, n, total: n * sellOf(item) }));
		if (items.length) {
			stop.sale = { n: items.reduce((a, x) => a + x.n, 0), total: items.reduce((a, x) => a + x.total, 0), levels: [...new Set(items.map(x => levelOf(x.item)))].sort((a, b) => b - a), items };
			for (const x of items) sold.push({ item: x.item, n: x.n, each: sellOf(x.item), total: x.total, at: wharf.at, chain: chainNow });
		}
		for (const [item, n] of Object.entries(e.dropped)) {
			stop.dropped.push({ item, n });
			stashed.push({ item, n, at: wharf.at, each: sellOf(item), total: n * sellOf(item), chain: chainNow });
		}
		const loads = Object.entries(e.loaded).map(([item, n]) => ({ item, n }));
		if (loads.length) stop.loads = loads;
		// Out of the sailor's bag at this wharf: a later trip's goods, as
		// chainRun's `fromBag` -- the trip starts here, not at home.
		if (fetched.length) stop.fromBag = fetched;
		if (parked.length) stop.toBag = parked;
		if (shed.length) stop.shed = shed;
		if (loads.length || Object.keys(e.fetched || {}).length) lotStarts.push(stops.length);
		stops.push(stop);
	}

	// The chains in the order the run first meets them; every chosen chain
	// is in it, sailed or not, so a tag and a cut can name any of them.
	const orderIdx = [];
	for (const s of stops) if (s.npcId && !orderIdx.includes(s.chain)) orderIdx.push(s.chain);
	chosen.forEach((_, k) => { if (!orderIdx.includes(k)) orderIdx.push(k); });
	const remap = new Map(orderIdx.map((k, i) => [k, i]));
	for (const s of stops) s.chain = remap.get(s.chain) ?? 0;
	for (const x of [...sold, ...stashed]) x.chain = remap.get(x.chain) ?? 0;
	const order = orderIdx.map(k => chosen[k]);

	// Trips: the run is cut at each call home that loads a later trip's goods.
	const lotOfStop = i => lotStarts.filter(s => s <= i).length;
	const lots = [];
	for (const [i, s] of stops.entries()) {
		if (!s.npcId) continue;
		const L = lotOfStop(i);
		while (lots.length <= L) lots.push([]);
		if (!lots.some(l => l.includes(s.chain))) lots[L].push(s.chain);
	}
	for (const s of stops) for (const l of [...(s.loads || []), ...(s.fromBag || [])]) l.lot = lotOfStop(stops.indexOf(s));
	order.forEach((_, i) => { if (!lots.some(l => l.includes(i))) (lots[lots.length - 1] || (lots[0] = [])).push(i); });

	// Why a climb stopped short of its top: the first rung of it the run did
	// not deal, and what the simulator said stopped it there.
	const why = new Map(r.log.filter(e => e.kind === 'station').map(e => [e.at, e]));
	const heldAll = g => (I.initial.hold[g] || 0) + I.depots.reduce((a, d) => a + ((d.storage || {})[g] || 0), 0);
	const floorKeeps = g => (I.initial.floors[g] || 0) > 0 && heldAll(g) <= I.initial.floors[g];
	const cut = [];
	order.forEach((c, i) => {
		const top = c.rungs[c.rungs.length - 1];
		const done = c.rungs.filter(x => stops.some(s => s.npcId && String(s.npcId) === String(x.npcId) && s.chain === i)).length;
		if (stops.some(s => s.npcId && String(s.npcId) === String(top.npcId))) return;
		const at = c.rungs.find(x => !stops.some(s => s.npcId && String(s.npcId) === String(x.npcId))) || top;
		// An island the run never sails to logs nothing to say why: it is
		// sailed to alone, from the start, and asked (a hold of one slot was
		// "nothing to hand over", the audit 2026-12-27).
		const probe = () => {
			const id = String(at.npcId), s = I.stations.find(x => x.id === id);
			if (!s || done > 0) return undefined;
			const vs = [{ at: id, a: s.m }, { at: I.rules.end, sell: 'spare', drop: 'spare' }];
			const q = simulate(I, planPolicy({ ...startOf(I, vs), visits: vs }), { mode: 'robust' });
			const x = q.log.find(y => y.kind === 'station');
			if (!x || !x.why) return undefined;
			if (x.why !== 'goods') return x;
			// Held, and yet none came aboard: the hold would not take it.
			if (levelOf(at.give) === null || heldAll(at.give) < at.giveN) return undefined;
			const W = q.log[0].W || 0;
			return { ...x, W, why: I.vehicle.Wfree - W < at.giveN * weightOf(at.give) ? 'weight' : 'slots' };
		};
		const e = why.get(String(at.npcId)) || (plan.tried || {})[String(at.npcId)] || probe();
		const base = { chain: i, npc: at.npc, npcId: at.npcId, give: at.give, item: c.item, done, of: c.rungs.length, top };
		const shore = levelOf(at.give) === null;
		if (e && e.why === 'weight') cut.push({ ...base, why: 'hold', need: Math.max(0, Math.round(at.recvMax * weightOf(at.item) - at.giveN * weightOf(at.give))), free: Math.max(0, Math.round((I.rules.pace === 'full' ? I.vehicle.Wdeal : I.vehicle.Wfree) - (e.W || 0))) });
		// The hold's slots, not its weight: said as such, not as nothing to
		// hand over (the audit, 2026-12-27).
		else if (e && e.why === 'slots') cut.push({ ...base, why: 'slots', used: e.slotsUsed ?? I.vehicle.slots, slots: I.vehicle.slots, need: 1 });
		else if (e && e.why === 'over') cut.push({ ...base, why: 'over', over: Math.round((e.W || 0) - I.vehicle.Wfree) });
		else if (e && e.why === 'parley') cut.push({ ...base, why: 'parley' });
		else if (e && e.why === 'floor') cut.push({ ...base, why: 'floor', good: at.give, level: levelOf(at.give), floor: floorOf(at.give, orders), owned: heldAll(at.give) + floorOf(at.give, orders) - (I.initial.floors[at.give] || 0), want: at.giveN });
		else if (shore && G[at.give] && G[at.give].cap !== null && !fromPile) cut.push({ ...base, why: 'market', good: at.give, want: at.giveN, listed: G[at.give].cap - (G[at.give].own || 0), held: land.get(at.give) || 0 });
		// A floor that keeps every one held: the run never sails to the
		// island, so the simulator logs no visit to say so (ccjmne, #18).
		else if (!shore && floorKeeps(at.give)) cut.push({ ...base, why: 'floor', good: at.give, level: levelOf(at.give), floor: floorOf(at.give, orders), owned: heldAll(at.give) + floorOf(at.give, orders) - I.initial.floors[at.give], want: at.giveN });
		else cut.push({ ...base, why: 'nothing' });
	});

	// What was bought ashore, or taken from the sailor's pile of it.
	const start = r.log.find(e => e.kind === 'start') || { bought: {}, loaded: {} };
	const ownOf = item => (fromPile ? Infinity : (G[item] && G[item].own) || 0);
	const boughtRows = Object.entries(start.bought || {}).map(([item, n]) => [item, n - Math.min(n, ownOf(item))]).filter(([, n]) => n > 1e-9).map(([item, n]) => {
		const p = prices[item] || { each: 0, how: 'unpriced' };
		// `store`: of those, left in the harbour's storage for a later trip
		// (common.js loadLate), loaded at the call home before its island.
		const kept = (start.stored || {})[item] || 0;
		return { item, n, each: p.each, how: p.how, total: Math.ceil(n) * p.each, stock: Number.isFinite(p.stock) ? p.stock : null, ...(kept > 0 ? { store: kept } : {}) };
	});
	const takenRows = Object.entries(start.bought || {}).map(([item, n]) => ({ item, n: Math.min(n, ownOf(item)) })).filter(t => t.n > 1e-9).map(t => ({ ...t, left: Math.max(0, (land.get(t.item) || 0) - t.n) }));
	const kept = Object.entries(r.hold).filter(([item, n]) => n > 1e-9 && levelOf(item) !== null)
		.map(([item, n]) => ({ item, n, each: sellOf(item), total: n * sellOf(item), stock: Math.min(n, I.initial.floors[item] || 0) }))
		.sort((a, b) => b.total - a.total || a.item.localeCompare(b.item));
	const silver = sold.reduce((a, s) => a + s.total, 0);
	const cost = boughtRows.reduce((a, b) => a + b.total, 0);
	return {
		order, lots, stops, sold, kept, stashed,
		loaded: Object.entries(start.loaded || {}).map(([item, n]) => ({ item, n })),
		// The bag as chainRun reports it: what goes into it before casting off.
		bagLoaded: Object.entries(start.bagged || {}).map(([item, n]) => ({ item, n })), bagFromHold: r.trades ? Object.entries(start.parked || {}).map(([item, n]) => ({ item, n })) : [], bagShort: false,
		bag: I.vehicle.bag ? { free: I.vehicle.bag.free, slots: Number.isFinite(I.vehicle.bag.slots) ? I.vehicle.bag.slots : null } : null,
		// The bag at its fullest, and, set up and never used, said so -- as
		// chainRun says it (parts.js), not left to look forgotten.
		...(I.vehicle.bag && !r.log.some(e => e.bagW > 1e-9) ? { bagNote: { why: 'unneeded' } } : {}),
		landLoaded: Object.entries(start.bought || {}).map(([item, n]) => ({ item, n: n - ((start.stored || {})[item] || 0) })).filter(l => l.n > 1e-9),
		bagPeak: r.log.reduce((a, e) => Math.max(a, e.bagW || 0), 0),
		cut, skippedWhole: [],
		bought: boughtRows, taken: takenRows,
		cost, net: silver - cost, silver,
		keptWorth: kept.reduce((a, s) => a + s.total, 0) + stashed.reduce((a, s) => a + s.total, 0),
		trades: r.trades, parleyUsed: r.P, parleyBar: parley.bar,
		// The Crow Coins the run is paid, as chainRun counts them: the
		// least each exchange pays, and the most.
		coins: stops.reduce((a, s) => a + (s.item === COIN ? s.times * s.recvMin : 0), 0),
		coinsMax: stops.reduce((a, s) => a + (s.item === COIN ? s.times * s.recvMax : 0), 0),
		weightStart, weightPeak: peak, hold: opts0(I),
		rungs: [],
		hours: r.T,
		planner: 'new'
	};
}
const opts0 = I => ({ free: I.vehicle.Wfree, deal: I.vehicle.Wdeal, max: I.vehicle.Wmax });

/**
 * The islands the sailor took off the route, as chainRun takes them: a
 * climb goes as far as the island before the first of them, and one taken
 * off at its very first island is not sailed -- said in `skippedWhole`.
 */
function skipping(opts) {
	const skip = new Set(opts.skipIsles || []);
	if (!skip.size) return { opts, skippedWhole: [] };
	const trimmed = (opts.chosen || []).map(c => {
		const i = c.rungs.findIndex(r => skip.has(r.npcId));
		return i < 0 ? c : { ...c, rungs: c.rungs.slice(0, i), fullRungs: c.rungs, skippedAt: c.rungs[i] };
	});
	const skippedWhole = trimmed.filter(c => !c.rungs.length).map(c => ({ id: c.id, item: c.item, npcId: c.skippedAt.npcId, npc: c.skippedAt.npc, of: c.fullRungs.length }));
	return { opts: { ...opts, chosen: trimmed.filter(c => c.rungs.length), skipIsles: [] }, skippedWhole };
}

/**
 * chainRun, laid by the new planner: the same options in, a run of the
 * same shape out. Throws on what it cannot lay yet (see `unsupported`), so
 * no caller is handed a run that quietly ignored the bag or a route edit.
 */
export function solveRun(opts0 = {}) {
	const missing = unsupported(opts0);
	if (missing.length) throw new Error(`new planner: not yet: ${missing.join(', ')}`);
	const { opts, skippedWhole } = skipping(opts0);
	const chosen = opts.chosen || [];
	if (!chosen.length) return { ...runOf(...emptyRun(opts)), skippedWhole };
	const { I, rowOf, chains, supplyWharfs } = instanceOf(opts);
	indexOf(I);
	const how = { chosen, rowOf, stashes: opts.stashes || [], parley: opts.parley, prices: opts.prices || {}, orders: opts.orders || PLAIN_ORDERS, land: opts.land || new Map(), supplies: supplyWharfs };
	// The chains the search proposed, ticked as it proposed them: the plan
	// it found, not a second laying that might land elsewhere.
	const ids = chosen.map(c => c.id).sort().join('|');
	const day = dayOf(I), hold = { ...I.initial.hold };
	const had = [found.get(ids), opts.byHand && byHand.get(ids)].find(m => m && m.day === day);
	const laying = { effort: opts.effort ?? 2, seed: opts.seed ?? 1, session: opts.session || 0, way: (opts.orders || PLAIN_ORDERS).way };
	let plan;
	if (had) {
		plan = packedPlan(I, had, chains, laying);
	} else if (opts.byHand) {
		plan = handPlan(I, chains, laying);
		keep(ids, { ids, plan, day, hold, hand: true });
	} else plan = planFor(I, chains, laying);
	const edited = edits(I, chains, chosen, plan, runOf(I, plan, how), opts);
	// What was laid, for the study (js/barter/study.js): sent when the run
	// sailed is not the proposal as found -- other climbs ticked, a hand
	// edit, a stop moved.
	const from = had ? (had.hand ? 'hand' : 'proposal') : opts.byHand ? 'hand' : 'tick';
	const changed = { skip: opts0.skipIsles || [], nudge: opts.nudge || {}, trips: opts.tripOrder || [] };
	const laid = { planner: 'new', from, edited: from !== 'proposal' || changed.skip.length > 0 || Object.keys(changed.nudge).length > 0 || changed.trips.length > 0, seed: laying.seed, session: laying.session, hours: I.rules.hours, orders: opts.orders || PLAIN_ORDERS, instance: I, chains: chains.map(c => ({ id: c.id, rungs: c.rungs })), changed, plan: edited };
	return { ...runOf(I, edited, how), skippedWhole, laid };
}

// A few islands are searched between two frames; past them the search takes a
// second or more in a browser -- a dozen islands on a small hold with a bag,
// a second and a half -- and is not made on the page's thread (js/barter/lay.js).
const LONG = 5;
/** What `solveRun` would be asked with these options: a key for the answer,
 *  the day, and whether it is a long search -- the plan not known, or known
 *  and more aboard than it was laid with. */
export function askOf(opts0 = {}) {
	const { opts } = skipping(opts0);
	const chosen = opts.chosen || [];
	if (!chosen.length) return { key: '', day: '', long: false };
	const { I } = instanceOf(opts);
	indexOf(I);
	const ids = chosen.map(c => c.id).sort().join('|'), day = dayOf(I);
	const key = JSON.stringify([ids, day, I.initial.hold, homeOf(I).storage, I.start, I.supplies || null, opts0.skipIsles || [], opts.nudge || {}, opts.tripOrder || [], opts.byHand ? 1 : 0, opts.effort ?? 2, opts.session || 0, (opts.orders || PLAIN_ORDERS).way, (opts.orders || PLAIN_ORDERS).landFrom, opts.prices || {}, [...(opts.land || [])]]);
	const had = [found.get(ids), opts.byHand && byHand.get(ids)].find(m => m && m.day === day);
	const big = I.stations.length > LONG && (opts.effort ?? 2) >= 2 && (opts.orders || PLAIN_ORDERS).way !== 'chain';
	return { key, day, long: big && (!had || asPacked(had.plan, had.hold, I).extra) };
}
/** The plans remembered for a day, for a worker to start from as the page would. */
export const memosOf = day => [...found.values(), ...byHand.values()].filter(m => m.day === day);
/** `solveRun` in the worker: the run, and the plan to remember it by. */
export function layFor(opts, near = []) {
	found.clear();
	byHand.clear();
	for (const m of near) keep(m.ids, m);
	const run = solveRun(opts);
	return { run, kept: byHand.get((skipping(opts).opts.chosen || []).map(c => c.id).sort().join('|')) || null };
}

/**
 * The sailor's own edits on the wharf step, laid onto the plan as chainRun
 * lays them: the trips named in `tripOrder` sailed in that order, any
 * others after them as they were; a stop `nudge`d sooner or later a step
 * at a time, never past an island of its own climb -- a good is not handed
 * over before it is made -- and never out of its trip. The calls are laid
 * again round the order as the sailor left it; nothing is searched, or the
 * search would undo the edit.
 */
function edits(I, chains, chosen, plan, run, opts) {
	const nudge = opts.nudge || {}, tripOrder = opts.tripOrder || [];
	if (!Object.keys(nudge).length && !tripOrder.length) return plan;
	const { station } = indexOf(I);
	// Climbs and trips as the run shown numbers them -- the order it meets
	// the climbs in, not the order they were ticked in.
	const chainOf = id => { const st = run.stops.find(x => x.npcId && String(x.npcId) === id); return st ? st.chain : -1; };
	const lotOf = id => { const k = chainOf(id); return run.lots.findIndex(l => l.includes(k)); };
	// An island called at and dealt nothing is no stop of the run shown: it has
	// no climb and no trip to be moved with.
	let seq = plan.visits.filter(v => station.has(v.at) && chainOf(v.at) >= 0).map(v => ({ at: v.at, a: v.a }));
	if (tripOrder.length && run.lots.length > 1) {
		const keyOf = lot => lot.map(k => run.order[k].id).sort().join('+');
		const rank = j => { const i = tripOrder.indexOf(keyOf(run.lots[j])); return i < 0 ? tripOrder.length + j : i; };
		seq = seq.map((v, i) => ({ v, i })).sort((x, y) => rank(lotOf(x.v.at)) - rank(lotOf(y.v.at)) || x.i - y.i).map(x => x.v);
	}
	for (const [id, by] of Object.entries(nudge)) {
		let i = seq.findIndex(v => v.at === String(id));
		if (i < 0 || !by) continue;
		const dir = Math.sign(by);
		for (let step = 0; step < Math.abs(by); step++) {
			const j = i + dir;
			if (j < 0 || j >= seq.length || chainOf(seq[j].at) === chainOf(seq[i].at) || lotOf(seq[j].at) !== lotOf(seq[i].at)) break;
			[seq[i], seq[j]] = [seq[j], seq[i]];
			i = j;
		}
	}
	// Nothing moved -- a stop held back by its own climb, or by its trip --
	// is the plan as it was, not one laid again (2026-11-19: a coin day's
	// first stop pressed down cut four climbs and emptied the run).
	const was = plan.visits.filter(v => station.has(v.at) && chainOf(v.at) >= 0).map(v => v.at);
	if (seq.every((v, i) => v.at === was[i])) return plan;
	// Laid again two ways, the better kept: from the order alone -- the
	// attempts the old order asked for need not suit the new one, and held
	// to them the laying dropped a climb rather than trim its rungs
	// (2026-10-08) -- and with the attempts and the wharf calls the plan
	// had, each call before the island it stood before: from the order
	// alone a coin day's run lost its calls and four climbs (2026-11-19).
	const must = chains.map(c => c.rungs[c.rungs.length - 1]);
	const depots = new Set(I.depots.map(d => d.id));
	const calls = [];
	plan.visits.forEach((v, i) => {
		if (!depots.has(v.at)) return;
		const next = plan.visits.slice(i + 1).find(x => station.has(x.at));
		if (next) calls.push({ before: next.at, at: v.at, ...(v.load ? { load: v.load } : {}), ...(v.fromBag ? { fromBag: v.fromBag } : {}) });
	});
	const bare = finish(I, seq.map(v => ({ at: v.at })), 0, { must }).plan;
	const held = finish(I, seq, 0, { calls, must }).plan;
	return trimLoads(I, better(rankOf(I, held, must), rankOf(I, bare, must)) ? held : bare);
}
// A plan judged in steps, each only between plans the step before finds
// alike: what it earns (a climb's top it misses and a starved leg costing
// more than anything) -- on a stock day what it fills; then how many of the
// quests the sailor picked it leaves out; then, on a stock day, what the
// goods cost (2026-11-25: a quest before a cheaper load); then its hours,
// the quest stops' with them. No quest is
// priced in silver: some pay none, and none is given up for time.
const rankOf = (I, p, must) => {
	const e = robustEval(I, p), dealt = new Set(e.run.log.filter(x => x.kind === 'station' && x.a > 0).map(x => x.at));
	const q = questsOn(I, e.run);
	const cost = e.cost || 0;
	return { earn: e.f + cost - (must.filter(id => !dealt.has(id)).length + (e.run.deviations.starved || 0)) * MISSED, off: q ? q.off : 0, cost, hours: e.T + (q ? q.hours : 0) };
};
const better = (a, b) => a.earn > b.earn + 1e-6 || (a.earn >= b.earn - 1e-6 && (a.off < b.off || (a.off === b.off && (a.cost < b.cost - 1e-6 || (Math.abs(a.cost - b.cost) <= 1e-6 && a.hours < b.hours - 1e-9)))));

// The plans the search found, by the chains each climbs, for the laying of
// those chains to give back. Several: ticking goods aboard asks the search
// again, and what it finds then must not push out the plan being packed.
const found = new Map();
// The sailor's own sets of chains, apart: a few edits must not push out the
// plan the search found, which the next edit starts from.
const byHand = new Map();
const keep = (ids, x) => { const shelf = x.hand ? byHand : found; shelf.delete(ids); shelf.set(ids, x); if (shelf.size > 8) shelf.delete(shelf.keys().next().value); };

/**
 * The chains the sailor changed by hand: laid afresh, and laid again from the
 * plan they were cut from, the better of the two kept. Laid afresh alone, a
 * chain taken off a nine-chain run cost more than half of what was left
 * (2026-11-18, 1,220 real days); started from the plan alone, it was sometimes
 * worse than the fresh lay, so neither stands in for the other.
 */
function handPlan(I, chains, how) {
	const fresh = findFor(I, chains, how);
	if (fresh.asIs) return fresh.plan;
	const on = new Set(I.stations.map(s => s.id));
	const shared = m => longOf(m.plan).visits.filter(v => on.has(v.at));
	// The latest of the plans closest to these chains: after a second edit, the
	// first. Of this day only: a plan ticked on another board seeded this one,
	// and the same ticks laid two runs, 200M or 300M, by what the page had
	// seen before (the audit, 2026-12-27).
	const day = dayOf(I);
	const from = [...found.values(), ...byHand.values()].filter(m => m.day === day).reduce((a, m) => (shared(m).length && (!a || shared(m).length >= shared(a).length) ? m : a), null);
	if (!from) return shortOf(I, fresh, chains);
	let seq = shared(from).map(v => ({ at: v.at, a: v.a }));
	for (const c of chains) seq = withChain(I, seq, c.rungs);
	const must = chains.map(c => c.rungs[c.rungs.length - 1]);
	const start = finish(I, seq, 0, { calls: from.calls || [], must });
	const kept = roundOf(I, search(I, { mu: 0, ties: true, timeMs: Infinity, most: WORK, seed: how.seed, pool: chains, fixed: true, warm: { seq: start.visits, calls: start.calls } }), chains);
	return shortOf(I, better(rankOf(I, kept.plan, must), rankOf(I, fresh.plan, must)) ? kept : fresh, chains);
}
// The day it was found for -- the board, the Parley each island takes, what
// a good sells for, the minutes a stop takes, the hold, the rations, everything
// but the chains -- with the goods aboard and the goods in the home
// storage counted together: ticking the start's goods aboard moves them
// from one to the other, and the plan is the same plan after it.
const homeOf = I => I.depots.find(d => d.id === I.rules.home) || { storage: {} };
// Only the goods the chains take and give: the wharf step moves others
// about as well (2026-10-07: five Green Salt Lumps no chain of the run
// touched), and a plan is not a different plan for it.
const goodsOf = I => {
	const used = new Set(I.stations.flatMap(s => [s.in, s.out]));
	const all = {};
	for (const m of [homeOf(I).storage, I.initial.hold]) for (const [g, n] of Object.entries(m)) if (used.has(g)) all[g] = (all[g] || 0) + n;
	return Object.fromEntries(Object.entries(all).filter(([, n]) => n > 0).sort());
};
// Keys sorted: the floors and the stock's held follow the order of the chains,
// which differs between the search's day and the page's, and the same day read
// as another threw the found plan away at every tick (2026-11-03).
const sortedKeys = (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const dayOf = I => JSON.stringify([I.stations.map(s => [s.id, s.ymin, s.ymax, s.m, s.c, I.goods[s.in].p, I.goods[s.out].p]).sort((a, b) => (a[0] < b[0] ? -1 : 1)), goodsOf(I), I.initial.floors, I.depots.filter(d => d !== homeOf(I)).map(d => d.storage), I.vehicle, I.budgets, I.rules, I.service, I.quests || null], sortedKeys);
// The found plan for the day as it is now: what was to be loaded at the
// start and is aboard already is not loaded again, nor at a later call.
// `extra` says goods went aboard past the start's load: the plan was not
// laid with them riding from the start (2026-12-01: five Daggers ticked
// aboard from an earlier proposal, loaded again at Iliya, and the weight
// cut two climbs to two trades each).
/** The found plan `had` packed onto the hold as it stands: goods aboard
 *  come off its loads; goods aboard past its start load were not in its
 *  weights, so the run is laid afresh from the hold too, the better kept. */
export function packedPlan(I, had, chains, laying) {
	const packed = asPacked(had.plan, had.hold, I);
	const must = chains.map(c => c.rungs[c.rungs.length - 1]);
	// Lighter than it was found with -- goods the run does not take, put ashore
	// first -- the start may now carry what a first call home was for.
	if (!packed.extra) return shorten(I, packed.plan, must, 0);
	const fresh = findFor(I, chains, laying);
	// Trimmed again: heavier from the start, an exchange early in the run deals
	// fewer than the plan loaded for, and the rest went back ashore (seven of
	// nine Stalactite Fragments, ten Supply Boxes ticked aboard, 2026-12-01).
	const [a, b] = [packed.plan, asPacked(longOf(had.plan), had.hold, I).plan].map(p => trimLoads(I, p));
	const from = better(rankOf(I, b, must), rankOf(I, a, must)) ? b : a;
	return shortOf(I, better(rankOf(I, fresh.plan, must), rankOf(I, from, must)) ? fresh : { plan: from, asIs: laying.way === 'chain' }, chains);
}

const asPacked = (plan, was, I) => {
	const left = {};
	for (const g of new Set([...Object.keys(I.initial.hold), ...Object.keys(was)])) {
		const moved = (I.initial.hold[g] || 0) - (was[g] || 0);
		if (moved) left[g] = moved;
	}
	const take = loads => {
		const out = {};
		for (const [g, n] of Object.entries(loads)) {
			const off = Math.max(0, Math.min(n, left[g] || 0));
			left[g] = (left[g] || 0) - off;
			if (n - off > 1e-9) out[g] = n - off;
		}
		return out;
	};
	const load = {};
	for (const [g, n] of Object.entries(plan.load || {})) {
		const moved = left[g] || 0;
		if (n - moved > 1e-9) load[g] = n - moved;
		left[g] = Math.max(0, moved - n);
	}
	const extra = Object.values(left).some(n => n > 1e-9);
	const visits = plan.visits.map(v => (v.load ? { ...v, load: take(v.load) } : v));
	return { plan: { ...plan, load, visits }, extra };
};

/**
 * The runs worth sailing, found by the search over every chain the board
 * allows -- in propose()'s shape, so the tab draws them as its own: the
 * plan the search found for the most silver an hour, as the chains of
 * `all` it climbs. Each island the plan deals at is put to the chain
 * that climbs furthest through the islands dealt, the longest first.
 */
// The search's work, counted in its own steps and not in milliseconds: the
// same board and the same orders give the same run on any machine, busy or
// not. On the real boards of 2026-10-07 the starts did the work and a
// hundred steps more found nothing; forty keep the room to, in about a
// second on a desktop.
// ponytail: runs on the page's thread (1–6 s with the starts and the two
// rounds an hour); the worker the classic search uses is where it belongs
// before it ships.
const WORK = 40;
// No cap on hours: the board cleared -- the most silver, however long.
const CLEAR = 24;

/** The day a proposal is asked for, as the search sees it -- the islands taken
 *  off the route off every climb -- or null when it cannot be laid. */
export function dayAsked(opts0, all0) {
	const { opts } = skipping({ ...opts0, chosen: all0 });
	const all = opts.chosen;
	if (unsupported({ ...opts, chosen: all }).length || !all.length) return null;
	const { I } = instanceOf({ ...opts, chosen: all });
	indexOf(I);
	return { opts, all, I };
}

/** The search over the whole board: the best run an hour first, then the most
 *  it gives from there. On a board with a climb the hold does not carry
 *  whole, made both ways -- each climb as far as the hold carries it, and
 *  whole -- and the better kept: on 325 of the players' days the first alone
 *  filled 15 % more stock and lost up to a third on two dozen of them. */
export function seek(I, pool, seed, { light = false } = {}) {
	// On the page's own thread, for want of a worker: the plans the search
	// would start from, and no steps after them.
	if (light) {
		const best = search(I, { mu: 0, ties: true, timeMs: Infinity, most: 0, seed, pool });
		return { best, rate: { ...best, mu: 0 }, trace: [] };
	}
	const go = J => {
		const trace = [];
		const rate = maximiseRate(J, (inst, o) => search(inst, { ...o, timeMs: Infinity, most: Math.ceil(WORK / 4), pool }), { timeMs: Infinity, rounds: 2, seed, trace });
		const best = search(J, { mu: 0, ties: true, timeMs: Infinity, most: WORK, seed, pool, warm: { seq: rate.seq, calls: rate.calls }, also: [rate.first], trace });
		return { best, rate, trace, rank: rankOf(I, best.plan, []) };
	};
	let a = go(I);
	const others = [];
	if (overHold(I, pool)) others.push(asWhole(I));
	// And as if there were no bag, the plan then sailed with it: moving goods
	// about at every call led the search a little lower on six of the players'
	// 543 days, all of them days with one (2026-12-27).
	if (I.vehicle.bag) {
		const { bag, ...vehicle } = I.vehicle;
		void bag;
		const bare = { ...I, vehicle };
		others.push(bare);
		if (others.length > 1) others.push(asWhole(bare));
	}
	// The best found with the bag and the best found without it, apart: which
	// is better shows once the climbs are laid as they are sailed (newPropose).
	let spare = null;
	for (const J of others) {
		const b = go(J);
		if (I.vehicle.bag && !J.vehicle.bag && (!spare || better(b.rank, spare.rank))) spare = b;
		if (better(b.rank, a.rank)) a = b;
	}
	const round = x => roundQuests(I, x.best, { pool, wide: true });
	return { ...a, best: round(a), ...(spare && spare !== a ? { spare: round(spare) } : {}) };
}

export function newPropose(opts0, all0, { seed = 1, session = 0, light = false } = {}) {
	const asked = dayAsked(opts0, all0);
	if (!asked) return { proposals: [], best: null, partial: false };
	const { opts, all, I } = asked;
	// A search that throws takes the day it failed on with it, for the study
	// (js/barter/search.js sends it).
	try {
		// How the plan is found, written down for the study of the planners
		// (js/barter/study.js): the day as the search saw it and every step.
		const t0 = performance.now();
		let trace = [];
		// The most silver inside the session, time priced at nothing; with none
		// set, the most the board gives. Searched from the best an hour too:
		// with time free the search lays every climb at once and sits there,
		// while the plan that earns most an hour, grown to fill the session,
		// was worth half as much again on an empty storage (2026-10-07).
		I.rules.hours = session > 0 ? session : CLEAR;
		const pool = chainsOf(I);
		// Two rounds of the price of time: a third found nothing more on the
		// real boards and cost as much again.
		const { best: first, spare, rate, trace: steps } = seek(I, pool, seed, { light });
		trace = steps;
		const way = (opts.orders || PLAIN_ORDERS).way;
		// The climbs a plan found is ticked as, and the plan laid on them alone.
		const layOf = best => {
			const plan = best.plan;
			const r = simulate(I, planPolicy(plan), { mode: 'robust' });
			const dealt = new Set(r.log.filter(e => e.kind === 'station' && e.a > 0).map(e => e.at));
			const picked = [];
			const covered = new Set();
			for (const c of [...all].sort((a, b) => b.rungs.length - a.rungs.length)) {
				const ids = c.rungs.map(x => String(x.npcId));
				if (!ids.every(id => dealt.has(id)) || ids.every(id => covered.has(id))) continue;
				picked.push(c);
				for (const id of ids) covered.add(id);
			}
			// An island dealt at whose climb stops short of the top: that climb cut
			// at the last island it reaches, ticked as a short trip's are.
			for (const id of dealt) {
				if (covered.has(id)) continue;
				let cut = null;
				for (const c of all) {
					const ids = c.rungs.map(x => String(x.npcId));
					let k = -1;
					while (k + 1 < ids.length && dealt.has(ids[k + 1])) k++;
					if (k >= ids.indexOf(id) && ids.indexOf(id) >= 0 && (!cut || k > cut.k)) cut = { c, k };
				}
				if (!cut) continue;
				picked.push(cutAt(cut.c, cut.k));
				for (const x of cut.c.rungs.slice(0, cut.k + 1)) covered.add(String(x.npcId));
			}
			if (!picked.length) return null;
			// The plan laid again on the picked climbs alone: an island it dealt at
			// whose climb it left short of the top belongs to no climb a sailor can
			// tick, and the goods loaded for it went straight back ashore at the
			// first call (2026-10-07). Same islands, same order, same calls.
			const atPick = instanceOf({ ...opts, chosen: picked }).I;
			const on = new Set(atPick.stations.map(s => s.id));
			const lay = { ...atPick, rules: { ...atPick.rules, hours: I.rules.hours } };
			// Laid with the bag and as if there were none, the better kept: a bag
			// can be left empty, so it never costs coins or hours (2026-12-28: 240
			// coins without one, 120 with).
			const { bag, ...vehicle } = lay.vehicle;
			const calls = (best.calls || []).filter(c => on.has(c.before));
			const kept = (bag ? [lay, { ...lay, vehicle }] : [lay]).map(J => {
				const x = way === 'chain'
					? { plan: planFor(J, instanceOf({ ...opts, chosen: picked }).chains, { seed, session, way }) }
					: finish(J, best.seq.filter(v => on.has(v.at)), 0, { calls: J === lay ? calls : calls.map(({ fromBag, ...c }) => c) });
				x.plan = way === 'chain' ? trimLoads(J, x.plan) : laidShort(J, x.plan, [], WORKER);
				return { calls: x.calls, plan: x.plan, rank: rankOf(lay, x.plan, []) };
			}).reduce((a, b) => (better(b.rank, a.rank) ? b : a));
			return { best, plan, picked, atPick, lay, kept };
		};
		const laid = [first, ...(spare ? [spare] : [])].map(layOf).filter(Boolean);
		if (!laid.length) return { proposals: [], best: null, partial: false };
		const { best, plan, picked, atPick, lay, kept } = laid.reduce((a, b) => (better(b.kept.rank, a.kept.rank) ? b : a));
		const memo = { ids: picked.map(c => c.id).sort().join('|'), plan: kept.plan, calls: kept.calls || [], day: dayOf(atPick), hold: { ...atPick.initial.hold } };
		keep(memo.ids, memo);
		const run = solveRun({ ...opts, chosen: picked });
		const hours = run.hours;
		const value = I.rules.stock ? fillOfRun(instanceOf({ ...opts, chosen: picked }).I, simulate(lay, planPolicy(kept.plan), { mode: 'robust' })) : I.rules.coinWorth > 0 ? run.coins : run.net;
		const stocked = !!I.rules.stock, coined = I.rules.coinWorth > 0 && !stocked;
		const proposal = { kind: coined ? 'coins' : stocked ? 'stock' : 'hour', label: coined ? TT('The most coins') : stocked ? TT('The fullest stock') : session > 0 ? TT('The most in {n} h') : TT('The most the board gives'), say: { n: (opts0.orders && opts0.orders.hours) || session }, ids: picked.map(c => c.id), run, value, hours, yard: { perUnit: run.parleyUsed > 0 ? value / (run.parleyUsed / PARLEY.perGreatOceanTrade) : 0, perHour: hours > 0 ? value / hours : 0 } };
		// The plan found goes back with the answer: searched in a worker, it is
		// the page's solveRun that has to know it, to lay the run proposed.
		// With it the study: the instance whole, so any planner can be run on
		// the same day again, and the trace of how this one found its plan.
		// `skip`: the islands taken off the route, which `ids` still name -- the
		// climbs laid stop before them (a replay that read the ids alone laid
		// Orchio and Karpu, gone from the day, and threw, 2026-12-01).
		const study = { planner: 'new', seed, session, hours: I.rules.hours, orders: opts.orders || PLAIN_ORDERS, instance: JSON.parse(JSON.stringify(I)), chains: pool.length, skip: opts0.skipIsles || [], trace, plan, f: best.f, R: best.R, T: best.T, mu: rate.mu, ids: proposal.ids, value, hours_: hours, ms: performance.now() - t0 };
		return { proposals: [proposal], best: proposal, partial: false, kept: memo, study };
	} catch (err) {
		err.study = { planner: 'new', failed: String((err && err.stack) || err).slice(0, 4000), seed, session, orders: opts.orders || PLAIN_ORDERS, instance: JSON.parse(JSON.stringify(I)) };
		throw err;
	}
}

/** A plan found elsewhere -- in the worker, or before a reload -- remembered
 *  here, so the run proposed is the run laid when its climbs are ticked. Ticks
 *  ask the search again; for the same chains on the same day the plan being
 *  packed stands, or its list would move under the sailor's hands. */
export function rememberFound(memo) {
	if (!memo || !memo.ids) return;
	const had = (memo.hand ? byHand : found).get(memo.ids);
	if (!had || had.day !== memo.day) keep(memo.ids, memo);
}

/** The plan remembered for these chains, for the page to keep across a reload. */
export const foundFor = ids => { const k = [...ids].sort().join('|'); return found.get(k) || byHand.get(k) || null; };

// Nothing ticked: a run with no stops, as chainRun gives one.
function emptyRun(opts) {
	const { I, rowOf } = instanceOf({ ...opts, chosen: [] });
	return [I, { visits: [{ at: I.rules.end }] }, { chosen: [], rowOf, stashes: opts.stashes || [], parley: opts.parley, prices: opts.prices || {}, orders: opts.orders || PLAIN_ORDERS, land: opts.land || new Map(), supplies: [] }];
}
