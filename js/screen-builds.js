// The Builds screen: the priority queue, the route choices behind an
// upgrade with two ways in, and the picker that queues something new.

import { routes, routeInfo, recipes } from './recipes.js';
import { shipGroups } from './ships.js';
import { kindOf as itemKind } from './kinds.js';
import { statsLine, shipStats } from './ship_stats.js';
import { esc, F, FD } from './fmt.js';
import { T, said, gameName, nameHas } from './i18n.js';
import * as store from './state.js';
import { openDialog, closeDialog, toast, toastAsk } from './dialogs.js';
import { img, codexName, amountInput, costCtx, costText, buildableItems } from './ui-bits.js';
import { snapshot } from './ui-state.js';
import { planOne, bottlenecks, routeOf, routeKey, remainingCost } from './planner.js';
import { paceText } from './pace.js';
import { theWay } from './get-way.js';
import { wayHeadline } from './get-plan.js';
import { currentShip, unrecorded } from './ship.js';

/* Remove is a bin, set apart from pause: two same-sized squares side by
   side, with a 10-pixel × the one the thumb met first, made the queue's
   one destructive press its easiest mistake. Undo still stands behind it. */
const TRASH = `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>`;


/**
 * Just made `n` of `item`, and `said` is what the toast would have said.
 * If the item is one of the builds -- the goal itself, not a material
 * for it -- the toast asks whether the build is done instead. It asks
 * rather than doing it, because the thing made may be a spare or a
 * second copy; ignored, the build card still offers the same answer.
 * False when there is nothing to ask, so the caller says the plain line.
 */
export function askMade(item, n, said) {
	const all = store.getTargets();
	const t = all.find(x => x.item === item && x.active) || all.find(x => x.item === item);
	if (!t) return false;
	const left = t.qty - (t.made || 0);
	const k = Math.min(n, left);
	const which = T('Build #{n} on your queue', { n: all.indexOf(t) + 1 });
	toastAsk(`${img(item, 'row-icon toast-icon')}
		<span class="toast-text">${esc(said)}<small>${esc(k >= left ? T('{which} — is it done?', { which })
			: k === 1 ? T('{which} wants {left} — count this one as made?', { which, left: F(left) })
			: T('{which} wants {left} — count these {n} as made?', { which, left: F(left), n: F(k) }))}</small></span>
		<span class="toast-acts">
			<button type="button" class="toast-go" data-act="build-made" data-target="${esc(t.id)}" data-n="${k}" data-fly>${k < left ? T('Count {n} made', { n: F(k) }) : T('Mark done')}</button>
			<button type="button" data-act="toast-keep">${T('Not yet')}</button>
			<button type="button" data-act="undo" class="toast-undo">${T('Undo')}</button>
		</span>`);
	return true;
}

/**
 * The made thing goes to the Builds tab: the icon flies from `from` to
 * the tab -- or to the phone's Menu, when Builds is not in its bar --
 * and the tab ticks as it lands. With reduced motion, only the tick.
 */
export function flyToBuilds(from) {
	const shown = el => el && el.offsetParent !== null;
	const tab = [...document.querySelectorAll('.tab[data-id="builds"], .tabbar-btn[data-id="builds"]')].find(shown)
		|| [document.querySelector('.tabbar-btn.all')].find(shown);
	if (!tab) return;
	const tick = () => {
		tab.classList.remove('tab-tick');
		void tab.offsetWidth;
		tab.classList.add('tab-tick');
		setTimeout(() => tab.classList.remove('tab-tick'), 900);
	};
	const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (!shown(from) || still || !from.animate) return tick();
	const a = from.getBoundingClientRect();
	const b = tab.getBoundingClientRect();
	const ghost = from.cloneNode(true);
	ghost.className = 'fly-ghost';
	Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
	document.body.append(ghost);
	const dx = b.left + b.width / 2 - (a.left + a.width / 2);
	const dy = b.top + b.height / 2 - (a.top + a.height / 2);
	// Up and over, not a straight slide: it reads as being put somewhere.
	const lift = Math.min(90, Math.abs(dy) * 0.4 + 30);
	ghost.animate([
		{ transform: 'translate(0, 0) scale(1)', opacity: 1 },
		{ transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(1.25)`, opacity: 1, offset: 0.45 },
		{ transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0.7 }
	], { duration: 700, easing: 'cubic-bezier(.45, 0, .3, 1)' }).onfinish = () => { ghost.remove(); tick(); };
}

export function renderBuilds() {
	const targets = store.getTargets();
	const byId = new Map(snapshot.targets.map(t => [t.id, t]));

	const head = `<div class="queue-head">
		<span class="queue-title">${T('Build queue')}</span>
		<span class="queue-note">${T('Scarce stock goes to the build nearest the top')}</span>
		<span class="panel-spacer"></span>
		<button class="act add-build" data-act="add-build">${T('+ Add a build')}</button>
	</div>`;

	const wanted = { ...snapshot.toCraft, ...snapshot.missing };
	const sailed = store.getProfile('crewShip', null);
	const mine = unrecorded(wanted).map(item => `<div class="build-held own-ask">
		${img(item, 'row-icon')}
		<span>${wanted[item] > 0
			? (item === sailed
				? T('You sail with {item}, but it is not in your inventory, so the queue makes another one. Do you have it?', { item: `<b>${esc(gameName(item))}</b>` })
				: T('Your Ship tab has {item}, but your inventory does not, so the queue makes another one. Do you have it?', { item: `<b>${esc(gameName(item))}</b>` }))
			: T('You sail {item}, but it is not in your inventory. Do you have it?', { item: `<b>${esc(gameName(item))}</b>` })}</span>
		<button class="act go small" data-act="own-have" data-item="${esc(item)}">${T('I have it')}</button>
		<button class="act quiet small" data-act="own-not" data-item="${esc(item)}">${T('Not yet')}</button>
	</div>`).join('');

	const list = targets.length ? targets.map((t, i) => {
		const r = byId.get(t.id);
		const pct = r ? r.progress : 0;
		// The build's own item already in the inventory -- made here,
		// bought, handed over by a quest -- is not "Ready": there is
		// nothing left to craft, only to say it is done.
		const held = r && t.active ? Math.min(r.tree.fromStock, t.qty - (t.made || 0)) : 0;
		const state = !t.active ? 'paused' : held > 0 ? 'held' : pct >= 100 ? 'done' : '';
		const stateLabel = !t.active ? T('Paused') : held > 0 ? T('In your inventory') : pct >= 100 ? T('Ready to make') : T('In progress');
		const units = r
			? (r.missingUnits > 0 ? T('{missing} of {total} units still needed', { missing: F(r.missingUnits), total: F(r.totalUnits) }) : T('everything on hand'))
			: '';
		const made = t.made ? ` · ${T('{made} of {qty} made', { made: F(t.made), qty: F(t.qty) })}` : '';
		return `<div class="build ${t.active ? '' : 'paused'}" data-target="${esc(t.id)}">
			${img(t.item, 'row-icon lg')}
			<div class="build-main">
				<div class="build-titles">
					<span class="build-name">${codexName(t.item)}</span>
					<span class="build-state ${state}">${stateLabel}</span>
				</div>
				<div class="bar tall"><i class="fill" style="width:${pct.toFixed(1)}%"></i></div>
				<div class="build-meta">${T('Priority {n}', { n: i + 1 })} · <span class="n">${FD(r && r.missingUnits > 0 ? Math.floor(pct * 10) / 10 : pct, 1)}%</span> · ${esc(units)}${made}${routeNote(t.item)}</div>
				${held > 0 ? `<div class="build-held">
					<span>${held < t.qty - (t.made || 0)
						? T('In your inventory: {n} of the {left} still to make', { n: F(held), left: F(t.qty - (t.made || 0)) })
						: T('It is in your inventory — made, bought or given')}</span>
					<button class="act go small" data-act="build-made" data-n="${held}">${held < t.qty - (t.made || 0) ? T('Count {n} made', { n: F(held) }) : T('Mark done')}</button>
				</div>` : ''}
				${statsLine(t.item) ? `<div class="build-meta build-stats" title="${T('What this hull is, in the game\'s own numbers — see Crew for the rest')}">${esc(statsLine(t.item))}</div>` : ''}
				${(() => {
					// The bill for finishing this one: every leaf its tree
					// could neither cover from stock nor make, at its
					// shop price: To Get finds cheaper ways.
					if (!r || r.missingUnits <= 0) return '';
					const left = remainingCost(r.tree, costCtx());
					const pace = paceText(r);
					return `<div class="build-cost">${T('If you buy it all: {cost}', { cost: esc(costText(left)) })}</div>${pace
						? `<div class="build-meta build-pace" title="${T('Units covered over the last fortnight')}">${esc(pace)}</div>` : ''}`;
				})()}
			</div>
			<div class="build-actions">
				<button class="sq-btn" data-act="move" data-dir="-1" title="${T('Raise priority')}" ${i === 0 ? 'disabled' : ''}>▲</button>
				<button class="sq-btn" data-act="move" data-dir="1" title="${T('Lower priority')}" ${i === targets.length - 1 ? 'disabled' : ''}>▼</button>
				<span class="stepper">
					<button data-act="qty" data-delta="-1" aria-label="${T('Fewer')}">−</button>
					${amountInput('val', t.qty, `data-act="target-qty" data-target="${esc(t.id)}" aria-label="${T('How many to build')}"`)}
					<button data-act="qty" data-delta="1" aria-label="${T('More')}">+</button>
				</span>
				<button class="sq-btn" data-act="pause" title="${T('Pause or resume')}">${t.active ? '⏸' : '▶'}</button>
				<button class="sq-btn danger build-remove" data-act="remove" title="${T('Remove')}" aria-label="${T('Remove')}">${TRASH}</button>
			</div>
		</div>`;
	}).join('') : `<div class="panel"><p class="empty">${T('Nothing queued yet. Add a ship or a part above and the rest follows from it.')}</p></div>`;

	// What is still missing is To Get's to list; the queue only says how
	// much there is and opens it, so the same rows are not read twice.
	const every = bottlenecks(snapshot, Infinity);
	const way = every.length ? theWay() : null;
	const blockHTML = every.length ? `<div class="panel builds-short">
		<div class="panel-head">
			<h2 class="panel-title amber">${T('Still to get')}</h2>
			<span class="panel-sub">${every.length === 1 ? T('{n} thing short', { n: F(every.length) }) : T('{n} things short', { n: F(every.length) })} · ${T('Missing items holding up the queue')}${way && way.legs.length ? ` · <b>${esc(wayHeadline(way))}</b>` : ''}</span>
			<span class="panel-spacer"></span>
			<button class="act quiet small" data-act="view" data-id="get">${T('Open To Get')}</button>
		</div>
	</div>` : '';

	return head + mine + list + blockHTML;
}

/**
 * Which way round to build something that can be reached two ways.
 *
 * The Caravel takes either an Epheria Sailboat or an Improved one, and
 * the Galleass either Frigate. bdocodex lists both with the same
 * materials, so the step is the same either way -- what differs is
 * whether you build the Improved first, which is a whole upgrade of its
 * own and wants four more Epheria: Old parts.
 *
 * Neither is presented as the right answer. What each costs is shown,
 * and the choice is the user's.
 */
export function routeOptions(item) {
	const variants = routes[item];
	if (!variants) return '';
	const chosen = routeOf(item, store.getAllStrategy());
	const info = routeInfo[item] || {};
	const stock = store.getAllStock();

	return Object.keys(variants).map(name => {
		const meta = info[name] || {};
		const on = name === chosen;
		// What this route asks for beyond the step they share, priced from
		// nothing so the two are comparable.
		const cost = planOne(item, 1, {}, { ...store.getAllStrategy(), [item]: 'craft', [routeKey(item)]: name });
		const units = Object.values(cost.missing).reduce((a, b) => a + b, 0);
		const held = stock[meta.via] || 0;
		return `<button class="route ${on ? 'on' : ''}" data-act="route" data-item="${esc(item)}" data-route="${esc(name)}">
			<span class="route-head">
				<span class="route-name">${esc(said(meta.label || name))}</span>
				${held > 0 ? `<span class="route-have">${held > 1 ? T('you have {n}', { n: F(held) }) : T('you have one')}</span>` : ''}
			</span>
			<span class="route-cost">${T('{n} units of material in total', { n: F(units) })}</span>
			${meta.gains ? `<span class="route-gain">${esc(said(meta.gains))}</span>` : ''}
		</button>`;
	}).join('');
}

/** " · via the Improved Epheria Sailboat — change", on a build that has
 *  more than one way in. */
export function routeNote(item) {
	if (!routes[item]) return '';
	const chosen = routeOf(item, store.getAllStrategy());
	const meta = (routeInfo[item] || {})[chosen] || {};
	return ` · ${T('via <b>{name}</b>', { name: esc(gameName(meta.via || chosen)) })}` +
		` <button class="linky" data-act="ask-route" data-item="${esc(item)}">${T('change')}</button>`;
}

/** The choice, as its own dialog -- asked when a build is queued, and
 *  reachable again from the build afterwards. */
export function askRoute(item, { onPick } = {}) {
	const host = openDialog(`
		<h2>${esc(gameName(item))}</h2>
		<p>${T('There are two ways to make this one. Pick either — you can change your mind later.')}</p>
		<div class="route-list">${routeOptions(item)}</div>
		<div class="dialog-actions"><button class="act quiet" data-close>${T('Close')}</button></div>
	`);
	host.querySelectorAll('[data-act="route"]').forEach(btn => {
		btn.addEventListener('click', () => {
			store.setStrategy(routeKey(item), btn.dataset.route);
			closeDialog();
			if (onPick) onPick(btn.dataset.route);
		});
	});
	return host;
}

/**
 * Searchable, icon-led list of everything that can be queued.
 *
 * Grouped rather than one alphabetical run: what the hull you sail
 * upgrades into first -- "what do I build next" is the question the
 * dialog is opened with -- then the ships, then the parts under the
 * group they belong to, then the materials. Chips narrow it to one
 * kind, and typing narrows every group at once.
 */
export function openBuildPicker() {
	const queued = new Set(store.getTargets().map(t => t.item));
	// A hull is a ship whichever group lists it -- the small craft sit in
	// a group of their own -- anything else grouped there is a trackable
	// part, and everything else is a material.
	// The Caravel's and Galleass's green parts belong to no group but are
	// parts all the same: the rule is kinds.js's, the one the Inventory
	// files them by.
	const grouped = new Set(shipGroups.flatMap(g => g.items));
	const kindOf = name => {
		if (shipStats[name]) return 'ship';
		return grouped.has(name) || itemKind(name) === 'parts' ? 'part' : 'material';
	};
	const kindWord = { ship: T('ship'), part: T('part'), material: T('material') };
	const all = buildableItems();
	// The upgrades of the hull being sailed: whatever has it as an
	// ingredient, the way the Tree reads the same recipes.
	let hull = '';
	try { hull = currentShip().name; } catch { hull = ''; }
	const next = hull ? all.filter(n => recipes[n] && Object.prototype.hasOwnProperty.call(recipes[n], hull)) : [];
	let kind = 'all';

	const host = openDialog(`
		<h2>${T('Add a build')}</h2>
		<p>${T('Anything with a recipe can be queued — a ship, a part, or a stack of materials.')}</p>
		<input class="field picker-search" type="search" placeholder="${T('Search ships, parts and materials…')}" data-picker-search aria-label="${T('Search ships, parts and materials')}">
		<div class="chips build-kinds" role="group" aria-label="${T('Show')}">${[
			['all', T('All')], ['ship', T('Ships')], ['part', T('Parts')], ['material', T('Materials')]
		].map(([id, label]) => `<button type="button" class="chip${id === kind ? ' active' : ''}" data-kind="${id}" aria-pressed="${id === kind}">${label}</button>`).join('')}</div>
		<div class="picker" data-picker></div>
		<div class="dialog-actions"><button class="act quiet" data-close>${T('Close')}</button></div>
	`);

	const listEl = host.querySelector('[data-picker]');
	const searchEl = host.querySelector('[data-picker-search]');

	const row = n => {
		const already = queued.has(n);
		return `<button type="button" class="picker-row" data-pick="${esc(n)}" data-peek="${esc(n)}" ${already ? 'disabled' : ''}>
					${img(n, 'row-icon sm')}
					<span class="picker-name" title="${esc(gameName(n))}">${esc(gameName(n))}</span>
					<span class="picker-tag">${already ? T('queued') : kindWord[kindOf(n)]}</span>
				</button>`;
	};

	const paint = term => {
		const t = (term || '').trim().toLowerCase();
		const fits = n => nameHas(n, t) && (kind === 'all' || kindOf(n) === kind);
		const groups = [];
		if (next.length && (kind === 'all' || kind === 'ship')) {
			groups.push([T('Next for your {ship}', { ship: gameName(hull) }), next.filter(fits)]);
		}
		groups.push([T('Ships'), all.filter(n => kindOf(n) === 'ship' && !next.includes(n) && fits(n))]);
		for (const group of shipGroups) {
			const parts = group.items.filter(n => all.includes(n) && kindOf(n) === 'part' && fits(n));
			groups.push([said(group.name), parts]);
		}
		groups.push([T('Parts'), all.filter(n => !grouped.has(n) && kindOf(n) === 'part' && fits(n))]);
		groups.push([T('Materials'), all.filter(n => kindOf(n) === 'material' && fits(n))]);
		let left = 200, over = 0;
		const html = groups.filter(([, list]) => list.length).map(([title, list]) => {
			const shown = list.slice(0, Math.max(0, left));
			left -= shown.length;
			over += list.length - shown.length;
			return shown.length ? `<div class="picker-group">${esc(title)} <span class="picker-group-n">${F(list.length)}</span></div>${shown.map(row).join('')}` : '';
		}).join('');
		listEl.innerHTML = html
			? html + (over > 0 ? `<p class="empty">${T('…{n} more — keep typing to narrow it.', { n: F(over) })}</p>` : '')
			: `<p class="empty">${T('Nothing matches that search.')}</p>`;
	};

	host.querySelector('.build-kinds').addEventListener('click', evt => {
		const chip = evt.target.closest('[data-kind]');
		if (!chip) return;
		kind = chip.dataset.kind;
		for (const c of host.querySelectorAll('.build-kinds [data-kind]')) {
			c.classList.toggle('active', c === chip);
			c.setAttribute('aria-pressed', String(c === chip));
		}
		paint(searchEl.value);
	});
	paint('');
	searchEl.addEventListener('input', () => paint(searchEl.value));
	listEl.addEventListener('click', evt => {
		const btn = evt.target.closest('[data-pick]');
		if (!btn || btn.disabled) return;
		const item = btn.getAttribute('data-pick');
		store.addTarget(item, 1);
		closeDialog();
		// Something with two ways in asks straight away, while the choice
		// is still the thing you are thinking about -- not later, buried
		// in a panel about inventory.
		if (routes[item]) {
			askRoute(item, { onPick: () => toast(T('{item} added to the queue', { item: gameName(item) })) });
			return;
		}
		toast(T('{item} added to the queue', { item: gameName(item) }));
	});
	searchEl.focus();
}
