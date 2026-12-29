// The sea's quests handed in along a run: every taker placed on the
// chart, a stop put in where one lies a short way off the route, a hunt
// only after a leg has passed its grounds, a barter quest only once the
// run's trades have made its count up.
//
// What can go wrong: a quest whose place the chart does not know, a
// hand-in put before the kill it needs, a taker miles off treated as
// on the way, an island counted as the harbour next to it, a barter
// quest handed in short of its count.

import test from 'node:test';
import assert from 'node:assert/strict';

import { quests, questById } from '../js/quests.js';
import { placesOf, handIn, layQuests } from '../js/quest-places.js';
import { ports, npcs } from '../js/barter_npcs.js';

const isle = at => npcs.find(n => n.at === at);
const daily = quests.filter(q => /daily|weekly/.test(q.repeat));

test('every quest step names a place the chart knows, and every quest has a taker', () => {
	for (const q of quests) {
		assert.ok(q.at && q.at.length, `${q.id} says where it is done`);
		assert.equal(placesOf(q).length, q.at.length, `${q.id}: every step placed`);
		assert.ok(handIn(q), `${q.id} is handed in somewhere`);
	}
});

test('a loop from Velia by Baeza and Tinberra: deliveries handed in where the run passes, a stop put in for Baremi close by, Ancado far off, hunts only after their grounds, barter quests only once made up', () => {
	const route = [ports[0], isle('Baeza Island'), isle('Tinberra Island'), ports[0]];
	const trades = [0, 10, 12, 0];
	const { route: laid, off, legs } = layQuests(daily, route, { trades, progress: () => 0 });
	const ids = e => e.steps.map(x => x.q.id);
	const entry = name => laid.find(e => e.quest && e.place === name);
	assert.ok(ids(laid[0]).includes('recover'), 'the Chowder handed in at Velia before casting off');
	assert.ok(ids(laid.find(e => e.fixed && e.i === 2)).includes('goods-tinberra'), 'goods for Tinberra handed in there');
	assert.ok(entry('Baremi Island') && ids(entry('Baremi Island')).includes('goods-baremi'), 'a stop put in at Baremi');
	assert.ok(off.some(x => x.q.id === 'worldsend-1' && x.why === 'far'), 'Ancado is too far off the way');
	// The barter quests: fifteen and twenty made up on the way, the hundred not.
	const iliya = entry('Iliya Island wharf');
	assert.ok(iliya && ids(iliya).includes('lively') && ids(iliya).includes('wider'), 'the two dailies handed in at Iliya, put in after the trades');
	assert.ok(laid.indexOf(iliya) > laid.findIndex(e => e.fixed && e.i === 2), 'after the twenty-second trade, at Tinberra');
	const nexus = off.find(x => x.q.id === 'nexus');
	assert.ok(nexus && nexus.why === 'short' && nexus.left === 78, 'the hundred: 22 of it this run, 78 more after');
	// A hunt gets a stop at its grounds, and is handed in only after it.
	const grounds = laid.find(e => e.hunt && e.hunt.key === 'hekaru');
	assert.ok(grounds, 'a stop put in at the Hekaru grounds');
	assert.ok(grounds.steps.some(x => x.q.id === 'hungry' && x.step.what === 'hunt'));
	const hungry = laid.find(e => e.steps.some(x => x.q.id === 'hungry' && x.step.what !== 'hunt' && x.step.what !== 'take'));
	assert.ok(hungry && laid.indexOf(hungry) > laid.indexOf(grounds), 'handed in after the grounds');
	assert.equal([...legs.keys()].includes(laid.indexOf(grounds)), true, 'the grounds stop named for what draws them');
	assert.ok(off.some(x => x.q.id === 'omg-candidum' && x.why === 'grounds'), 'the Candidum grounds lie too far off the way');
	// Baremi lies a mile from Iliya, and is not Iliya.
	assert.ok(!ids(entry('Baremi Island')).includes('supplies-iliya'));
});

test('a quest given by someone else is fetched before it is handed in: at the harbour when the giver is there, else a stop put in at the giver', () => {
	const route = [ports[0], isle('Baeza Island'), isle('Tinberra Island'), ports[0]];
	const { route: laid } = layQuests(daily, route, { trades: [0, 10, 12, 0], progress: () => 0 });
	const at = (id, what) => laid.findIndex(e => e.steps.some(x => x.q.id === id && (what === 'take' ? x.step.what === 'take' : x.step.what !== 'take' && x.step.what !== 'hunt')));
	assert.equal(at('goods-tinberra', 'take'), 0, 'Miya gives the goods at Velia, before casting off');
	assert.ok(at('goods-tinberra') > 0, 'and they are handed in at Tinberra');
	const q = questById['supplies-oquilla'];
	const far = layQuests([q], [ports[0], isle('Tinberra Island'), ports[0]], { forced: new Set([q.id]) }).route;
	const take = far.findIndex(e => e.steps.some(x => x.step.what === 'take'));
	const give = far.findIndex(e => e.steps.some(x => x.step.what !== 'take'));
	assert.ok(take > 0 && far[take].quest && far[take].place === 'Iliya Island wharf', 'a stop put in at Dario, Iliya');
	assert.ok(take < give, 'before Ravikel takes it in');
	// Liara, 2026-11-20: the Cox Scouts hunt showed its grounds and its hand-in
	// at Proix, never where to take it. Taken and handed in at Velia, it is
	// fetched at Velia before the grounds: at the start when the run sets out
	// from there, else at a stop put in before the hunt.
	const cox = questById['coxscouts'];
	const fromVelia = layQuests([cox], [ports[0], isle('Tinberra Island'), ports[0]], { forced: new Set([cox.id]) }).route;
	const step = (r, pick) => r.findIndex(e => e.steps.some(x => x.q.id === 'coxscouts' && pick(x.step.what)));
	assert.equal(step(fromVelia, w => w === 'take'), 0, 'taken at Velia before casting off');
	const iliya = ports.find(p => p.name === 'Iliya Island');
	const fromIliya = layQuests([cox], [iliya, isle('Tinberra Island'), iliya], { forced: new Set([cox.id]) }).route;
	const took = step(fromIliya, w => w === 'take'), hunt = step(fromIliya, w => w === 'hunt'), back = step(fromIliya, w => w !== 'take' && w !== 'hunt');
	assert.ok(took > 0 && fromIliya[took].place === 'Velia', `a stop put in at Proix, Velia (${fromIliya.map(e => e.place || e.i).join(' > ')})`);
	assert.ok(took < hunt && hunt < back, 'taken, then hunted, then handed in');
});

test('a barter quest already part-way counts its progress, and a run that does not pass its taker puts a stop in only once it is made up', () => {
	const q = questById['nexus'];
	const route = [ports[0], isle('Baremi Island'), ports[0]];
	const short = layQuests([q], route, { trades: [0, 30, 0], progress: () => 60 });
	assert.equal(short.off.length, 1); assert.equal(short.off[0].left, 10);
	const made = layQuests([q], route, { trades: [0, 30, 0], progress: () => 70 });
	assert.equal(made.off.length, 0);
	const at = made.route.find(e => e.steps.length);
	assert.ok(at.quest && at.place === 'Iliya Island', 'a stop put in at Iliya, the taker');
	assert.ok(made.route.indexOf(at) > 1, 'after the trades at Baremi');
});

test('a giver is called at once for every quest it gives, and a taker once for every quest it takes in', () => {
	// Liara, 2026-11-22: Oquilla's Eye at stop 6 for six quests and again at
	// stop 10 for the Candidum hunt; Velia right after the Cox grounds to hand
	// in the scouts, and again at the end for the Hungry Sea Creatures.
	const byId = new Map(npcs.map(n => [n.id, n]));
	const port = name => ports.find(p => p.name === name);
	const isles = [58953, 58961, 58916, 50824, 50814, 58959, 50822, 50819, 50817, 50818, 50815, 58942, 58939, 58960, 58922, 58983, 50816].map(id => byId.get(id));
	const points = [port('Velia'), port('Iliya Island'), ...isles, port('Ancado Inner Harbor')];
	const ids = ['coxscouts', 'hampering', 'winwin', 'hekaru', 'charity', 'omg-blackrust', 'omg-nineshark', 'omg-candidum', 'goods-tinberra', 'supplies-tinberra', 'pirates', 'goods-baremi', 'goods-narvo', 'lively', 'hungry', 'supplies-oquilla', 'worldsend-1'];
	const { route } = layQuests(ids.map(id => questById[id]), points, { forced: new Set(['omg-blackrust', 'omg-candidum', 'hungry']) });
	const calls = (who, pick) => route.filter(e => e.quest && !e.hunt && e.steps.some(x => x.step.who === who && pick(x.step.what))).length;
	assert.equal(calls('Ravikel', w => w === 'take'), 1, `one pick-up at Oquilla's Eye (${route.map(e => e.place || e.i).join(' > ')})`);
	assert.equal(calls('Proix', w => w !== 'take' && w !== 'hunt'), 1, 'one hand-in call at Proix, Velia');
	for (const id of ids) {
		const at = what => route.findIndex(e => e.steps.some(x => x.q.id === id && what(x.step.what)));
		const take = at(w => w === 'take'), hunt = at(w => w === 'hunt'), back = at(w => w !== 'take' && w !== 'hunt');
		if (take >= 0 && back >= 0) assert.ok(take <= back, `${id} is taken before it is handed in`);
		if (hunt >= 0) assert.ok(hunt < back, `${id} is hunted before it is handed in`);
	}
});

test('supplies that spoil are picked up at the last call before they are handed in, Oquilla\'s only once Iliya\'s are in, and one the run cannot hand in in time is left out', () => {
	// The sailor, 2026-12-01: the order quests are taken and handed in matters
	// for the timed ones -- an hour from Croix to Dario, then an hour from
	// Dario to Ravikel. Taken at Velia as the run sets out and handed in at
	// Iliya three islands later, the supplies spoil on the way.
	const port = name => ports.find(p => p.name === name);
	const ids = ['supplies-iliya', 'supplies-oquilla'];
	const oquilla = { x: 64378, y: 47067 };   // Ravikel's wharf
	const points = [port('Velia'), isle('Baeza Island'), isle('Tinberra Island'), port('Velia'), port('Iliya Island'), oquilla];
	const legSecs = px => px * 0.25 / 10;   // ten metres a second
	const { route, off } = layQuests(ids.map(id => questById[id]), points, { legSecs, forced: new Set(ids) });
	const at = (id, take) => route.findIndex(e => e.steps.some(x => x.q.id === id && (x.step.what === 'take') === take));
	const trail = route.map(e => e.place || e.i).join(' > ');
	assert.deepEqual(off, [], trail);
	assert.ok(at('supplies-iliya', true) > 0 && route[at('supplies-iliya', true)].fixed && route[at('supplies-iliya', true)].i === 3, `Croix's supplies taken on the way back past Velia, not as the run sets out (${trail})`);
	assert.ok(at('supplies-iliya', false) > at('supplies-iliya', true));
	assert.ok(at('supplies-oquilla', true) >= at('supplies-iliya', false), `Dario's after Croix's are handed in (${trail})`);
	const dario = route[at('supplies-iliya', false)].steps.map(x => `${x.q.id}:${x.step.what === 'take' ? 'take' : 'in'}`);
	if (at('supplies-oquilla', true) === at('supplies-iliya', false)) assert.ok(dario.indexOf('supplies-iliya:in') < dario.indexOf('supplies-oquilla:take'), dario.join(', '));
	assert.ok(at('supplies-oquilla', false) > at('supplies-oquilla', true));
	// A ship this slow cannot reach Iliya from Velia within the hour: both come
	// off, Oquilla's because Iliya's is not handed in first.
	const slow = layQuests(ids.map(id => questById[id]), [port('Velia'), port('Iliya Island'), oquilla], { legSecs: px => px * 0.25 / 0.5, forced: new Set(ids) });
	assert.deepEqual(slow.off.map(x => `${x.q.id}:${x.why}`).sort(), ['supplies-iliya:time', 'supplies-oquilla:after']);
	assert.ok(!slow.route.some(e => e.steps.length), 'nothing of theirs left on the route');
});

test('no quest is handed in before its hunt, nor a barter quest before its count is made, whatever the run and the quests', () => {
	// A run of 2026-12-22 handed "Win-win Situation" in at Oquilla's Eye and
	// hunted its Ocean Stalker at the next stop: a second hunt laid in front
	// of the first left the hand-in free to go between the two.
	let s = 7;
	const rnd = n => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n; };
	const pool = daily.filter(q => q.monster || q.barters);
	for (let k = 0; k < 400; k++) {
		const picked = pool.filter(() => rnd(3) === 0);
		const points = [ports[rnd(ports.length)], ...Array.from({ length: 2 + rnd(8) }, () => npcs[rnd(npcs.length)]), ports[rnd(ports.length)]];
		const trades = points.map((p, i) => (i && i < points.length - 1 ? 5 + rnd(20) : 0));
		const { route } = layQuests(picked, points, { trades, forced: new Set(picked.filter(() => rnd(2)).map(q => q.id)) });
		const trail = route.map(e => e.place || e.i).join(' > ');
		for (const q of picked) {
			const at = w => route.findIndex(e => e.steps.some(x => x.q.id === q.id && w(x.step.what)));
			const back = at(w => w !== 'take' && w !== 'hunt'), hunt = at(w => w === 'hunt');
			if (back < 0) continue;
			if (hunt >= 0) assert.ok(hunt < back, `run ${k}: ${q.id} hunted at ${hunt}, handed in at ${back} (${trail})`);
			if (q.barters) assert.ok(route.slice(0, back + 1).reduce((a, e) => a + (e.fixed ? trades[e.i] : 0), 0) >= q.barters, `run ${k}: ${q.id} handed in at ${back} short of its count (${trail})`);
		}
	}
});
