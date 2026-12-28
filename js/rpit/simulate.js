// The simulator: a plan, or a policy, played by the game's rules.
//
// Every solver on the bench is judged here and nowhere else, so this
// file is written to be dull. It does not plan: it takes what it is
// asked to do, visit by visit, does as much of it as the game would
// allow, and says how much it could not do and why. Nothing asked of it
// throws -- an island that refuses a ship over its weight is a count in
// `deviations`, not an error -- because a solver that asks for the
// impossible should score badly, not stop the bench.
//
// Three ways to count what an exchange pays:
//   sample   -- an island pays the high yield with probability p, drawn
//               once for the board: every attempt there pays the same,
//               and the sailor reads it in the barter window on arrival,
//               before trading (the game's way, confirmed 2026-09-26).
//               The whole board is drawn at the start of a scenario, in
//               station order, so scenario k is the same board whatever
//               order a solver sails it in -- solvers are compared on
//               the same days. The truth, averaged over many scenarios;
//   expected -- each attempt pays its mean, in fractions;
//   robust   -- the app's own way: goods counted as if every attempt
//               paid the least, weighed as if it paid the most. Two
//               holds are kept, `h` counted and `hw` weighed; weight is
//               always read off `hw` and silver off `h`.
//
// A policy is { next(state, instance, rng) } returning the next action
// or null to end the run. An action is { start: true, buy, load } --
// only as the first -- or a visit: { at: station, a } or
// { at: depot, sell, drop, load }. A plan is a policy that replays
// itself (`planPolicy`).
//
// Pure: no DOM and no Node, so the Barter tab's worker plans with the
// same rules the bench judges by. The command line is
// tools/rpit/simulate.mjs.

/** A seeded generator (mulberry32): the same seed, the same draws. */
export function rng(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6D2B79F5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * A plan file as a policy: its start, then its visits in order.
 *
 * `drop: "spare"` at a depot is read at the moment of the call: every
 * barter good aboard beyond what the plan's later visits ask for is
 * left, as a sailor at the wharf leaves what the islands ahead will not
 * take. A count written in the plan would be the count its solver
 * expected, and the yields are not obliged to agree with it.
 */
export function planPolicy(plan) {
	const off = plan.buy || plan.load || plan.bag ? 1 : 0;
	// What the islands after a spare call ask for, worked out once a call
	// and the stations' index once an instance: built afresh at every call
	// of every trial, it was a tenth of a heavy day's time.
	const needs = new Map();
	const needAfter = (I, k) => {
		let need = needs.get(k);
		if (need) return need;
		const stations = stationsOf(I);
		need = new Map();
		for (let i = k + 1; i < plan.visits.length; i++) {
			const w = plan.visits[i], st = stations.get(w.at);
			if (st && w.a > 0) need.set(st.in, (need.get(st.in) || 0) + w.a * st.q);
		}
		needs.set(k, need);
		return need;
	};
	return {
		next(state, I) {
			if (state.step === 0 && off) {
				const act = { start: true, buy: plan.buy || {}, load: plan.load || {}, bag: plan.bag || {}, store: plan.store || {} };
				// The harbour is a wharf: what the hold carries that the first
				// islands do not take may go into the bag before casting off.
				return I.vehicle.bag ? withBag(I, plan, -1, state, act) : act;
			}
			const k = state.step - off;
			if (k >= plan.visits.length) return null;
			const v = plan.visits[k];
			const wharf = !stationsOf(I).has(v.at);
			if (v.drop !== 'spare' && v.sell !== 'spare') return I.vehicle.bag && wharf ? withBag(I, plan, k, state, v) : v;
			const need = needAfter(I, k);
			// What the sailor holds of it, the bag's too: a storage wharf takes
			// and buys out of either (the bag's is brought out first).
			const extra = g => (state.h.get(g) || 0) + (state.bag.get(g) || 0) - (need.get(g) || 0);
			const out = { ...v };
			// `sell: "spare"`: what the Market-less wharf buys of it, less what
			// the islands ahead will take -- a good is not sold from under a
			// climb the plan still means to make.
			if (v.sell === 'spare') {
				out.sell = {};
				for (const g of new Set([...state.h.keys(), ...state.bag.keys()])) if (I.goods[g] && I.goods[g].p > 0 && extra(g) > 1e-9) {
					// What a floor keeps back is not sold, and is left with the
					// spare below: neither, it rode in the hold to the end.
					const n = Math.min(extra(g), state.spendable(g));
					if (n > 1e-9) out.sell[g] = n;
				}
			}
			const selling = out.sell === 'all' ? g => I.goods[g].p > 0 : () => false;
			const sold = g => (out.sell && out.sell !== 'all' && out.sell[g]) || 0;
			if (v.drop === 'spare') {
				out.drop = {};
				// The weighed hold's goods too: one an island may have paid a
				// unit more of than counted is put ashore with the spare, none
				// of it counted, so long as the islands ahead are not counting
				// on more of it than is aboard.
				const allowed = I.rules.dropPolicy !== 'home_only' || v.at === I.rules.home;
				for (const g of new Set([...state.h.keys(), ...state.hw.keys(), ...state.bag.keys()])) {
					if (!I.goods[g] || !I.goods[g].level || selling(g)) continue;
					const x = extra(g) - sold(g);
					if (x > 1e-9) out.drop[g] = x;
					else if (allowed && x > -1e-9 && (state.hw.get(g) || 0) > (state.h.get(g) || 0) + 1e-9) out.drop[g] = 0;
				}
			}
			return I.vehicle.bag ? withBag(I, plan, k, state, out) : out;
		}
	};
}

/**
 * The bag at a wharf call (or, k = -1, at the start): what the islands up
 * to the next call take comes out of it, and what they do not take goes
 * into it when the hold would otherwise be in the way -- past its limit
 * at the call, or past what the islands ahead may end at. Goods move
 * between hold and bag only at a wharf (the sailor's trick, ccjmne
 * 2026-12-27: the new planner never used the bag at all). Heaviest
 * first, and no more than the room asks: a move is a minute of the
 * sailor's.
 */
function withBag(I, plan, k, state, act) {
	const G = I.goods, stations = stationsOf(I);
	const V = I.vehicle;
	const endLimit = I.rules.pace === 'full' ? V.Wmax : V.Wfree;
	const w = g => (G[g] ? G[g].w : 0);
	// Nothing in the bag and the hold in nobody's way, even with all this
	// call loads aboard and nothing left: no move to look for.
	if (!state.bag.size && !act.fromBag) {
		let W = state.hw.w, grow = 0, peak = 0;
		for (const g in act.load || {}) W += act.load[g] * w(g);
		for (let i = k + 1; i < plan.visits.length; i++) {
			const v = plan.visits[i], s = stations.get(v.at);
			if (!s) break;
			if (v.a > 0) { grow += v.a * (s.ymax * w(s.out) - s.q * w(s.in)); if (grow > peak) peak = grow; }
		}
		if (W <= V.Wfree && W + peak <= endLimit) return act;
	}
	// The counts after what this call sells, leaves and loads.
	const h = new Map(state.h), bag = new Map(state.bag);
	const take = (g, n) => {
		const a = Math.min(n, h.get(g) || 0);
		h.set(g, (h.get(g) || 0) - a);
		bag.set(g, Math.max(0, (bag.get(g) || 0) - (n - a)));
	};
	const sell = act.sell === 'all' ? Object.fromEntries([...h].filter(([g]) => G[g] && G[g].p > 0)) : act.sell || {};
	for (const [g, n] of Object.entries(sell)) take(g, n);
	for (const [g, n] of Object.entries(act.drop || {})) take(g, n);
	for (const [g, n] of Object.entries(act.load || {})) h.set(g, (h.get(g) || 0) + Math.min(n, (state.storages[act.at || I.rules.home] || new Map()).get(g) || 0));
	// What the islands up to the next call take, less what they make of it
	// on the way; and how much heavier the hold grows over them at most.
	const need = new Map(), made = new Map();
	let grow = 0, peak = 0;
	for (let i = k + 1; i < plan.visits.length; i++) {
		const s = stations.get(plan.visits[i].at);
		if (!s) break;
		const a = plan.visits[i].a || 0;
		if (!(a > 0)) continue;
		const use = a * s.q, mine = Math.min(use, made.get(s.in) || 0);
		made.set(s.in, (made.get(s.in) || 0) - mine);
		need.set(s.in, (need.get(s.in) || 0) + use - mine);
		made.set(s.out, (made.get(s.out) || 0) + a * s.ymin);
		grow += a * (s.ymax * (G[s.out] ? G[s.out].w : 0) - s.q * (G[s.in] ? G[s.in].w : 0));
		peak = Math.max(peak, grow);
	}
	const fromBag = { ...(act.fromBag || {}) };
	for (const [g, n] of need) {
		const pull = Math.min(bag.get(g) || 0, n - (h.get(g) || 0));
		if (pull > 1e-9) fromBag[g] = Math.max(fromBag[g] || 0, pull);
	}
	let W = 0;
	for (const [g, n] of h) W += n * w(g);
	// The weighed hold's surplus rides too.
	W += Math.max(0, state.hw.w - [...state.h].reduce((a, [g, n]) => a + n * w(g), 0));
	for (const [g, n] of Object.entries(fromBag)) W += n * w(g);
	let excess = Math.max(W - V.Wfree, W + peak - endLimit, 0);
	const toBag = {};
	const spare = [...h].map(([g, n]) => [g, n - (need.get(g) || 0)]).filter(([g, x]) => x > 1e-9 && w(g) > 0 && !(fromBag[g] > 0)).sort((a, b) => b[1] * w(b[0]) - a[1] * w(a[0]));
	for (const [g, x] of spare) {
		if (!(excess > 1e-9)) break;
		const n = Math.min(x, Math.ceil(excess / w(g) - 1e-9));
		toBag[g] = n;
		excess -= n * w(g);
	}
	return { ...act, ...(Object.keys(toBag).length ? { toBag } : {}), ...(Object.keys(fromBag).length ? { fromBag } : {}) };
}

const byInstance = new WeakMap();
const stationsOf = I => { let m = byInstance.get(I); if (!m) { m = new Map(I.stations.map(s => [s.id, s])); byInstance.set(I, m); } return m; };

// The weighed hold keeps its weight as it changes, so asking it costs
// nothing (it was asked at every action and every room for a good).
class Weighed extends Map {
	constructor(G) { super(); this.G = G; this.w = 0; }
	set(g, n) { this.w += (n - (super.get(g) || 0)) * (this.G[g] ? this.G[g].w : 0); return super.set(g, n); }
	delete(g) { this.w -= (super.get(g) || 0) * (this.G[g] ? this.G[g].w : 0); return super.delete(g); }
}

const EPS = 1e-9;
const add = (m, g, n) => { const v = (m.get(g) || 0) + n; if (Math.abs(v) < EPS) m.delete(g); else m.set(g, v); };

/**
 * One run of `policy` on instance `I`. `seed` draws the yields (sample
 * mode) and, apart, whatever the policy draws. Returns the run: R, T
 * (hours), the counts, the deviations, the pointless actions and the
 * log of every visit.
 */
export function simulate(I, policy, { mode = 'sample', seed = 1 } = {}) {
	const draw = rng(seed);
	const policyRng = rng(seed * 7 + 3);
	// The board's payouts, one an island, drawn before anything is sailed.
	const board = new Map(I.stations.map(s => [s.id, draw() < s.p ? s.ymax : s.ymin]));
	const idx = new Map(I.travel.points.map((p, i) => [p, i]));
	const stationOf = new Map(I.stations.map(s => [s.id, s]));
	const depotIds = new Set(I.depots.map(d => d.id));
	// Wharves that sell supplies and nothing else: a call there fills the
	// ration pool. Every depot fills it too.
	const supplyIds = new Set((I.supplies || []).map(d => d.id));
	const G = I.goods;
	const V = I.vehicle;
	const pace = I.rules.pace;
	// The weight an exchange may start under, and the weight it may end
	// at: the barter ceiling and the hull's limit on a full run; the
	// limit itself on a run that never slows.
	const startLimit = pace === 'full' ? V.Wdeal : V.Wfree;
	const endLimit = pace === 'full' ? V.Wmax : V.Wfree;

	const h = new Map(), hw = new Weighed(I.goods);
	for (const [g, n] of Object.entries(I.initial.hold)) { add(h, g, n); add(hw, g, n); }
	const storages = Object.fromEntries(I.depots.map(d => [d.id, new Map(Object.entries(d.storage))]));
	const floors = I.initial.floors || {};
	const weight = () => hw.w;
	// The bag's too: what the sailor carries is theirs, and a floor counted
	// without it had the bag emptied into the hold to keep it (2026-12-01).
	const owned = g => (h.get(g) || 0) + (bag.get(g) || 0) + Object.values(storages).reduce((a, s) => a + (s.get(g) || 0), 0);
	const spendable = g => Math.max(0, owned(g) - (floors[g] || 0));
	const phi = W => (W <= V.Wfree || V.Wmax <= V.Wfree ? 1 : 1 - Math.min(1, (W - V.Wfree) / (V.Wmax - V.Wfree)) * (1 - V.slowAtMax));
	// The hold's slots, beside its weight: a good that stacks ([Level 1]
	// to [Level 4], shore goods) takes one slot however many, one that
	// does not ([Level 5] and up) a slot a unit. Counted off the weighed
	// hold, the most that may be aboard. The game takes nothing more into
	// a hold whose slots are full; what is aboard past them stays.
	const SLOTS = Number.isFinite(V.slots) ? V.slots : Infinity;
	const stacks = new Map();
	const stack = g => {
		let v = stacks.get(g);
		if (v === undefined) { v = G[g] && G[g].stack !== undefined ? G[g].stack : !(G[g] && G[g].level >= 5); stacks.set(g, v); }
		return v;
	};
	const slotsOf = (g, n) => (!(n > EPS) ? 0 : stack(g) ? 1 : Math.ceil(n - EPS));
	const slots = () => { let k = 0; for (const [g, n] of hw) k += slotsOf(g, n); return k; };
	// Rations: a pool that sailing eats by the minute -- less when the hold
	// is past its limit, which takes the sailing skill's share off -- and
	// that any call at a wharf fills again. Absent, nothing is eaten.
	const R0 = V.rations || null;
	const bag = new Map();
	const state = {
		at: 'start', h, hw, W: weight(), parleyLeft: I.budgets.P, time: 0, underWay: 0, silver: 0, sold: 0, spent: 0,
		storages, bag, visited: new Set(), step: 0, log: [], pool: R0 ? (R0.start ?? R0.full) : Infinity,
		// What the islands sailed to were seen to pay: a policy may read
		// an island's payout once it has been there, and not before.
		revealed: new Map(), spendable
	};
	const dev = { refusedOverDeal: 0, clampedAttempts: 0, refusedDrop: 0, refusedSell: 0, refusedLoad: 0, revisited: 0, stuck: 0, startLate: 0, starved: 0, belowReserve: 0 };
	let trades = 0, calls = 0, distance = 0, parleyUsed = 0, refills = 0, eaten = 0;
	// Vouchers: a quarter of a bar each, drawn only when the whole of it
	// fits under the bar's top, and two hours apart. One is drawn when the
	// attempts asked for here cost more than the bar holds; with its
	// cooldown still running, the ship waits it out where it is. The app's
	// ledger draws a little earlier, when the run is going to need it, so
	// this is the most waiting a plan can meet, not the least.
	const VO = I.budgets.vouchers || null;
	const vouch = VO ? { left: VO.n, lastAt: -Infinity } : null;
	let waited = 0, vouchersUsed = 0;
	const drawFor = (need, entry) => {
		while (vouch.left > 0 && state.parleyLeft < need && VO.max - state.parleyLeft >= VO.each - EPS) {
			const w = Math.max(0, vouch.lastAt + VO.cooldownH - state.time);
			state.time += w; waited += w;
			state.parleyLeft += VO.each; vouch.left--; vouchersUsed++;
			vouch.lastAt = state.time;
			entry.voucher = (entry.voucher || 0) + 1;
			if (w > 0) entry.waited = (entry.waited || 0) + w;
		}
	};

	const travel = to => {
		const d = I.travel.matrix[idx.get(state.at)][idx.get(to)];
		if (d > 0) {
			if (state.W > V.Wmax + EPS) { dev.stuck = 1; return false; }
			const hours = (d / (V.speed * phi(state.W)) + (I.service.leg || 0)) / 3600;
			state.time += hours;
			distance += d;
			if (R0) {
				const use = hours * 60 * (state.W > V.Wfree + EPS ? R0.perMinuteOver : R0.perMinute);
				eaten += use;
				// Run dry at sea: counted, and the run goes on -- a plan that
				// does this is not a plan, and is scored so.
				if (state.pool - use < -EPS) { dev.starved++; state.pool = 0; }
				else {
					state.pool -= use;
					// Into an island under the reserve the sailor keeps: allowed,
					// and said. Into a wharf it is no matter: it fills there.
					if (stationOf.has(to) && state.pool < R0.full * (R0.reserve || 0) - EPS) dev.belowReserve++;
				}
			}
		}
		state.at = to;
		return true;
	};
	// A call at a wharf fills the pool to the top.
	const refill = entry => {
		if (!R0) return;
		entry.refilled = R0.full - state.pool;
		if (entry.refilled > EPS) refills++;
		state.pool = R0.full;
	};
	// How many of `g` may come aboard from a wharf (or the Market, or the
	// harbour's storage): to the hold's limit and no further -- loading
	// stops at 100 %, only exchanges carry a hold past it -- and into the
	// slots there are.
	const roomFor = (g, want) => {
		const w = G[g] ? G[g].w : 0;
		let n = w > 0 ? Math.min(want, Math.max(0, Math.floor((V.Wfree - weight()) / w + EPS))) : want;
		const had = hw.get(g) || 0, free = SLOTS - slots();
		if (stack(g)) { if (!(had > EPS) && free < 1) n = 0; }
		else n = Math.min(n, Math.max(0, Math.floor(free + EPS)));
		return n;
	};
	const load = (at, want, entry) => {
		const store = storages[at];
		for (const [g, req] of Object.entries(want || {})) {
			const have = Math.min(req, store.get(g) || 0);
			if (have <= EPS) continue;
			const n = Math.min(have, roomFor(g, have));
			if (n < have - EPS) dev.refusedLoad++;
			if (n <= EPS) continue;
			add(h, g, n); add(hw, g, n); add(store, g, -n);
			entry.loaded[g] = (entry.loaded[g] || 0) + n;
		}
		state.W = weight();
	};

	// The sailor's own bag: a second hold that weighs nothing on the ship,
	// filled from the harbour's storage before casting off and emptied into
	// the hold at any wharf -- goods move between them only there. Its room
	// is a weight and a number of kinds (`V.bag`: { free, slots }).
	// Counted and weighed, as the hold is; its slots as the hold's, a good
	// that does not stack a slot a unit.
	const BAG = V.bag || null;
	const bagw = new Weighed(I.goods);
	const bagRoom = g => {
		if (!BAG) return 0;
		const w = G[g] ? G[g].w : 0;
		let n = w > 0 ? Math.max(0, Math.floor((BAG.free - bagw.w) / w + EPS)) : Infinity;
		const BS = BAG.slots ?? Infinity;
		if (BS < Infinity) {
			let used = 0;
			for (const [x, m] of bagw) used += slotsOf(x, m);
			const free = BS - used;
			if (stack(g)) { if (!((bagw.get(g) || 0) > EPS) && free < 1) n = 0; }
			else n = Math.min(n, Math.max(0, Math.floor(free + EPS)));
		}
		return n;
	};
	// n counted of g from one pair of maps to the other, and its weighed
	// share with it: all of the weighed when all of the counted goes.
	const shift = (fc, fw, tc, tw, g, n) => {
		const nw = n >= (fc.get(g) || 0) - EPS ? fw.get(g) || 0 : Math.min(n, fw.get(g) || 0);
		add(fc, g, -n); add(tc, g, n);
		add(fw, g, -nw); add(tw, g, nw);
	};
	const intoBag = (want, entry) => {
		const store = storages[I.rules.home];
		for (const [g, req] of Object.entries(want || {})) {
			const n = Math.min(req, store.get(g) || 0, bagRoom(g));
			if (n < req - EPS) dev.refusedLoad++;
			if (n <= EPS) continue;
			add(bag, g, n); add(bagw, g, n); add(store, g, -n);
			(entry.bagged = entry.bagged || {})[g] = n;
		}
	};
	// Out of the hold into the bag, at a wharf.
	const park = (want, entry) => {
		for (const [g, req] of Object.entries(want || {})) {
			const n = Math.min(req, h.get(g) || 0, bagRoom(g));
			if (n <= EPS) continue;
			shift(h, hw, bag, bagw, g, n);
			(entry.parked = entry.parked || {})[g] = (entry.parked[g] || 0) + n;
		}
		state.W = weight();
	};
	// `room`: false for what a storage wharf takes or buys straight out of
	// the bag -- it is not stowed in the hold to be handed over.
	const outOfBag = (want, entry, room = true) => {
		for (const [g, req] of Object.entries(want || {})) {
			const n = Math.min(req, bag.get(g) || 0, room ? roomFor(g, req) : Infinity);
			if (room && n < req - EPS) dev.refusedLoad++;
			if (n <= EPS) continue;
			shift(bag, bagw, h, hw, g, n);
			const key = room ? 'fetched' : 'unbagged';
			(entry[key] = entry[key] || {})[g] = (entry[key][g] || 0) + n;
		}
		state.W = weight();
	};

	let stopped = false;
	for (;;) {
		const act = policy.next(state, I, policyRng);
		if (!act) break;
		const entry = { k: state.step, at: act.at || 'start', sold: {}, dropped: {}, loaded: {}, bought: {} };
		if (act.start) {
			if (state.step !== 0) { dev.startLate++; state.step++; continue; }
			for (const [g, req] of Object.entries(act.buy || {})) {
				const cap = G[g] && G[g].cap !== null && G[g].cap !== undefined ? G[g].cap : Infinity;
				const n = Math.min(req, cap, roomFor(g, req));
				if (n <= EPS) continue;
				add(h, g, n); add(hw, g, n);
				const cost = G[g] ? Math.max(0, n - (G[g].own || 0)) * G[g].b : 0;
				state.silver -= cost; state.spent += cost;
				entry.bought[g] = n;
			}
			// What is bought for a later trip goes into the home storage, to be
			// loaded at the call home before the island that takes it.
			for (const [g, req] of Object.entries(act.store || {})) {
				const n = Math.min(req, h.get(g) || 0);
				if (n <= EPS) continue;
				add(h, g, -n); add(hw, g, -Math.min(n, hw.get(g) || 0)); add(storages[I.rules.home], g, n);
				(entry.stored = entry.stored || {})[g] = n;
			}
			// What is loaded before casting off comes out of the home
			// storage at the harbour: no call, and no leg to the wharf.
			load(I.rules.home, act.load, entry);
			intoBag(act.bag, entry);
			park(act.toBag, entry);
			entry.kind = 'start';
		} else if (stationOf.has(act.at)) {
			const s = stationOf.get(act.at);
			if (!travel(act.at)) { stopped = true; break; }
			state.time += I.service.station / 3600;
			entry.kind = 'station';
			entry.req = act.a || 0;
			let a = 0;
			const Y = [];
			if (state.visited.has(s.id)) { dev.revisited++; entry.why = 'revisit'; }
			else if (entry.req > 0 && state.W > startLimit + EPS) { dev.refusedOverDeal++; entry.why = 'over'; }
			else {
				// Each bound on the attempts, kept apart so that a visit that
				// fell short can say which of them it was.
				if (vouch && s.c > 0) drawFor(entry.req * s.c, entry);
				const bounds = { m: s.m, goods: Math.floor((h.get(s.in) || 0) / s.q + EPS), parley: s.c > 0 ? Math.floor(state.parleyLeft / s.c + EPS) : Infinity, floor: Math.floor(spendable(s.in) / s.q + EPS) };
				const most = Math.min(entry.req, ...Object.values(bounds));
				// What each attempt here pays: the board's draw, read in the
				// window before trading; its mean; or, robust, the least --
				// weighed at the most, since that planner never saw the board.
				const y = mode === 'sample' ? board.get(s.id) : mode === 'expected' ? s.ymin + s.p * (s.ymax - s.ymin) : s.ymin;
				const yw = mode === 'robust' ? s.ymax : y;
				if (mode === 'sample') state.revealed.set(s.id, y);
				// Attempt by attempt: each starts under the ceiling and ends
				// under the limit.
				const dw = yw * G[s.out].w - s.q * G[s.in].w;
				let slotsHit = false;
				// The weight and the slots carried attempt to attempt, not
				// counted afresh from the hold at each: that was most of the
				// time a heavy day took (2026-11-25).
				let W = weight(), was = SLOTS < Infinity ? slots() : 0;
				for (; a < most; a++) {
					if (W > startLimit + EPS || W + dw > endLimit + EPS) break;
					// And the slots: an exchange that would need a slot the hold
					// has not got is refused.
					if (SLOTS < Infinity) {
						const after = was - slotsOf(s.in, hw.get(s.in) || 0) + slotsOf(s.in, (hw.get(s.in) || 0) - s.q) - slotsOf(s.out, hw.get(s.out) || 0) + slotsOf(s.out, (hw.get(s.out) || 0) + yw);
						if (after > SLOTS && after > was) { slotsHit = true; break; }
						was = after;
					}
					add(h, s.in, -s.q); add(hw, s.in, -s.q);
					add(h, s.out, y); add(hw, s.out, yw);
					W += dw;
					Y.push(y);
				}
				if (a < entry.req) {
					dev.clampedAttempts++;
					entry.why = a < most ? (slotsHit ? 'slots' : 'weight') : Object.entries(bounds).reduce((x, y) => (y[1] < x[1] ? y : x))[0];
					if (entry.why === 'slots') entry.slotsUsed = was;
				}
				state.parleyLeft -= a * s.c; parleyUsed += a * s.c; trades += a;
				state.visited.add(s.id);
			}
			entry.a = a; entry.Y = Y;
			entry.in = s.in; entry.out = s.out; entry.q = s.q;
			state.W = weight();
		} else if (depotIds.has(act.at)) {
			if (!travel(act.at)) { stopped = true; break; }
			state.time += I.service.depot / 3600;
			calls++;
			entry.kind = 'depot';
			refill(entry);
			const sell = act.sell === 'all'
				? Object.fromEntries([...h].filter(([g]) => G[g] && G[g].p > 0))
				: act.sell || {};
			// What is sold or left here and rides in the bag comes out of it.
			const fromBagFor = (g, req) => { const short = req - (h.get(g) || 0); if (short > EPS && bag.has(g)) outOfBag({ [g]: short }, entry, false); };
			for (const [g, req] of Object.entries(sell)) {
				if (!G[g] || !(G[g].p > 0)) { dev.refusedSell++; continue; }
				fromBagFor(g, Math.min(req, spendable(g)));
				const n = Math.min(req, h.get(g) || 0, spendable(g));
				if (n <= EPS) continue;
				add(h, g, -n); add(hw, g, -Math.min(n, hw.get(g) || 0));
				state.silver += n * G[g].p; state.sold += n * G[g].p;
				entry.sold[g] = n;
			}
			for (const [g, req] of Object.entries(act.drop || {})) {
				if (I.rules.dropPolicy === 'home_only' && act.at !== I.rules.home) { dev.refusedDrop++; continue; }
				fromBagFor(g, req);
				const n = Math.min(req, h.get(g) || 0);
				if (n > EPS) { add(h, g, -n); add(storages[act.at], g, n); entry.dropped[g] = n; }
				// Said, when an island may have paid one more than counted: the
				// call is for that one, and showed as a call for nothing (Dami
				// Pier, the audit 2026-12-27).
				else if ((hw.get(g) || 0) > (h.get(g) || 0) + EPS) (entry.shed = entry.shed || {})[g] = h.get(g) || 0;
				// What the weighed hold may be carrying of it beyond the count
				// goes ashore with it: nothing is left aboard but the count. So
				// too when none is left to count: an island that paid the top
				// of its range left the sailor one to put ashore here, and a
				// plan must not load one more only to have something to drop
				// (Old Hourglass, two or three a Pagoda, 2026-12-01).
				if (h.has(g)) hw.set(g, h.get(g)); else hw.delete(g);
			}
			park(act.toBag, entry);
			load(act.at, act.load, entry);
			outOfBag(act.fromBag, entry);
			state.W = weight();
		} else if (supplyIds.has(act.at)) {
			// A call for supplies -- the pool filled, nothing traded -- and,
			// any wharf being one, for what the bag holds.
			if (!travel(act.at)) { stopped = true; break; }
			state.time += I.service.depot / 3600;
			calls++;
			entry.kind = 'supply';
			refill(entry);
			park(act.toBag, entry);
			outOfBag(act.fromBag, entry);
		} else {
			entry.kind = 'unknown';
		}
		entry.W = state.W; entry.silver = state.silver; entry.time = state.time; entry.pool = state.pool;
		if (BAG) entry.bagW = bagw.w;
		state.log.push(entry);
		state.step++;
	}
	if (!stopped && state.at !== I.rules.end) {
		if (!travel(I.rules.end)) stopped = true;
	}

	const R = state.sold - state.spent;
	const T = state.time;
	// Under way as the sailor's order counts it (chainRun's hoursOf): the
	// cargo's route -- the islands and the calls that trade, the calls only
	// for supplies left out, as the app lays those after -- at the ship's
	// own speed, whatever the hold.
	{
		const traded = e => e.kind === 'station' || ((e.kind === 'depot' || e.kind === 'supply') && Object.keys(e.sold).length + Object.keys(e.dropped).length + Object.keys(e.loaded).length + Object.keys(e.fetched || {}).length + Object.keys(e.parked || {}).length > 0);
		const route = ['start', ...state.log.filter(traded).map(e => e.at), ...(stopped ? [] : [I.rules.end])];
		let d = 0;
		for (let k = 1; k < route.length; k++) d += I.travel.matrix[idx.get(route[k - 1])][idx.get(route[k])];
		state.underWay = d / (I.rules.underWaySpeed || V.speed) / 3600;
	}
	let carried = 0;
	for (const [g, n] of h) carried += n * (G[g] ? G[g].p : 0);
	for (const [g, n] of bag) carried += n * (G[g] ? G[g].p : 0);
	return {
		R, T, spent: state.spent, underWay: state.underWay, rate: T > 0 ? R / T : 0, P: parleyUsed, waited, vouchersUsed, trades, calls, distance, carried, refills, eaten,
		// Where the run ended and what it held: a search that builds a plan
		// a visit at a time reads its next move off these.
		at: state.at, hold: Object.fromEntries(h), bag: Object.fromEntries(bag), parleyLeft: state.parleyLeft,
		deviations: dev, pointless: pointlessOf(state.log, I.initial.hold), log: state.log
	};
}

/**
 * The actions that did nothing for the run, read off its log: goods
 * taken aboard and put ashore again before any island took them, calls
 * at which nothing changed hands, calls with no island between, and
 * islands sailed to that dealt nothing. `loadedBack` counts in units what
 * loadThenDrop counts by the good, which one trade clears: of eight taken
 * and three dealt, the five put ashore. `hold` is what was aboard before
 * the first action: the run did not choose to take it, and an island takes
 * from it, and from what the run made, first.
 */
export function pointlessOf(log, hold = {}) {
	const out = { loadThenDrop: 0, loadedBack: 0, storedTwice: 0, idleCalls: 0, consecutiveCalls: 0, emptyVisits: 0 };
	const taken = new Set();
	const units = new Map(), own = new Map(Object.entries(hold));
	const spend = (g, n) => {
		const mine = Math.min(n, own.get(g) || 0);
		own.set(g, (own.get(g) || 0) - mine);
		units.set(g, Math.max(0, (units.get(g) || 0) - (n - mine)));
	};
	// A good left in storage at one call and again at a later one: carried
	// to the storage twice where once would have done.
	const stored = new Set();
	let lastDepot = false;
	for (const e of log) {
		if (e.kind === 'station') {
			if (e.a > 0) {
				taken.delete(e.in);
				spend(e.in, e.a * e.q);
				own.set(e.out, (own.get(e.out) || 0) + e.Y.reduce((a, y) => a + y, 0));
			}
			// An island sailed to that dealt nothing: a stop for no trade.
			else out.emptyVisits++;
			lastDepot = false;
			continue;
		}
		if (e.kind !== 'depot' && e.kind !== 'start' && e.kind !== 'supply') continue;
		for (const g of Object.keys(e.dropped || {})) if (taken.has(g)) { out.loadThenDrop++; taken.delete(g); }
		for (const [g, n] of Object.entries(e.sold || {})) spend(g, n);
		for (const [g, n] of Object.entries(e.dropped || {})) {
			const back = Math.min(n, units.get(g) || 0);
			out.loadedBack += back;
			units.set(g, (units.get(g) || 0) - back);
			own.set(g, Math.max(0, (own.get(g) || 0) - (n - back)));
		}
		if (e.kind === 'depot') for (const [g, n] of Object.entries(e.dropped || {})) if (n > 0) { if (stored.has(g)) out.storedTwice++; stored.add(g); }
		for (const g of [...Object.keys(e.loaded || {}), ...Object.keys(e.bought || {}), ...Object.keys(e.fetched || {})]) taken.add(g);
		for (const m of [e.loaded, e.bought, e.fetched]) for (const [g, n] of Object.entries(m || {})) units.set(g, (units.get(g) || 0) + n);
		if (e.kind === 'depot' || e.kind === 'supply') {
			// A call that filled the ration pool did something, whatever it
			// traded.
			const did = Object.keys(e.sold).length + Object.keys(e.dropped).length + Object.keys(e.loaded).length + Object.keys(e.fetched || {}).length + Object.keys(e.parked || {}).length + (e.refilled > 0 ? 1 : 0);
			if (!did) out.idleCalls++;
			// Two calls in a row: the second could have been the first. A call
			// only for supplies on the way is not one.
			const traded = Object.keys(e.sold).length + Object.keys(e.dropped).length + Object.keys(e.loaded).length + Object.keys(e.fetched || {}).length + Object.keys(e.parked || {}).length > 0;
			const suppliesOnly = !traded && e.refilled > 0;
			if (lastDepot && !suppliesOnly) out.consecutiveCalls++;
			if (!suppliesOnly) lastDepot = true;
		}
	}
	return out;
}

const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const std = xs => { const m = mean(xs); return Math.sqrt(mean(xs.map(x => (x - m) ** 2))); };

/**
 * The result of `policy` on `I`: `scenarios` runs in `mode` (one when
 * the mode draws nothing) and one robust run beside them. The headline
 * is `rateOfMeans`, the mean silver over the mean hours -- what a sailor
 * earns an hour day after day -- not the mean of each day's rate.
 */
export function evaluate(I, policy, { mode = 'sample', scenarios = 100, seed = 1, solver = '' } = {}) {
	const n = mode === 'sample' ? scenarios : 1;
	const runs = [];
	for (let k = 0; k < n; k++) runs.push(simulate(I, policy, { mode, seed: seed * 1000003 + k }));
	const robust = mode === 'robust' ? runs[0] : simulate(I, policy, { mode: 'robust', seed });
	const pick = key => runs.map(r => r[key]);
	const sum = key => Object.fromEntries(Object.keys(runs[0][key]).map(k => [k, mean(runs.map(r => r[key][k]))]));
	const means = Object.fromEntries(['R', 'T', 'rate', 'P', 'trades', 'calls', 'distance', 'carried', 'refills', 'eaten'].map(k => [k, mean(pick(k))]));
	return {
		instance: I.name, solver, mode, scenarios: n, seed, computeMs: 0,
		mean: means,
		std: { R: std(pick('R')), T: std(pick('T')), rate: std(pick('rate')) },
		min: { R: Math.min(...pick('R')), rate: Math.min(...pick('rate')) },
		max: { R: Math.max(...pick('R')), rate: Math.max(...pick('rate')) },
		rateOfMeans: means.T > 0 ? means.R / means.T : 0,
		deviations: sum('deviations'),
		pointless: sum('pointless'),
		robust: { R: robust.R, T: robust.T, rate: robust.rate, trades: robust.trades },
		first: runs[0]
	};
}

/** One visit of a log as a line a person can read. */
export function traceLine(e) {
	const list = m => Object.entries(m || {}).map(([g, n]) => `${Math.round(n * 100) / 100} ${g}`).join(', ');
	const bits = [];
	if (e.kind === 'station') bits.push(`${e.a}/${e.req} (${e.in} → ${e.out}${e.Y && e.Y.length ? `, paid ${e.Y.join('')}` : ''})`);
	if (Object.keys(e.bought || {}).length) bits.push(`buy ${list(e.bought)}`);
	if (Object.keys(e.sold || {}).length) bits.push(`sell ${list(e.sold)}`);
	if (Object.keys(e.dropped || {}).length) bits.push(`drop ${list(e.dropped)}`);
	if (Object.keys(e.loaded || {}).length) bits.push(`load ${list(e.loaded)}`);
	if (Object.keys(e.parked || {}).length) bits.push(`to bag ${list(e.parked)}`);
	if (Object.keys(e.fetched || {}).length) bits.push(`from bag ${list(e.fetched)}`);
	return `${String(e.k).padStart(3)} ${String(e.at).padEnd(22)} ${bits.join(' | ') || '—'}  W=${Math.round(e.W)} silver=${Math.round(e.silver / 1e6)}M t=${e.time.toFixed(2)}h`;
}

