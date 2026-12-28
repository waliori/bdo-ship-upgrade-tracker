// The plan: what the day is for, the ladder, the ways of sailing and the
// orders, Before you sail, and the chains on offer with their runs alone.

import { esc, F, FC, FD } from '../fmt.js';
import { T, said, gameName } from '../i18n.js';
import * as store from '../state.js';
import { img, amountInput } from '../ui-bits.js';
import { barterData, SILVER, snapshot } from '../ui-state.js';
import { currentShip } from '../ship.js';
import { BREEZY_EVERY } from '../rations.js';
import { npcById, ports, isleOf, isleShort } from '../barter_npcs.js';
import { sailSeconds, METRES_PER_PX } from '../sailing.js';
import { WAY_CHOICES, QUEST_CHOICES, SELL_CHOICES, LAND_CHOICES, VOUCHER_CHOICES, HOUR_CHOICES, AIM_CHOICES, ORDER_CHOICES, NOTHING, STOCK_LEVELS, SAIL_PRESETS, sailPresetOf, readOrders, readStock, yardsticks, stockTarget } from '../barter-orders.js';
import { PARLEY, COIN, COIN_LEVEL, dailyCapacity, parleyPerTrade, parleyRate, levelOf } from '../barter.js';
import { goodsHeld, landHeld } from '../barter-plan.js';
import { pickShots } from '../shot-bits.js';
import { dealsAt } from '../barter-layouts.js';
import { layRun } from './lay.js';
import { loadingNote } from '../loading.js';
import { seaDist, routeLength } from '../barter-route.js';
import { bagFigures, bagRoom, BAG_OVER } from '../bag-shot.js';
import { toast, openDialog, closeDialog } from '../dialogs.js';
import { specialFieldHTML, specialLine } from '../special-view.js';
import { lvChips } from '../lv-chips.js';
import { V } from './state.js';
import { shortWhy } from './short.js';
import { boardNow, fromPort, sailCal } from './board.js';
import { everythingHeld } from './hold.js';
import { materialParts } from './material.js';
import { packingCount } from './packing.js';
import { silverParts } from './parts.js';
import { STASHES, STORE_NAMES, bagSet, stashes, n1, TIER, runTime, chartData, chartFragmentOf } from './route.js';
import { sailing, canCastOff } from './sail.js';
import { VOUCHER, persist } from './view.js';
import { redrawSoon } from './search.js';

import { ico } from '../icons.js';
import { barterKey } from '../clock.js';
/** The run as the wharf step lays it, laid now if nothing has: the
 *  same builder the tab draws with, so the chart and the tab agree. */
function planNow() {
	if (V.lastRoute && Date.now() - V.lastRoute.at < 1500) return V.lastRoute;
	if (!barterData || sailing()) return null;
	const me = currentShip();
	const b = boardNow();
	V.shownPlan = null;
	V.lastRoute = null;
	try {
		store.readingAsWas(V.sail && V.sail.applied, () => (V.goal === 'material' ? materialParts(me, b.data) : silverParts(me, b)));
	} catch { return null; }
	return V.lastRoute;
}

/** The chart fragment for the run as planned now, after a change made
 *  on the chart -- a stop moved or skipped, a chain unticked -- so the
 *  chart follows the plan. Null while a run is sailed or none is laid. */
export function plannedChart() {
	const r = planNow();
	return r && r.plan.stops.length ? chartFragmentOf(chartData(r.plan.stops, r.pick)) : null;
}

/**
 * The chart's side panel for a run that is planned and not yet cast
 * off: the wharf step's own route, with what is aboard and Cast off.
 * Null when the chart holds some other route, so the chart's own list
 * is drawn instead.
 */
export function planSheetHTML(chartIds) {
	const r = planNow();
	if (!r || !r.plan.stops.length) return null;
	const same = chartIds.length === r.ids.length && chartIds.every((id, i) => id === r.ids[i]);
	if (!same) return null;
	const plan = r.plan, legs = r.legs, book = r.book;
	const from = fromPort();
	const aboard = plan.order ? packingCount(plan, from, plan.order) : { all: 0, done: 0 };
	const figs = [plan.stops.length === 1 ? T('{n} stop', { n: plan.stops.length }) : T('{n} stops', { n: plan.stops.length }),
		plan.net ? FC(Math.round(plan.net)) : '', legs.total ? `≈ ${esc(runTime(legs, book))}` : '',
		(n => (n ? `${ico('bread')} ${n === 1 ? T('{n} call for supplies', { n }) : T('{n} calls for supplies', { n })}` : ''))(plan.stops.filter(x => x.refill).length)].filter(Boolean).join(' · ');
	// Not on a quick laying: the full one is seconds away (lay.js).
	const rough = !!(V.shownPlan && V.shownPlan.rough);
	const ready = canCastOff();
	return `<div class="map-run-head">
		<div class="map-run-title"><b>${T('The run · planned')}</b><span>${figs}</span></div>
	</div>
	<div class="map-plan-bar">
		<span class="map-plan-aboard">${aboard.all ? T('{n} of {of} aboard', { n: aboard.done, of: aboard.all }) : T('nothing to load')}</span>
		<button class="linky" data-act="barter-step" data-id="load">${T('Pack at the wharf')}</button>
		<span class="panel-spacer"></span>
		<button class="act" data-act="barter-cast-off"${ready ? '' : ' disabled'} title="${ready ? T('Each stop goes into the hold as you tick it; at the end the run is recorded') : rough ? T('Working out the runs…') : T('No stop to sail yet: tick a chain under Plan the run')}">${img(currentShip().name, 'ship-ico')} ${T('Cast off')}</button>${rough ? loadingNote(T('Working out the runs…')) : ''}
	</div>
	<div class="map-plan-route">${r.segs}</div>`;
}

export function chartButton(stops, pick) {
	const data = chartData(stops, pick);
	if (!data) return '';
	const { ids, trades, calls } = data;
	const what = calls.length ? (calls.length === 1 ? T('{isles} islands and {calls} wharf call', { isles: ids.length, calls: calls.length }) : T('{isles} islands and {calls} wharf calls', { isles: ids.length, calls: calls.length })) : T('these stops');
	return `<button class="ghost-btn run-chart" data-act="barter-chart" data-ids="${ids.join('.')}" data-pick="${esc(pick || '')}" data-trades="${esc(JSON.stringify(trades))}" data-stash="${esc(JSON.stringify(calls))}" title="${T('Plot {what} on the Map, in this order', { what })}">${T('Draw it on the chart')}</button>`;
}

// The Parley the run can reach in all: what the bar holds now -- full
// after a refresh, less when some was spent already -- and a quarter
// of a bar for each voucher carried. The ledger drawn beside each stop
// says where the vouchers are actually drawn on, and where the two-hour
// cooldown leaves a stop short.
// A bar nobody has typed a number into is taken as a full one. That is
// the only sensible guess -- most sailors plan at the start of a day,
// when it is full, and a run planned against nought would be no run at
// all -- but it is a guess, and a plan that spends a million Parley the
// sailor has not got is a plan that strands a ship halfway up a chain.
// So the figures say when the number is assumed rather than known.
export const parleyGuessed = prof => !(prof.parleyHeld > 0);

/** A barter list refreshed in game -- the trade goods or the ship
 *  materials, whichever -- fills the Parley bar again. Only a refresh
 *  does: the 06:00 reset brings back the refresh points, not the bar. */
export function parleyRefilled() {
	store.setProfileMany({ parleyHeld: PARLEY.max });
}
// Vouchers the sailor is keeping are not the run's to plan on, so the
// bar the planner budgets against leaves them out too.
export const parleyOf = prof => ({
	bar: (prof.parleyHeld > 0 ? Math.min(PARLEY.max, prof.parleyHeld) : PARLEY.max) + (ordersNow().vouchers === 'keep' ? 0 : prof.vouchers * PARLEY.voucher),
	held: prof.parleyHeld > 0 ? Math.min(PARLEY.max, prof.parleyHeld) : PARLEY.max,
	vouchers: ordersNow().vouchers === 'keep' ? 0 : prof.vouchers,
	perTrade: parleyPerTrade({ ...prof, kind: 'trade' }),
	rate: parleyRate(prof)
});
export const stashAt = () => stashes.find(w => w.at === V.stash) || null;

/* ------------------------------------------------------------------ *
 * the sailing orders
 * ------------------------------------------------------------------ */

/**
 * The ticks handed back to the search, when they were the search's own.
 *
 * The best chains for a light, fast run are not the best chains for a
 * hold loaded past its limit: sailed the other way they can burn the
 * whole Parley bar half-way up four ladders and sell nothing at all.
 * So a change to how the run is sailed lets the search pick again --
 * unless the sailor ticked the chains themselves, in which case they
 * are theirs and stay.
 */
export function retickIfAuto() {
	// Nothing ticked is the search's to tick too: the card said it ticks the
	// chains, and a day whose first way sailed nothing left the next card's
	// run unticked until the sailor came back to it (the audit, 2026-12-27).
	const mine = !V.routes.ids.length || (V.proposed.best && V.proposed.best.ids.length === V.routes.ids.length && V.proposed.best.ids.every(id => V.routes.ids.includes(id)));
	if (mine && V.routes.key) V.routesAuto = V.routes.key;
}

/** The orders as saved, cleaned; the cash-out preset until any are. */
const PRESET_KEYS = ['pace', 'hours', 'vouchers', 'buy', 'landFrom', 'way'];
export const ordersNow = () => readOrders(store.getProfile('orders', null));
export function setOrders(patch) {
	// An order a card sets, changed by hand: the card these orders now
	// match is the one chosen, or "my own way" when they match none.
	if (PRESET_KEYS.some(k => k in patch)) { V.ownWay = false; persist(); }
	store.setProfile('orders', readOrders({ ...ordersNow(), ...patch }));
}

/* ------------------------------------------------------------------ *
 * orders saved under a name
 * ------------------------------------------------------------------ */

/**
 * The sailor's own orders, saved under a name: the two presets answer
 * "cash out or build the stocks" and nothing else, and a sailor who
 * has settled on a way of running -- no quests, from Iliya, the shore
 * goods out of the pile, the stock up to Level 4 -- should not set it
 * up again every time the goal changes. What is saved is the whole
 * shape: the orders, the stock's targets and ceiling, and where the
 * run sails from and leaves goods.
 */
const savedNow = () => {
	const raw = store.getProfile('savedOrders', []);
	return Array.isArray(raw) ? raw.filter(x => x && typeof x.name === 'string' && x.orders).slice(0, SAVED_MAX) : [];
};
const SAVED_MAX = 12;

function saveOrders(name) {
	const clean = name.trim().slice(0, 40);
	if (!clean) return;
	const mine = savedNow().filter(x => x.name.toLowerCase() !== clean.toLowerCase());
	const entry = { name: clean, goal: V.goal, orders: ordersNow(), stock: { ...V.stockGoal, targets: { ...V.stockGoal.targets } }, port: V.port, stash: V.stash };
	store.setProfile('savedOrders', [entry, ...mine].slice(0, SAVED_MAX));
	toast(T('Saved as “{name}”', { name: clean }));
}

export function applySaved(name) {
	const it = savedNow().find(x => x.name === name);
	if (!it) return;
	store.setProfile('orders', readOrders(it.orders));
	if (it.stock) V.stockGoal = readStock(it.stock);
	if (it.goal === 'stock' || it.goal === 'silver' || it.goal === 'material') V.goal = it.goal;
	if (ports.some(p => p.id === Number(it.port))) V.port = Number(it.port);
	if (STASHES.includes(it.stash)) V.stash = it.stash;
	persist();
}

export function dropSaved(name) {
	store.setProfile('savedOrders', savedNow().filter(x => x.name !== name));
}

/** The strip of saved orders: what is kept, and the way to keep these. */
function savedHTML() {
	const mine = savedNow();
	const chips = mine.map(x => `<span class="saved-chip"><button class="chip tiny" data-act="barter-saved" data-name="${esc(x.name)}" title="${T('Set the whole day back to this — the ladder as well as the sailing')}${x.goal === 'stock' ? ` · ${T('a stock run')}` : ''}">${esc(x.name)}</button><button class="map-x" data-act="barter-saved-drop" data-name="${esc(x.name)}" aria-label="${T('Forget {name}', { name: esc(x.name) })}">×</button></span>`).join('');
	return `<div class="orders-saved">
		<span class="run-pick-k">${T('your own orders')}</span>
		${chips || `<span class="orders-sub">${T('none saved yet')}</span>`}
		<button class="chip tiny primary" data-act="barter-save" title="${T('Keep these orders, the targets and the ceiling under a name')}">＋ ${T('save these')}</button>
	</div>`;
}

export function askSaveOrders(then) {
	const host = openDialog(`
		<h2>${T('Save these orders')}</h2>
		<p class="dialog-copy">${T('The whole day is kept under the name — both steps of it: what the run is for and where the climb ends, what a wharf sells and what is kept back, the pace, the quests, the way round, where it sails from and leaves goods, and for a stock run the targets and the ceiling. Sailing under it again sets all of that back.')}</p>
		<input class="field save-name" maxlength="40" placeholder="${T('fill the low levels')}" aria-label="${T('A name for these orders')}">
		<div class="dialog-actions"><button class="act quiet" data-close>${T('Cancel')}</button><button class="act" data-save>${T('Save')}</button></div>`);
	const box = host.querySelector('.save-name');
	box.focus();
	const done = () => { saveOrders(box.value); closeDialog(); then(); };
	host.querySelector('[data-save]').addEventListener('click', done);
	box.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
}

/**
 * A rough sailing time for a chain on its own, for the yardstick on
 * its row: the legs by water from the start through its islands and
 * back to the nearest wharf. The run itself bends every leg round the
 * coast.
 */
function roughHours(c, from) {
	const me = currentShip();
	const pts = [...(from ? [from] : []), ...c.rungs.map(r => npcById.get(r.npcId)).filter(Boolean)];
	const last = pts[pts.length - 1];
	const back = last && stashes.length ? stashes.reduce((a, w) => (seaDist(last, w) < seaDist(last, a) ? w : a)) : null;
	if (back) pts.push(back);
	if (pts.length < 2) return 0;
	return sailSeconds(routeLength(pts) * METRES_PER_PX, me.speed.sea, sailCal()) / 3600;
}

/**
 * What the run comes to as the islands that pay a range decide it.
 *
 * The run is laid at the least -- every 2-3 paying 2 -- since what an
 * island paid is tapped at the island, and the checklist is laid again
 * from it. Before sailing that leaves one question: how much better
 * can it go? The same chains laid with every such island paying its
 * most answer it, and halfway is the middle of the two -- a run laid
 * at a count of 2.5 made fractions of goods the planner rounds its own
 * way, and came out above the most. Laid once more, so kept until the
 * run's inputs change.
 */
export function payRangeHTML(plan, opts, chosen, edits, seen, coining, stocking, base = '') {
	const open = plan.stops.filter(s => s.npcId && (s.rangeMax ?? s.recvMax) > (s.rangeMin ?? s.recvMin) && !(seen[s.npcId] > 0));
	if (!open.length || stocking || plan.rough) return '';
	// Keyed on the main search's own key -- the harbour, the stash, the
	// prices, the bag, the aim -- and on what this laying adds to it: the
	// chains as the recorded runs left them, the edits, the caps. A key
	// written out by hand fell behind, and a new harbour kept the old
	// one's three figures.
	const key = JSON.stringify([base, chosen.map(c => [c.id, (c.rungs || []).map(r => r.tries)]), edits, seen, opts.start, opts.prefer, opts.orders, opts.pace, opts.hold, opts.stock, opts.dock, opts.parley, opts.bag, [...(opts.loadCap || [])], [...(opts.landCap || [])], [...(opts.bought || [])]]);
	if (V.payMemo.key === key) return V.payMemo.html;
	const at = pick => {
		const s2 = { ...seen };
		for (const s of open) s2[s.npcId] = pick(s.rangeMin ?? s.recvMin, s.rangeMax ?? s.recvMax);
		return layRun({ ...opts, seen: s2, chosen, ...edits }, { wait: true });
	};
	const val = run => (coining ? run.coins || 0 : run.net || 0);
	const said = v => (coining ? `${F(Math.round(v))} ${T('coins')}` : FC(Math.round(v)));
	const most = at((a, b) => b);
	if (!most) return `<div class="pay-range">${loadingNote(T('Working out the other figures…'))}</div>`;
	// More paid is more to carry, and the run laid for it can come out below
	// the one laid at the least: no range to show, then. A most under the
	// least read as a mistake.
	if (val(most) < val(plan)) {
		V.payMemo = { key, html: '' };
		return '';
	}
	// The top rung is capped by its island's attempts, so an island that
	// pays more below it often buys no more silver -- it leaves more
	// goods over, carried home or left in storage. Said, or the three
	// figures read as the same run three times.
	const over = run => [...(run.kept || []), ...(run.stashed || [])].reduce((a, x) => a + (Number(x.n) || 0), 0);
	const mid = { v: (val(plan) + val(most)) / 2, trades: ((plan.trades || 0) + (most.trades || 0)) / 2, over: (over(plan) + over(most)) / 2 };
	const cell = (k, v, trades, left, cls = '') => `<span class="pay-range-cell${cls ? ` ${cls}` : ''}"><em>${k}</em><b>${said(v)}</b><small>${T('{n} trades', { n: F(Math.round(trades || 0)) })}${Math.round(left) ? ` · ${T('{n} goods left over', { n: F(Math.round(left)) })}` : ''}</small></span>`;
	const html = `<div class="pay-range"><span class="pay-range-k">${open.length === 1 ? T('{n} island on this run pays a range', { n: open.length }) : T('{n} islands on this run pay a range', { n: open.length })}</span>
		${cell(T('each pays its least'), val(plan), plan.trades, over(plan), 'on')}${cell(T('halfway'), mid.v, mid.trades, mid.over)}${cell(T('each pays its most'), val(most), most.trades, over(most))}
		<span class="pay-range-note">${T('The run is laid at the least; tap what each island paid as you sail, and the hold counts what was paid.')}</span></div>`;
	V.payMemo = { key, html };
	return html;
}

/** Silver a Parley unit, short: 2.8m → "2.8m/u". */
export const perUnitText = v => (v > 0 ? T('{silver}/unit', { silver: FC(Math.round(v)) }) : '');
export const perHourText = v => (v > 0 ? T('{silver}/h', { silver: FC(Math.round(v)) }) : '');

/**
 * The orders bar: the preset, and the drawer of what it set -- which
 * levels a wharf sells, the floor kept back of each level, whether
 * land goods are bought, the pace, where goods are left, where the
 * run sails from.
 */
/**
 * How many goods the table has at each level -- fourteen at every
 * level from 1 to 4, more above -- so a target typed once can say what
 * it comes to in all. Read from the table, not written down, because
 * a patch that adds a good should not need this file changed.
 */
/**
 * How many of the exchanges that pay a level the sailor's barter count
 * opens, over every island: the game gates each exchange on its own
 * count, and a stock of a level mostly behind the gate is slow to come.
 * Null without a count, or before the client's tables are in.
 */
function gatesOf(lv, count) {
	if (!(count > 0)) return null;
	let all = 0, open = 0;
	for (const id of npcById.keys()) {
		for (const o of dealsAt(Number(id))) {
			if (levelOf(o.recv) !== lv) continue;
			all++;
			if (!(o.gate > count)) open++;
		}
	}
	return all ? { all, open, count } : null;
}

/** Whether every good at a level stands at its target: the stock's own
 *  measure of a level, the one the ladder's note counts. */
export function levelFull(lv) {
	const s = levelStock(lv);
	return s.done >= s.want;
}

/** A stock level against its keeps, good by good -- a good's own keep
 *  where the sailor set one, else the level's: how many it wants in all,
 *  and how many of those are held. */
function levelStock(lv, held = everythingHeld()) {
	let want = 0, done = 0;
	for (const name of namesAt(lv)) {
		const t = stockTarget(V.stockGoal, name);
		want += t;
		done += Math.min(held.get(name) || 0, t);
	}
	return { want, done };
}

/**
 * Every good of a level at a glance: its icon, how many are held, and
 * against the keep number of the day -- a floor, or a stock target --
 * how many are short, met, or spare to climb. The ladder says it in a
 * line; this says it good by good, the short ones first.
 */
export function levelGoodsDialog(lv) {
	const o = ordersNow();
	const stocking = V.goal === 'stock';
	const level = stocking ? V.stockGoal.targets[lv] || 0 : o.floors[lv] || 0;
	const own = stocking ? V.stockGoal.items || {} : {};
	const wantOf = name => (Object.prototype.hasOwnProperty.call(own, name) ? own[name] : level);
	const want = level || Object.keys(own).some(n => levelOf(n) === lv && own[n] > 0);
	const names = new Set();
	for (const it of barterData || []) {
		if (levelOf(it.name) === lv) names.add(it.name);
		for (const x of it.sources || []) if (x.give && levelOf(x.give.name) === lv) names.add(x.give.name);
	}
	const held = new Map();
	for (const [name, k] of everythingHeld()) if (levelOf(name) === lv) { names.add(name); held.set(name, k); }
	const rows = [...names].map(name => { const k = held.get(name) || 0, w = wantOf(name); return { name, k, w, short: w ? Math.max(0, w - k) : 0, spare: w ? Math.max(0, k - w) : k }; })
		.sort((a, b) => (b.short - a.short) || (b.k - a.k) || gameName(a.name).localeCompare(gameName(b.name)));
	const total = rows.reduce((a, r) => a + r.k, 0);
	const short = rows.reduce((a, r) => a + r.short, 0);
	const shortOf = rows.filter(r => r.short).length;
	const tileOf = r => {
		const mark = !r.w ? '' : r.short
			? `<span class="lvg-mark short" title="${T('short of the keep')}">−${F(r.short)}</span>`
			: r.spare ? `<span class="lvg-mark spare" title="${T('above the keep, free to climb')}">+${F(r.spare)}</span>`
				: `<span class="lvg-mark met" title="${T('at the keep')}">✓</span>`;
		const bar = r.w ? `<span class="lvg-bar"><i style="width:${Math.round(Math.min(1, r.k / r.w) * 100)}%"></i></span>` : '';
		// On a stock day each good can keep its own number: blank, the level's.
		const mine = Object.prototype.hasOwnProperty.call(own, r.name);
		const keep = stocking ? `<label class="lvg-keep${mine ? ' set' : ''}"><span>${T('keep')}</span><input type="number" min="0" max="9999" inputmode="numeric" data-keep-item="${esc(r.name)}" value="${mine ? own[r.name] : ''}" placeholder="${F(level)}" aria-label="${esc(T('Keep of {good}', { good: gameName(r.name) }))}"></label>` : '';
		return `<div class="lvg-tile${r.k ? '' : ' none'}${r.w && r.short ? ' is-short' : ''}" title="${esc(gameName(r.name))}">
			${img(r.name, 'lvg-icon')}<b class="lvg-n">${F(r.k)}</b>${bar}${mark}
			<span class="lvg-name">${esc(gameName(r.name).replace(/^\[[^\]]*\]\s*/, ''))}</span>${keep}
		</div>`;
	};
	const chip = (cls, text) => `<span class="lvg-chip ${cls}">${text}</span>`;
	const host = openDialog(`<h2>${T('What you hold at Level {lv}', { lv })}</h2>
		<div class="lvg-head">
			${chip('', T('{n} held in all', { n: `<b>${F(total)}</b>` }))}
			${level ? chip('', T('keep {n} of each', { n: `<b>${F(level)}</b>` })) : ''}
			${stocking ? chip('', T('a good’s own keep, under it, overrides the level’s')) : ''}
			${want ? (short ? chip('short', T('{n} short across {k} goods', { n: `<b>${F(short)}</b>`, k: F(shortOf) })) : chip('met', T('every good at its keep'))) : ''}
		</div>
		<div class="lvg-grid">${rows.map(tileOf).join('')}</div>
		<div class="dialog-actions"><button class="act" data-close>${T('Close')}</button></div>`);
	host.querySelector('[data-close]').addEventListener('click', closeDialog);
	// A good's own keep: blank gives it back to the level.
	host.querySelectorAll('[data-keep-item]').forEach(input => input.addEventListener('change', () => {
		const name = input.dataset.keepItem;
		const items = { ...(V.stockGoal.items || {}) };
		const n = Math.floor(Number(input.value));
		if (input.value.trim() === '' || !Number.isFinite(n) || n < 0) delete items[name];
		else items[name] = Math.min(9999, n);
		V.stockGoal = { ...V.stockGoal, ...(Object.keys(items).length ? { items } : { items: undefined }) };
		if (!Object.keys(items).length) delete V.stockGoal.items;
		persist();
		redrawSoon();
		// Drawn again, the tile's mark and bar read the good's own keep.
		const scroll = host.querySelector('.lvg-grid')?.scrollTop || 0;
		levelGoodsDialog(lv);
		const grid = document.querySelector('#dialog .lvg-grid');
		if (grid) grid.scrollTop = scroll;
	}));
}

/** Every good the game has at a level. */
function namesAt(lv) {
	kindsPerLevel();
	return V.kindsMemo.sets.get(lv) || new Set();
}

function kindsPerLevel() {
	if (V.kindsMemo && V.kindsMemo.of === barterData) return V.kindsMemo.at;
	const sets = new Map();
	const add = name => {
		const lv = levelOf(name);
		if (!lv) return;
		if (!sets.has(lv)) sets.set(lv, new Set());
		sets.get(lv).add(name);
	};
	for (const it of barterData || []) { add(it.name); for (const x of it.sources || []) add(x.give && x.give.name); }
	V.kindsMemo = { of: barterData, sets, at: new Map([...sets].map(([lv, set]) => [lv, set.size])) };
	return V.kindsMemo.at;
}

/**
 * What a run banks toward the targets: the goods it ends holding less
 * the goods it started with, each counted only up to the target still
 * short. What it makes over a target is counted apart -- that is not
 * stock, it is next week's fuel, and saying so keeps the headline
 * honest.
 */
export function stockGains(plan, aboard) {
	const held = everythingHeld();
	const delta = new Map();
	const move = (name, n) => delta.set(name, (delta.get(name) || 0) + n);
	for (const [name, n] of goodsHeld(aboard)) move(name, -n);
	for (const l of plan.loaded) move(l.item, -l.n);
	for (const g of [...plan.kept, ...plan.stashed]) move(g.item, g.n);
	const byLevel = new Map();
	let total = 0, spare = 0;
	for (const [name, n] of delta) {
		if (n <= 1e-9) continue;
		const lv = levelOf(name);
		if (!lv) continue;
		const want = stockTarget(V.stockGoal, name);
		const short = Math.max(0, want - (held.get(name) || 0));
		const toward = Math.min(n, short);
		if (toward > 1e-9) { byLevel.set(lv, (byLevel.get(lv) || 0) + toward); total += toward; }
		spare += n - toward;
	}
	return { byLevel: [...byLevel].sort((a, b) => a[0] - b[0]), total: Math.round(total), spare: Math.round(spare) };
}

/**
 * How far off the targets still are, and how many days like this one
 * they would take. The Parley a day allows is what paces it -- the
 * board refreshes faster than a bar refills -- so the count is runs of
 * this size, turned into days at the day's own bar.
 */
export function aheadHTML(gains, plan, prof) {
	if (!gains) return '';
	const held = everythingHeld();
	let short = 0;
	for (const lv of STOCK_LEVELS) {
		if (lv > V.stockGoal.ceiling) continue;
		const s = levelStock(lv, held);
		short += s.want - s.done;
	}
	if (short <= 0) return `<p class="run-ahead full">${T('Every target is met. Raise them, lift the ceiling a level, or go back to {link} and start selling the pile.', { link: `<button class="linky" data-act="barter-goal" data-id="silver">${T('the silver run')}</button>` })}</p>`;
	// Nothing banked: either nothing is ticked, or what is ticked makes
	// only goods the targets already have enough of. The two want
	// different answers, so they get different sentences.
	if (!gains.total || !plan.parleyUsed) {
		return `<p class="run-ahead">${T('{n} goods short of the targets.', { n: F(short) })} ${plan.trades
			? T('What is ticked banks none of what is short — it makes goods already up to their target. Raise a target, or tick a chain that ends lower.')
			: T('Tick the chains to sail, or let the search fill them in.')}</p>`;
	}
	const day = dailyCapacity({ valuePack: prof.valuePack, vouchers: prof.vouchers, level: prof.level, crew: prof.crew });
	const runs = Math.ceil(short / gains.total);
	// A run is a board, so the day allows as many as the trade list
	// refreshes -- and no more than the Parley pays for.
	const perDay = Math.max(1, Math.min(day.lists.trade, Math.floor(day.parley / Math.max(1, plan.parleyUsed))));
	const days = Math.ceil(runs / perDay);
	// A storage counts slots, not weight: one to a kind, however many of
	// it. That is the limit a stock like this one actually runs into.
	const slots = STOCK_LEVELS.filter(lv => lv <= V.stockGoal.ceiling).reduce((a, lv) => a + [...namesAt(lv)].filter(name => stockTarget(V.stockGoal, name) > 0).length, 0);
	return `<p class="run-ahead">${T('<b>{n}</b> goods short of the targets', { n: F(short) })} · ${runs === 1 ? T('<b>{n}</b> more run like this one', { n: F(runs) }) : T('<b>{n}</b> more runs like this one', { n: F(runs) })} · ${days === 1 ? T('about <b>{n}</b> day', { n: F(days) }) : T('about <b>{n}</b> days', { n: F(days) })} ${perDay === 1 ? T('at {n} board a day', { n: F(perDay) }) : T('at {n} boards a day', { n: F(perDay) })}${prof.barterCount ? ` · ${T('<b>{n}</b> barters by then', { n: F(prof.barterCount + runs * plan.trades) })}` : ''}${slots ? ` · ${T('the full stock is <b>{n}</b> storage slots, one to a kind', { n: F(slots) })}` : ''}</p>`;
}

/* ------------------------------------------------------------------ *
 * the plan: where today ends, how to sail it
 * ------------------------------------------------------------------ */

/**
 * What the day is for: the first question, because the answer decides
 * which list of the barter window is read next -- the forty layouts for
 * silver, a stock or coins, the material list for a material -- and so
 * which screenshot is asked for.
 */
const goalsNow = () => {
	const board = T('reads: the trade goods list');
	return [

		['silver', img(SILVER, 'goal-icon'), T('Silver'), T('Today’s board climbed and the top sold. A floor of each level is kept and filled on the way'), board],
		['stock', img('Storage Keeper', 'goal-icon'), T('A stock'), T('The same board, sailed to fill a target of every good. Nothing is sold'), board],
		['coin', img(COIN, 'goal-icon'), T('Crow Coins'), lvChips(T('The same board, climbed to [Level 4] for the coin islands')), board],
		['material', img('Standardized Timber Square', 'goal-icon'), T('A material'), T('Ship materials, from the islands that deal them'), T('reads: the ship material list')]
	];
};

/** The day's goal in its cell: the icon and the word. */
export function goalSaid() {
	const g = goalsNow().find(x => x[0] === V.goal) || goalsNow()[0];
	return `${g[1]}${g[2]}`;
}

/** The goal's editor: the four goals, what the chosen one means, and
 *  the table that sets them side by side. */
export function goalCardsHTML() {
	const goals = goalsNow();
	const on = goals.find(g => g[0] === V.goal) || goals[0];
	const seg = ([id, icon, label]) => `<button class="seg goal-seg${V.goal === id ? ' on' : ''}" data-act="barter-goal" data-id="${id}" aria-pressed="${V.goal === id}">${icon}${label}</button>`;
	return `<div class="fork-row"><span class="segs goal-cards" role="group" aria-label="${T('What the run is for')}">${goals.map(seg).join('')}</span><span class="fork-say">${on[3]}<span class="fork-reads">${on[4]}</span></span></div>
	<details class="goal-which"><summary>${T('Which day is which?')}</summary>
		<table class="goal-table">
			<tr><th></th><th>${T('Silver')}</th><th>${T('A stock')}</th><th>${T('Crow Coins')}</th></tr>
			<tr><th>${T('what climbs')}</th><td>${T('every good above its floor')}</td><td>${T('every good, until its target is met')}</td><td>${lvChips(T('every good above its floor, to [Level 4]'))}</td></tr>
			<tr><th>${T('what is kept')}</th><td>${T('the keep number of each good, filled on the way')}</td><td>${T('everything: a target is a floor as well')}</td><td>${T('the keep number of each good')}</td></tr>
			<tr><th>${T('what is sold')}</th><td>${T('the top, at the wharf')}</td><td>${T('nothing')}</td><td>${lvChips(T('nothing: the [Level 4]s are cashed in for coins'))}</td></tr>
			<tr><th>${T('when')}</th><td>${T('most days: keep a stock, sell the surplus')}</td><td>${T('building a pile from little, or pushing the barter count')}</td><td>${T('a coin day')}</td></tr>
		</table>
	</details>`;
}

/** The level the day's climbs end at, whatever the day is for. */
const topNow = () => (V.goal === 'stock' ? V.stockGoal.ceiling : V.goal === 'coin' ? COIN_LEVEL : V.climb || 7);

/**
 * The levels a wharf may be told to sell from. A rung is flipped by
 * moving that line, not by setting a rule of its own: told to sell a
 * level, the line drops to the lowest choice that takes it in; told to
 * keep one, it rises to the lowest choice above it. So flipping Level 4
 * to sold sells Level 3 as well, and the ladder says so.
 */
const SELL_LINES = SELL_CHOICES.map(([v]) => Number(v)).sort((a, b) => a - b);
export const sellFrom = lv => SELL_LINES.filter(v => v <= lv).pop() || SELL_LINES[0];
export const keepFrom = lv => SELL_LINES.find(v => v > lv) || NOTHING;

/** The levels a wharf sells under these orders, among those reached. */
const soldLevelsOf = (o, top) => [3, 4, 5, 6, 7].filter(lv => lv <= top && lv >= o.sell);

/** A silver day whose climb stops below every level a wharf buys. */
export const sellsNothing = o => V.goal !== 'stock' && V.goal !== 'coin' && !soldLevelsOf(o, topNow()).length;

/** The day in a sentence: where the climb ends and what becomes of it. */
export function goalLine(o) {
	const top = topNow();
	if (V.goal === 'coin') return T('Climb to Level {lv}, cash it in for Crow Coins', { lv: COIN_LEVEL });
	const sold = V.goal === 'stock' ? [] : soldLevelsOf(o, top);
	// Nothing sells for two quite different reasons: a stock run sells
	// nothing on purpose, and a silver run whose climb stops below the
	// level a wharf pays for sells nothing because there is nothing at
	// that reach to sell. Said apart, since one is an order and the
	// other is a thing the sailor may not have meant.
	if (!sold.length) return V.goal === 'stock'
		? T('Climb to Level {lv}, sell nothing — building stock', { lv: top })
		: T('Climb to Level {lv}, where a wharf pays for nothing', { lv: top });
	// One whole sentence rather than a phrase dropped into a hole: what
	// a wharf sells is always a level and everything above it, and a
	// fragment like "Level 5 to 7" carries a capital of its own that
	// reads as a mistake in the middle of a French or a Turkish line.
	return sold.length === 1
		? T('Climb to Level {lv}, sell Level {sell} at the wharf', { lv: top, sell: sold[0] })
		: T('Climb to Level {lv}, sell Level {sell} and up at the wharf', { lv: top, sell: sold[0] });
}

/**
 * The ladder: the shore and the seven levels in a row, the rung the
 * day's climb ends at lit, and under every rung what is held of it,
 * what becomes of it, and how many are kept back. The goal, the
 * ceiling, the sell rule and the floors were four controls in three
 * places; they are one picture of the same thing, so they are drawn as
 * one.
 */
export function ladderHTML(o, { fits = null, tickedN = 0 } = {}) {
	const stocking = V.goal === 'stock', coining = V.goal === 'coin';
	const top = topNow();
	const heldAt = new Map();
	for (const [name, n] of everythingHeld()) heldAt.set(levelOf(name), (heldAt.get(levelOf(name)) || 0) + n);
	const pile = [...landHeld(store.getAllStock()).values()].reduce((a, n) => a + n, 0);
	const everything = everythingHeld();
	const rungs = [0, 1, 2, 3, 4, 5, 6, 7].map(lv => {
		if (!lv) return `<div class="rung shore"><span class="rung-node" aria-hidden="true">⌂</span><span class="rung-name">${T('The shore')}</span><span class="rung-held">${pile ? T('{n} land goods held', { n: F(pile) }) : T('land goods')}</span><span class="rung-fate none"></span></div>`;
		const reached = lv <= top;
		const sold = !stocking && !coining && reached && lv >= 3 && lv >= o.sell;
		const canFlip = !stocking && !coining && reached && lv >= 3;
		let fate, tone;
		if (!reached) { fate = T('not traded'); tone = 'off'; }
		else if (coining && lv === COIN_LEVEL) { fate = T('cashed in'); tone = 'gold'; }
		else if (sold) { fate = T('sold'); tone = 'gold'; }
		else if (lv < top && !stocking) { fate = lv >= 5 ? T('stock') : T('traded up'); tone = lv >= 5 ? 'teal' : 'mute'; }
		else { fate = T('stock'); tone = 'teal'; }
		const fateHTML = canFlip
			? `<button class="rung-fate ${tone}" data-act="barter-fate" data-lv="${lv}" title="${sold ? T('Tap: keep it as stock instead') : T('Tap: sell it at the wharf instead')}">${fate}</button>`
			: `<span class="rung-fate ${tone}">${fate}</span>`;
		// A keep line: a floor under a silver or a coin run, a target --
		// which is a floor as well -- under a stock run.
		const want = stocking ? V.stockGoal.targets[lv] || 0 : o.floors[lv] || 0;
		const keep = !reached || (!stocking && lv > 6) ? '<span class="rung-keep none" aria-hidden="true"></span>'
			: `<label class="rung-keep${want ? ' set' : ''}" title="${stocking ? T('What to keep of every good at this level: the run fills it and never spends below it') : T('Never sold, never handed on: this many of every good at this level stay with you')}"><span>${stocking ? T('each') : T('keep')}</span>${amountInput('purse-inline', want || '', `data-act="${stocking ? 'barter-target' : 'barter-floor'}" data-lv="${lv}" placeholder="0" aria-label="${stocking ? T('Keep of every Level {lv} good', { lv }) : T('Keep back of every Level {lv} good', { lv })}"`)}${stocking ? '' : `<span>${T('each')}</span>`}</label>`;
		// How far along a stock level is, under its keep line -- and how
		// much of the level the sailor's barter count opens, since a stock
		// of a level the board rarely offers them is a long wait. Under a
		// floor on a silver or coin day: which goods sit under it, to be
		// topped up, and which stand above it, free to climb.
		let note = '';
		const ownAt = stocking ? Object.keys(V.stockGoal.items || {}).filter(name => levelOf(name) === lv).length : 0;
		if (stocking && reached && (want || ownAt)) {
			const s = levelStock(lv, everything);
			const gate = gatesOf(lv, store.getProfile('barterCount', 0));
			note = `<span class="rung-note${s.done >= s.want ? ' full' : ''}">${s.done >= s.want ? T('stock|full') : T('{n} short of {of}', { n: F(s.want - s.done), of: F(s.want) })}${ownAt ? ` · ${ownAt === 1 ? T('{n} good keeps its own number', { n: F(ownAt) }) : T('{n} goods keep their own number', { n: F(ownAt) })}` : ''}${gate ? ` · ${T('{open} of {all} exchanges unlocked at your {count} Total Barters', { open: F(gate.open), all: F(gate.all), count: F(gate.count) })}` : ''}</span>`;
		} else if (!stocking && reached && want) {
			const mine = [...everything].filter(([name, k]) => levelOf(name) === lv && k > 0);
			const under = mine.filter(([, k]) => k < want).length, above = mine.length - under;
			if (mine.length) note = `<span class="rung-note">${[under ? T('{n} under the floor, topped up on the way', { n: F(under) }) : '', above ? T('{n} above it, free to climb', { n: F(above) }) : ''].filter(Boolean).join(' · ')}</span>`;
		}
		const coinNode = lv === COIN_LEVEL ? `<span class="rung-coin-line" aria-hidden="true"></span><button class="rung-node coin${coining ? ' on' : ''}" aria-pressed="${coining ? 'true' : 'false'}" data-act="barter-coin-node" title="${T('Cash Level 4 in at the coin islands instead of climbing on')}">${img(COIN, 'rung-coin')}</button><span class="rung-name coin">${T('Crow Coins')}</span><span class="rung-fate ${coining ? 'gold' : 'mute'}">${coining ? T('the goal') : T('or cash in')}</span>` : '';
		return `<div class="rung${reached ? '' : ' dim'}${lv === top && !coining ? ' top' : ''}" style="--tier:${TIER(lv)}">
			<button class="rung-node" data-act="barter-rung" data-lv="${lv}" title="${T('End the climb at Level {lv}', { lv })}"${coining ? '' : ` aria-pressed="${lv === top}"`}>${lv}</button>
			<span class="rung-name">${T('Level {lv}', { lv })} <span class="rung-t" title="${T('What players call it')}">T${lv}</span></span>
			<button class="rung-held linky" data-act="barter-level-goods" data-lv="${lv}" title="${T('See every good at this level: what you hold, and how many short')}">${heldAt.get(lv) ? T('{n} held', { n: F(heldAt.get(lv)) }) : T('none held')} <span aria-hidden="true">▦</span></button>
			${fateHTML}${keep}${note || coinNode ? `<div class="rung-more">${note}${coinNode}</div>` : ''}
		</div>`;
	}).join('');
	// What each row under the rungs is, said once at its head rather
	// than beside every rung.
	const legend = `<div class="rung-legend" aria-hidden="true"><span></span><span></span><span>${T('You hold')}</span><span>${T('at the wharf')}</span><span>${stocking ? '' : T('kept back')}</span></div>`;
	const sold = stocking || coining ? [] : soldLevelsOf(o, top);
	const floorsSaid = Object.entries(stocking ? {} : o.floors).filter(([, n]) => n > 0).map(([lv, n]) => T('{n} of each Level {lv} good', { n: F(n), lv })).join(', ');
	const tile = (k, v, sub, cls = '') => `<div><div class="summary-k">${k}</div><div class="summary-v${cls ? ` ${cls}` : ''}">${v}</div><div class="summary-sub">${sub}</div></div>`;
	const aims = stocking ? `<div class="ladder-aim"><span class="run-pick-k">${T('the day is for')}</span><span class="segs" role="group" aria-label="${T('What the stock run is for')}">${AIM_CHOICES.map(([id, label, title]) => `<button class="seg${V.stockGoal.aim === id ? ' on' : ''}" aria-pressed="${V.stockGoal.aim === id ? 'true' : 'false'}" data-act="barter-aim" data-id="${id}" title="${esc(said(title))}">${esc(said(label))}</button>`).join('')}</span><span class="orders-sub">${esc(said((AIM_CHOICES.find(([a]) => a === V.stockGoal.aim) || AIM_CHOICES[0])[2]))}</span></div>
	<div class="ladder-aim"><span class="run-pick-k">${T('filled')}</span><span class="segs" role="group" aria-label="${T('Which end the stock is filled from')}">${ORDER_CHOICES.map(([id, label, title]) => `<button class="seg${(V.stockGoal.order || 'up') === id ? ' on' : ''}" aria-pressed="${(V.stockGoal.order || 'up') === id ? 'true' : 'false'}" data-act="barter-fill-from" data-id="${id}" title="${esc(said(title))}">${esc(said(label))}</button>`).join('')}</span><span class="orders-sub">${esc(said((ORDER_CHOICES.find(([a]) => a === (V.stockGoal.order || 'up')) || ORDER_CHOICES[0])[2]))}</span></div>` : '';
	return `<div class="ladder-head"><span class="panel-spacer"></span><button class="linky" data-act="barter-hold-open" title="${T('Open the hold: every good aboard and ashore, with its count')}">${T('Open the hold')}</button><button class="linky" data-act="barter-add" title="${T('Record a good that is aboard')}">＋ ${T('A good')}</button></div>
		<p class="ladder-copy">${stocking ? T('Click the level where the stock ends. Under each level: what you hold, and what to keep of every good there.') : T('Click the level where today’s climb ends. Under each level: what you hold, what happens to it, and how many to keep back.')}</p>
		<div class="ladder${stocking ? ' stocking' : ''}" role="group" aria-label="${T('The level the climbs stop at')}">${legend}${rungs}</div>
		<p class="ladder-hint">${stocking
		? T('A target is what to keep of <b>every</b> good at that level, and it is a floor as well: the run fills it and never spends below it, so a level fills before anything climbs from it and only the surplus goes up. Nothing is sold at a wharf while the stock is the goal.')
		: coining
			? lvChips(T('a floor is held back from the coin islands too: a [Level 4] kept is a [Level 4] not cashed, so a floor at 4 is what this day pays for in coins'))
			: T('Tap <b class="gold">sold</b> / <b class="teal">stock</b> to flip what the wharf does with a level. A keep number is never sold or handed on.')}</p>
		${coining ? `<div class="order-rows plain"><label class="order-row" title="${T('Trades that pay fewer Crow Coins than this are left out of the run')}"><span class="order-k">${T('coins a trade, at least')}</span><span class="order-v">${amountInput('purse-inline', V.minCoins || 0, `data-act="barter-min-coins" aria-label="${T('The fewest Crow Coins a trade must pay')}"`)}</span></label></div>` : ''}
		${stocking ? `<div class="order-rows plain"><label class="order-row" title="${T('The Crow Coin trades paying at least this many coins a trade are taken first, and the rest of the Parley goes to the stock. 0 takes none.')}"><span class="order-k">${T('and the Crow Coin trades paying at least')}</span><span class="order-v">${amountInput('purse-inline', V.stockGoal.coins || 0, `data-act="barter-stock-coins" placeholder="0" aria-label="${T('The fewest Crow Coins a trade must pay to be taken on a stock day')}"`)}</span><span class="orders-sub">${V.stockGoal.coins ? T('coins first, the rest of the bar to the stock') : T('0: no coin trades')}</span></label></div>` : ''}
		${aims}
		<div class="ladder-foot">
			<div class="ladder-goal">${goalLine(o)}</div>
			<div class="run-tiles ladder-tiles">
				${tile(T('The climb ends at'), T('Level {lv}', { lv: top }), coining ? T('then the coin islands') : top === 7 ? T('the top of the ladder') : T('Level {lv} and up are not sailed', { lv: top + 1 }))}
				${tile(coining ? T('Cashed in') : T('Sold at the wharf'), coining ? T('Level {lv}', { lv: COIN_LEVEL }) : sold.length ? (sold.length === 1 ? T('Level {lv}', { lv: sold[0] }) : T('Level {lv} and up', { lv: sold[0] })) : T('nothing'), `${coining ? T('for Crow Coins, at the islands that pay in them') : sold.length ? T('for silver, at a wharf call') : stocking ? T('the wharf only stores today') : o.sell !== NOTHING && top < o.sell ? T('the climb ends at Level {top}, below Level {sell} where the wharf starts selling', { top, sell: o.sell }) : T('the wharf only stores today: tap a level’s stock to sell it')}${floorsSaid ? ` · ${T('keeping {list}', { list: floorsSaid })}` : ''}`, 'gold')}
				${tile(T('Chains that fit'), fits === null ? '—' : F(fits), fits === null ? T('the board is not read yet') : tickedN === 1 ? T('on today’s board, {n} ticked', { n: tickedN }) : T('on today’s board, {n} ticked', { n: tickedN }), 'blue')}
			</div>
			<div class="plan-next"><span class="panel-sub">${T('Nothing is bought or sailed yet — the next step chooses how.')}</span><span class="panel-spacer"></span><button class="act" data-act="barter-next" data-id="ladder">${T('OK, that’s the goal')}</button></div>
		</div>`;
}

/** An order as a row of chips -- or a box, where the choices are too
 *  many for a row -- with the sentence the chosen one carries. */
/** Whether the sailor's own bag is a second hold, and what it takes:
 *  worked out from the Inventory window's two bars, typed or read. */
function bagRowHTML() {
	const b = bagSet();
	const r = bagRoom(b);
	const chips = `<span class="chips">${[['off', T('not used')], ['on', T('a second hold')]].map(([v, t]) => `<button class="chip tiny${(b.on ? 'on' : 'off') === v ? ' active' : ''}" aria-pressed="${(b.on ? 'on' : 'off') === v ? 'true' : 'false'}" data-act="barter-order" data-k="barter-bag" data-v="${v}">${t}</button>`).join('')}</span>`;
	const box = (k, v, label, tenths = false) => `<input class="amt purse-inline" type="text" inputmode="${tenths ? 'decimal' : 'numeric'}" autocomplete="off" value="${v > 0 ? esc(tenths ? FD(v, 1) : F(v)) : ''}" placeholder="0" data-act="barter-bag-set" data-k="${k}" aria-label="${esc(label)}">`;
	const bars = b.on ? `<div class="bag-bars">
		<label class="run-pause"><span>${T('Weight')}</span>${box('now', b.now, T('The weight your inventory holds now'), true)}<span>/</span>${box('max', b.max, T('Your weight limit'))}<span>LT</span></label>
		<label class="run-pause"><span>${T('Inventory Slot')}</span>${box('used', b.used, T('The inventory slots filled'))}<span>/</span>${box('slots', b.slots, T('The inventory slots you have'))}</label>
		<button class="chip tiny" data-act="barter-bag-shot" title="${T('A screenshot of the Inventory window: its foot says both')}">${ico('camera')} ${T('Read the Inventory window')}</button>
	</div>` : '';
	const sub = !b.on ? T('Your inventory weighs nothing on the ship: sailors carry a later chain’s goods in it, moved at any wharf.')
		: r.lt === null ? T('The two bars at the foot of the Inventory window, typed in or read off a screenshot of it: the app works out what the bag takes.')
			: `<span class="bag-free">${r.slots === null ? T('{lt} LT free for the run', { lt: `<b>${F(r.lt)}</b>` }) : T('{lt} LT and {n} slots free for the run', { lt: `<b>${F(r.lt)}</b>`, n: `<b>${F(r.slots)}</b>` })}</span><span class="bag-why">${T('It carries up to {most} LT (170% of your {max} LT limit) and already holds {now} LT.', { most: F(Math.floor(b.max * BAG_OVER)), max: F(b.max), now: LT1(b.now) })} ${T('A later chain’s goods ride in it and go in and out at any wharf’s Load Cargo; sales stay at a wharf with a storage. The run without it is kept when it pays better an hour.')}</span>`;
	return `<div class="order-row" title="${T('Your own inventory, used as a second hold: goods go in and out of it at a wharf only')}"><span class="order-k">${T('your bag')}</span><div class="order-v">${chips}${bars}<span class="run-pick-sub">${sub}</span></div></div>`;
}

/** A weight as the Inventory window prints it, to the tenth. */
const LT1 = n => FD(n, 1);

/**
 * The Inventory window's two bars, read off a screenshot of it, in a
 * dialog like the barter window's: the reader's progress while the
 * engine is fetched and the picture read -- a first read takes a few
 * seconds, and a page that says nothing meanwhile looks broken -- then
 * the figures found, to be checked before they are written in.
 */
export function readBagShot(files) {
	let reading = null;   // the read under way; a Stop or a close lets it go
	let found = null;
	const host = () => document.getElementById('dialog');
	const draw = body => {
		const inner = host().hidden ? null : host().querySelector('[data-bag-body]');
		if (inner) inner.innerHTML = body;
		else {
			const box = openDialog(`<h2>${T('Read the Inventory window')}</h2><div data-bag-body>${body}</div>`, { onDismiss: () => { reading = null; } }).querySelector('.dialog-box');
			if (box) box.classList.add('shot-box');
		}
		wire();
	};
	const readingView = (at, text) => `<p class="dialog-note">${esc(text)}</p>
		<div class="shot-bar"><i style="width:${Math.round(at * 100)}%"></i></div>
		<div class="dialog-actions"><button class="act quiet" data-stop>${T('Stop')}</button></div>`;
	const line = (k, v) => `<div class="bag-read-row"><span>${k}</span><b>${v === null ? `<em class="faint">${T('not found')}</em>` : v}</b></div>`;
	const reviewView = () => {
		const f = found;
		const any = f && Object.values(f).some(v => v !== null);
		const r = bagRoom({ ...bagSet(), ...Object.fromEntries(Object.entries(f || {}).filter(([, v]) => v !== null)) });
		return `${any ? `<div class="bag-read">
			${line(T('Weight'), f.max === null ? null : `${LT1(f.now)} / ${F(f.max)} LT`)}
			${line(T('Inventory Slot'), f.slots === null ? null : `${F(f.used)} / ${F(f.slots)}`)}
		</div>
		${r.lt !== null ? `<p class="dialog-note">${r.slots === null ? T('{lt} LT free for the run', { lt: `<b>${F(r.lt)}</b>` }) : T('{lt} LT and {n} slots free for the run', { lt: `<b>${F(r.lt)}</b>`, n: `<b>${F(r.slots)}</b>` })}${f.max === null || f.slots === null ? ` ${T('What was not found keeps the figure typed before.')}` : ''}</p>` : ''}`
		: `<p class="dialog-note">${T('No weight or slots found: the foot of the Inventory window, with its two bars, is what is read')}</p>`}
		<div class="dialog-actions">
			<button class="act quiet" data-again>${T('Read another')}</button>
			<span class="panel-spacer"></span>
			<button class="act quiet" data-close>${T('Cancel')}</button>
			<button class="act" data-use${any ? '' : ' disabled'}>${T('Use these')}</button>
		</div>`;
	};
	const failView = why => `<p class="dialog-note">${esc(why)}</p>
		<div class="dialog-actions"><button class="act quiet" data-again>${T('Read another')}</button><span class="panel-spacer"></span><button class="act quiet" data-close>${T('Close')}</button></div>`;
	const use = () => {
		const got = Object.fromEntries(Object.entries(found || {}).filter(([, v]) => v !== null));
		if (!Object.keys(got).length) return;
		closeDialog();
		store.setProfile('bag', { ...bagSet(), on: true, ...got }, T('Read your inventory’s weight and slots'));
		const r = bagRoom(bagSet());
		if (r.lt !== null) toast(r.slots === null ? T('{lt} LT free for the run', { lt: F(r.lt) }) : T('{lt} LT and {n} slots free for the run', { lt: F(r.lt), n: F(r.slots) }));
	};
	function wire() {
		const box = host();
		const on = (sel, fn) => box.querySelectorAll(sel).forEach(el => el.addEventListener('click', fn));
		on('[data-stop]', () => { reading = null; closeDialog(); });
		on('[data-close]', () => closeDialog());
		on('[data-again]', () => pickShots(run));
		on('[data-use]', use);
	}
	async function run(list) {
		// The reader is fetched when a picture is read, not with the page.
		const { readWords, shotLang, triage } = await import('../shot-reader.js');
		const { take, skipped } = await triage([...(list || [])].slice(0, 1));
		if (!take.length) { draw(failView(skipped.length ? `${skipped[0].file.name}: ${skipped[0].why}` : T('The screenshot could not be read'))); return; }
		const me = reading = {};
		draw(readingView(0, T('Fetching the reader…')));
		// The engine's own steps: fetching and starting it, then reading.
		const say = ({ text = '', at = 0 }) => {
			if (reading !== me) return;
			const read = /recogni/i.test(text);
			const bar = host().querySelector('.shot-bar i'), note = host().querySelector('.dialog-note');
			if (bar) bar.style.width = `${Math.round((read ? 0.35 + 0.65 * (at || 0) : 0.35 * (at || 0)) * 100)}%`;
			if (note) note.textContent = read ? T('Reading the two bars — {name}', { name: take[0].name }) : T('Fetching the reader…');
		};
		try {
			const { words } = await readWords(take[0], { lang: shotLang(), onProgress: say });
			if (reading !== me) return;
			found = bagFigures(words);
			draw(reviewView());
		} catch (err) {
			if (reading === me) draw(failView(T('The screenshot could not be read')));
		}
	}
	run(files);
}

/** BreezySail kept going or not: what the route's rations count. A
 *  setting of the sailor's, the same whatever the run is for. */
export function breezyRow() {
	return orderRow('barter-breezy', T('BreezySail'), store.getProfile('breezy', false) === true ? 'on' : 'off', [['off', T('not used'), T('The rations count the ticks alone')], ['on', T('kept going'), T('Continuously use BreezySail: 8,150 rations a use, about every {s} s, while the hold is under its limit — the leg times already have its speed in them', { s: BREEZY_EVERY })]], T('Whether you sail with Continuously use BreezySail on; the calls for supplies follow from it'));
}

export function orderRow(act, label, value, options, title = '') {
	const chosen = options.find(([v]) => String(v) === String(value)) || options[0];
	const pick = options.length > 6
		? `<select class="field select" data-act="${act}" aria-label="${esc(label)}">${options.map(([v, t]) => `<option value="${esc(String(v))}"${String(v) === String(value) ? ' selected' : ''}>${esc(said(t))}</option>`).join('')}</select>`
		: `<span class="chips">${options.map(([v, t]) => `<button class="chip tiny${String(v) === String(value) ? ' active' : ''}" aria-pressed="${String(v) === String(value) ? 'true' : 'false'}" data-act="barter-order" data-k="${act}" data-v="${esc(String(v))}">${esc(said(t))}</button>`).join('')}</span>`;
	return `<div class="order-row"${title ? ` title="${esc(title)}"` : ''}><span class="order-k">${label}</span><div class="order-v">${pick}${chosen && chosen[2] ? `<span class="run-pick-sub">${esc(said(chosen[2]))}</span>` : ''}</div></div>`;
}

const PACE_CHOICES = () => [['fast', T('fast'), T('No wharf calls, never slower than full speed: only what the hold carries under the limit')], ['steady', T('full, never slower'), T('Every attempt, the hold kept under the limit by calling at a wharf to leave the surplus — more calls, full speed')], ['full', T('full, loaded'), T('Every attempt: loaded at the wharf up to the limit, then the exchanges take the hold on to the barter ceiling, 170% of it, sailing slower — and a wharf call only where the next island would not deal')]];
const labelOf = (options, value) => { const hit = options.find(([v]) => String(v) === String(value)) || options[0]; return said(hit[1]); };

/** The card that is chosen: none once "my own way" was pressed, else
 *  the one the orders match -- and none when they match no card. */
const presetNow = o => (V.ownWay ? '' : sailPresetOf(o));

/** How the orders read in a line, for the head of their section. */
export function howLine(o) {
	const named = SAIL_PRESETS.find(p => p.id === presetNow(o));
	if (named) return said(named.label);
	return [labelOf(PACE_CHOICES(), o.pace), labelOf(LAND_CHOICES, o.buy ? o.landFrom || 'buy' : 'no'), o.hours ? labelOf(HOUR_CHOICES, o.hours) : T('no time cap')].filter(Boolean).join(' · ');
}

/**
 * How to sail it.
 *
 * Three ways of going about it as cards, then the three orders that
 * change a run most in plain sight -- where the first good comes from,
 * how hard the hull is worked, and which harbour it all happens
 * around. Everything else is a thing a sailor sets once and forgets,
 * so it waits behind the fold.
 *
 * Nothing here touches what the ladder set. A card that reached over
 * and changed the sell line or the floors was this step undoing the
 * one before it.
 */
export function howHTML(o, figs = null) {
	const stocking = V.goal === 'stock', coining = V.goal === 'coin';
	const on = presetNow(o);
	// Each way of sailing says what it would come to for the chains
	// ticked, so they are chosen between on what they pay and how long
	// they take rather than on what their names suggest.
	const fig = id => { const f = figs && figs.get(id); return f ? `<span class="preset-fig${f.wait ? ' wait' : ''}"><b>${f.big}</b><span>${f.sub}</span>${f.mine ? `<em class="preset-mine">${T('your ticked chains, sailed this way: {v}', { v: f.mine })}</em>` : ''}</span>` : ''; };
	const cards = `${figs && figs.size ? `<p class="preset-note">${T('Under each: the best run the search finds sailing that way today. Choosing one ticks those chains — unless you ticked your own, which stay.')}</p>` : ''}<div class="preset-cards">${SAIL_PRESETS.map(p => `<button class="preset-card${on === p.id ? ' on' : ''}" data-act="barter-sail-preset" data-id="${p.id}" aria-pressed="${on === p.id}"><span class="preset-name"><i></i>${esc(said(p.label))}</span><span class="preset-line">${esc(said(p.sub))}</span>${fig(p.id)}</button>`).join('')}
		<button class="preset-card custom${on ? '' : ' on'}" data-act="barter-adv" aria-expanded="${V.advOpen}"><span class="preset-name"><i></i>${T('My own way')}</span><span class="preset-line">${on ? T('Set every order yourself: where the first goods come from, the pace, the time, the vouchers, the quests.') : esc(howLine(o))}</span><span class="preset-fig"><span>${on ? `${T('every order')} ▾` : V.advOpen ? `${T('hide the orders')} ▴` : `${T('show the orders')} ▾`}</span></span></button>
	</div>`;
	const named = SAIL_PRESETS.find(p => p.id === on);
	const rows = `${named ? `<p class="orders-set-k">${T('What “{name}” sets', { name: esc(said(named.label)) })}</p>` : ''}${orderRow('barter-buy', T('land goods'), o.buy ? o.landFrom || 'buy' : 'no', LAND_CHOICES)}
		${orderRow('barter-pace', T('pace'), o.pace, PACE_CHOICES())}
		${orderRow('barter-hours', T('under way at most'), o.hours, HOUR_CHOICES, T('A run proposed here sails no longer than this'))}
		${orderRow('barter-vouchers', T('trade vouchers'), o.vouchers, VOUCHER_CHOICES, T('Whether the run draws on the Crow’s Trade Vouchers you carry; each is a quarter of a bar, on its own two-hour cooldown'))}
		${orderRow('barter-way', T('the way round'), o.way, WAY_CHOICES, T('One route through every rung of every chain ticked, each after the rung beneath it — the nearest islands first, whatever chain they belong to — or each chain climbed to its top before the next'))}
		${named ? `<p class="orders-set-k">${T('And, whichever way you sail')}</p>` : ''}
		${breezyRow()}
		${orderRow('barter-quests', T('quests on the way'), o.quests, QUEST_CHOICES, T('The dailies and weeklies already taken, handed in where the run passes their taker or at a stop put in a short way off the route; the barter quests counted off the run\'s trades; the hunts only when their grounds lie on the way'))}
`;
	// What else the run may aim at: one row, three switches, in sight
	// whichever card is chosen.
	const side = o.side || {};
	const sw = (k, on, label, title) => `<button class="chip tiny${on ? ' active' : ''}" data-act="barter-side" data-k="${k}" aria-pressed="${on}" title="${esc(title)}">${on ? '✓ ' : ''}${label}</button>`;
	const sideRow = `<div class="order-rows side-rows"><div class="order-row"><span class="order-k">${T('also trade for')}</span><div class="order-v"><span class="chips">
		${sw('mats', !!side.mats, `${ico('anchor')} ${T('ship materials')}`, T('Chains ending at an island of this board that pays a ship material -- Tidal Black Stone, Luminous Cobalt, a Brilliant… -- the ones your builds need first. Kept, not sold. A pool pays one only once you say what it shows today.'))}
		${sw('ocean', side.ocean !== false, T('Great Ocean goods'), T('The Great Ocean goods and the few rare goods only a wharf buys: climbed to and sold like a [Level 7]'))}
		${sw('boxes', !!side.boxes, `${ico('box')} ${T('Lost Trade Boxes')}`, T('Chains ending at an island paying a Lost Trade Box: listed to tick by hand, since what a box holds is a draw the search cannot price'))}
	</span><span class="run-pick-sub">${([side.mats ? T('materials: listed apart, the ones your builds need first — a pool counts once said under {dice}', { dice: ico('dice') }) : '', side.ocean === false ? T('no Great Ocean goods') : '', side.boxes ? T('boxes: listed apart, ticked by hand') : ''].filter(Boolean).join(' · ') || T('the climbs only'))}</span></div></div></div>`;
	const fromLadder = `<div class="from-ladder"><span>${T('From the step above')}</span><b>${esc(goalLine(o))}</b><button class="linky" data-act="barter-sec" data-id="ladder">${T('change it there')}</button></div>`;
	// Where the ship leaves from is not a way of sailing, it is a fact
	// about the sailor -- where their storage is -- and no card can know
	// it, so it is the one thing asked beside the cards.
	return `${cards}
		${named ? `<div class="orders-fold"><button class="linky" data-act="barter-orders-fold" aria-expanded="${V.advOpen}">${V.advOpen ? `${T('hide the orders')} ▴` : `${T('show what this way sets')} ▾`}</button><span class="panel-sub">${T('change any of them and the card that matches is chosen — or “My own way” when none does')}</span></div>` : ''}
		${sideRow}
		${V.advOpen ? `<div class="order-rows">${rows}</div>${savedHTML()}` : ''}
		${stocking || coining ? '' : fromLadder}
		<div class="plan-next"><span class="panel-sub">${esc(howLine(o))}</span><span class="panel-spacer"></span><button class="act" data-act="barter-next" data-id="how">${T('OK, pick the chains')}</button></div>`;
}

/**
 * The Parley the day is planned on: the bar as it stands and the
 * vouchers carried. They lived in the sailor's pouch with the barter
 * count, but they are not facts about the sailor -- the count is; the
 * bar is what today has left in it -- so they are the first thing the
 * plan asks, before where the day ends. A bar nobody has typed is
 * planned as a full one, and the section says so until it is typed.
 */
export function parleyLine(prof) {
	const v = prof.vouchers ? ` · ${prof.vouchers === 1 ? T('{n} voucher', { n: prof.vouchers }) : T('{n} vouchers', { n: prof.vouchers })}` : '';
	const from = fromPort();
	const home = from ? ` · ${T('from {port}', { port: gameName(from.name) })}` : '';
	const sp = specialLine() ? ` · ${specialLine()}` : '';
	return parleyGuessed(prof) ? `${T('Parley {n} · assumed full', { n: F(PARLEY.max) })}${v}${home}${sp}` : `${T('Parley {n}', { n: F(Math.min(PARLEY.max, prof.parleyHeld)) })}${v}${home}${sp}`;
}
export function parleyHTML(prof) {
	const o = ordersNow();
	const day = dailyCapacity(prof);
	const guessed = parleyGuessed(prof);
	const held = guessed ? 0 : Math.min(PARLEY.max, prof.parleyHeld);
	const pct = ((guessed ? PARLEY.max : held) / PARLEY.max) * 100;
	return `<div class="parley-plan">
		<div class="parley-fields">
			<div class="parley-field"><label class="parley-field-in"><span class="summary-k">${T('Parley in the bar now')}</span><input class="purse-inline wide" type="text" inputmode="numeric" value="${held ? F(held) : ''}" placeholder="${F(PARLEY.max)}" data-act="parley-held" aria-label="${T('Parley in the bar right now')}"><em>${T('as the barter window’s head reads it')}</em></label>
			<div class="parley-gauge${guessed ? ' guess' : ''}"><div class="run-bar parley"><i style="width:${pct.toFixed(1)}%"></i></div><div class="parley-gauge-k"><span>${guessed ? T('a full bar, taken as read — type yours above, or') : T('{n} of {max}', { n: F(held), max: F(PARLEY.max) })}</span>${guessed ? `<button class="chip tiny" data-act="barter-parley-full">${T('it really is full')}</button>` : ''}<span class="panel-spacer"></span><span>${T('{n} trades a refill', { n: F(day.tradesPerBar) })} · ${T('{each} a trade', { each: F(parleyOf(prof).perTrade) })} · ${T('refills on every Barter Refresh')}</span></div></div></div>
			<label class="parley-field"><span class="summary-k">${img(VOUCHER, 'row-icon xs')} ${T('Vouchers carried')}</span><input class="purse-inline" type="text" inputmode="numeric" value="${prof.vouchers ? F(prof.vouchers) : ''}" placeholder="0" data-act="vouchers" aria-label="${T('Vouchers carried')}"><em>${T('each puts {n} back, on a two-hour cooldown', { n: F(PARLEY.voucher) })}</em></label>
			${specialFieldHTML()}
		</div>
		<div class="order-rows plain">${orderRow('barter-set-out', T('Set out from'), V.setOut, [[0, T('where the goods are loaded')], ...ports.map(p => [p.id, gameName(p.name)])], T('The harbour the day begins at, quests taken there before casting off; the ship sails from it to where the goods are loaded'))}
		${orderRow('barter-port', T('Load the goods at'), V.port, [[0, T('the first stop')], ...ports.map(p => [p.id, gameName(p.name)])], T('Where the run leaves from, and whose storage it loads from'))}
		${orderRow('barter-stash', T('Finish the run at'), V.stash, [['', T('where it started')], ...stashes.map(w => [w.at, gameName(STORE_NAMES[w.at] || w.at)])], T('Your home port, when it is not where the goods are loaded: the run ends at this storage'))}
		<div class="order-row" title="${T('How long the ship actually sits at a stop, apart from the sailing: only the clock uses these')}"><span class="order-k">${T('a stop takes, apart from the sailing')}</span><div class="order-v run-pauses">
			<label class="run-pause">${amountInput('purse-inline', o.pause.isle || 0, `data-act="barter-pause" data-at="isle" aria-label="${T('Seconds at an island, bartering')}"`)}<span>${T('s bartering, then on')}<em>${T('opening the window, the trades, under way again')}</em></span></label>
			<label class="run-pause">${amountInput('purse-inline', o.pause.call || 0, `data-act="barter-pause" data-at="call" aria-label="${T('Seconds at a wharf or a quest stop')}"`)}<span>${T('s at a wharf or a quest')}<em>${T('storing, selling, handing in — the longer sort of stop')}</em></span></label>
		</div></div>
		${bagRowHTML()}</div>
		<div class="plan-next"><span class="panel-sub">${T('The barter window’s screenshot fills both in — Read the window, above.')}</span><span class="panel-spacer"></span><button class="act" data-act="barter-next" data-id="parley">${T('OK, where does today end?')}</button></div>
	</div>`;
}

/** The chains: the plan's answer, a line under the card that opens them
 *  over the page, so the card and the step it stands on stay in sight.
 *  With every part asked open they are drawn in place instead. */
function planSection(id, title, summary, body, open = false) {
	if (open) {
		return `<section class="panel plan-sec open" data-sec="${id}">
		<button class="plan-sec-head" data-act="barter-chains" aria-haspopup="dialog"><b>${title}</b><span>${summary}</span></button>
		<div class="plan-sec-body">${body}</div>
	</section>`;
	}
	return `<section class="panel plan-sec chains-bar" data-sec="${id}">
		<button class="plan-sec-head" data-act="barter-chains" aria-haspopup="dialog"><b>${title}</b><span>${summary}</span><em class="chains-bar-open">${T('Open')}</em></button>
	</section>`;
}

/** The steps settled with Next today. */
export const planSettled = () => (V.planDone.day === barterKey() ? V.planDone.ids : []);

/**
 * The day card: every choice the run is laid from, one cell each, in the
 * order a day is settled -- what it is for, the board, how much of it,
 * then the orders. A step is settled by its Next (the board by being
 * read); the first one that is not is the step the card stands on, and
 * the one open while the sailor has not opened another. The chains are
 * the answer, so they stand under the card.
 *
 * `cells` are [id, title, said, body]; the orders among them keep the
 * .plan-sec class their head and body have always had.
 */
const ORDER_IDS = ['parley', 'ladder', 'how'];
// The cells whose body has no Next of its own; the orders carry theirs.
const NEXT_HERE = ['goal', 'board', 'shape'];

export function dayCardHTML(cells, chains, boardRead, boardSig) {
	// The steps after the board were settled on a board: a new one (read,
	// refreshed in game, or another goal's list) unsettles them, so Next
	// walks through them again.
	if (V.planDone.board !== boardSig) {
		V.planDone = { day: V.planDone.day, board: boardSig, ids: V.planDone.ids.filter(id => id === 'goal') };
	}
	const said = new Set(planSettled());
	const settled = id => (id === 'board' ? boardRead : said.has(id));
	const now = (cells.find(([id]) => !settled(id)) || [])[0] || '';
	const order = cells.map(([id]) => id);
	// The cell after each, for Next: the last one's Next opens the chains.
	V.planOrder = order;
	const openId = V.planSec === 'none' ? now : V.planSec;
	const last = id => order.indexOf(id) === order.length - 1;
	// Beside every Next but the last, the chains: whoever has settled
	// enough can go straight to them.
	const toChains = id => (chains && !last(id) ? `<button class="ghost-btn plan-to-chains" data-act="barter-chains">${chains[1]}</button>` : '');
	const next = id => (id === 'board' && !boardRead ? ''
		: `<div class="plan-next"><span class="panel-spacer"></span>${toChains(id)}<button class="act" data-act="barter-next" data-id="${id}">${T('Next')}</button></div>`);
	const cell = ([id, title, line, body]) => {
		const open = V.planSec === 'all' || openId === id;
		const done = settled(id);
		const inside = NEXT_HERE.includes(id) ? body + next(id) : body.replace(/<button class="act" data-act="barter-next"/, `${toChains(id)}$&`);
		return `<section class="${ORDER_IDS.includes(id) ? 'plan-sec ' : ''}day-cell${open ? ' open' : ''}${done ? ' done' : ''}${id === now ? ' todo' : ''}" data-sec="${id}">
		<button class="plan-sec-head" data-act="barter-sec" data-id="${id}" aria-expanded="${open}"><b>${title}${done ? ico('check', 'day-tick') : ''}</b><span>${line}</span></button>
		${open ? `<div class="panel plan-sec-body">${inside}</div>` : ''}
	</section>`;
	};
	return `<div class="day-card" style="--n: ${cells.length}">${cells.map(cell).join('')}</div>${chains ? planSection(...chains, V.planSec === 'all') : ''}`;
}

/** A chain the Market stops before its first trade: the cut that says
 *  so, or null. One it only thins -- enough listed for some attempts --
 *  is not cut at all and is no concern of this. */
export const marketDead = solo => (solo && (solo.cut || []).find(x => x.why === 'market' && !x.done)) || null;

/** One chain of the board, to tick: where it starts, how far it
 *  reaches, the islands, the goods, and what one pass of it pays. */
export function chainRow(c, on, solo, dockName, from, ladder = null, shut = null, claimOf = () => null) {
	// A pile another ticked chain starts from too: what it leaves, said on
	// the card and on the start, and a start with too few left asks
	// before it is ticked rather than laying a chain that never starts.
	const claimTag = x => {
		const cl = claimOf(x);
		if (!cl) return '';
		shownClaims.set(x.id, { x, cl, dockName });
		const who = cl.by.map(e => chainLabel(e.c)).join(', ');
		return `<em class="chain-claim${cl.out ? ' out' : ''}">${T('{left} of {n} left', { left: n1(cl.left), n: n1(cl.pile) })} · ${T('the {chain} uses them', { chain: esc(who) })}</em>`;
	};
	// The pips are the rungs this chain climbs: from the shore up for a
	// land chain, from the good held for the rest -- a [Level 5] aboard
	// shows 5, 6, 7, not the ladder beneath it.
	const floor = c.from === 'land' ? 1 : levelOf(c.item);
	const pips = [1, 2, 3, 4, 5, 6, 7].filter(l => l >= floor && l <= c.top)
		.map(l => `<i class="${l === floor && c.from !== 'land' ? 'held' : 'on'}${l === c.top ? ' top' : ''}" style="--tier:${TIER(l)}">${l}</i>`).join('');
	// The figure at the head of a card is what this chain, sailed on its
	// own, will really take: what it buys, or what it loads. It used to
	// be what the first island *offers* -- ten attempts, so "10x" -- on a
	// card whose run, a line lower, said five; and for a land chain it
	// was the count of one trade, "300x Coconut", on a run that buys
	// three thousand. Sam read those numbers as the ones to act on, which
	// is what a number at the head of a card is for. Where the run alone
	// does nothing at all the old figure stands, so a card never says 0x.
	const runOf = list => { const hit = solo && solo.trades > 0 ? (list || []).find(x => x.item === c.item) : null; return hit ? Math.ceil(hit.n) : 0; };
	const own = runOf(solo && solo.taken), shop = runOf(solo && solo.bought), buys = own + shop;
	const how = own && shop ? `${F(own)} ${T('from your pile')} · ${F(shop)} ${T('bought ashore')}` : own ? T('from your pile') : T('bought ashore');
	const loads = runOf(solo && solo.loaded);
	const start = c.from === 'land'
		? `<b>${F(buys || c.rungs[0].giveN)}× ${esc(gameName(c.item))}</b><span>${how}${buys && buys !== c.rungs[0].giveN ? ` · ${T('{n} a trade', { n: F(c.rungs[0].giveN) })}` : ''}</span>`
		: c.from === 'dock'
			? `<b>${n1(loads || c.load)}× ${esc(gameName(c.item))}</b><span>${T('at {where} · loaded before casting off', { where: dockName ? esc(gameName(dockName)) : T('the wharf') })}</span>`
			: `<b>${n1(c.have)}× ${esc(gameName(c.item))}</b><span>${T('already aboard')}${c.load ? ` · ${T('{n} more at {where}', { n: n1(c.load), where: dockName ? esc(gameName(dockName)) : T('the wharf') })}` : ''}</span>`;
	// A ladder with more than one start: the card is the start shown,
	// and a row of the starts beneath it -- the shore, or a good held --
	// each with what the climb from there pays; one is sailed, since
	// the islands above deal once.
	const group = ladder ? ladder.starts.map(x => x.id).join('\n') : '';
	const startOf = x => (x.from === 'land' ? T('the shore · {n}× {name}', { n: F(x.rungs[0].giveN), name: esc(gameName(x.item)) }) : x.from === 'dock' ? T('{name} · {n} ashore', { name: esc(gameName(x.item)), n: n1(x.waiting || x.load) }) : T('{name} · {n} aboard', { name: esc(gameName(x.item)), n: n1(x.have) }));
	const starts = ladder ? `<div class="chain-starts" style="--tier:${TIER(c.top)}"><span class="chain-starts-k">${T('start from')}</span>${ladder.starts.map(x => {
		const sol = ladder.solos.get(x.id);
		const picked = ladder.chosen.includes(x);
		const dry = marketDead(sol);
		if (dry && !picked) return `<span class="chip tiny dry" title="${dry.listed
			? T('The Central Market has only {n} {good} listed and the first island takes {want} a trade, so the climb cannot start from the shore. It is asked again every half hour.', { n: F(dry.listed), good: esc(gameName(dry.good)), want: F(dry.want) })
			: T('The Central Market has no {good} listed and the first island takes {want} a trade, so the climb cannot start from the shore. It is asked again every half hour.', { good: esc(gameName(dry.good)), want: F(dry.want) })}"><i class="chain-start-lv" style="--tier:${TIER(1)}">⌂</i>${startOf(x)}<em class="dry-why">${dry.listed ? T('only {n} on the Market', { n: F(dry.listed) }) : T('none on the Market')}</em></span>`;
		const cl = claimOf(x);
		const act = cl && cl.out && !picked ? 'barter-chain-claim' : 'barter-chain-start';
		return `<button class="chip tiny${picked ? ' active' : x === c ? ' shown' : ''}${cl && cl.out ? ' claimed' : ''}" data-act="${act}" data-id="${esc(x.id)}" data-group="${esc(group)}" title="${x.from === 'land' ? T('Buy {n}× {name} ashore and climb from Level 1', { n: F(x.rungs[0].giveN), name: esc(gameName(x.item)) }) : T('Climb from the {n}× {name} held', { n: n1(x.have + x.load), name: esc(gameName(x.item)) })} — ${T('the islands above deal once, so one start is sailed')}"><i class="chain-start-lv" style="--tier:${TIER(x.from === 'land' ? 1 : levelOf(x.item))}">${x.from === 'land' ? '⌂' : levelOf(x.item)}</i>${startOf(x)}${claimTag(x)}${sol && sol.silver && !(cl && cl.out) ? `<em>${FC(Math.round(sol.net))}</em>` : ''}</button>`;
	}).join('')}</div>` : '';
	// A climb through an island the barter count has not opened is shown
	// rather than dropped -- it is what the day's board holds, and what
	// the next threshold is worth -- but it cannot be ticked, and where
	// the silver would be it says what opens it.
	if (shut) {
		const npc = npcById.get(shut.npcId);
		return `<button class="chain shut" disabled style="--tier:${TIER(c.top)}" title="${T('{isle} opens at {barters} Total Barters', { isle: esc(gameName(isleOf(npc) || shut.npc)), barters: F(shut.barters) })}">
			<span class="chain-mark">${ico('lock')}</span>
			<span class="chain-main">
				<span class="chain-start">${start}</span>
				<span class="chain-pips">${pips}<em>${reachLabel(c)}</em></span>${stockLine(c)}
				<span class="chain-route">${c.rungs.map(r => `<span class="${r.npcId === shut.npcId ? 'chain-shut-isle' : ''}">${esc(isleShort(npcById.get(r.npcId)) || r.npc)}</span>`).join(' › ')}</span>
				<span class="chain-goods">${c.rungs.map(r => img(r.item, 'row-icon sm')).join('')}</span>
			</span>
			<span class="chain-right">
				<b class="none">${T('locked')}</b>
				<span class="chain-yard"><em>${esc(gameName(isleOf(npc) || shut.npc))}</em></span>
				<span>${T('opens at {barters} Total Barters', { barters: F(shut.barters) })}</span>
				<span>${T('{n} more to go', { n: F(shut.short) })}</span>
			</span>
		</button>`;
	}
	// A chain that would start on a good the Market has not got: said on
	// the card, before it is ticked and a sailor goes to the counter.
	const outOf = solo && (solo.cut || []).find(x => x.why === 'market');
	// ...and when it cannot make even its first trade it is not a chain
	// to tick: drawn, because it is what the board holds, but greyed and
	// saying why on its own face. One already ticked stays pressable, so
	// it can be unticked.
	const dry = marketDead(solo);
	const dryLine = dry ? `<span class="chain-dry">${img(dry.good, 'row-icon xs')}<span>${dry.listed ? T('only <b>{n}</b> on the Central Market', { n: F(dry.listed) }) : T('<b>none</b> on the Central Market')} · ${T('{n} needed a trade', { n: F(dry.want) })}${dry.held >= dry.want ? ` · ${T('you have {n} in storage: set <i>land goods</i> to <i>from my storage</i> to start from them', { n: F(dry.held) })}` : ''}</span></span>` : '';
	// The card's own start, when another ticked chain leaves it too few:
	// a card not ticked asks first; one ticked says it gets none, and why.
	const mine = claimOf(c);
	const blocked = mine && mine.out && !on;
	const starved = mine && mine.out && on;
	const claimLine = mine ? `<span class="chain-claim-line${mine.out ? ' out' : ''}">${img(c.item, 'row-icon xs')}<span>${starved
		? T('gets none of the {n} — the {chain} trades them first', { n: n1(mine.pile), chain: esc(mine.by.map(e => chainLabel(e.c)).join(', ')) })
		: T('{left} of {n} left — the {chain} uses the rest', { left: n1(mine.left), n: n1(mine.pile), chain: esc(mine.by.map(e => chainLabel(e.c)).join(', ')) })}</span><span class="chain-steps-open" role="button" tabindex="0" data-act="barter-chain-claim" data-id="${esc(c.id)}"${group ? ` data-group="${esc(group)}"` : ''}>${T('why?')}</span></span>` : '';
	if (mine) shownClaims.set(c.id, { x: c, cl: mine, dockName });
	const card = `<button class="chain${on ? ' on' : ''}${dry ? ' dry' : ''}${mine && mine.out ? ' claimed' : ''}" data-act="${blocked ? 'barter-chain-claim' : 'barter-chain'}" data-id="${esc(c.id)}"${group ? ` data-group="${esc(group)}"` : ''}${dry && !on ? ' disabled' : ''} style="--tier:${TIER(c.top)}"${dry ? ` title="${dry.listed
		? T('This climb starts on {want}× {good} bought ashore, and the Central Market has only {listed} listed. It is asked again every half hour.', { want: F(dry.want), good: esc(gameName(dry.good)), listed: F(dry.listed) })
		: T('This climb starts on {want}× {good} bought ashore, and the Central Market has none listed. It is asked again every half hour.', { want: F(dry.want), good: esc(gameName(dry.good)) })}"` : ''}>
		<span class="chain-mark">${on ? '✓' : dry ? '∅' : ''}</span>
		<span class="chain-main">
			<span class="chain-start">${start}</span>${dryLine}${claimLine}
			<span class="chain-pips">${pips}<em>${reachLabel(c)}</em></span>${stockLine(c)}
			<span class="chain-route">${c.rungs.map(r => esc(isleShort(npcById.get(r.npcId)) || r.npc)).join(' › ')}</span>
			<span class="chain-goods">${c.rungs.map(r => img(r.item, 'row-icon sm')).join('')}</span>
		</span>
		<span class="chain-right">
			<b class="${solo.silver ? '' : 'none'}${solo.net < 0 ? ' warn' : ''}">${solo.silver ? FC(Math.round(solo.net)) : dry ? T('cannot start') : '—'}</b>
			${!solo.silver && !dry ? `<span class="chain-why">${lvChips(soloWhy(c, solo))}</span>` : ''}
			${solo.silver && solo.net < 0 ? `<span class="chain-why">${T('loses silver: the land goods cost more than the wharf pays')}</span>` : ''}
			${solo.silver ? `<span class="chain-yard">${[solo.yard.perUnit ? `<em>${esc(perUnitText(solo.yard.perUnit))}</em>` : '', solo.yard.perHour ? esc(perHourText(solo.yard.perHour)) : ''].filter(Boolean).join(' · ')}</span>` : ''}
			${outOf ? `<span class="warn" title="${outOf.listed
				? T('The Central Market has only {n} of it listed, and the first island takes {want} a trade. The prices are asked again every half hour.', { n: F(outOf.listed), want: F(outOf.want) })
				: T('The Central Market has none of it listed, and the first island takes {want} a trade. The prices are asked again every half hour.', { want: F(outOf.want) })}">${outOf.listed ? T('only {n} on the Market', { n: F(outOf.listed) }) : T('none on the Market')}</span>` : ''}
			${solo.cost ? `<span>${T('{sold} sold · {bought} bought', { sold: FC(Math.round(solo.silver)), bought: FC(Math.round(solo.cost)) })}</span>` : solo.bought.some(b => b.how === 'unpriced') ? `<span class="faint">${T('land goods unpriced')}</span>` : ''}
			<span>${solo.keptWorth ? T('{silver} left over', { silver: FC(Math.round(solo.keptWorth)) }) : solo.silver ? T('nothing left over') : T('nothing to sell at this reach')}</span>
			<span>${c.rungs.length === 1 ? T('{n} island', { n: c.rungs.length }) : T('{n} islands', { n: c.rungs.length })}${from ? '' : ''}</span>
			<span class="chain-steps-open" role="button" tabindex="0" data-act="barter-chain-steps" data-id="${esc(c.id)}" title="${T('Every step of this climb: the islands in full, what each takes and pays, the wharf calls')}">${T('step by step')}</span>
		</span>
	</button>`;
	shownChains.set(c.id, { c, solo, dockName });
	return ladder ? `<div class="chain-ladder${on ? ' on' : ''}">${card}${starts}</div>` : card;
}

/** Where a chain ends, beside its pips: the level, or what a side trade
 *  pays -- with what the builds need of it. */
function reachLabel(c) {
	if (c.pays !== 'material' && c.pays !== 'box') return T('Level {lv}', { lv: c.top });
	const item = c.rungs[c.rungs.length - 1].item;
	const need = (snapshot.missing || {})[item] || 0;
	return `→ ${img(item, 'row-icon xs')} ${esc(gameName(item))}${c.pays === 'material' && need > 0 ? ` <b class="chain-need">${T('your builds need {n}', { n: F(Math.ceil(need)) })}</b>` : ''}`;
}

/**
 * What a stock run made of a chain, under its pips: where the climb
 * stops because the good above is full, and -- when it starts lower
 * than it need -- the goods held over their target in a storage the
 * run does not load from.
 */
function stockLine(c) {
	const lines = [];
	const good = x => `${img(x, 'row-icon xs')}<b>${esc(gameName(x))}</b>`;
	if (c.stops) lines.push(`<span class="chain-stock">${c.stops.why === 'filling'
		? T('stops at Level {lv}: {good} is still short of its target, so it stays as stock', { lv: c.top, good: good(c.stops.good) })
		: T('stops at Level {lv}: {good} is up to its target', { lv: c.top, good: good(c.stops.good) })}</span>`);
	if (c.away && c.away.at.length) {
		const where = c.away.at.map(([town, n]) => T('{n} at {town}', { n: F(n), town: esc(gameName(town)) })).join(', ');
		lines.push(`<span class="chain-stock away">${T('climbs from lower: your spare {good} are in another storage ({where}) — sail from there, or bring them here first, to start from them', { good: good(c.away.good), where })}</span>`);
	}
	return lines.join('');
}

/**
 * A chain step by step, in a dialog of its own.
 *
 * The card has room for the islands' names on one line, and a climb of
 * five islands cut them to "Starry Midnight Port · Epheria Sentry P…".
 * The dialog has the room: each island in full with its barterer, what
 * it takes and pays, how many trades it has today and how many the
 * climb makes there, and the wharf calls between them -- the chain as
 * the card's own figures have it, sailed on its own.
 */
const shownChains = new Map();
const shownClaims = new Map();
/** A chain by its first island, as the run's tags name it. */
const chainLabel = c => T('{isle} chain', { isle: isleShort(npcById.get(c.rungs[0].npcId)) || c.rungs[0].npc });

/**
 * Two chains on one pile, explained.
 *
 * "Never starts — there is nothing left to hand over" was the whole of
 * it, under the tiles, and it took the app's own author to work out
 * that it meant the Arehaza chain had traded the five Golden Fish
 * Scales the Starry Midnight Port chain was ticked to climb from. So
 * the pile is shown, and each chain on it side by side -- its islands,
 * what it pays -- with one press to sail either.
 */
export function chainClaimDialog(id, group = '') {
	const hit = shownClaims.get(id);
	if (!hit) return false;
	const { x, cl, dockName } = hit;
	const solos = V.proposed.solos || new Map();
	const good = `${img(x.item, 'row-icon sm')}<b class="tiered" style="--tier:${TIER(levelOf(x.item))}">${esc(gameName(x.item))}</b>`;
	const where = [x.have ? T('{n} aboard', { n: n1(x.have) }) : '', x.waiting ? T('{n} at {where}', { n: n1(x.waiting), where: esc(gameName(dockName || '')) || T('the wharf') }) : ''].filter(Boolean).join(' · ');
	// The one worth more sailed on its own is the one offered first; even,
	// the one that has the goods now.
	const worth = c => (solos.get(c.id) || {}).net || 0;
	const best = [...cl.by.map(e => e.c), x].reduce((a, c) => (worth(c) > worth(a) + 0.5 ? c : a));
	const box = (c, n, others, tag) => {
		const solo = solos.get(c.id);
		return `<div class="claim-chain" style="--tier:${TIER(c.top)}">
			<div class="claim-chain-head"><b>${esc(chainLabel(c))}</b><span class="faint">${tag}</span></div>
			<div class="claim-chain-route">${c.rungs.map(r => `<span>${img(r.item, 'row-icon xs')}${esc(gameName(isleOf(npcById.get(r.npcId)) || r.npc))}</span>`).join('<i>›</i>')}</div>
			<div class="claim-chain-meta">${n ? T('takes {n} of them at {isle}', { n: n1(n), isle: esc(gameName(isleOf(npcById.get(c.rungs[0].npcId)) || c.rungs[0].npc)) }) : T('gets none of them')}${solo && solo.silver ? ` · ${T('on its own')} <b>${FC(Math.round(solo.net))}</b>` : ''}</div>
			<button class="act${c === best ? '' : ' quiet'}" data-act="barter-claim-pick" data-id="${esc(c.id)}" data-drop="${esc(others.join('\n'))}" data-group="${esc(group)}">${T('Sail this one')}</button>
		</div>`;
	};
	const want = x.rungs[0].giveN;
	openDialog(`<h2>${T('Two chains start from the same goods')}</h2>
		<p class="dialog-copy">${T('You hold {n}× {good} ({where}).', { n: n1(cl.pile), good, where })} ${cl.left < want
			? T('The {chain} trades them away at its first island, so none are left for the {other}, and it would never start.', { chain: esc(cl.by.map(e => chainLabel(e.c)).join(', ')), other: esc(chainLabel(x)) })
			: T('The {chain} trades some of them at its first island, and {left} are left for the {other}.', { chain: esc(cl.by.map(e => chainLabel(e.c)).join(', ')), left: n1(cl.left), other: esc(chainLabel(x)) })}
		${T('Pick the one to sail from them; the other is unticked.')}</p>
		<div class="claim-chains">
			${cl.by.map(e => box(e.c, e.n, [x.id, ...cl.by.filter(o => o !== e).map(o => o.c.id)], T('ticked'))).join('')}
			${box(x, cl.ticked ? Math.min(cl.left, want * x.rungs[0].tries) : 0, cl.by.map(e => e.c.id), cl.ticked ? T('ticked · gets none') : T('not ticked'))}
		</div>
		<div class="dialog-actions"><button class="ghost-btn" data-close>${T('Close')}</button></div>`);
	return true;
}
export function chainStepsDialog(id) {
	const hit = shownChains.get(id);
	if (!hit) return false;
	const { c, solo, dockName } = hit;
	const b = boardNow();
	const used = b.combo && V.board.usedFor === b.combo.id ? V.board.used || {} : {};
	const tier = name => (levelOf(name) ? ` style="--tier:${TIER(levelOf(name))}"` : '');
	const landN = list => Math.ceil(((list || []).find(x => x.item === c.item) || {}).n || 0), own = landN(solo && solo.taken), shop = landN(solo && solo.bought);
	const goods = (n, name) => `${img(name, 'row-icon sm')}<span class="tiered"${tier(name)}>${esc(String(n))}× ${esc(gameName(name))}</span>`;
	const start = c.from === 'land'
		? [own ? `${goods(F(own), c.item)} <em>${T('from your pile')}</em>` : '', shop || !own ? T('Bought ashore: {what}', { what: goods(F(shop || c.rungs[0].giveN), c.item) }) : ''].filter(Boolean).join(' · ')
		: c.from === 'dock'
			? T('Loaded at {where}: {what}', { where: esc(gameName(dockName || '')) || T('the wharf'), what: goods(n1(((solo && solo.loaded) || []).find(x => x.item === c.item)?.n || c.load), c.item) })
			: T('Already aboard: {what}', { what: goods(n1(c.have), c.item) });
	const stops = ((solo && solo.stops) || []).filter(s => s.npcId || s.wharf);
	const reached = new Set(stops.filter(s => s.npcId).map(s => s.npcId));
	const cut = ((solo && solo.cut) || [])[0];
	let k = 0;
	const isle = (r, s) => {
		const npc = npcById.get(r.npcId);
		const left = r.tries - (used[r.npcId] || 0);
		const today = used[r.npcId] ? T('{left} of {n} trades left today', { left: F(Math.max(0, left)), n: F(r.tries) }) : T('{n} trades today', { n: F(r.tries) });
		return `<li class="chain-step${s ? '' : ' missed'}"><span class="chain-step-n">${++k}</span><div class="chain-step-body">
			<div class="chain-step-place"><b>${esc(gameName(isleOf(npc) || r.npc))}</b><span>${esc(gameName(r.npc))}</span></div>
			<div class="chain-step-trade">${goods(r.giveText, r.give)}<span class="faint">→</span>${goods(r.recvText, r.item)}</div>
			<div class="chain-step-meta">${today}${s ? ` · <b>${T('this climb trades ×{n}', { n: F(s.times) })}</b>` : ` · <span class="warn">${cut && cut.npcId === r.npcId ? (cut.why ? T('the climb stops here: {why}', { why: shortWhy(cut.why) }) : T('the climb stops here')) : T('not reached')}</span>`}</div>
		</div></li>`;
	};
	const call = s => {
		const what = [
			s.sale && s.sale.n ? T('sells {n} {what} here for {silver}', { n: n1(s.sale.n), what: T('goods'), silver: FC(Math.round(s.sale.total)) }) : '',
			(s.dropped || []).length ? `${T('Leaves in storage')}: ${s.dropped.map(d => `${n1(d.n)}× ${esc(gameName(d.item))}`).join(', ')}` : '',
			(s.loads || []).length ? `${T('Loads from storage')}: ${s.loads.map(d => `${n1(d.n)}× ${esc(gameName(d.item))}`).join(', ')}` : ''
		].filter(Boolean).join(' · ');
		return `<li class="chain-step call"><span class="chain-step-n">${ico('anchor')}</span><div class="chain-step-body"><div class="chain-step-place"><b>${esc(gameName(s.wharf.at))}</b><span>${T('wharf')}</span></div>${what ? `<div class="chain-step-meta">${what}</div>` : ''}</div></li>`;
	};
	const rows = [
		...stops.map(s => (s.npcId ? isle(c.rungs.find(r => r.npcId === s.npcId) || s, s) : call(s))),
		...c.rungs.filter(r => !reached.has(r.npcId)).map(r => isle(r, null))
	].join('');
	const sum = solo && solo.silver
		? `${T('Sailed on its own')}: <b>${FC(Math.round(solo.net))}</b>${solo.trades ? ` · ${T('{n} trades', { n: F(solo.trades) })}` : ''}${solo.parleyUsed ? ` · ${F(Math.round(solo.parleyUsed))} ${T('Parley')}` : ''}`
		: '';
	openDialog(`<h2 class="chain-steps-title" style="--tier:${TIER(c.top)}">${esc(gameName(c.item))} → ${T('Level {lv}', { lv: c.top })}</h2>
		<p class="dialog-copy">${start}${sum ? `<br>${sum}` : ''}</p>
		<ol class="chain-steps">${rows}</ol>
		<div class="dialog-actions"><button class="ghost-btn" data-close>${T('Close')}</button></div>`);
	return true;
}

/**
 * Why a chain sailed on its own sells nothing, in one short line under
 * its dash: a floor holding its goods back, its top below what the
 * wharf sells, the Parley, the hold -- the dash alone read as a chain
 * that was broken.
 */
function soloWhy(c, solo) {
	const cut = (solo.cut || [])[0];
	if (cut && cut.why === 'floor') return T('stops at Level {lv}: your floor keeps them', { lv: cut.level });
	if (cut && cut.why === 'full') return T('stops: {good} is up to its target', { good: esc(gameName(cut.good)) });
	if (cut && cut.why === 'parley') return T('stops: the Parley runs out');
	if (cut && (cut.why === 'hold' || cut.why === 'over' || cut.why === 'share')) return T('stops: the hold is full');
	if (cut && cut.why === 'slots') return T('stops: the hold has no slot left');
	if (cut && cut.why === 'market') return T('stops: the Market has too few');
	const o = ordersNow();
	if (c.item === COIN || V.goal === 'coin') return '';
	// A side trade is for what it pays, not for silver.
	if (c.pays === 'material' || c.pays === 'box') {
		const last = c.rungs[c.rungs.length - 1];
		return T('pays {n}× {item} a trade — kept', { n: last.recvMin === last.recvMax ? F(last.recvMin) : `${F(last.recvMin)}–${F(last.recvMax)}`, item: esc(gameName(last.item)) });
	}
	if (c.top < o.sell) return o.sell === NOTHING ? T('kept — the wharf sells nothing') : T('reaches Level {top}; the wharf sells Level {sell} up — kept', { top: c.top, sell: o.sell });
	return '';
}

/**
 * A chain's run on its own, with the yardsticks on it. What the run
 * would sell anyway -- goods aboard the orders let a wharf sell -- is
 * taken off, so the row says what the chain itself adds.
 */
export function soloRun(c, opts, from, base) {
	// Laid quick: a figure on a card, one for every chain on the board.
	const run = layRun({ ...opts, chosen: [c], effort: 1 });
	run.silver = Math.max(0, run.silver - base.silver);
	run.net = run.silver - run.cost;
	run.keptWorth = Math.max(0, run.keptWorth - base.keptWorth);
	run.yard = yardsticks(run.net, run.parleyUsed - base.parleyUsed, roughHours(c, from));
	return run;
}
