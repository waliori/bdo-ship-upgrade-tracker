// The material run: the list, the book of the game's layouts,
// the screenshot help, and the run for one material or several.

import { esc, F, FC } from '../fmt.js';
import { T, gameName } from '../i18n.js';
import * as store from '../state.js';
import { img, copyName } from '../ui-bits.js';
import { marketStock } from '../market.js';
import { barterProfile, SILVER, CROW_COIN, totalsToGo } from '../ui-state.js';
import { barterKey } from '../clock.js';
import { currentShip, shownHold, shownSlots } from '../ship.js';
import { npcById, ports, isleOf, whoOf, isleShort } from '../barter_npcs.js';
import { fmtDistance } from '../sailing.js';
import { QUEST_CHOICES, VOUCHER_CHOICES } from '../barter-orders.js';
import { landPrices } from '../land-cost.js';
import { GOODS, PARLEY, levelOf } from '../barter.js';
import { weightOf, sellOf, stacks } from '../barter-plan.js';
import { shotGuideHTML } from '../shot-bits.js';
import { bookFromGame, fitOf as matFitOf, MIN_FIT as MAT_MIN_FIT } from '../material-book.js';
import { materialPages, materialDeal } from '../barter-layouts.js';
import { openMaterialBook, pageName as matPageName } from '../material-book-view.js';
import { materialRun } from '../barter-material.js';
import { tradeGoodNames } from '../trade_goods.js';
import { landGoods } from '../land_goods.js';
import { openPicker } from '../picker.js';
import { toast, openDialog } from '../dialogs.js';
import { fitAboard, refusedSaid } from '../hold-room.js';
import { V } from './state.js';
import { fromPort, materials, keepRoute } from './board.js';
import { narrow, lvTag } from './cockpit.js';
import { aboardStock, dockStock, storesElsewhere, bagsNow } from './hold.js';
import { runDockHTML } from './parts.js';
import { chartButton, parleyLine, parleyHTML, parleyOf, orderRow, ordersNow, breezyRow } from './plan.js';
import { stashes, withWaits, withRations, rationsLine, legsOf, questPlan, questsLine, questsPanels, TIER, ledgerOf, runTime, stopRows, routeEditBar } from './route.js';
import { packingHTML, packingCount, leaveHomeHTML, afterShelfHTML } from './packing.js';
import { sailing, ticked, digest } from './sail.js';
import { coinWorth } from './search.js';
import { persist, editsBy, redrawTab } from './view.js';
import { fleetRolls } from './fleet.js';
import { coinPrice } from '../coin-shop.js';

import { ico } from '../icons.js';
/**
 * The run for a material, in the silver run's two panels: the ladder
 * on the left -- every rung from the shore to the material, with what
 * is aboard against what each hands over -- and the run on the right:
 * its choices, its figures, the stops rung by rung as a timeline.
 */
/** Today's material list, as answered; lapses with the barter day. */
export function matBoardNow() {
	// A new barter day, a new list: and what was typed for the old one
	// goes with it, the wants back to what the builds need.
	// Not under a run, though (2026-12-27): a material run sailing across
	// the 06:00 refill keeps the list it was laid on, its wants and where
	// the ship is; the new day's list starts once the run is over.
	if (V.matBoard.day !== barterKey() && !V.sail) { V.matBoard = { day: barterKey(), answers: [], on: [], used: {} }; V.wants = {}; V.matAt = 0; persist(); }
	// A list read before its islands' attempts were kept: what today's
	// recorded material runs traded on it, taken from their logs once.
	if (!V.matBoard.used) {
		const used = {};
		for (const r of store.getProfile('runs', []) || []) {
			if (r.day !== V.matBoard.day || r.goal !== 'material') continue;
			for (const x of r.stops_ || []) {
				if (!x || x.k !== 'n' || !V.matBoard.answers.some(a => a.npcId === x.id && a.give === x.g && a.recv === x.i)) continue;
				used[x.id] = (used[x.id] || 0) + (Number(x.t) || 0);
			}
		}
		V.matBoard.used = used;
		persist();
	}
	return V.matBoard;
}

/** Which material list this is: its day, and when it was last cleared. */
export const matSig = () => `${matBoardNow().day}|${V.matBoard.freshAt || 0}`;

/* ------------------------------------------------------------------ *
 * the material book: the game's own layouts of the material list
 * ------------------------------------------------------------------ */

/** The book: every layout the game's files hold, made once. Empty until
 *  the game's tables are loaded. */
function matBookNow() {
	const game = materialPages();
	if (!V.matBookMemo || V.matBookMemo.game !== game.length) V.matBookMemo = { game: game.length, pages: game.length ? bookFromGame(game) : [] };
	return V.matBookMemo;
}

/** The islands answered by reading the window -- not the ones ticked
 *  off a layout, which would only ever fit the layout they came from. */
const matRead = () => matBoardNow().answers.filter(a => a.took !== 'book');

/** Which layout today's material list is, as far as can be told. */
export function matFitNow() {
	const fit = matFitOf(matRead(), matBookNow().pages, bartersNow());
	// what the layout would add is what is not on today's list at all,
	// read or already taken
	const have = new Set(matBoardNow().answers.map(a => a.npcId));
	return { ...fit, fill: fit.fill.filter(o => !have.has(o.npcId)) };
}

/** The layout today's material list is, when it is known: the one the
 *  islands read settle on, or the one taken whole from the book. */
export function matPageNow() {
	const mb = matBoardNow();
	const fit = matFitNow();
	if (fit.sure && fit.best) return fit.best.page;
	if (mb.from && mb.from.kind === 'book') return matBookNow().pages.find(p => String(p.id) === String(mb.from.id)) || null;
	return null;
}

/** Today's answers, into the sailor's own diary of the list. */
export function noteMatSeen() {
	const mb = matBoardNow();
	const seen = { ...(store.getProfile('matSeen', {}) || {}) };
	seen[mb.day] = mb.answers.map(a => [a.npcId, a.give, a.recv]);
	store.setProfileQuiet('matSeen', seen);
}

/** Tick a layout's islands onto today's list, the ones not answered
 *  yet: marked as taken, so the list can tell them from islands read. */
export function takeMatOffers(offers, took) {
	const mb = matBoardNow();
	const have = new Set(mb.answers.map(a => a.npcId));
	let n = 0;
	for (const o of offers) {
		const npcId = Number(o.npcId);
		if (have.has(npcId) || !npcById.has(npcId)) continue;
		mb.answers.push({ npcId, give: o.give, recv: o.recv, took });
		have.add(npcId);
		n++;
	}
	persist();
	noteMatSeen();
	return n;
}

/** The sailor's barter count, or no limit where it was never given. */
const bartersNow = () => { const n = Number(barterProfile().barterCount); return Number.isFinite(n) ? n : Infinity; };

/** The book, opened from the material bar. */
export function openMatBook(then) {
	openMaterialBook({
		pages: matBookNow().pages,
		barters: bartersNow(),
		answers: matRead(),
		ticked: matBoardNow().answers.map(a => a.npcId),
		onTake: page => {
			const n = takeMatOffers([...page.offers].map(([npcId, o]) => ({ npcId, ...o })), 'book');
			// Whose list today's is, for the bar to say so rather than
			// ask for a screenshot of a list it already has.
			matBoardNow().from = { kind: 'book', id: String(page.id) };
			persist();
			toast(n === 1 ? T('{n} island ticked from {board}', { n, board: matPageName(page) }) : T('{n} islands ticked from {board}', { n, board: matPageName(page) }), true);
			then();
		}
	});
}

/**
 * Where the sailor is with today's material list: `kind` is 'start'
 * (nothing read, or too little to weigh), 'split' (several layouts
 * fit), 'known' (one does), 'none' (none does -- a row read wrong, or a
 * patch the app has not caught up with) or 'taken' (a layout ticked
 * whole from the book, nothing read).
 */
function matStage() {
	const mb = matBoardNow();
	const fit = matFitNow();
	const read = mb.answers.filter(a => !a.took).length;
	const fits = fit.standing.filter(w => w.agree >= MAT_MIN_FIT).length;
	const taken = mb.answers.filter(a => a.took).length;
	const kind = fit.sure ? 'known' : fits > 1 ? 'split' : fit.answered >= MAT_MIN_FIT ? 'none' : !read && taken ? 'taken' : 'start';
	return { kind, fit, read, fits, taken };
}

/** What a screenshot of the barter window should hold, for the board. */
export function tradeShotHelp() {
	return `<details class="mat-help">
		<summary>${T('What should the screenshot look like?')}</summary>
		${shotGuideHTML('trade', { lazy: true })}
		<div class="mat-help-figs">
			<figure class="mat-help-fig narrow"><img src="guide/refresh-trade.webp" alt="${T('The game’s refresh window, the trade item refreshes outlined')}" loading="lazy" width="487" height="629">
				<figcaption>${T('Silver, a stock and Crow Coins are all dealt from the trade goods list: the one the Trade Item Barter Refresh redraws.')}</figcaption></figure>
		</div>
		<ul class="mat-help-list">
			<li>${T('Any of the game’s languages: screenshots are read in the language chosen in the Menu, against the game’s own names in it — set it to your game’s language.')}</li>
			<li>${T('Nothing is uploaded: the pictures are read in this browser.')}</li>
		</ul>
	</details>`;
}

/** The picture of what to screenshot, and the words under it. */
function matShotHelp(open = false) {
	return `<details class="mat-help"${open ? ' open' : ''}>
		<summary>${T('What should the screenshot look like?')}</summary>
		${shotGuideHTML('material', { lazy: true })}
		<div class="mat-help-figs">
			<figure class="mat-help-fig narrow"><img src="guide/refresh-material.webp" alt="${T('The game’s refresh window, the ship material refreshes outlined')}" loading="lazy" width="487" height="629">
				<figcaption>${T('The material list is its own list, redrawn by the Ship Material Refresh — apart from the trade goods, so its board changes on its own clock.')}</figcaption></figure>
		</div>
		<ul class="mat-help-list">
			<li>${T('Any of the game’s languages: screenshots are read in the language chosen in the Menu, against the game’s own names in it — set it to your game’s language.')}</li>
			<li>${T('Nothing is uploaded: the pictures are read in this browser.')}</li>
		</ul>
	</details>`;
}

/* ------------------------------------------------------------------ *
 * the islands a layout of the list leaves to chance
 * ------------------------------------------------------------------ */

const optKey = o => `${o.give}|${o.recv}`;

/** What a rolled slot can show this sailor, each exchange once, with
 *  the game's odds of it: the table lists an exchange as often as it
 *  weighs, and an exchange the barter count has not opened is left out. */
function matRollOptions(slot) {
	const n = Number(barterProfile().barterCount);
	const by = new Map();
	for (const o of slot.options) {
		if (Number.isFinite(n) && (o.gate || 0) > n) continue;
		const was = by.get(optKey(o));
		if (was) was.odds += o.chance || 1;
		else by.set(optKey(o), { ...o, odds: o.chance || 1 });
	}
	const all = [...by.values()];
	const sum = all.reduce((a, o) => a + o.odds, 0) || 1;
	return all.map(o => ({ ...o, odds: o.odds / sum })).sort((a, b) => b.odds - a.odds);
}

/** The option a roll is likeliest to show: the fleet's majority (three
 *  sightings at least), else the sailor's own, else the game's odds. */
function matLikely(page, npcId, options) {
	const best = counts => {
		if (!counts) return null;
		const total = Object.values(counts).reduce((a, b) => a + b, 0);
		const [key, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
		return key && total >= 3 && n * 2 > total ? options.find(o => optKey(o) === key) || null : null;
	};
	const f = fleetRolls(page.id, npcId);
	const mine = (store.getProfile('rolls', {}) || {})[`${page.id}|${npcId}`];
	return best(f && f.seen) || best(mine && mine.seen) || options[0] || null;
}

/**
 * The rolled islands of today's list, once its layout is known: each
 * with what it can show, what the sailor said (`said`) and the likeliest.
 * An island answered with something none of its options is -- a slip
 * the fit let through -- is not asked again.
 */
export function matRollAsks(fit = matFitNow()) {
	if (!fit.sure || !fit.best) return [];
	const page = fit.best.page;
	const answers = matBoardNow().answers;
	const out = [];
	for (const [npcId, slot] of page.offers) {
		if (!slot.options || !npcById.has(npcId)) continue;
		const options = matRollOptions(slot);
		if (!options.length) continue;
		const a = answers.find(x => x.npcId === npcId);
		const said = a ? options.find(o => o.give === a.give && o.recv === a.recv) || null : null;
		if (a && !said) continue;
		out.push({ npcId, options, said, likely: matLikely(page, npcId, options) });
	}
	return out.sort((a, b) => isleOf(npcById.get(a.npcId)).localeCompare(isleOf(npcById.get(b.npcId))));
}

/** The rolls said on today's list, counted once a day in the profile's
 *  `rolls` beside the trade board's: what the fleet's share adds up. */
function noteMatRolls(page) {
	const day = barterKey();
	const all = { ...(store.getProfile('rolls', {}) || {}) };
	let changed = false;
	for (const x of matRollAsks()) {
		if (!x.said || x.options.length < 2) continue;
		const key = `${page.id}|${x.npcId}`;
		const was = all[key] || {};
		if (was.day === day && was.pick === optKey(x.said)) continue;
		const seen = { ...(was.seen || {}) };
		// Said again the same day, a different option: the first was a slip.
		if (was.day === day && was.pick && seen[was.pick] > 0) seen[was.pick] -= 1;
		seen[optKey(x.said)] = (seen[optKey(x.said)] || 0) + 1;
		all[key] = { day, pick: optKey(x.said), seen: Object.fromEntries(Object.entries(seen).filter(([, n]) => n > 0)) };
		changed = true;
	}
	if (changed) store.setProfileQuiet('rolls', Object.fromEntries(Object.entries(all).slice(-400)));
}

/** The dialog: each rolled island, what it can show side by side. */
export function openMatRolls(redraw) {
	const fit = matFitNow();
	if (!fit.sure) return;
	const page = fit.best.page;
	noteMatRolls(page);
	const draw = () => {
		const asks = matRollAsks().filter(x => x.options.length > 1);
		const row = x => {
			const npc = npcById.get(x.npcId);
			const f = fleetRolls(page.id, x.npcId);
			// One button a good handed over, under what it pays: an island
			// that rolls a dozen goods for the same coins reads as one list.
			const option = o => {
				const on = x.said === o;
				const likely = !x.said && x.likely === o;
				const pct = f ? Math.round(((f.seen[optKey(o)] || 0) / f.total) * 100) : null;
				return `<button class="roll-option mini${on ? ' on' : ''}${likely ? ' likely' : ''}" data-act="barter-mat-roll-pick" data-npc="${x.npcId}" data-give="${esc(o.give)}" data-recv="${esc(o.recv)}" aria-pressed="${on}" title="${esc(gameName(o.give))} → ${esc(gameName(o.recv))}">
					${img(o.give, 'row-icon sm')}
					<span class="roll-name">${o.giveN > 1 ? `${F(o.giveN)}× ` : ''}${esc(gameName(o.give))}</span>
					<span class="roll-meta">${ico('dice')}${Math.round(o.odds * 100)}%${pct !== null ? ` · <i class="pay-fleet">${ico('anchor')}${pct}%</i>` : ''}${likely ? ` · ${T('likely')}` : ''}</span>
				</button>`;
			};
			const pays = new Map();
			for (const o of x.options) {
				const pay = !o.recvMax || o.recvN === o.recvMax ? F(o.recvN) : `${F(o.recvN)}–${F(o.recvMax)}`;
				const key = `${o.recv}|${pay}`;
				if (!pays.has(key)) pays.set(key, { recv: o.recv, pay, perDay: o.perDay, list: [] });
				pays.get(key).list.push(o);
			}
			const group = g => `<div class="roll-pays"><span class="roll-trade faint">→ ${img(g.recv, 'row-icon sm')} <b>${esc(gameName(g.recv))}</b> × ${esc(g.pay)} · ${T('{n} a day', { n: F(g.perDay) })}</span>
				<div class="roll-options mini">${g.list.map(option).join('')}</div></div>`;
			return `<div class="roll-row${x.said ? ' said' : ''}">
				<div class="roll-head"><b>${esc(gameName(isleOf(npc)))}</b><span class="faint">${esc(gameName(npc.name))}</span>${f ? `<span class="faint">${T('the fleet saw it {n} times', { n: F(f.total) })}</span>` : ''}</div>
				${[...pays.values()].map(group).join('')}
			</div>`;
		};
		return `<h2>${T('Today’s rolls')}</h2>
			<p class="dialog-copy">${T('This is {board}, but on it these islands are filled at random: one of a few exchanges each, a different one each day. Look at each on the window and tap what it shows. {dice} is the game’s odds, {anchor} what the fleet saw; until an island is said it stays out of the run.', { dice: ico('dice'), anchor: ico('anchor'), board: esc(matPageName(page)) })}</p>
			<div class="rolls">${asks.map(row).join('')}</div>
			<div class="dialog-actions"><button class="act" data-close>${T('Done')}</button></div>`;
	};
	const host = openDialog(draw(), { onDismiss: redraw });
	host.addEventListener('click', e => {
		const b = e.target.closest('[data-act="barter-mat-roll-pick"]');
		if (!b) return;
		e.stopPropagation();
		const npcId = Number(b.dataset.npc);
		const mb = matBoardNow();
		mb.answers = [...mb.answers.filter(x => x.npcId !== npcId), { npcId, give: b.dataset.give, recv: b.dataset.recv }];
		persist();
		noteMatSeen();
		noteMatRolls(page);
		host.querySelector('.dialog-box').innerHTML = draw();
	});
}

/** The bar's chip for the rolled islands: how many are still to say. */
function matRollsChipHTML(asks) {
	const left = asks.filter(x => !x.said).length;
	return left
		? `<button class="chip tiny rolls-chip warn" data-act="barter-mat-rolls" title="${T('These islands show one of a few exchanges, a different one each day; until said they stay out of the run')}">${ico('dice')} ${left === 1 ? T('{n} island is filled at random — which exchange?', { n: F(left) }) : T('{n} islands are filled at random — which exchanges?', { n: F(left) })}</button>`
		: `<button class="chip tiny rolls-chip ok" data-act="barter-mat-rolls" title="${T('What the islands filled at random showed today')}">${ico('dice')} ${T('rolls said')}</button>`;
}

/**
 * The material bar: today's material list. Every layout it can be is
 * known from the game's files, so one page read off the window says
 * which it is, and that layout fills in the rest.
 */
export function matBarHTML() {
	matAutoFill();
	const mb = matBoardNow();
	const st = matStage();
	const { fit, kind } = st;
	const { pages } = matBookNow();
	const book = `<button class="ghost-btn sm" data-act="barter-mat-book" title="${T('Every layout of the material list, from the game’s own files, and what each pays')}">${ico('book')} ${T('The material book')} · ${pages.length === 1 ? T('{n} board', { n: F(pages.length) }) : T('{n} boards', { n: F(pages.length) })}</button>`;
	const drop = (big, lead, sub) => `<button class="board-drop${big ? '' : ' slim'}" data-act="barter-shot"><b class="by-key">${lead}</b><b class="by-touch">${lead}</b><span>${sub}</span></button>`;
	const nameOf = page => `<button class="linky" data-act="barter-mat-book" title="${T('Open it in the material book')}"><b>${matPageName(page)}</b></button>`;

	let body;
	if (kind === 'start') {
		body = `${drop(!st.read, st.read ? T('Paste another page') : T('Paste one screenshot of the material list'), st.read
			? (st.read === 1 ? T('{n} island read so far — a page more tells which layout it is.', { n: F(st.read) }) : T('{n} islands read so far — a page more tells which layout it is.', { n: F(st.read) }))
			: T('Open the Barter Information window in game — the same window as for trade goods — screenshot it whole and paste it here (Ctrl V). The rows of the material list are read, and the layout they belong to fills in the rest.'))}
			${matShotHelp()}
			<p class="board-ask-sub">${T('Or tick, below, the islands showing what you are after.')}</p>`;
	} else if (kind === 'taken') {
		// A list taken whole needs no screenshot; one can still check it.
		const from = mb.from || {};
		const page = from.kind === 'book' ? pages.find(p => String(p.id) === from.id) : null;
		const line = page
			? T('Today’s list is {board}, from the material book: {n} islands filled in.', { board: nameOf(page), n: F(st.taken) })
			: T('{n} filled in', { n: F(st.taken) });
		body = `<p class="mat-say known">✓ ${line} ${T('They show dashed below. A page read off the window checks them and puts right any that differ.')}</p>
			<div class="mat-acts"><button class="ghost-btn sm" data-act="barter-shot">${ico('camera')} ${T('Check it with a screenshot')}</button></div>`;
	} else if (kind === 'split') {
		const at = fit.splitter ? npcById.get(fit.splitter) : null;
		body = `<p class="mat-say">${T('What you read fits <b>{n} boards</b> in the book so far.', { n: F(st.fits) })} ${at ? T('One more page tells them apart — the one with <b>{isle}</b> on it.', { isle: esc(gameName(isleOf(at))) }) : T('One more page tells them apart.')}</p>
			${drop(false, T('Paste another page'), T('Any page not read yet; the one with that island settles it.'))}`;
	} else if (kind === 'known') {
		const w = fit.best;
		// The slots the game fills at random are not filled in: which of
		// their options shows today is only on the window, so the sailor
		// is asked -- once, as the layout is found, and by the chip after.
		const asks = matRollAsks(fit).filter(x => x.options.length > 1);
		if (asks.some(x => !x.said) && !mb.asked) {
			mb.asked = true;
			persist();
			setTimeout(() => openMatRolls(redrawTab), 0);
		}
		body = `<p class="mat-say known">✓ ${w.differ.length
			? T('This is {board}. It agrees at {n} islands and parts at one: a slip, or a slot moved.', { board: nameOf(w.page), n: F(w.agree) })
			: T('This is {board}. It agrees at every one of the {n} islands you read.', { board: nameOf(w.page), n: F(w.agree) })}
			${st.taken ? (st.taken === 1 ? T('Its other island is filled in from the layout.') : T('Its other {n} islands are filled in from the layout.', { n: F(st.taken) })) : ''}</p>
			${asks.length ? `<div class="mat-acts">${matRollsChipHTML(asks)}</div>` : ''}`;
	} else {
		body = `<p class="mat-say new">${T('What you read fits none of the game’s layouts: a row read wrong, or a patch the app has not caught up with. Check the rows against the window, or tick the islands below by hand.')}</p>
			${drop(false, T('Paste another page'), T('Any page not read yet.'))}`;
	}
	const taken = mb.answers.length - st.read;
	return `<section class="panel board-ask mat-bar">
		<div class="panel-head"><h2 class="panel-title">${T('Today’s material list')}</h2><span class="panel-sub board-ask-lead">${st.read ? (st.read === 1 ? T('{n} island read', { n: F(st.read) }) : T('{n} islands read', { n: F(st.read) })) : ''}${taken ? ` · ${T('{n} filled in', { n: F(taken) })}` : ''}</span><span class="panel-spacer"></span>${book}${mb.answers.length ? `<button class="ghost-btn sm" data-act="barter-mat-clear" title="${T('The list was refreshed in game: start again')}">↻ ${T('Refreshed in game')}</button>` : ''}</div>
		<div class="panel-body">
			${body}
		</div>
	</section>`;
}

/** What is held of a good for the run: aboard, and at the start
 *  harbour's storage; and elsewhere, which is not sailed with. */
export function heldOf(name) {
	const aboard = aboardStock()[name] || 0;
	const dock = dockStock()[name] || 0;
	const total = store.getStock(name) || 0;
	return { aboard, dock, run: aboard + dock, elsewhere: Math.max(0, total - aboard - dock) };
}

/**
 * The Total Barters an exchange opens at, as the game's own table gives
 * it -- each exchange its own. Not the island's: the route-unlock list
 * said Shipwrecked Cox Pirate Ship opens at 10,000 and Marine Vessel at
 * 20,000, and a sailor at 4,489 was trading at both (2026-09-28).
 */
const gateOf = (npcId, give, recv) => { const g = materialDeal(npcId, give, recv); return g && g.gate > 0 ? g.gate : 0; };
const openTo = (npcId, give, recv, barters) => (Number(barters) || 0) >= gateOf(npcId, give, recv);

/** Whether the run can hand over a give today: it is held somewhere,
 *  or it is a shore good the run buys ashore. */
function canGive(give) {
	return (store.getStock(give) || 0) > 0 || (levelOf(give) === null && !!landGoods[give]);
}

/** What is held of a give, said in a few words for its row. */
function heldSaid(give) {
	const h = heldOf(give);
	const all = h.run + h.elsewhere;
	if (all > 0) return h.run > 0 ? T('{n} held', { n: F(all) }) : T('{n} held elsewhere', { n: F(all) });
	return levelOf(give) === null && landGoods[give] ? T('bought ashore') : T('none held');
}

/**
 * Today's material list, for the materials the run is for: each with
 * its want, and the islands of today's layout that deal it -- the ones
 * whose give the sailor can hand over, then the ones they cannot, then
 * the ones the barter count has not opened. Nothing to tick: the
 * layout says what shows, and the run is laid for what can be done.
 */
function matNeedHTML(mats) {
	const mb = matBoardNow();
	if (!mb.answers.length) return `<div class="mat-pick-hint">${T('Read today’s material list above: the islands dealing what your builds need show here, and the run is laid for them.')}</div>`;
	if (!mats.length) return `<div class="mat-pick-hint">${T('Today’s layout deals nothing your builds are short of.')}</div>`;
	const cost = x => Math.floor((x.parley || PARLEY.perMaterialTrade) * parleyOf(barterProfile()).rate);
	const groups = [...mats].sort((x, y) => Number(matRows(y.it).can.length > 0) - Number(matRows(x.it).can.length > 0)).map(m => {
		const { can, cant, shut, done } = matRows(m.it);
		// Every island that can be done, done every time it deals: what it
		// would cost of the Parley and what it would bring.
		const all = can.filter(r => r.deal).reduce((a, r) => ({ parley: a.parley + r.left * cost(r.deal), min: a.min + r.left * r.deal.recvMin, max: a.max + r.left * r.deal.recvMax }), { parley: 0, min: 0, max: 0 });
		const need = m.short > 0 ? (m.it === CROW_COIN ? T('{n} to buy everything your builds are short of at the coin shop', { n: F(m.short) }) : T('your builds are short {n}', { n: F(Math.ceil(m.short)) })) : '';
		const figs = [
			can.length === 1 ? T('{n} island today you can trade with', { n: can.length }) : T('{n} islands today you can trade with', { n: can.length }),
			can.length ? T('all of them: {parley} Parley for {got}', { parley: F(all.parley), got: all.min === all.max ? F(all.min) : `${F(all.min)}–${F(all.max)}` }) : '',
			cant.length ? T('{n} whose give you do not hold', { n: cant.length }) : '',
			shut.length ? T('{n} not open to you yet', { n: shut.length }) : '',
			done.length ? T('{n} traded out today', { n: done.length }) : ''
		].filter(Boolean).join(' · ');
		const input = `<input class="amt purse-inline" type="text" inputmode="numeric" autocomplete="off" value="${Number.isFinite(m.qty) ? F(m.qty) : ''}" placeholder="${T('all')}" data-act="barter-mat-want" data-item="${esc(m.it)}" aria-label="${T('How many')}" title="${T('Empty: as much as the Parley pays for')}">`;
		return `<section class="mat-need">
			<div class="mat-need-head">
				${img(m.it, 'row-icon md')}
				<div class="mat-need-text"><b>${esc(gameName(m.it))}</b><small>${figs}</small>${need || m.saved ? `<small>${[need, m.saved ? T('less {n} for what this run brings of the rest', { n: F(Math.round(m.saved)) }) : '', m.it === CROW_COIN && coinWorth() && Number.isFinite(m.qty) ? T('worth ≈ {silver} at the coin shop’s best rate', { silver: FC(Math.round(coinWorth().each * m.qty)) }) : ''].filter(Boolean).join(' · ')}</small>` : ''}</div>
				<label class="mat-want"><span class="run-pick-k">${T('wanted')}</span>${input}${m.typed ? `<button class="chip tiny" data-act="barter-mat-want-reset" data-item="${esc(m.it)}" title="${T('Back to what your builds need')}">↺</button>` : ''}</label>
				${rowsN(m.it) ? `<button class="ghost-btn sm" data-act="barter-mat-isles" data-item="${esc(m.it)}" title="${T('Every island of today’s list that deals it, and whether you can trade there')}">${T('the islands')}</button>` : ''}
			</div>
			${can.length ? '' : `<p class="mat-none">${T('No island today deals it for a give you hold.')}</p>`}
		</section>`;
	}).join('');
	return groups;
}

/** Today's islands dealing a material, as three lists: the ones the
 *  sailor can trade with, the ones whose give they do not hold, and the
 *  ones their barter count has not opened. */
function matRows(it) {
	const barters = barterProfile().barterCount;
	const matUsed = matBoardNow().used || {};
	const rows = matBoardNow().answers.filter(a => a.recv === it).map(a => { const deal = materialDeal(a.npcId, a.give, a.recv); return { a, deal, open: openTo(a.npcId, a.give, a.recv, barters), can: canGive(a.give), left: deal ? leftOf(a.npcId, deal.perDay, matUsed) : 0 }; })
		.sort((x, y) => ((y.deal ? y.deal.recvMax : 0) - (x.deal ? x.deal.recvMax : 0)) || isleShort(npcById.get(x.a.npcId)).localeCompare(isleShort(npcById.get(y.a.npcId))));
	return { can: rows.filter(r => r.open && r.can && r.left > 0), cant: rows.filter(r => r.open && !r.can && r.left > 0), shut: rows.filter(r => !r.open), done: rows.filter(r => r.open && !(r.left > 0)) };
}
const rowsN = it => matBoardNow().answers.filter(a => a.recv === it).length;

/** One island of the list, as the dialog draws it. */
function matRowHTML(r) {
	const npc = npcById.get(r.a.npcId), d = r.deal;
	const got = d ? (d.recvMin === d.recvMax ? F(d.recvMin) : `${F(d.recvMin)}–${F(d.recvMax)}`) : '';
	const giveN = d && d.qty && d.qty !== '1' ? `${esc(d.qty)}× ` : '';
	const state = !r.open ? `<span class="mat-row-state shut">${ico('lock')} ${T('opens at {barters} Total Barters', { barters: F(gateOf(r.a.npcId, r.a.give, r.a.recv)) })}</span>`
		: !(r.left > 0) ? `<span class="mat-row-state none">✓ ${T('traded today')}</span>`
		: `<span class="mat-row-state${r.can ? ' ok' : ' none'}">${esc(heldSaid(r.a.give))}</span>`;
	return `<div class="mat-row${r.can && r.open ? '' : ' off'}${r.a.took ? ' took' : ''}">
		<span class="mat-row-isle"><b>${esc(gameName(isleShort(npc)))}</b><small>${esc(gameName(whoOf(npc)))}${r.trade ? ` · ${T('trade goods list')}` : ''}</small></span>
		<span class="mat-row-swap">${img(r.a.give, 'row-icon sm')}<span>${giveN}${esc(gameName(r.a.give))}</span><span class="run-arrow">→</span><b>${got}×</b></span>
		<span class="mat-row-day">${d && d.perDay ? T('×{n} a day', { n: F(d.perDay) }) : ''}</span>
		${state}
	</div>`;
}

/** The islands of today's list for one material, over the page. */
export function openMatIsles(it) {
	const { can, cant, shut, done } = matRows(it);
	openDialog(`<h2 class="mat-isles-head">${img(it, 'row-icon md')} ${esc(gameName(it))}</h2>
		<p class="dialog-note">${T('Today’s islands that deal it, the best payers first.')}</p>
		${can.length ? `<p class="mat-rows-k">${T('You can trade with')}</p><div class="mat-rows">${can.map(matRowHTML).join('')}</div>` : `<p class="mat-none">${T('No island today deals it for a give you hold.')}</p>`}
		${cant.length ? `<p class="mat-rows-k">${T('Can’t do today — the give isn’t held')}</p><div class="mat-rows">${cant.map(matRowHTML).join('')}</div>` : ''}
		${shut.length ? `<p class="mat-rows-k">${T('Not open to you yet')}</p><div class="mat-rows">${shut.map(matRowHTML).join('')}</div>` : ''}
		${done.length ? `<p class="mat-rows-k">${T('Traded out today')}</p><div class="mat-rows">${done.map(matRowHTML).join('')}</div>` : ''}
		<div class="dialog-actions"><button class="act quiet" data-close>${T('Close')}</button></div>`).querySelector('.dialog-box').classList.add('wide', 'xwide');
}

/**
 * The run for a material: the material list across the page -- the
 * main way, since that is what the game shows -- and under it the
 * run along the islands ticked: what it is for and how it is sailed,
 * what each material comes to against its want, the run in figures,
 * what to have before casting off and what to get first, the stops as
 * one timeline, and the bar that sails it.
 */
export function materialParts(me, data) {
	const from = fromPort();
	const mats = matsToday();
	const it = mats.length ? mats[0].it : '';
	if (!materials().length) {
		return { secs: [['ladder', T('The materials wanted'), T('for a material'), `<p class="empty">${T('The barter table deals no material the app knows.')}</p>`]], load: '', dock: '', things: { all: 0, done: 0 }, stops: 0, time: '' };
	}
	matAutoFill();
	const showing = matBoardNow().answers;
	// The sailor's own changes to the route -- an island skipped, a stop
	// moved -- belong to today's list and the materials sailed for.
	const editKey = digest(`mat|${matBoardNow().day}|${mats.map(m => m.it).sort().join(',')}`);
	if (V.routeEdit.key !== editKey) {
		if (V.routeEdit.key && (V.routeEdit.skip.length || Object.keys(V.routeEdit.nudge).length)) {
			editsBy.delete(V.routeEdit.key);
			editsBy.set(V.routeEdit.key, V.routeEdit);
			if (editsBy.size > 12) editsBy.delete(editsBy.keys().next().value);
		}
		V.routeEdit = editsBy.get(editKey) || { key: editKey, skip: [], nudge: {}, trips: [] };
	}
	const skipped = new Set(V.routeEdit.skip);
	// Only the islands showing a material the run is for, open to the
	// sailor's barter count, and dealing for a give they can hand over:
	// the rest are listed, not sailed for.
	const forRun = new Set(mats.map(m => m.it));
	const barters = barterProfile().barterCount;
	// Less what the runs recorded today have used: an island that has
	// dealt every attempt is not sailed to again.
	const matUsed = matBoardNow().used || {};
	// Only the material list's own islands: a refresh deals the material
	// list or the trade board, never both, so nothing of the trade board
	// is here to sail for.
	// An island whose count was read off the window -- or typed beside it --
	// is laid at that count, carried and weighed alike; the range the table
	// gives stays beside it, as the trade board's run keeps it.
	const known = (x, n) => (x && n > 0 ? { ...x, recv: n, recvMin: n, recvMax: n, recvText: String(n), rangeMin: x.recvMin, rangeMax: x.recvMax } : x);
	const picks = showing.filter(a => forRun.has(a.recv) && openTo(a.npcId, a.give, a.recv, barters) && canGive(a.give) && !skipped.has(a.npcId)).map(a => known(pickOf(a), a.paid)).filter(Boolean).map(x => ({ ...x, tries: leftOf(x.npcId, x.tries, matUsed) })).filter(x => x.tries > 0);
	// Aboard and given by no island of the run: put in the home harbour's
	// storage before casting off, and the run laid without it.
	const gives = new Set(picks.map(x => x.give));
	const aboard = aboardStock();
	const atSea = !!(V.matAt && npcById.has(V.matAt));
	const spares = from && !atSea ? Object.entries(aboard).filter(([n, q]) => q > 0 && levelOf(n) !== null && !gives.has(n)).map(([item, n]) => ({ item, n, sell: false })) : [];
	const stock = { ...aboard };
	for (const x of spares) delete stock[x.item];
	// The Parley the day has, the bar and the vouchers the orders let the
	// run draw on, and what each island costs of it at the sailor's rate.
	const pr = parleyOf(barterProfile());
	const parley = { budget: pr.bar, costOf: x => Math.floor((x.parleyBase || PARLEY.perMaterialTrade) * pr.rate) };
	const layFor = () => materialRun({
		picks, wants: new Map(mats.map(m => [m.it, m.qty])), reach: V.matOrders.reach, calls: V.matOrders.calls, assume: false, parley, buy: !atSea, order: V.matOrders.order || 'short',
		stock, dock: dockStock(), stores: storesElsewhere(), bags: bagsNow(),
		prices: landPrices([...new Set(picks.map(x => x.give).filter(g => levelOf(g) === null))], store.getProfile('homemade', []) || []),
		hold: me.hold, start: from, startWharf: from ? stashes.find(w => w.at === from.name) || null : null, npcById,
		at: V.matAt && npcById.has(V.matAt) ? npcById.get(V.matAt) : null
	});
	let plan = layFor();
	// A coin day's want, when not typed: what the shop asks for everything
	// short, less the shop's price for what this run brings of the rest.
	const coin = mats.find(m => m.it === CROW_COIN);
	if (coin && !coin.typed && Number.isFinite(coin.qty) && plan.stops.length) {
		const saved = mats.filter(m => m !== coin).reduce((a, m) => a + Math.min(plan.got.get(m.it).min, m.short || 0) * coinPrice(m.it), 0);
		const net = Math.max(0, Math.ceil(coin.qty - saved));
		if (net < coin.qty) { coin.qty = net; coin.saved = saved; plan = layFor(); }
	}
	const listPanel = `<section class="barter-chains mat-list hero">${matNeedHTML(mats)}</section>`;
	plan.stops = nudged(plan.stops, V.routeEdit.nudge, plan.weightStart, plan.slotsStart);
	for (const s of plan.stops) s.hold = me.hold;
	// Each island at its own price: the material list's exchanges cost far
	// more Parley than a trade good's, and a run recorded at the trade
	// price left the bar reading a third of what was really spent.
	const rate = pr.rate;
	for (const s of plan.stops) if (s.npcId && s.times > 0) s.parley = s.times * Math.floor((s.parleyBase || PARLEY.perMaterialTrade) * rate);
	const qp = questPlan(plan.stops, V.matOrders.quests, me.hold, plan.weightStart);
	plan.stops = withRations(withWaits(qp.stops, plan.weightStart), plan.weightStart);
	plan.questsHome = qp.home;
	V.shownPlan = plan.stops.length ? { stops: plan.stops, cost: plan.cost, bought: plan.bought || [], trades: plan.trades, parleyUsed: plan.stops.reduce((a, x) => a + (Number(x.parley) || 0), 0), questsHome: qp.home } : null;
	const legs = legsOf(plan.stops);
	const book = ledgerOf(plan.stops, legs);
	// What is short splits two ways: some of it may sit in a storage the
	// run cannot load from -- to bring to the harbour first -- and the
	// rest is not held at all, to climb for on the item board.
	const shortRows = plan.missing.map(m => { const there = m.heldAt.reduce((a, h) => a + h.n, 0); return { ...m, bring: Math.min(m.n, there), climb: Math.max(0, m.n - there) }; });
	const toBring = shortRows.filter(m => m.bring > 0);
	const toClimb = shortRows.filter(m => m.climb > 0);
	const gotText = m => { const g = plan.got.get(m.it); return g.min === g.max ? F(g.min) : `${F(g.min)}–${F(g.max)}`; };
	// How to sail it. Every departure is loaded to the hold's limit --
	// the game puts no more aboard at a wharf -- so there is no pace to
	// choose: the orders are the rest.
	const loadNote = `<p class="preset-note">${T('Each departure is loaded up to the hold’s limit, {n} LT: a wharf puts no more aboard. Only the exchanges can take the hold past it, and a material run’s make it lighter.', { n: F(Math.round(me.hold.free)) })}</p>`;
	const ordersRow = `${loadNote}<div class="order-rows">
		${orderRow('barter-mat-reach', T('sail for'), V.matOrders.reach, [['want', T('the wants, then home'), T('Home once every want is met')], ['all', T('every island I can trade with'), T('Every island dealing a material on the run, as many times as its gives allow')]])}
		${orderRow('barter-mat-order', T('island order'), V.matOrders.order || 'short', [['short', T('shortest way'), T('The islands in the order that makes the shortest way')], ['rich', T('best payers first'), T('The islands that pay the most first, whatever the way round: a run cut short has had the best of the day')], ['tiers', T('best payers, and the middling ones near them'), T('The islands that pay the most, with the middling ones close to them on the way; then the other middling ones; then the poorest')]], T('The order the run takes the islands in'))}
		${orderRow('barter-vouchers', T('trade vouchers'), ordersNow().vouchers, VOUCHER_CHOICES, T('Whether the run draws on the Crow’s Trade Vouchers you carry; each is a quarter of a bar, on its own two-hour cooldown'))}
		${orderRow('barter-mat-quests', T('quests on the way'), V.matOrders.quests, QUEST_CHOICES, T('The dailies and weeklies already taken, handed in where the run passes their taker or at a stop put in a short way off the route; the hunts only when their grounds lie on the way'))}
		${breezyRow()}
		${orderRow('barter-mat-calls', T('goods to give, stored at another harbour'), V.matOrders.calls ? 'true' : 'false', [['true', T('stop there on the way'), T('The run puts in at that harbour and loads them from its storage before the island that takes them')], ['false', T('I move them home first'), T('You carry them to the home port’s storage before casting off: the run does not stop for them')]], T('A good an island wants in exchange, kept in the storage of a harbour other than the one the run sails from'))}
		<div class="order-row" title="${T('Where the ship is: taken up again at sea, the run starts at that island with what is aboard, and the home port stays home -- its storage is still what the run comes back to')}"><span class="order-k">${T('the ship is now')}</span><div class="order-v"><span class="chips"><button class="chip tiny active" data-act="barter-mat-at-pick">${atSea ? `${ico('pin')} ${esc(T('at {isle}', { isle: gameName(isleShort(npcById.get(V.matAt))) }))}` : esc(T('at the home port'))} ▾</button>${atSea ? `<button class="chip tiny" data-act="barter-mat-at-home">${T('back at the home port')}</button>` : ''}</span></div></div>
		${orderRow('barter-port', T('home port'), V.port, [[0, T('the first stop')], ...ports.map(p => [p.id, gameName(p.name)])])}
	</div>`;
	// What the run comes to: each material against its want, as a bar;
	// then the run in figures, each with its sign.
	const nothing = plan.ticked ? mats.filter(m => plan.got.get(m.it).max <= 0) : [];
	const few = (list, say) => (list.length > 3 ? `${list.slice(0, 3).map(say).join(', ')} ${T('and {n} more', { n: list.length - 3 })}` : list.map(say).join(', '));
	const yieldRows = mats.filter(m => !nothing.includes(m)).map(m => {
		const g = plan.got.get(m.it), w = plan.waits.get(m.it);
		// A want of "all" is a bar filled by what the run gets: there is no
		// end to measure it against.
		const all = !Number.isFinite(m.qty);
		const pct = all ? (g.max > 0 ? 100 * g.min / g.max : 0) : m.qty > 0 ? Math.min(100, g.min / m.qty * 100) : 0;
		const pctMax = all ? (g.max > 0 ? 100 : 0) : m.qty > 0 ? Math.min(100, g.max / m.qty * 100) : 0;
		const state = g.max <= 0 ? 'none' : w <= 0 ? 'met' : 'part';
		return `<div class="mat-yield-row ${state}">${img(m.it, 'row-icon sm')}<span class="mat-yield-name">${esc(gameName(m.it))}</span><b class="mat-yield-n">${g.max > 0 ? gotText(m) : '0'}<small> ${T('of {n}', { n: wantSaid(m.qty) })}</small></b><span class="mat-yield-bar"><i style="width:${pctMax.toFixed(1)}%"></i><i class="least" style="width:${pct.toFixed(1)}%"></i></span><span class="mat-yield-note">${state === 'met' ? T('the want is met') : state === 'none' ? (showing.some(a => a.recv === m.it) ? (plan.missing.length ? T('nothing comes of it: the goods its islands take are not held — see To get first') : T('nothing comes of it today')) : T('no island ticked')) : all ? T('as much as the Parley pays for') : T('{n} still wanted · another refresh', { n: F(Math.ceil(w)) })}</span></div>`;
	}).join('');
	const peakM = shownHold(me.hold, plan.weightPeak);
	const slotsM = Number.isFinite(plan.slotsPeak) ? shownSlots(me.hold, plan.slotsPeak) : null;
	const holdCls = peakM.state === 'heavy' || peakM.state === 'dead' ? 'warn' : peakM.state === 'over' ? 'amber' : 'ok';
	const fig = (icon, v, sub, cls = '') => `<span class="mat-fig${cls ? ` ${cls}` : ''}"><i>${icon}</i><span class="mat-fig-text"><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</span></span>`;
	const figs = plan.stops.length ? `<div class="mat-figs">
		${fig(img(currentShip().name, 'ship-ico'), plan.islands === 1 ? T('{n} island', { n: plan.islands }) : T('{n} islands', { n: plan.islands }), plan.trades === 1 ? T('{n} trade', { n: plan.trades }) : T('{n} trades', { n: plan.trades }))}
		${plan.calls ? fig(ico('anchor'), plan.calls === 1 ? T('{n} harbour call', { n: plan.calls }) : T('{n} harbour calls', { n: plan.calls }), plan.returns ? T('{n} departures: the hold cannot carry every give at once', { n: plan.returns + 1 }) : T('to load from storage')) : ''}
		${fig('⚖', `${esc(peakM.text)}${slotsM ? ` · ${esc(slotsM.text)}` : ''}`, `${T('at its fullest')} · ${holdCls === 'ok' ? T('under the limit') : holdCls === 'amber' ? T('over the limit: sailing slower') : T('over {n}: too heavy to barter', { n: F(peakM.deal) })}`, holdCls)}
		${(n => (n ? fig(ico('bread'), n === 1 ? T('{n} call for supplies', { n }) : T('{n} calls for supplies', { n }), T('put in where the rations would run low')) : ''))(plan.stops.filter(s => s.refill).length)}
		${legs.total ? fig('⏱', esc(runTime(legs, book)), `${T('{dist} at {speed}%', { dist: esc(fmtDistance(legs.total)), speed: me.speed.total })}${from ? ` ${T('from {port}', { port: esc(gameName(from.name)) })}` : ''}`) : ''}
		${plan.cost ? fig(img(SILVER, 'row-icon xs'), FC(plan.cost), T('to buy ashore first')) : ''}
		${fig('◈', T('{n} Parley', { n: F(book.spent) }), [T('{n} left', { n: F(book.end) }), book.vouchersUsed ? (book.vouchersUsed === 1 ? T('{n} voucher drawn', { n: book.vouchersUsed }) : T('{n} vouchers drawn', { n: book.vouchersUsed })) : '', book.waited ? T('waits {n} min for a cooldown', { n: F(book.waited) }) : '', plan.dry ? (plan.dry === 1 ? T('{n} trade more wanted than the Parley pays for', { n: plan.dry }) : T('{n} trades more wanted than the Parley pays for', { n: plan.dry })) : ''].filter(Boolean).join(' · '), plan.dry || book.short ? 'amber' : '')}
	</div>` : '';
	const nothingLine = nothing.length ? `<p class="mat-none mat-nothing">${T('Nothing comes today of {materials}.', { materials: nothing.map(m => `<b>${esc(gameName(m.it))}</b>`).join(', ') })}</p>` : '';
	const summary = plan.ticked ? `<div class="mat-summary">${yieldRows ? `<div class="mat-yield">${yieldRows}</div>` : ''}${nothingLine}${figs}</div>` : '';
	// A row of a goods list: the tier, the icon, the count, the name,
	// the note, and what can be done about it.
	const good = (name, n, note, act = '') => { const lv = levelOf(name); return `<div class="run-good mat-good"><i style="--tier:${TIER(lv || 1)}">${lv ? lvTag(lv) : '·'}</i>${img(name, 'row-icon sm')}<b>${F(Math.ceil(n))}×</b><span>${esc(gameName(name))}</span><span class="faint">${note}</span>${copyName(name)}${act ? `<span class="run-good-worth">${act}</span>` : ''}</div>`; };
	// The packing list, as the trade goods' run has it: what to buy at the
	// Market, what to take from the home harbour's storage, what the run
	// starts from that is aboard already -- each a tick that loads the hold
	// for real -- and, before them, what is aboard and not used, put in the
	// storage before casting off.
	const homeCall = from && plan.stops[0] && plan.stops[0].wharf && plan.stops[0].wharf.at === from.name ? plan.stops[0] : null;
	const packPlan = { stops: plan.stops, bought: plan.bought, cost: plan.cost, loaded: homeCall ? homeCall.loads || [] : [], taken: [], spares };
	const fromAboard = [...new Set(plan.stops.filter(x => x.npcId && (x.needs || []).some(nd => nd.src === 'aboard')).map(x => x.give))].map(item => ({ item, from: 'sea', have: 1 }));
	const packing = plan.stops.length ? `${leaveHomeHTML(packPlan, from, fromAboard)}${packingHTML(packPlan, from, fromAboard)}` : '';
	// A give held where the run cannot load it: to be brought first.
	const before = toBring.length ? `<section class="panel run-list amber mat-goods"><div class="panel-head"><h2 class="panel-title">${T('Bring to the harbour first')}</h2><span class="panel-sub">${T('held where the run cannot load it')}</span></div>
		${toBring.map(m => good(m.give, m.bring, `${T('at {where}', { where: esc(m.heldAt.map(h => `${gameName(h.town)} (${F(h.n)})`).join(', ')) })} · ${T('bring it to {where} first', { where: from ? esc(T('{port}’s storage', { port: gameName(from.name) })) : T('the harbour the run sails from') })}${V.matOrders.calls ? '' : `, ${T('or choose “stop there on the way”')}`} · ${T('for {isles}', { isles: esc(m.islands.map(n => isleShort(n)).join(', ')) })}`)).join('')}
	</section>` : '';
	// A ship already heavier than the pace allows, and no harbour to leave
	// the rest at: the run cannot lighten it, so it says how to.
	const heavyStart = !from && !atSea && plan.weightStart > me.hold.free + 1e-6
		? `<div class="barter-shut hold-over"><b>${T('The ship leaves heavier than its limit')}</b> — ${T('{n} LT of goods aboard. Choose your home port under Before you sail, and what this run does not use is put in its storage before casting off.', { n: F(Math.round(plan.weightStart)) })}</div>`
		: '';
	// What comes home: the materials the run brings, one tile a kind.
	const after = plan.stops.length ? afterShelfHTML({ kept: mats.map(m => ({ item: m.it, n: plan.got.get(m.it).min, stock: 0 })).filter(x => x.n > 0), stashed: [], silver: 0, coins: 0 }, from) : '';
	// To get first: what the run assumed got before casting off, since
	// none is held anywhere. The route is laid out with it all the same,
	// so the sailor sees what the day would bring and what it takes.
	const missing = toClimb.length ? `<section class="panel run-list orange mat-goods"><div class="panel-head"><h2 class="panel-title">${T('To get first')}</h2><span class="panel-sub">${T('not held, or not enough of it · the run goes without')}</span></div>
		${toClimb.map(m => good(m.give, m.climb, `${T('for {isles}', { isles: esc(m.islands.map(n => isleShort(n)).join(', ')) })} · ${m.kind === 'good' ? T('a trade good: climbed for on an item refresh, another day') : m.kind === 'land' ? (marketStock(m.give) === 0 ? T('a land good the Market lists none of right now') : T('a land good, bought ashore')) : T('a ship material the table deals: tick islands for it too')}`, m.kind === 'material' && materials().some(x => x.name === m.give) ? `<button class="chip" data-act="barter-mat-go" data-item="${esc(m.give)}" title="${T('Tick the islands showing it today')}">${T('tick it')}</button>` : '')).join('')}
	</section>` : '';
	// Gives held that the run could not take aboard: on a fast run, the
	// full pace would go back for them; on a full run, one island asks
	// more than the hold barters under.
	const ashore = plan.noRoom.length ? `<section class="panel run-list amber mat-goods"><div class="panel-head"><h2 class="panel-title">${T('Stays ashore')}</h2><span class="panel-sub">${T('held, but more than the hold carries under the limit, even alone')}</span></div>
		${plan.noRoom.map(m => good(m.give, m.n, `${T('for {isles}', { isles: esc(m.islands.map(n => isleShort(n)).join(', ')) })} · ${T('{n} LT', { n: F(Math.round(m.n * weightOf(m.give))) })}`)).join('')}
	</section>` : '';
	// The stops as one timeline, since the order runs across the
	// materials: the shortest way through every island ticked, whatever
	// each deals, with a harbour call where a give is loaded and a
	// return to it when the hold could not carry everything at once.
	// The head says what comes of it for each material against its want.
	const got = mats.filter(m => plan.got.get(m.it).max > 0);
	const segs = plan.stops.length ? `<section class="panel run-seg mat-seg" style="--tier:${TIER(6)}">
		<div class="run-seg-head"><span class="mat-seg-icons">${(got.length ? got : mats.slice(0, 1)).map(m => img(m.it, 'row-icon xs')).join('')}</span><b>${esc(few(got.length ? got : mats.slice(0, 1), m => gameName(m.it)))}</b><span>${plan.islands === 1 ? T('{n} island', { n: plan.islands }) : T('{n} islands', { n: plan.islands })} · ${plan.trades === 1 ? T('{n} trade', { n: plan.trades }) : T('{n} trades', { n: plan.trades })}${plan.calls ? ` · ${plan.calls === 1 ? T('{n} harbour call', { n: plan.calls }) : T('{n} harbour calls', { n: plan.calls })}` : ''}${plan.returns ? ` · ${T('{n} departures', { n: plan.returns + 1 })}` : ''}</span>${got.map(m => { const g = plan.got.get(m.it); return `<em class="mat-got${g.min >= m.qty ? ' met' : ''}" title="${esc(gameName(m.it))}: ${T('{got} of the {want} wanted', { got: gotText(m), want: wantSaid(m.qty) })}">${T('{got} of {want}', { got: gotText(m), want: wantSaid(m.qty) })}</em>`; }).join('')}</div>
		${rationsLine(plan.stops)}${sailing() ? '' : routeEditBar(plan)}<div class="run-stops">${stopRows(plan.stops, legs, { sailing: sailing(), notes: qp, ledger: book, edit: !sailing() })}</div>
	</section>` : '';
	// Why nothing is sailed for: the list not read, nothing on it the builds
	// want, or no island of it the sailor can deal with. It said to tap the
	// islands in game, on a list the app had filled in itself (2026-12-28).
	const idle = !showing.length ? T('Read today’s material list above: the islands dealing what your builds need show here, and the run is laid for them.')
		: !mats.length ? T('Today’s layout deals nothing your builds are short of.')
		: skipped.size ? T('nothing comes of it today')
		: T('None of today’s islands can trade with you yet: you do not hold what they take, or your barter count has not opened them.');
	const empty = !plan.ticked
		? `<div class="run-empty">${idle}</div>${skipped.size ? routeEditBar(plan) : ''}`
		: !plan.stops.length ? `<div class="run-empty">${T('The islands ticked deal nothing today.')}</div>` : '';
	const foot = plan.ticked ? runDockHTML([
		...mats.filter(m => !nothing.includes(m)).slice(0, 4).map(m => { const g = plan.got.get(m.it); return `${img(m.it, 'row-icon xs')}${T('{got} of {want}', { got: `<b class="${g.min >= m.qty ? 'teal' : ''}">${gotText(m)}</b>`, want: wantSaid(m.qty) })}`; }),
		plan.stops.length ? `${plan.islands === 1 ? T('<b>{n}</b> island', { n: plan.islands }) : T('<b>{n}</b> islands', { n: plan.islands })}${plan.calls ? `, ${plan.calls === 1 ? T('{n} call', { n: plan.calls }) : T('{n} calls', { n: plan.calls })}` : ''}` : '',
		legs.total ? `≈ <b>${esc(runTime(legs, book))}</b>` : '',
		qp.count ? `${ico('scroll')} ${qp.count === 1 ? T('<b>{n}</b> quest', { n: qp.count }) : T('<b>{n}</b> quests', { n: qp.count })}` : '',
		holdCls === 'warn' ? `<b class="warn">${T('too heavy')}</b>` : holdCls === 'amber' ? `<b class="amber">${T('over the limit')}</b>` : ''
	]) : '';
	if (plan.stops.length) keepRoute(plan, legs, book, segs, it || (mats[0] && mats[0].it) || '');
	const routeFold = plan.stops.length ? `<details class="panel route-fold"${sailing() || narrow() ? '' : ' open'}><summary><b>${T('The route, stop by stop')}</b><span class="panel-sub">${mats.length ? T('for {materials}', { materials: esc(few(got.length ? got : mats, m => gameName(m.it))) }) : T('for a material')}${legs.total ? ` · ≈ ${esc(runTime(legs, book))}` : ''}${atSea ? ` · ${T('from {port}', { port: esc(gameName(isleShort(npcById.get(V.matAt)))) })}` : from ? ` · ${T('from {port}', { port: esc(gameName(from.name)) })}` : ''}</span>${questsLine(qp, V.matOrders.quests)}<span class="panel-spacer"></span>${chartButton(plan.stops, it || (mats[0] && mats[0].it) || '')}</summary>${segs}</details>` : '';
	const matsSaid = mats.length ? few(mats, m => (Number.isFinite(m.qty) ? `${F(m.qty)}× ${gameName(m.it)}` : `${gameName(m.it)} (${T('all')})`)) : T('nothing on the run yet');
	const gotSome = mats.filter(m => !nothing.includes(m));
	const comes = plan.ticked && gotSome.length ? few(gotSome, m => `${gotText(m)} ${T('of {want}', { want: wantSaid(m.qty) })} ${gameName(m.it)}`) : plan.ticked ? (plan.missing.length ? T('nothing comes of it: the goods its islands take are not held — see To get first') : T('nothing comes of it today')) : showing.length ? idle : T('nothing ticked yet');
	return {
		secs: [
			['parley', T('Before you sail'), esc(parleyLine(barterProfile())), parleyHTML(barterProfile())],
			['ladder', T('The materials wanted'), esc(matsSaid), `${listPanel}<div class="plan-next"><span class="panel-spacer"></span><button class="act" data-act="barter-next" data-id="ladder">${T('OK, that’s the goal')}</button></div>`],
			['how', T('How to sail it'), esc([V.matOrders.reach === 'all' ? T('every island I can trade with') : T('the wants, then home'), atSea ? T('from {port}', { port: gameName(isleShort(npcById.get(V.matAt))) }) : from ? T('from {port}', { port: gameName(from.name) }) : ''].filter(Boolean).join(' · ')), `${ordersRow}<div class="plan-next"><span class="panel-spacer"></span><button class="act" data-act="barter-next" data-id="how">${T('OK, see what comes of it')}</button></div>`],
			['chains', T('What comes of it'), esc(comes), summary || `<p class="empty">${idle}</p>`]
		],
		load: `${heavyStart}${empty}${packing}${before}${missing}${ashore}${after}${questsPanels(qp, from, { atSea })}${routeFold}`,
		dock: foot, things: plan.stops.length ? packingCount(packPlan, from, fromAboard) : { all: 0, done: 0 }, stops: plan.stops.length, time: runTime(legs, book) || ''
	};
}

/* ------------------------------------------------------------------ *
 * what the tab answers to
 * ------------------------------------------------------------------ */

export function pickGood(then) {
	const stock = aboardStock();
	const all = store.getAllStock();
	const items = tradeGoodNames.filter(n => !(stock[n] > 0)).map(n => ({
		id: n, label: gameName(n), icon: img(n, ''), group: T('Level {lv}', { lv: levelOf(n) }),
		meta: T('{n} LT', { n: F(GOODS[levelOf(n)].weight) }), sub: sellOf(n) ? T('a barterer pays {silver}', { silver: FC(sellOf(n)) }) : T('cannot be sold')
	}));
	// The shore goods too: a chain starts from one of these, and a
	// sailor with a pile of them should not be told to buy more. They
	// are materials like any other, so the count lives in the Inventory
	// beside the planks and the stones.
	items.push(...Object.keys(landGoods).filter(n => !(all[n] > 0)).sort().map(n => ({
		id: n, label: gameName(n), icon: img(n, ''), group: T('Bought ashore — what a chain starts from'),
		sub: T('a land good: the first rung of a chain from the shore')
	})));
	openPicker({
		title: T('Which good is aboard?'),
		hint: T('A sea trade good, or a shore good a chain starts from. The count lives in the Inventory.'),
		items,
		onPick: name => {
			// A trade good goes aboard, and only into a free slot; a shore
			// good's count is the bags'.
			const r = levelOf(name) !== null ? fitAboard([[name, 1]]) : null;
			if (r && r.left.length) { toast(refusedSaid(r)); return; }
			store.addStock(name, 1, T('1 {name} aboard', { name }), false);
			then();
		}
	});
}

export function pickMaterial(then) {
	const dealt = new Set(matBoardNow().answers.map(a => a.recv));
	const onRun = new Set(matsToday().map(m => m.it));
	openPicker({
		title: T('A run for which material?'),
		hint: T('Every material today’s layout deals. What your builds are short of comes first.'),
		items: materials().filter(m => dealt.has(m.name) && !onRun.has(m.name)).map(m => ({
			id: m.name, label: gameName(m.name), icon: img(m.name, ''),
			group: m.short ? T('Your builds are short of') : T('Everything today’s layout deals'),
			meta: m.short ? T('{n} short', { n: F(Math.ceil(m.short)) }) : ''
		})),
		onPick: name => { matOn(name, true); then(); }
	});
}

/**
 * Where the ship is now, chosen among every barterer: found by typing, the
 * island the last run recorded today stopped at first, then region by
 * region, each saying what it deals today; narrowed to today's list or to
 * the islands traded today.
 */
export function pickShipAt(then) {
	const mb = matBoardNow();
	const today = new Map(mb.answers.map(a => [a.npcId, a]));
	for (const a of V.board.answers || []) if (!today.has(a.npcId)) today.set(a.npcId, a);
	const used = { ...(V.board.used || {}), ...(mb.used || {}) };
	// The last island a run recorded today stopped at: where a sailor
	// taking it up again most likely is.
	const runs = (store.getProfile('runs', []) || []).filter(r => r.day === mb.day);
	const lastRun = runs[runs.length - 1];
	const lastIsle = lastRun ? [...(lastRun.stops_ || [])].reverse().find(x => x && x.k === 'n') : null;
	const lastId = lastIsle ? lastIsle.id : 0;
	const item = n => {
		const a = today.get(n.id);
		return {
			id: String(n.id), label: gameName(isleShort(n)), icon: a ? img(a.recv, '') : ico('anchor'),
			sub: [gameName(whoOf(n)), gameName(n.region || ''), a ? `${gameName(a.give)} → ${gameName(a.recv)}` : ''].filter(Boolean).join(' · '),
			meta: used[n.id] ? `✓ ${T('traded today')}` : '',
			group: n.id === lastId ? T('Where your last run stopped') : gameName(n.region || T('Elsewhere'))
		};
	};
	const all = [...npcById.values()].sort((a, b) => Number(b.id === lastId) - Number(a.id === lastId) || String(a.region).localeCompare(String(b.region)) || isleShort(a).localeCompare(isleShort(b)));
	const home = { id: '0', label: T('at the home port'), icon: ico('home'), sub: fromPort() ? gameName(fromPort().name) : T('the first stop'), group: T('Home') };
	const lists = {
		all: () => [home, ...all.map(item)],
		today: () => [home, ...all.filter(n => today.has(n.id)).map(item)],
		done: () => [home, ...all.filter(n => used[n.id]).map(item)]
	};
	let on = 'all';
	const chips = () => [['all', T('every barterer')], ['today', T('on today’s list')], ['done', T('traded today')]].map(([id, label]) => ({ id, label, on: on === id }));
	openPicker({
		title: T('Where is the ship now?'),
		hint: T('The run starts there with what is aboard; the home port stays home.'),
		items: lists.all(),
		selected: String(V.matAt || 0),
		chips: chips(),
		onChips: id => { on = id; return { items: lists[id](), chips: chips() }; },
		onPick: id => { V.matAt = npcById.has(Number(id)) ? Number(id) : 0; persist(); then(); }
	});
}

/** A material onto the run or off it. */
export function matOn(name, yes) {
	if (!name) return;
	const mb = matBoardNow();
	mb.on = (mb.on || []).filter(m => m !== name);
	mb.off = (mb.off || []).filter(m => m !== name);
	(yes ? mb.on : mb.off).push(name);
	persist();
}

/**
 * The want of a material: what was typed for it today, else what the
 * builds are short of, else as much as the Parley pays for (Infinity).
 */
function wantOf(name, short = (materials().find(m => m.name === name) || {}).short || 0) {
	if (V.wants[name] > 0) return V.wants[name];
	return short > 0 ? Math.ceil(short) : Infinity;
}
/** A want in words: the number, or "all" for as much as the Parley pays for. */
const wantSaid = q => (Number.isFinite(q) ? F(q) : T('all'));

/**
 * The Crow Coins the builds are short of: what the coin shop asks for
 * everything they still need that it sells -- the sum the pouch shows --
 * less the coins in the purse. A coin day on the material list is sailed
 * for that.
 */
function coinsShort() {
	return Math.max(0, Math.ceil(totalsToGo().coins - (store.getStock(CROW_COIN) || 0)));
}
/** What the builds are short of a material; for Crow Coins, the shop's sum. */
const shortOf = m => (m.name === CROW_COIN ? coinsShort() : m.short);

/**
 * The materials on today's run: every one today's layout deals that the
 * builds are short of, unless taken off, and any other it deals that was
 * added -- each with its want. Nothing is chosen before the list is read.
 */
function matsToday() {
	const mb = matBoardNow();
	const dealt = new Set(mb.answers.map(a => a.recv));
	// Every material the builds are short of that today's list pays: no
	// picking, the run is for all of them; a stop is skipped on the route.
	// A material another island takes as its give ("tick it") rides too.
	const on = new Set(mb.on || []);
	return materials().map(m => ({ ...m, short: shortOf(m) })).filter(m => dealt.has(m.name) && (m.short > 0 || on.has(m.name)))
		.map(m => ({ it: m.name, qty: wantOf(m.name, m.short), short: m.short, typed: V.wants[m.name] > 0 }));
}

/**
 * A stop moved by the sailor: sooner or later within its own trip -- the
 * wharf calls stay where they are, since a trip carries only what was
 * loaded for it -- and the hold weighed again along the trip.
 */
function nudged(stops, nudge, weightStart, slotsStart) {
	if (!Object.keys(nudge || {}).length) return stops;
	const out = [...stops];
	for (const [id, by] of Object.entries(nudge)) {
		const i = out.findIndex(x => String(x.npcId) === id);
		if (i < 0) continue;
		let lo = i, hi = i;
		while (lo > 0 && !out[lo - 1].wharf) lo--;
		while (hi < out.length - 1 && !out[hi + 1].wharf) hi++;
		const j = Math.max(lo, Math.min(hi, i + by));
		if (j !== i) out.splice(j, 0, out.splice(i, 1)[0]);
	}
	let w = weightStart, sl = slotsStart;
	return out.map(x => {
		if (!x.npcId) { w = x.weightAfter; sl = x.slotsAfter; return x; }
		w += x.times * (x.recvMax * weightOf(x.item) - (levelOf(x.give) !== null ? x.giveN * weightOf(x.give) : 0));
		// The slots fall as the gives leave: a slot a unit for a [Level 5]
		// and up; a kind that stacks is counted as staying till the call.
		if (Number.isFinite(sl) && levelOf(x.give) !== null && !stacks(x.give)) sl = Math.max(0, sl - x.times * x.giveN);
		return { ...x, weightAfter: w, ...(Number.isFinite(sl) ? { slotsAfter: sl } : {}) };
	});
}

/** An island of today's list as the run takes it: the game's own
 *  figures for the exchange -- its daily count, what it pays, its give
 *  and its base Parley. */
function pickOf(a) {
	const g = materialDeal(a.npcId, a.give, a.recv);
	const npc = npcById.get(a.npcId);
	if (!g || !npc) return null;
	const giveN = Number(String(g.qty).split('-')[0]) || 1;
	return {
		npcId: a.npcId, npc: npc.name, item: a.recv, give: a.give, giveN, giveText: String(g.qty),
		recv: (g.recvMin + g.recvMax) / 2, recvMin: g.recvMin, recvMax: g.recvMax,
		recvText: g.recvMin === g.recvMax ? String(g.recvMin) : `${g.recvMin}-${g.recvMax}`,
		tries: g.perDay, parleyBase: g.parley
	};
}


/**
 * What the runs recorded on today's material list have used of it: an
 * island deals so many attempts a list, and a run stopped part-way and
 * recorded leaves the rest. Kept on the list, which a refresh in game
 * or a new day starts afresh, so the next run plans only what is left.
 */
export function noteMatUsed(plan, on) {
	const mb = matBoardNow();
	// Not onto a list read since the run cast off, as noteUsed.
	if (on.matOf !== undefined && on.matOf !== matSig()) return;
	const used = { ...(mb.used || {}) };
	plan.stops.forEach((s, k) => {
		if (!s.npcId || !ticked(on.done, s, k, plan.stops)) return;
		if (!mb.answers.some(a => a.npcId === s.npcId && a.give === s.give && a.recv === s.item)) return;
		used[s.npcId] = (used[s.npcId] || 0) + (Number(s.times) || 0);
	});
	mb.used = used;
	persist();
}
/** The attempts an island has left today, after what was recorded. */
const leftOf = (npcId, tries, used) => Math.max(0, (Number(tries) || 0) - ((used || {})[npcId] || 0));

/** Once the layout is known, the rest of it is today's list: filled in
 *  without asking, as the trade goods' board is. */
function matAutoFill() {
	const fit = matFitNow();
	if (!fit.sure) return;
	// A slot the game rolls among copies of one exchange is no roll.
	const one = matRollAsks(fit).filter(x => x.options.length === 1 && !x.said).map(x => ({ npcId: x.npcId, ...x.options[0] }));
	const fill = [...fit.fill, ...one];
	if (fill.length) {
		takeMatOffers(fill, 'book');
		matBoardNow().from = { kind: 'book', id: String(fit.best.page.id) };
		persist();
	}
}
