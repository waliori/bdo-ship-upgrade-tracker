// The interface's shared state, and the one place it is recomputed.
//
// Every screen is a projection of state.js through planner.js; what
// they all share -- the resolved recipe book, the current plan, the
// flattened rows, which tab and filters are up -- lives here as live
// bindings. Screens import and read them; the few writers outside
// recompute() go through the setters below, because an imported
// binding cannot be assigned from the importing side.

import { T, TT, said } from './i18n.js';
import { recipes as allRecipes } from './recipes.js';
import { coins } from './sea_coins.js';
import { falasi } from './falasi_vendor.js';
import { marketSilver } from './market.js';
import * as store from './state.js';
import { plan, craftableNow, stockForCrafting, parseEnhanced, resolveRoutes, ownedLevel } from './planner.js';
import { parleyOff } from './ship.js';
import { readOdds } from './barter-odds.js';
import { materialPages } from './barter-layouts.js';

// The recipe book as the user's chosen routes make it. An upgrade with
// two ways in -- the Caravel, the Galleass -- reads here as whichever one
// they picked, so nothing downstream has to know routes exist.
export let recipes = allRecipes;

// Currencies are held in stock like anything else, so they undo, export
// and sync for free -- but they are kept out of the item grid, which is
// for things with recipes and sources.
export const CROW_COIN = 'Crow Coin';
export const SILVER = 'Silver';

// Sangpyeong Coins are money too, even though they sit in your bags like a
// material: they buy Finely Polished Pine Plywood, which the Panokseon
// wants 300 of and each Byukgye's part another 50 -- thousands of coins in
// a build, earned from Moodle Village dailies rather than bought. It stays
// in the item grid as well, since where it comes from is worth reading.
export const SANGPYEONG = 'Sangpyeong Coin';

// Everything an enhancement attempt burns other than the part itself --
// derived from the recipes, so a new stone in a future update shows up in
// the pouch without anyone editing this file.
export const STONES = (() => {
	const set = new Set();
	for (const [product, recipe] of Object.entries(allRecipes)) {
		const made = parseEnhanced(product);
		if (made.level === 0) continue;
		for (const item of Object.keys(recipe)) {
			if (parseEnhanced(item).base === made.base) continue;
			set.add(item);
		}
	}
	return [...set];
})();

export let view = 'plan';
export let query = '';
export let planFilter = 'all';
export let invFilter = 'all';
/** Every answer the Inventory's chip rows can be set to. */
export const INV_KINDS = ['all', 'materials', 'parts', 'goods', 'land', 'lv1', 'lv2', 'lv3', 'lv4', 'lv5', 'lv6', 'lv7'];

// all | materials | parts | goods | land | lv1..lv7. The first four are
// what a thing *is* (kinds.js); the rest are the barter ladder read as
// a filter, which is how a sailor thinks about a hold -- "show me my
// Level 2s" -- and which used to mean typing "2" in the search box and
// hoping. They share the one variable because they are one question
// asked of the same list, and only one answer can be lit at a time.
export let invKind = 'all';
export let selected = null;
export let snapshot = null;
export let rows = {};
export let barterData = null;
export let combos = null;       // the forty barter boards, from the game's tables (barter-layouts.js), once read
export let matBoards = null;    // the material boards recorded, js/material_boards.json, once read

export const setView = id => { view = id; };
export const setQuery = q => { query = q; };
// The filters and the sort are preferences, so they go to the store's
// settings and come back on the next load -- silently, since every
// caller redraws on its own and the settings listener would draw twice.
export const setPlanFilter = f => { planFilter = f; store.setSetting('planFilter', f, true); };
export const setInvFilter = f => { invFilter = f; store.setSetting('invFilter', f, true); };
export const setInvKind = k => { invKind = INV_KINDS.includes(k) ? k : 'all'; store.setSetting('invKind', invKind, true); };
export const setSelected = item => { selected = item; };
// The Inventory's select mode: several tiles ticked for one action --
// moved to a storage together, or handed back to the bags.
export let invPicking = false;
export const invPicked = new Set();
export const setInvPicking = on => { invPicking = !!on; if (!on) invPicked.clear(); };
export const setBarterData = data => { barterData = data; };
export const setCombos = data => { combos = data; };
export const setMatBoards = data => { matBoards = data; };

// How the Plan and the Inventory order their rows. Shortfall first is the
// question the app exists to answer; the others are for finding a thing
// you already know the name of, or seeing where the bulk is.
export let sort = 'short';
export const setSort = mode => { sort = SORTS.some(s => s.id === mode) ? mode : 'short'; store.setSetting('sort', sort, true); };

// The choices as the last session left them. Read once, at the first
// recompute: the store is empty until ui.js has called its init(), and
// that happens after this module is evaluated.
let hydrated = false;
function hydrate() {
	if (hydrated) return;
	hydrated = true;
	const chip = (key, fallback) => {
		const v = store.getSetting(key, null);
		return typeof v === 'string' && v && v.length <= 40 ? v : fallback;
	};
	const s = store.getSetting('sort', null);
	if (SORTS.some(x => x.id === s)) sort = s;
	planFilter = chip('planFilter', planFilter);
	invFilter = chip('invFilter', invFilter);
	invKind = INV_KINDS.includes(store.getSetting('invKind', null)) ? store.getSetting('invKind') : invKind;
}
export const SORTS = [
	{ id: 'short', label: TT('Short first') },
	{ id: 'need', label: TT('Most needed') },
	{ id: 'have', label: TT('Most owned') },
	{ id: 'name', label: TT('A to Z') }
];

/** A comparator over item names for the chosen order. */
export function sorter(mode, stock) {
	const short = r => (r && r.short) || 0;
	const need = r => (r && r.need) || 0;
	return (a, b) => {
		if (mode === 'name') return a.localeCompare(b);
		if (mode === 'need') return need(rows[b]) - need(rows[a]) || a.localeCompare(b);
		if (mode === 'have') return (stock[b] || 0) - (stock[a] || 0) || a.localeCompare(b);
		return short(rows[b]) - short(rows[a]) || need(rows[b]) - need(rows[a]) || a.localeCompare(b);
	};
}

/** The sort control, the same on every screen that has one. */
export function sortSelect() {
	return `<select class="select" data-act="sort" aria-label="${T('Order the rows by')}">${SORTS.map(s =>
		`<option value="${s.id}"${s.id === sort ? ' selected' : ''}>${said(s.label)}</option>`).join('')}</select>`;
}

/* ------------------------------------------------------------------ *
 * planning
 * ------------------------------------------------------------------ */

export function recompute() {
	hydrate();
	recipes = resolveRoutes(store.getAllStrategy(), allRecipes);
	const stock = store.getAllStock();
	// The failstack each yellow part carries into its next attempt, so
	// the plan scales its stones the way the Workshop's forecast does
	// rather than at the quoted stack while the Workshop says otherwise.
	const failstacks = {};
	for (const [base, stack] of Object.entries(store.getProfile('failstacks', {}) || {})) {
		failstacks[base] = { level: ownedLevel(base, stock) + 1, stack };
	}
	snapshot = plan({
		stock,
		targets: store.getTargets(),
		strategy: store.getAllStrategy(),
		failstacks
	});

	// Collapse every build's requirement tree into one row per item.
	//
	// Enhancement chains are folded away: a "+10 part" pulls in +9, +8 … +1
	// and the base item, which would otherwise fill the plan with ten rows
	// per part. Only the level a build actually asks for is kept -- the
	// steps in between belong to the Workshop. The base part and the stones
	// still appear, because those are things you have to go and get.
	rows = {};
	for (const target of snapshot.targets) {
		const walk = (node, root) => {
			const here = parseEnhanced(node.item);
			const from = node.via ? parseEnhanced(node.via) : null;
			const midChain = here.level > 0 && from && from.level > 0 && from.base === here.base;

			if (!midChain) {
				const r = rows[node.item] || (rows[node.item] = { need: 0, take: 0, craft: 0, short: 0 });
				r.need += node.need - (node.shared || 0);
				r.take += node.fromStock;
				r.craft += node.toCraft;
				r.short += node.missing;
				// The thing you queued is the goal, not a material for it.
				if (root) r.isTarget = true;
			}
			node.children.forEach(child => walk(child, false));
		};
		walk(target.tree, true);
	}
	for (const [item, holders] of Object.entries(snapshot.reservedBy)) {
		if (rows[item]) rows[item].resv = holders;
	}
}

export const readyCrafts = () =>
	craftableNow(store.getAllStock(), snapshot.toCraft, recipes, snapshot)
		.filter(c => parseEnhanced(c.item).level === 0);

/** What may be spent making `item` right now: stock no build has
 *  claimed, plus what the plan set aside as this item's own materials. */
export const craftStock = item => stockForCrafting(item, store.getAllStock(), snapshot);

export function totalsToGo() {
	let c = 0;
	let s = 0;
	// Falasi's list first; the Market prices only what he does not sell.
	const market = marketSilver();
	for (const [item, qty] of Object.entries(snapshot.missing)) {
		if (coins[item]) c += coins[item] * qty;
		if (falasi[item]) s += falasi[item] * qty;
		else if (market[item]) s += market[item] * qty;
	}
	return { coins: c, silver: s, lines: Object.keys(snapshot.missing).length };
}

/** What the player has told us about their own bartering. */
/**
 * How often each exchange is really on the list, indexed once.
 *
 * Built from the two records that ride with the barter table -- the
 * whole material boards and the trade-list layouts -- and rebuilt only
 * when those arrive, since both are files fetched once a session.
 */
let oddsMemo = null;
export function oddsIndex() {
	if (!combos && !matBoards) return null;
	if (!oddsMemo || oddsMemo.combos !== combos || oddsMemo.boards !== matBoards) {
		// The material list's odds from the game's tables once they are
		// loaded (they come with the layouts), else from the boards read.
		oddsMemo = { combos, boards: matBoards, index: readOdds({ boards: matBoards, combos, pages: materialPages() }) };
	}
	return oddsMemo.index;
}

/** The barter profile with the odds attached: what every forecast in
 *  the app is asked with, so no screen quotes a rosier figure than
 *  another. */
export const barterOpts = () => ({ ...barterProfile(), odds: oddsIndex() });

export function barterProfile() {
	return {
		barterCount: Number(store.getProfile('barterCount', 0)) || 0,
		valuePack: store.getProfile('valuePack', false) === true,
		// Not a preference: Cleia at the First Mate seat is where the ten
		// per cent off Parley comes from, so it is read off the crew.
		crew: parleyOff() > 0,
		level: store.getProfile('level', null),
		vouchers: Number(store.getProfile('vouchers', 0)) || 0,
		// Parley in the bar right now, for "can I afford this route": the
		// figure as it was last set or as the last run left it. It is not
		// refilled by the calendar -- a sailor carrying a board over from
		// yesterday carries its bar too -- and is typed again under Before
		// you sail when the game says otherwise.
		parleyHeld: Number(store.getProfile('parleyHeld', 0)) || 0
	};
}
