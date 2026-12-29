// The way to get each thing.
//
// To Get can say every way to a material; this is the one that chooses
// -- and a chooser can be wrong in ways a lister cannot: promise the
// same daily to two items, spend the same coins twice, price two
// materials off one list as if each had the list to itself, or call a
// drop "three days" when nobody knows its rate. Every test here is
// aimed at one of those. The made-up sources are exact so the numbers
// can be asserted; the real data is used once, to check the plan
// accounts for every unit of a real shortfall.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { wayToGet, readGetOrders, groupLegs, wayText, wayHeadline, thingsIn, DEFAULT_ORDERS } from '../js/get-plan.js';
import { plan } from '../js/planner.js';
import { coins } from '../js/sea_coins.js';
import { falasi } from '../js/falasi_vendor.js';
import { items as vendorItems, bulkExchanges } from '../js/vendor_items.js';
import { quests } from '../js/quests.js';
import { forecast, dailyCapacity } from '../js/barter.js';

// A barter forecaster in the shape barter.forecast answers with: `per`
// units a draw of `list`, no gate.
const barterer = (table) => (item, qty) => {
	const t = table[item];
	if (!t) return null;
	const refreshes = qty / t.per;
	return { item, qty, gate: null, limit: { refreshes, list: t.list }, days: refreshes / 3 };
};

const daily = (id, choice, rewards = {}, extra = {}) => ({ id, name: `[Daily] ${id}`, repeat: 'daily', rewards, choice, ...extra });
const weekly = (id, choice, rewards = {}) => ({ id, name: `[Weekly] ${id}`, repeat: 'weekly', rewards, choice });

const capacity = { lists: { trade: 3, material: 3 } };
const legsOf = (way, item) => way.legs.filter(l => l.item === item);
const got = (way, item, kind) => legsOf(way, item).filter(l => l.kind === kind).reduce((a, l) => a + l.qty, 0);

test('the orders are cleaned: unknown goals fall back, days are one of the choices, a reserve is a whole number', () => {
	assert.deepEqual(readGetOrders(null), DEFAULT_ORDERS);
	assert.deepEqual(readGetOrders({ preset: 'gold', days: 4, reserve: -3 }), DEFAULT_ORDERS);
	assert.deepEqual(readGetOrders({ preset: 'coins', days: '5', reserve: '1200.7' }),
		{ ...DEFAULT_ORDERS, preset: 'coins', days: 5, reserve: 1200 });
	// The activity switches are booleans or they are the default; a
	// string is not a "yes", however truthy the language thinks it is.
	assert.equal(readGetOrders({ hunt: true }).hunt, true);
	assert.equal(readGetOrders({ barter: 'yes' }).barter, true);
	assert.equal(readGetOrders({ barter: false }).barter, false);
});

test('an activity switched off is not planned with, and is named as the reason', () => {
	const barter = barterer({ X: { per: 2, list: 'material' } });
	const sources = { barter, quests: [daily('hunt', [{ X: 14 }])], grounds: () => [], acquisition: {} };
	const on = wayToGet({ missing: { X: 12 }, sources, state: { purse: { coins: 0 }, capacity } });
	const off = wayToGet({ missing: { X: 12 }, sources, state: { purse: { coins: 0 }, capacity }, orders: { barter: false, quests: false } });
	assert.equal(got(on, 'X', 'barter') + got(on, 'X', 'quest'), 12);
	assert.equal(got(off, 'X', 'barter'), 0);
	assert.equal(got(off, 'X', 'quest'), 0);
	assert.equal(legsOf(off, 'X')[0].kind, 'find');
	assert.match(legsOf(off, 'X')[0].why, /switched off/);
	// With nothing left that more days would mend, the plan says so
	// rather than searching a year for a way it was told not to take.
	assert.equal(off.stalled, false);
	assert.equal(off.days, 1);
});

test('hunting turned on is a way for what only drops, and never changes the days', () => {
	// D is sold at the shop and dropped by Khan; K is only dropped.
	const sources = { coins: { D: 400 }, acquisition: { D: { 'Monster Drop': ['Khan'] }, K: { 'Monster Drop': ['Khan'] } } };
	const buy = wayToGet({ missing: { D: 50, K: 5 }, sources, state: { purse: { coins: 99999 }, capacity } });
	const kill = wayToGet({ missing: { D: 50, K: 5 }, sources, state: { purse: { coins: 99999 }, capacity }, orders: { hunt: true } });
	// What the shop sells is still bought: a hunt is no promise of a date,
	// so it takes nothing a counted way reaches.
	assert.equal(got(buy, 'D', 'coin'), 50);
	assert.equal(got(kill, 'D', 'coin'), 50);
	assert.equal(kill.coins.spend, 20000);
	// What only drops is the hunt's, named, and outside the days.
	assert.equal(legsOf(buy, 'K')[0].kind, 'find');
	assert.equal(got(kill, 'K', 'hunt'), 5);
	assert.match(legsOf(kill, 'K')[0].why, /yours to hunt · drops from Khan · never counted in the days/);
	assert.equal(kill.days, buy.days);
	assert.equal(kill.reachable, true);
});

test('a pick-one goes to the item nothing else pays, not to the dearer one', () => {
	// T is a quest reward and nothing else; P is 350 coins at the shop.
	// Fourteen T are worth less in coins than one P would be, and the
	// pick still goes to T: the coins can buy P, nothing can buy T.
	const way = wayToGet({
		missing: { T: 14, P: 1 },
		sources: { coins: { P: 350 }, quests: [daily('hunt', [{ T: 14 }, { P: 1 }])] },
		state: { purse: { coins: 10000 }, capacity }
	});
	assert.equal(got(way, 'T', 'quest'), 14);
	assert.equal(got(way, 'P', 'coin'), 1);
	assert.equal(way.quests[0].pick, 0);
	assert.equal(way.days, 1);
});

test('once the only-by-quest item is covered, the same quest picks the other reward on later days', () => {
	const way = wayToGet({
		missing: { T: 14, P: 3 },
		sources: { quests: [daily('hunt', [{ T: 14 }, { P: 1 }])] },
		state: { purse: { coins: 0 }, capacity },
		orders: { preset: 'coins' }
	});
	// Four days: one for the T, three for the P -- and P is only got by
	// the quest here, so nothing else could have covered it.
	assert.equal(way.days, 4);
	assert.equal(got(way, 'T', 'quest'), 14);
	assert.equal(got(way, 'P', 'quest'), 3);
	assert.equal(way.residual.length, 0);
});

test('a group of dailies is one a day, not one of each', () => {
	const hunts = ['a', 'b', 'c'].map(id => daily(id, [{ T: 14 }], {}, { group: 'omg' }));
	const way = wayToGet({
		missing: { T: 42 },
		sources: { quests: hunts },
		state: { purse: { coins: 0 }, capacity }
	});
	// Forty-two is three completions; three groups a day would say one
	// day, and the game says three.
	assert.equal(way.days, 3);
	assert.equal(way.quests.reduce((a, q) => a + q.completions, 0), 3);
});

test('a daily already done today is not counted for today', () => {
	const q = daily('hunt', [{ T: 14 }]);
	const fresh = wayToGet({ missing: { T: 14 }, sources: { quests: [q] }, state: { purse: { coins: 0 }, capacity } });
	const done = wayToGet({ missing: { T: 14 }, sources: { quests: [q] }, state: { purse: { coins: 0 }, capacity, isDone: () => true } });
	assert.equal(fresh.days, 1);
	assert.equal(done.days, 2);
});

test('two materials off one list wait on the same draws', () => {
	const barter = barterer({ X: { per: 2, list: 'material' }, Y: { per: 2, list: 'material' } });
	const one = wayToGet({ missing: { X: 12 }, sources: { barter }, state: { purse: { coins: 0 }, capacity } });
	const both = wayToGet({ missing: { X: 12, Y: 12 }, sources: { barter }, state: { purse: { coins: 0 }, capacity } });
	// Six draws at three a day is two days; twelve draws is four. A
	// per-item forecast would say two for both.
	assert.equal(one.days, 2);
	assert.equal(both.days, 4);
	assert.equal(both.longPole.kind, 'barter-material');
});

test('a trade-list item does not slow a material-list one', () => {
	const barter = barterer({ X: { per: 2, list: 'material' }, Z: { per: 2, list: 'trade' } });
	const both = wayToGet({ missing: { X: 12, Z: 12 }, sources: { barter }, state: { purse: { coins: 0 }, capacity } });
	assert.equal(both.days, 2);
});

test('at Soonest the purse buys back the days; at Keep the coins the list carries it', () => {
	const barter = barterer({ X: { per: 2, list: 'material' } });
	const sources = { coins: { X: 10 }, barter };
	const soon = wayToGet({ missing: { X: 60 }, sources, state: { purse: { coins: 1000 }, capacity }, orders: { preset: 'soon' } });
	const keep = wayToGet({ missing: { X: 60 }, sources, state: { purse: { coins: 1000 }, capacity }, orders: { preset: 'coins' } });
	assert.equal(soon.days, 1);
	// Today's three draws carry six; the coins carry the rest.
	assert.equal(got(soon, 'X', 'barter'), 6);
	assert.equal(got(soon, 'X', 'coin'), 54);
	assert.equal(soon.coins.spend, 540);
	assert.equal(keep.days, 10);
	assert.equal(got(keep, 'X', 'coin'), 0);
	assert.equal(keep.coins.spend, 0);
});

test('what nothing else sells is bought even when the coins are being kept', () => {
	const way = wayToGet({ missing: { P: 2 }, sources: { coins: { P: 350 } }, state: { purse: { coins: 1000 }, capacity }, orders: { preset: 'coins' } });
	assert.equal(got(way, 'P', 'coin'), 2);
	assert.match(legsOf(way, 'P')[0].why, /nothing else sells it/);
});

test('coins kept back are not spent', () => {
	const way = wayToGet({ missing: { P: 2 }, sources: { coins: { P: 350 } }, state: { purse: { coins: 1000 }, capacity }, orders: { reserve: 500 } });
	// 500 spendable buys one; the other is short, and said to be.
	assert.equal(got(way, 'P', 'coin'), 1);
	assert.equal(way.residual.length, 1);
	assert.equal(way.residual[0].reason, 'coins');
	// No coin quest is offered, so no number of days mends it: the plan
	// is done in a day but for that one, and says so rather than
	// stretching to a year.
	assert.equal(way.reachable, false);
	assert.equal(way.stalled, false);
	assert.equal(way.days, 1);
	assert.match(wayText(way), /200 coins short/);
});

test('a short purse is stretched by the coin quests, and the horizon says how long that takes', () => {
	const pay = daily('pirates', undefined, { 'Crow Coin': 300 });
	const way = wayToGet({ missing: { P: 4 }, sources: { coins: { P: 350 }, quests: [pay] }, state: { purse: { coins: 200 }, capacity } });
	// 1,400 wanted, 200 held: four days of 300 make it 1,400.
	assert.equal(way.days, 4);
	assert.equal(got(way, 'P', 'coin'), 4);
	assert.equal(way.coins.income, 1200);
	assert.equal(way.quests[0].forCoins, true);
	assert.equal(way.longPole.kind, 'coins');
});

test('a coin quest run for the coins still takes its pick', () => {
	const pay = daily('hunt', [{ T: 14 }, { P: 1 }], { 'Crow Coin': 100 });
	const way = wayToGet({ missing: { T: 14, P: 5 }, sources: { coins: { P: 350 }, quests: [pay] }, state: { purse: { coins: 0 }, capacity } });
	// Every completion pays something the list wants, so none of them
	// is "for the coins" alone, and none wastes the reward.
	assert.ok(way.quests.every(q => !q.forCoins));
	assert.equal(got(way, 'T', 'quest') + got(way, 'P', 'quest') + got(way, 'P', 'coin'), 19);
});

test('Keep the silver leaves the Market alone; Falasi is still Falasi', () => {
	const sources = { silver: { S: 1000 }, market: { M: 5 } };
	const soon = wayToGet({ missing: { S: 1, M: 10 }, sources, state: { purse: { coins: 0 }, capacity } });
	const keep = wayToGet({ missing: { S: 1, M: 10 }, sources, state: { purse: { coins: 0 }, capacity }, orders: { preset: 'silver' } });
	assert.equal(got(soon, 'M', 'market'), 10);
	assert.equal(got(keep, 'M', 'market'), 0);
	assert.equal(got(keep, 'S', 'falasi'), 1);
	assert.equal(legsOf(keep, 'M')[0].kind, 'find');
});

test('a drop is named and never timed', () => {
	const way = wayToGet({
		missing: { D: 100 },
		sources: { grounds: () => [{ name: 'Candidum' }, { name: 'Nineshark' }] },
		state: { purse: { coins: 0 }, capacity }
	});
	assert.equal(way.days, 1);
	assert.equal(way.longPole, null);
	const [leg] = legsOf(way, 'D');
	assert.equal(leg.kind, 'find');
	assert.match(leg.why, /drops from Candidum, Nineshark/);
	assert.match(leg.why, /not counted in the days/);
});

test('a weekly counts once a week, and fewer days at sea mean more days', () => {
	const q = weekly('croc', [{ C: 5 }]);
	const barter = barterer({ X: { per: 2, list: 'material' } });
	// Twice is this week's and the next: on a Wednesday the Thursday reset
	// is the next day, on a Thursday a week off -- not whole weeks either way.
	const on = now => wayToGet({ missing: { C: 10 }, sources: { quests: [q] }, state: { purse: { coins: 0 }, capacity, now } }).days;
	assert.equal(on(Date.parse('2026-12-23T12:00:00Z')), 2);
	assert.equal(on(Date.parse('2026-12-24T12:00:00Z')), 8);
	const daysOff = wayToGet({ missing: { X: 12 }, sources: { barter }, state: { purse: { coins: 0 }, capacity }, orders: { days: 3 } });
	const daysOn = wayToGet({ missing: { X: 12 }, sources: { barter }, state: { purse: { coins: 0 }, capacity }, orders: { days: 7 } });
	assert.ok(daysOff.days > daysOn.days, `${daysOff.days} > ${daysOn.days}`);
});

test('the legs are grouped in the order the screen shows, with totals', () => {
	const way = wayToGet({
		missing: { P: 1, S: 1, T: 14 },
		sources: { coins: { P: 350 }, silver: { S: 1000 }, quests: [daily('hunt', [{ T: 14 }])] },
		state: { purse: { coins: 1000 }, capacity }
	});
	assert.deepEqual(way.groups.map(g => g.kind), ['quest', 'coin', 'falasi']);
	assert.equal(way.groups[1].coins, 350);
	assert.equal(way.groups[2].silver, 1000);
	assert.deepEqual(groupLegs([]), []);
	assert.match(wayText(way), /1 day for what can be counted[^\n]*\n1,000 silver more than you hold/);
	assert.match(wayText(way), /take 14× T/);
});

test('a real shortfall is accounted for to the unit, and nothing is promised twice', async () => {
	const barterData = JSON.parse(await readFile(new URL('../js/all_barter.json', import.meta.url), 'utf8'));
	const p = plan({ stock: {}, targets: [{ id: 't', item: "Epheria Carrack: Advance (Chiro's Cannon)", qty: 1, active: true }] });
	const way = wayToGet({
		missing: p.missing,
		sources: {
			coins, silver: falasi, market: {}, quests, bulk: bulkExchanges, acquisition: vendorItems,
			barter: (item, qty) => forecast(item, qty, barterData, {}),
			grounds: () => []
		},
		state: { purse: { coins: 80000, silver: 0 }, capacity: dailyCapacity({}) },
		orders: { preset: 'soon' }
	});
	for (const [item, qty] of Object.entries(p.missing)) {
		const sum = legsOf(way, item).reduce((a, l) => a + l.qty, 0);
		assert.ok(Math.abs(sum - qty) < 1e-6, `${item}: ${sum} of ${qty}`);
	}
	// No quest is scheduled more often than its cadence allows in the
	// horizon, and the four Old Moon Guild hunts share their days.
	const H = way.days;
	assert.ok(H > 1 && H <= 365);
	for (const q of way.quests) {
		const cap = q.cadence === 'daily' ? H : q.cadence === 'weekly' ? 1 + Math.ceil((H - 1) / 7) : 1;
		assert.ok(q.completions <= cap, `${q.name}: ${q.completions} in ${H} days`);
	}
	const omg = way.quests.filter(q => q.quest.group === 'omg-hunt' && q.cadence === 'daily').reduce((a, q) => a + q.completions, 0);
	assert.ok(omg <= H, `${omg} hunts in ${H} days`);
	// The coins spent never exceed what is held plus what the scheduled
	// quests pay.
	assert.ok(way.coins.spend <= way.coins.purse + way.coins.income);
});

test('a quest is said at the reward the game gives, with the part the plan needs beside it', () => {
	// The otter weekly pays 45 Seaweed Stalk; 31 short, the plan counts
	// 31 of them -- and says 45 a week, 31 of them, not "31 a week",
	// which read as the game's reward and was reported as wrong.
	const way = wayToGet({
		missing: { S: 31 },
		sources: { quests: [weekly('otters', undefined, { S: 45 })] },
		state: { purse: { coins: 0 }, capacity }
	});
	assert.deepEqual(way.quests[0].pays, [{ item: 'S', qty: 31, gives: 45 }]);
	const line = legsOf(way, 'S')[0].lines[0];
	assert.match(line, /31 of them/);
	assert.match(line, /45 a week/);
	// Needing all of it, the count is not said twice.
	const whole = wayToGet({ missing: { S: 45 }, sources: { quests: [weekly('otters', undefined, { S: 45 })] }, state: { purse: { coins: 0 }, capacity } });
	assert.deepEqual(whole.quests[0].pays, [{ item: 'S', qty: 45, gives: 45 }]);
	assert.doesNotMatch(legsOf(whole, 'S')[0].lines[0], /of them/);
});

test('one draw is a draw, as the To Get step says it', async () => {
	// The barter step wrote "1 draws of the material list" (audit, Dec 2026).
	const { listDraws } = await import('../js/get-plan.js');
	assert.equal(listDraws(1, 'material'), '1 draw of the material list');
	assert.equal(listDraws(3, 'trade'), '3 draws of the trade list');
	assert.match(await readFile(new URL('../js/screen-get.js', import.meta.url), 'utf8'), /listDraws\(Math\.ceil\(r\.material\), 'material'\)/);
});

test('a Market good none list and none ever sold is not sent to the Market', () => {
	// To Get sent players to buy plywood the Market never had (ccjmne, Dec 2026).
	const acquisition = { P: { Market: ['Central Market'] } };
	const at = unlisted => legsOf(wayToGet({ missing: { P: 10 }, sources: { acquisition, unlisted }, state: { purse: { coins: 0 }, capacity } }), 'P')[0];
	assert.equal(at({}).kind, 'market');
	const leg = at({ P: true });
	assert.equal(leg.kind, 'find');
	assert.match(leg.why, /none listed on the Central Market/);
});

test('a quest left out is not counted, and the row says why', () => {
	const args = skip => ({
		missing: { Seal: 10 }, state: { purse: { coins: 0, silver: 0 }, capacity },
		sources: { quests: [daily('hunt', null, { Seal: 5 }), daily('fetch', null, { Seal: 1 })] }, orders: { skip }
	});
	assert.equal(wayToGet(args([])).days, 2);
	const way = wayToGet(args(['hunt']));
	assert.deepEqual(way.quests.map(q => q.id), ['fetch']);
	assert.equal(way.days, 10);
	assert.match(JSON.stringify(wayToGet(args(['hunt', 'fetch'])).residual.concat(wayToGet(args(['hunt', 'fetch'])).legs)), /switched off/);
	assert.deepEqual(readGetOrders({ skip: ['a', 'a', 3, ''] }).skip, ['a']);
});

/* ---- what the players read, 2026-12-28 ---- */

const LONG = Date.parse('2026-12-23T12:00:00Z');   // a Wednesday: the week turns the next day

test('the pace is never longer than the days, and a weekly opens at its reset', () => {
	const sources = { quests: [weekly('w', null, { T: 5 })], acquisition: {} };
	const way = wayToGet({ missing: { T: 10 }, sources, state: { purse: { coins: 0 }, capacity, now: LONG } });
	assert.ok(way.days <= 3, `${way.days} days`);
	const said = way.longPole ? Number((way.longPole.text.match(/over (\d+) days/) || [])[1] || 1) : 1;
	assert.ok(said <= way.days, `${said} within ${way.days}`);
});

test('what no day can be given for is said, never folded into "all gathered"', () => {
	const grounds = i => (i === 'BONE' ? [{ name: 'Lyngbakr' }] : []);
	const sources = { coins: { P: 10 }, grounds, acquisition: { BONE: { 'Monster Drop': ['Lyngbakr'] } } };
	const some = wayToGet({ missing: { P: 1, BONE: 125 }, sources, state: { purse: { coins: 50, silver: 0 }, capacity } });
	assert.equal(wayHeadline(some), '1 day for what can be counted');
	assert.match(some.aside.join('\n'), /No rate is known for BONE/);
	const none = wayToGet({ missing: { BONE: 125 }, sources, state: { purse: { coins: 0, silver: 0 }, capacity } });
	assert.equal(wayHeadline(none), 'No day can be given');
	const all = wayToGet({ missing: { P: 1 }, sources, state: { purse: { coins: 50, silver: 0 }, capacity, after: { ships: 1, attempts: 80 } } });
	assert.equal(wayHeadline(all), 'All gathered in 1 day');
	assert.deepEqual(all.notes, ['Then 1 ship to build', 'Then about 80 enhancement attempts']);
});

test('silver not held and a Market that lists too few are said beside the days', () => {
	const sources = { market: { L: 5000 }, listed: () => 42, acquisition: {} };
	const way = wayToGet({ missing: { L: 10000 }, sources, state: { purse: { coins: 0, silver: 1000 }, capacity } });
	assert.match(way.aside.join('\n'), /lists 42 of the 10,000 L/);
	assert.match(way.aside.join('\n'), /49,999,000 silver more than you hold/);
	// With another counted way, only what is listed is bought.
	const two = wayToGet({ missing: { L: 50 }, sources: { ...sources, coins: { L: 2 } }, state: { purse: { coins: 100, silver: 1e9 }, capacity } });
	assert.equal(got(two, 'L', 'market'), 42);
	assert.equal(got(two, 'L', 'coin'), 8);
});

test('a reward is said as the quest gives it, however long the quest is run', () => {
	const sources = { coins: { P: 100 }, quests: [daily('hunt', null, { T: 8, 'Crow Coin': 100 })], acquisition: {} };
	const way = wayToGet({ missing: { T: 8, P: 20 }, sources, state: { purse: { coins: 0 }, capacity } });
	assert.ok(way.quests[0].completions > 10);
	assert.match(legsOf(way, 'T')[0].why, /^8 a day/);
});

test('a pick is not "chosen over" what the plan also takes from the same quest', () => {
	const sources = { quests: [daily('hunt', [{ A: 10 }, { B: 10 }])], acquisition: {} };
	const way = wayToGet({ missing: { A: 30, B: 10 }, sources, state: { purse: { coins: 0 }, capacity } });
	const q = way.quests[0];
	assert.deepEqual(q.over, []);
	assert.deepEqual([q.pick, q.then], [0, [{ pick: 1, times: 1 }]]);
});

test('the coins the barter pays count, once bartering is on', () => {
	const sources = { coins: { P: 1000 }, barter: barterer({ 'Crow Coin': { per: 450, list: 'trade' } }), quests: [], acquisition: {} };
	const way = wayToGet({ missing: { P: 9 }, sources, state: { purse: { coins: 0 }, capacity } });
	assert.equal(way.stalled, false);
	assert.equal(way.days, 7);   // 20 draws at three a day
	assert.ok(way.coins.bartered >= 9000 && way.coins.bartered < 9450);
	assert.equal(got(way, 'P', 'coin'), 9);
	assert.match(wayText(way), /for the coins/);
	const off = wayToGet({ missing: { P: 9 }, sources, state: { purse: { coins: 0 }, capacity }, orders: { barter: false } });
	assert.match(off.aside.join('\n'), /9,000 coins short/);
});

test('what the lists hardly ever show, and a sea monster drops, is a hunt and not a year of draws', () => {
	const barter = barterer({ SCALE: { per: 0.05, list: 'material' }, EASY: { per: 5, list: 'material' } });
	const sources = { barter, acquisition: { SCALE: { 'Monster Drop': ['Young Sea Monster'] } }, quests: [weekly('w', null, { SCALE: 1 })] };
	const way = wayToGet({ missing: { SCALE: 100, EASY: 30 }, sources, state: { purse: { coins: 0 }, capacity } });
	assert.equal(way.stalled, false);
	assert.equal(way.days, 2, 'the days are what the rest takes');
	assert.match(way.legs.find(l => l.item === 'SCALE' && l.open).why, /too rarely, about 667 days of draws · drops from Young Sea Monster/);
	assert.match(way.aside.join(), /No rate is known for SCALE/);
	// Nothing else gives it: the draws stand, as long as they are.
	const only = wayToGet({ missing: { SCALE: 100 }, sources: { barter, acquisition: {} }, state: { purse: { coins: 0 }, capacity } });
	assert.equal(only.stalled, true);
});

test('a quest the plan runs again is not said to be done for now', () => {
	// Rare on the lists and dropped by a monster, with a weekly that pays a
	// little: the plan ran the weekly and told the player it was over.
	const acquisition = { S: { 'Monster Drop': ['Croc'] } };
	const sources = { barter: barterer({ S: { per: 0.05, list: 'material' } }), quests: [weekly('croc', [{ S: 5 }])], acquisition };
	const why = done => legsOf(wayToGet({ missing: { S: 300 }, sources, state: { purse: { coins: 0 }, capacity, isDone: () => done } }), 'S').filter(l => l.kind === 'find').map(l => l.why).join();
	assert.ok(why(false), 'the rest is left to go and get');
	assert.doesNotMatch(why(false), /done for now/);
});

test('a Market with none on the shelf says so, and how else the thing is made', () => {
	const acquisition = { T: { Market: ['Central Market'], Processing: ['Chopping Log'] } };
	const way = wayToGet({ missing: { T: 450 }, sources: { market: { T: 160000 }, listed: () => 0, acquisition }, state: { purse: { coins: 0, silver: 1e12 }, capacity } });
	assert.match(way.aside.join(), /lists no T right now/);
	assert.match(legsOf(way, 'T')[0].also, /Chopping Log/);
});

test('no way of making a thing starts from the thing itself', () => {
	for (const [item, m] of Object.entries(vendorItems)) for (const how of m.Processing || []) assert.ok(!how.endsWith(` ${item}`), `${item}: ${how}`);
});

test('the coins earned on the way are not one of the things to obtain', () => {
	assert.equal(thingsIn([{ item: 'A', kind: 'coin' }, { item: 'A', kind: 'quest' }, { item: 'Crow Coin', kind: 'barter' }, { item: 'B', kind: 'short' }]), 2);
});

test('drops that share a list are too rare together, even when each alone is not', () => {
	// Four drops of 11 to 54 days each made "all gathered in 122 days" of
	// what a few evenings at sea bring home (2026-12-28).
	const barter = barterer({ A: { per: 1, list: 'material' }, B: { per: 1, list: 'material' }, EASY: { per: 5, list: 'material' } });
	const from = { 'Monster Drop': ['Young Sea Monster'] };
	const plan = missing => wayToGet({ missing, sources: { barter, acquisition: { A: from, B: from } }, state: { purse: { coins: 0 }, capacity } });
	const both = plan({ A: 150, B: 150, EASY: 30 });
	assert.equal(both.days, 2);
	assert.match(both.legs.find(l => l.item === 'A').why, /these drops too rarely, about 100 days of draws for all of them/);
	assert.equal(plan({ A: 150 }).days, 50, 'one of them alone is drawn for');
	assert.equal(thingsIn(both.legs), 3);
});

test('a thing the coins do not reach is still one of the things to obtain', () => {
	const way = wayToGet({ missing: { P: 5, Q: 5 }, sources: { coins: { P: 100, Q: 100 }, quests: [], acquisition: {} }, state: { purse: { coins: 200 }, capacity } });
	assert.equal(thingsIn(way.legs), 2);
});
