// The sailing orders: what a barter run is for, said once.
//
// Most sailors answer one question -- cash out today, or build the
// stocks -- and a preset fills in the rest the way the old barter
// guide would: which levels a wharf sells, how many of each level to
// keep back for the boards to come, whether land goods are bought.
// The rest is a drawer with every default showing. The orders live in
// the profile, so a phone and a desktop agree, and every plan reads
// them through the helpers here.
//
// Pure: no store, no screen. The shape is read and cleaned in
// profile-shape.js the same way the stash is.

import { GOODS, PARLEY, SELL_PRICES, goodSell, levelOf, rankOf } from './barter.js';
import { TT } from './i18n.js';

/** One normal trade's Parley at Beginner 1: the guide's "barter
 *  unit", which every silver-per-Parley figure is quoted in. */
export const PARLEY_UNIT = PARLEY.perGreatOceanTrade;

/**
 * The presets, in the order they are offered. `sell` is the lowest
 * level a wharf call sells -- 7 for the [Level 7]s only, 3 for
 * everything that pays, since nothing pays for a 1 or a 2. `floors`
 * are how many of each level to keep back, the guide's stock: never
 * sold, never spent below it.
 */
export const PRESETS = [
	{
		id: 'cash', label: TT('Cash out today'),
		sub: TT('the most silver at the wharf tonight, with what is aboard and at the harbour'),
		orders: { sell: 5, floors: {}, buy: true, pace: 'fast' }
	},
	{
		// Called "Build the stocks" until the Barter tab grew a goal that
		// actually builds one. This is the other day: it sells, and the
		// floors are there so that selling does not strip the pile. A
		// save from before the rename is brought across in readOrders.
		id: 'floor', label: TT('Sell the top, keep a floor'),
		sub: TT('finish every island, sell the top, keep a floor of every level for tomorrow’s board'),
		orders: { sell: 7, floors: { 1: 10, 2: 30, 3: 30, 4: 40, 5: 4 }, buy: true, pace: 'full' }
	}
];

/**
 * How a run is sailed, as three ways of going about it.
 *
 * These set nothing the ladder sets. What a wharf sells and what is
 * kept back are the day's goal -- they belong to the rung they are set
 * on -- and a preset here that reached over and changed them was the
 * second step quietly undoing the first: a sailor picked Level 7, came
 * down to choose a pace, and found the climb had moved to Level 5.
 *
 * So a preset here is about the sailing and nothing else: how hard the
 * hull is worked, where the first good comes from, how long the run may
 * take, and whether the vouchers are drawn on.
 */
export const SAIL_PRESETS = [
	{
		// The orders a new sailor starts on, to the letter: somebody who
		// has never touched this step is on a card with a name, not on
		// "my own way" with a line of settings they never made.
		id: 'quick', label: TT('Light and fast'),
		sub: TT('The ship stays light and fast: only what the hold carries under its limit, and a wharf only when one lies on the way and pays for the minute it costs.'),
		orders: { pace: 'fast', hours: 0, vouchers: 'use', buy: true, landFrom: 'buy', way: 'sea' }
	},
	{
		// "Quick" was the first card's name, over a run the search was
		// free to make eight hours long. Light is what that card is; the
		// one that is actually short is the one with the hour on it.
		id: 'hour', label: TT('An hour at most'),
		sub: TT('The best run that fits in about an hour, the ship kept light and fast.'),
		orders: { pace: 'fast', hours: 1, vouchers: 'use', buy: true, landFrom: 'buy', way: 'sea' }
	},
	{
		id: 'steady', label: TT('The whole board, at full speed'),
		sub: TT('Every trade the board offers. When the hold fills, the ship drops goods at a wharf and carries on — more stops, never slowed down.'),
		orders: { pace: 'steady', hours: 0, vouchers: 'use', buy: true, landFrom: 'buy', way: 'sea' }
	},
	{
		id: 'full', label: TT('The whole board, loaded heavy'),
		sub: TT('Every trade the board offers: loaded at the wharf up to the limit, the exchanges then fill the hold past it — the ship sails slower, and stops at a wharf far less often.'),
		orders: { pace: 'full', hours: 0, vouchers: 'use', buy: true, landFrom: 'buy', way: 'sea' }
	},
	{
		id: 'own', label: TT('Spend no silver'),
		sub: TT('Only goods you already own, aboard or in storage. Nothing is bought at the Market.'),
		orders: { pace: 'steady', hours: 0, vouchers: 'use', buy: true, landFrom: 'stock', way: 'sea' }
	}
];

/** The sailing preset these orders are on, or '' when they are on none
 *  of them: matched on the sailing alone, since that is all one sets. */
export function sailPresetOf(o) {
	const hit = SAIL_PRESETS.find(p => p.orders.pace === o.pace
		&& p.orders.hours === o.hours
		&& p.orders.vouchers === o.vouchers
		&& p.orders.buy === o.buy
		&& p.orders.landFrom === (o.landFrom || 'buy')
		// Every card sails the shortest way: chain by chain is a way of
		// one's own.
		&& p.orders.way === (o.way || 'sea'));
	return hit ? hit.id : '';
}

/** What a preset was called before, so a save that names the old one
 *  still lands on the same set of orders. */
const RENAMED = { stock: 'floor' };

/**
 * Whether the run draws on the Crow's Trade Vouchers you carry. A
 * voucher is worth a quarter of a bar and has its own two-hour
 * cooldown, and a sailor may well be keeping them for something else,
 * so the plan asks rather than assuming. It is a choice about this run:
 * a short round trip needs none, and a long one lives on them.
 */
export const VOUCHER_CHOICES = [
	['use', TT('drawn on when needed'), TT('A voucher goes in as soon as the run is going to need it and a whole quarter fits — which starts its two-hour cooldown as early as possible')],
	['keep', TT('kept back'), TT('The run is planned on the bar alone; where that runs out, the route says so')]
];

/**
 * How long the ship actually sits at a stop, in seconds. The legs know
 * how long the sailing takes and nothing about the rest: opening the
 * barter window, making the trades and getting under way again is
 * anything from a few seconds to a couple of minutes, and a stop where
 * goods are put in storage or a quest is handed in is longer still.
 * Only the clock uses these -- they are what turns "when do I arrive"
 * into "when do I arrive", and they are the sailor's own pace, so they
 * are typed rather than guessed.
 */
export const DEFAULT_PAUSE = { isle: 45, call: 120 };
export const PAUSE_MAX = 30 * 60;

/**
 * What else a run on the trade board may aim at, beside the climbs: the
 * materials the builds are short of that its islands pay, the Great
 * Ocean goods (a [Level 5] nothing takes further, sold like a [Level
 * 7]), and the Lost Trade Boxes, whose goods are a draw of their own.
 */
export const DEFAULT_SIDE = { mats: false, ocean: true, boxes: false };

export const DEFAULT_ORDERS = { preset: 'cash', ...PRESETS[0].orders, landFrom: 'buy', vouchers: 'use', pause: { ...DEFAULT_PAUSE }, hours: 0, way: 'sea', quests: 'near', side: { ...DEFAULT_SIDE } };

/** The way round the chains ticked: one route through every rung, each
 *  after the rung beneath it in its chain, or chain after chain. */
/** The quests along the run: none; the dailies and weeklies handed in
 *  where the run passes anyway -- deliveries, talks, the barter quests
 *  counted off the run's trades; the same with a stop put in for a
 *  taker a short way off the route; or those and the hunts too, when
 *  their grounds lie on the way. */
export const QUEST_CHOICES = [
	['no', TT('none'), TT('No quests on the run')],
	['near', TT('on the way'), TT('Handed in only where the run passes a taker anyway; no stop put in')],
	['yes', TT('short way round'), TT('A stop put in for a taker a short way off the route')],
	['hunts', TT('and the hunts'), TT('Those, and a hunt at a stop of its own on its grounds when they lie on the way')]
];

export const WAY_CHOICES = [
	['sea', TT('shortest way'), TT('Every chain climbed at once: one route through every rung, the nearest islands first whatever chain they belong to')],
	['chain', TT('chain by chain'), TT('Each chain climbed to its top before the next')]
];

/** The orders a run has when none are given: the [Level 7]s sold and
 *  nothing else, no floors -- the run as it was before there were
 *  orders, and what the tests pin. */
export const PLAIN_ORDERS = { preset: 'cash', sell: 7, floors: {}, buy: true, landFrom: 'buy', vouchers: 'use', pause: { isle: 0, call: 0 }, pace: 'fast', hours: 0, way: 'chain', quests: 'no' };

/** The caps on time under way a sailor can set, in hours; 0 is none. */
export const HOUR_CHOICES = [[0, TT('no limit')], [1, TT('an hour')], [2, TT('two hours')], [3, TT('three hours')], [4, TT('four hours')], [6, TT('six hours')]];

/**
 * Where the first good of a land chain comes from: bought ashore every
 * run, or taken from a pile the sailor already keeps. A sailor filling
 * a stock has usually made or bought the shore goods in bulk already,
 * and a plan that tells them to buy another few million of what is
 * sitting in their storage is a plan they cannot follow. The way every
 * run starts on ('buy', the value saves have always held) takes the
 * pile first and buys the rest, in one run (ccjmne, godspeedgt).
 */
export const LAND_CHOICES = [
	['buy', TT('mine first, then bought'), TT('The shore goods you already keep go first, less what your ship still needs, and only the rest is bought')],
	['market', TT('bought ashore'), TT('A chain that starts on land buys its first good ashore')],
	['stock', TT('from my storage'), TT('The shore goods you already keep, and no more chains than they cover')],
	['no', TT('only what is held'), TT('No land chains: only the [Level N] goods already held')]
];

/** The choices a sailor can make for what a wharf sells. `NOTHING` is
 *  above every level there is, so no good is ever sellable under it --
 *  what a stock run sails under, where the wharf is somewhere to leave
 *  goods and nothing else. */
export const NOTHING = 8;

export const SELL_CHOICES = [
	[7, TT('[Level 7] only')],
	[6, TT('Level 6 and up')],
	[5, TT('Level 5 and up')],
	[3, TT('everything that pays')],
	[NOTHING, TT('nothing at all')]
];

/**
 * A clean set of orders from whatever was saved: unknown presets fall
 * back to cash, levels to sell are one of the choices, floors are
 * whole counts on the levels that can be kept.
 */
export function readOrders(raw) {
	const o = { ...DEFAULT_ORDERS };
	if (!raw || typeof raw !== 'object') return o;
	const named = RENAMED[raw.preset] || raw.preset;
	if (PRESETS.some(p => p.id === named)) o.preset = named;
	if (SELL_CHOICES.some(([v]) => v === Number(raw.sell))) o.sell = Number(raw.sell);
	if (raw.floors && typeof raw.floors === 'object') {
		const floors = {};
		for (const lv of [1, 2, 3, 4, 5, 6]) {
			const n = Math.floor(Number(raw.floors[lv]));
			if (Number.isFinite(n) && n > 0) floors[lv] = Math.min(9999, n);
		}
		o.floors = floors;
	} else o.floors = {};
	if (typeof raw.buy === 'boolean') o.buy = raw.buy;
	if (VOUCHER_CHOICES.some(([v]) => v === raw.vouchers)) o.vouchers = raw.vouchers;
	// How long a stop takes, apart from the sailing.
	const pause = { ...DEFAULT_PAUSE };
	if (raw.pause && typeof raw.pause === 'object') {
		for (const k of ['isle', 'call']) {
			const n = Math.floor(Number(raw.pause[k]));
			if (Number.isFinite(n) && n >= 0) pause[k] = Math.min(PAUSE_MAX, n);
		}
	}
	o.pause = pause;
	if (['buy', 'market', 'stock'].includes(raw.landFrom)) o.landFrom = raw.landFrom;
	if (raw.pace === 'full' || raw.pace === 'fast' || raw.pace === 'steady') o.pace = raw.pace;
	if (HOUR_CHOICES.some(([h]) => h === Number(raw.hours))) o.hours = Number(raw.hours);
	if (WAY_CHOICES.some(([w]) => w === raw.way)) o.way = raw.way;
	if (QUEST_CHOICES.some(([q]) => q === raw.quests)) o.quests = raw.quests;
	o.side = { ...DEFAULT_SIDE };
	if (raw.side && typeof raw.side === 'object') for (const k of Object.keys(DEFAULT_SIDE)) if (typeof raw.side[k] === 'boolean') o.side[k] = raw.side[k];
	return o;
}

/** The orders a preset sets, keeping nothing of the old ones. */
export function presetOrders(id) {
	const p = PRESETS.find(x => x.id === id) || PRESETS[0];
	return { preset: p.id, ...p.orders, floors: { ...p.orders.floors }, landFrom: 'buy', vouchers: 'use', pause: { ...DEFAULT_PAUSE }, hours: 0, way: 'sea', quests: 'near', side: { ...DEFAULT_SIDE } };
}

/** Whether the saved orders still match their preset to the letter. */
export function onPreset(orders) {
	const p = presetOrders(orders.preset);
	return p.sell === orders.sell && p.buy === orders.buy && p.pace === orders.pace
		&& (p.landFrom || 'buy') === (orders.landFrom || 'buy')
		&& JSON.stringify(p.floors) === JSON.stringify(orders.floors || {});
}

/** Whether a wharf call sells this good under the orders. The rare
 *  pays of the trade board have no level and nothing takes them: they
 *  sell as a [Level 7] does. Measured by `rankOf`, so a [Great Ocean]
 *  good sells under "from Level 5" and is kept under "from Level 6". */
export function sellable(name, orders) {
	const lv = levelOf(name);
	if (lv === null) return SELL_PRICES[name] > 0 && rankOf(name) >= orders.sell;
	return !!GOODS[lv] && goodSell(name) > 0 && rankOf(name) >= orders.sell;
}

/** How many of a good to keep back, under the orders. */
export function floorOf(name, orders) {
	// A good's own keep, on a stock day where the sailor set one, before
	// its level's (`floorsBy`, stockOrders).
	if (orders.floorsBy && Object.prototype.hasOwnProperty.call(orders.floorsBy, name)) return orders.floorsBy[name];
	const lv = levelOf(name);
	return (lv !== null && orders.floors && orders.floors[lv]) || 0;
}

/** The key an exchange's ratios are recorded under. */
export const ratioKey = r => `${r.npcId}|${r.give}|${r.item}`;

/**
 * The yardsticks of a run: silver a Parley unit and silver an hour,
 * from a run's silver, the Parley it spent and the hours it sails.
 * Either is 0 when the run spends or sails nothing.
 */
export function yardsticks(silver, parleyUsed, hours) {
	return {
		perUnit: parleyUsed > 0 ? silver / (parleyUsed / PARLEY_UNIT) : 0,
		perHour: hours > 0 ? silver / hours : 0
	};
}

/* ------------------------------------------------------------------ *
 * the stock
 * ------------------------------------------------------------------ */

/**
 * What a stock run is told: how many of every good at a level to keep,
 * the level the climbs stop at, and whether the day is for the fullest
 * stock or the most trades.
 *
 * A target is per good, not per level -- 30 at Level 2 is thirty of
 * each of the fourteen [Level 2]s -- and it is a target and a floor at
 * once: the run fills it and never spends below it, so a level fills
 * before the run climbs from it and only the surplus goes up. The
 * defaults are the old preset's floors, which came from the guide.
 */
export const DEFAULT_STOCK = { targets: { 1: 10, 2: 30, 3: 30, 4: 40, 5: 0, 6: 0, 7: 0 }, ceiling: 4, aim: 'fill', order: 'up' };

/**
 * Which end the stock is filled from. From the bottom, a target is a
 * floor from the first run: a level fills before anything climbs from
 * it, and the ladder is fed only by the surplus. From the top -- Nerlion's
 * ask, with the 1:2 and 1:3 rolls in mind -- the high targets come
 * first: a low level's floor holds only once every targeted level
 * above it is full, so until then its goods climb freely and what is
 * left below is the low stock.
 */
export const ORDER_CHOICES = [
	['up', TT('from the bottom'), TT('A level fills before anything climbs from it; only the surplus goes up')],
	['down', TT('from the top'), TT('The high targets first: a lower floor holds only once every target above it is met, and the goods below climb freely until then')]
];

/** The levels a stock can be kept at. */
export const STOCK_LEVELS = [1, 2, 3, 4, 5, 6, 7];

/** What a stock run is for: the goods, or the count of barters behind
 *  you -- a sailor rushing the unlocks trades whatever is nearest. */
export const AIM_CHOICES = [
	['fill', TT('the stock'), TT('The run that banks the most, counting every good up to its target and no further')],
	['trades', TT('the barter count'), TT('The run that trades the most, whatever it trades: every barter counts as one toward the next unlock')]
];

/** A clean stock goal from whatever was saved. */
export function readStock(raw) {
	const out = { ...DEFAULT_STOCK, targets: { ...DEFAULT_STOCK.targets } };
	if (!raw || typeof raw !== 'object') return out;
	if (raw.targets && typeof raw.targets === 'object') {
		const targets = {};
		for (const lv of STOCK_LEVELS) {
			const n = Math.floor(Number(raw.targets[lv]));
			targets[lv] = Number.isFinite(n) && n > 0 ? Math.min(9999, n) : 0;
		}
		out.targets = targets;
	}
	if (STOCK_LEVELS.includes(Number(raw.ceiling))) out.ceiling = Number(raw.ceiling);
	if (AIM_CHOICES.some(([a]) => a === raw.aim)) out.aim = raw.aim;
	if (ORDER_CHOICES.some(([a]) => a === raw.order)) out.order = raw.order;
	// A keep for one good, past its level's (Theophilos, 2026-10-05: two
	// Level 5 goods kept, the rest of the level climbed).
	if (raw.items && typeof raw.items === 'object') {
		const items = {};
		for (const [name, v] of Object.entries(raw.items)) {
			const n = Math.floor(Number(v));
			if (levelOf(name) !== null && Number.isFinite(n) && n >= 0) items[name] = Math.min(9999, n);
		}
		if (Object.keys(items).length) out.items = items;
	}
	// The Crow Coin trades a stock day takes as well (Oni, 2026-10-04):
	// those paying at least this many coins a trade, 0 for none.
	const coins = Math.floor(Number(raw.coins));
	if (Number.isFinite(coins) && coins > 0) out.coins = Math.min(99999, coins);
	return out;
}

/** What a stock day keeps of one good: its own keep where the sailor set
 *  one, else its level's. */
export function stockTarget(stock, name) {
	if (stock && stock.items && Object.prototype.hasOwnProperty.call(stock.items, name)) return stock.items[name];
	const lv = levelOf(name);
	return (lv !== null && stock && stock.targets && stock.targets[lv]) || 0;
}

/**
 * The orders a stock run sails under, from the sailor's own: nothing
 * sold at a wharf, and every target a floor. The rest -- the pace, the
 * way round, the quests, the hours -- is left as it was set, since a
 * stock run is sailed the same way a silver one is.
 */
export function stockOrders(orders, stock, fullAt = null) {
	const floors = { ...stock.targets };
	const open = new Set();
	// Filled from the top: a floor holds only under levels already full.
	if (stock.order === 'down' && fullAt) {
		for (const lv of STOCK_LEVELS) {
			const above = STOCK_LEVELS.filter(m => m > lv && m <= stock.ceiling && stock.targets[m] > 0);
			if (above.some(m => !fullAt(m))) { floors[lv] = 0; open.add(lv); }
		}
	}
	const items = Object.entries(stock.items || {});
	const floorsBy = items.length ? Object.fromEntries(items.map(([name, n]) => [name, open.has(levelOf(name)) ? 0 : n])) : null;
	return { ...orders, sell: NOTHING, floors, ...(floorsBy ? { floorsBy } : {}) };
}
