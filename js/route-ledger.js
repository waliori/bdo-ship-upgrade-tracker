// What a plotted loop brings in and hands over, stop by stop.
//
// The route panel knew how far the loop was and what it cost in Parley.
// This is the other side of the ledger: the goods handed over at each
// stop and what they were worth, what comes aboard and what that is
// worth, the hold as it stands after each stop, and the goods to carry
// out of port before the first exchange can be made at all. Pure, so
// the panel's numbers can be checked without a chart.

import { GOODS, goodSell, levelOf } from './barter.js';
import { overweightFactor } from './sailing.js';
import { weightHeld, slotsHeld } from './barter-plan.js';

/**
 * `stops` in sailing order; `tradesAt(id)` the exchanges the stop is
 * sailed for, each `{ item, give, recv, giveN }` per press; `timesAt(id)`
 * how many presses; `aboard` the weight of goods already in the hold;
 * `price(item)` silver a unit for something that is not a levelled
 * good, or 0 when nobody has said; `hold` the hull's `{ free, max }`,
 * when the legs are to be slowed by what is aboard -- each stop then
 * carries `slow`, the share of its speed the hull keeps on the leg out
 * of it, and `slowStart` is the same for the leg out of port.
 */
export function routeLedger({ stops = [], tradesAt, timesAt = () => 1, aboard = 0, price = () => 0, hold = null } = {}) {
	const slowAt = w => (hold ? overweightFactor(w, hold.free, hold.max) : 1);
	const out = {
		stops: [],
		start: aboard,
		slowStart: slowAt(aboard),
		goodsIn: 0, goodsOut: 0,
		inValue: 0,          // silver the goods received would fetch
		outValue: 0,         // silver the goods handed over would have fetched
		mats: 0,             // materials received, in units
		matValue: 0,         // what the market pays for those it has priced
		unpriced: 0,         // materials the market has no price for
		carry: new Map()     // give -> count: what the loop hands over in all
	};
	let weight = aboard;
	for (const id of stops) {
		const times = Math.max(1, Number(timesAt(id)) || 1);
		let change = 0;
		const trades = tradesAt(id) || [];
		for (const t of trades) {
			const giveN = (Number(t.giveN) || 0) * times;
			const recvN = (Number(t.recv) || 0) * times;
			const giveLv = levelOf(t.give), getLv = levelOf(t.item);
			// Whatever is handed over has to be carried out of port -- a
			// gold bar as much as a good; only a good has a weight and a
			// price here.
			if (t.give && giveN) out.carry.set(t.give, (out.carry.get(t.give) || 0) + giveN);
			if (giveLv && GOODS[giveLv]) {
				change -= giveN * GOODS[giveLv].weight;
				out.outValue += giveN * goodSell(t.give);
				out.goodsOut += giveN;
			}
			if (getLv && GOODS[getLv]) {
				change += recvN * GOODS[getLv].weight;
				out.inValue += recvN * goodSell(t.item);
				out.goodsIn += recvN;
			} else if (recvN) {
				out.mats += recvN;
				const p = Number(price(t.item)) || 0;
				if (p > 0) out.matValue += p * recvN; else out.unpriced += recvN;
			}
		}
		weight += change;
		const entry = { id, change, after: weight, trades: trades.length };
		if (hold) entry.slow = slowAt(weight);
		out.stops.push(entry);
	}
	out.net = out.inValue + out.matValue - out.outValue;
	return out;
}

/**
 * What is in the hold along the route, good by good: the exchanges at the
 * islands, and what the sailor leaves or picks up at the wharf calls between
 * them. `rows` in sailing order, each `{ trades, times }` for an island or
 * `{ drops, takes, sale }` for a call; `aboard` what the hold carries now,
 * name to count.
 *
 * A good handed over, or left, that nothing earlier brought aboard has to come
 * out of port: `need` is that much of each. A run the Barter tab laid is
 * `loaded` with it before the first leg. A route made by hand starts from what
 * is aboard, and a row short of a good says so in `missing`: loaded unsaid,
 * the hold weighed goods nobody had picked up (Liara, 2026-12-29).
 */
export function holdAlong({ rows = [], aboard = {}, hold = null, loaded = false } = {}) {
	const moves = rows.map(r => {
		const m = [];
		for (const t of r.trades || []) {
			const times = Math.max(1, Number(r.times) || 1);
			if (t.give) m.push([t.give, -(Number(t.giveN) || 0) * times]);
			if (t.item) m.push([t.item, (Number(t.recv) || 0) * times]);
		}
		for (const d of r.drops || []) m.push([d.item, -d.n]);
		for (const d of r.takes || []) m.push([d.item, d.n]);
		return m;
	});
	const need = new Map(), run = new Map();
	for (const m of moves) for (const [item, n] of m) {
		const left = (run.get(item) || 0) + n;
		run.set(item, left);
		if (left < 0) need.set(item, Math.max(need.get(item) || 0, -left));
	}
	const held = new Map(Object.entries(aboard).filter(([, n]) => n > 0));
	if (loaded) for (const [item, n] of need) held.set(item, Math.max(held.get(item) || 0, n));
	const read = () => {
		const weight = weightHeld(held), slots = slotsHeld(held);
		return {
			weight, slots, held: new Map(held),
			slow: hold ? overweightFactor(weight, hold.free, hold.max) : 1,
			over: !!hold && weight > hold.free + 1e-6,
			dead: !!hold && weight > hold.max + 1e-6,
			full: !!hold && Number.isFinite(hold.slots) && slots > hold.slots
		};
	};
	const start = read();
	return {
		need, start,
		rows: rows.map((r, i) => {
			const missing = [];
			for (const [item, n] of moves[i]) {
				const left = (held.get(item) || 0) + n;
				if (left < -1e-9) missing.push([item, -left]);
				if (left > 1e-9) held.set(item, left); else held.delete(item);
			}
			// The [Level 7]s a planned call sells, whichever they are.
			let sale = Number(r.sale) || 0;
			for (const [item, n] of [...held]) {
				if (!(sale > 0)) break;
				if (levelOf(item) !== 7) continue;
				const sold = Math.min(n, sale);
				sale -= sold;
				if (n - sold > 1e-9) held.set(item, n - sold); else held.delete(item);
			}
			return { ...read(), missing };
		})
	};
}

/** Silver an hour, given seconds under way; null when there is no time. */
export function perHour(silver, seconds) {
	return seconds > 0 ? silver / (seconds / 3600) : null;
}
