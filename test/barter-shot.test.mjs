// Reading the barter window off a screenshot.
//
// The fixtures are real: word boxes as the vendored engine actually
// handed them over for three shots of the game's own barter list -- the
// land goods at the top of the ladder, a [Level 5] to [Level 6] page
// and a [Level 6] to [Level 7] one -- ellipses, misreads and all.
// "Faded Gold Dra...", "Supreme Gold C.", "Luxury Patterne.", a Shadow
// Ornament Mirror whose second half wrapped under the Parley cost, and
// an island called "Sanctuary Coastal" because the column had no room
// for Outpost.
//
// Nothing here runs the engine. This is the part that turns those
// words into offers, which is where every one of those was dealt with.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { offersFrom, rowsOf, cover, plain, tierIn, isleAt, linesOf, figuresFrom, wholeIn, windowWords, paidFrom, byIcon } from '../js/barter-shot.js';
import { npcs } from '../js/barter_npcs.js';
import { bankEntry } from '../js/storage-shot.js';
import { exchanges } from '../js/barter-plan.js';

const raw = JSON.parse(readFileSync(new URL('./fixtures/barter-shots.json', import.meta.url), 'utf8'));
const shot = key => raw[key].map(([text, x0, y0, x1, y1, conf]) => ({ text, x0, y0, x1, y1, conf }));
const deals = exchanges(JSON.parse(readFileSync(new URL('../js/all_barter.json', import.meta.url), 'utf8')));
const read = key => offersFrom(shot(key), { isles: npcs, deals });
const said = rows => rows.filter(r => r.offer).map(r => [r.isle.at, r.offer.give, r.offer.item]);

test('a page of the ladder reads, island by island', () => {
	assert.deepEqual(said(read('fiveToSix')), [
		['Arehaza', '[Level 5] Faded Gold Dragon Figurine', '[Level 6] Golden Cactus Bouquet'],
		['Grándiha', '[Level 5] Golden Fish Scale', '[Level 6] Mossy Silver Log Decoration'],
		['Hakoven Island', '[Level 5] Supreme Gold Candlestick', '[Level 6] Golden Sand Ring'],
		['Starry Midnight Port', '[Level 5] 102 Year Old Golden Herb', '[Level 6] Shadow Ornament Mirror'],
		['Haemo Island', '[Level 5] Luxury Patterned Fabric', '[Level 6] Hanji Country Wild Berry Crate'],
		['Dallae Pier', '[Level 5] Mysterious Rock', '[Level 6] Sharp Safflower Blade Crate']
	]);
});

test('the six coastal barterers read, and their names were cut short', () => {
	// "Sanctuary Coastal" and "Sausan Garrison" are as much of the name
	// as the column had room for.
	assert.deepEqual(said(read('sixToSeven')), [
		['Olvia Coast', '[Level 6] Golden Sand Ring', '[Level 7] Organic Honey Crate'],
		['Lema Island', '[Level 6] Hanji Country Wild Berry Crate', '[Level 7] Balenos Rainbow Coral'],
		['Iliya Island', '[Level 6] Sharp Safflower Blade Crate', "[Level 7] Artisan's Seashell Necklace"],
		['Epheria Sentry Post', '[Level 6] Golden Cactus Bouquet', '[Level 7] Golden Eagle Brooch'],
		['Sanctuary Coastal Outpost', '[Level 6] Shadow Ornament Mirror', "[Level 7] Rusalka's Thorny Bouquet"],
		['Sausan Garrison Wharf', '[Level 6] Mossy Silver Log Decoration', '[Level 7] Omar Lava Powder']
	]);
});

test('the land goods at the foot of the ladder read too', () => {
	const rows = read('level1List');
	assert.deepEqual(said(rows).slice(0, 6), [
		['Eveto Island', 'Powder of Darkness', '[Level 1] Cherry Tree Seed Pouch'],
		['Duch Island', 'Star Anise', '[Level 1] Unidentified Ancient Mural'],
		['Luivano Island', "Sinner's Blood", '[Level 1] Golden Sand'],
		['Mariveno Island', "Clown's Blood", '[Level 1] Fertile Soil'],
		['Ephde Rune Island', 'Resplendent Obsidian', '[Level 1] Rakeflower Seed Pouch'],
		['Paratama Island', 'Beer', '[Level 1] Fertile Soil']
	]);
});

test('a row the screenshot cut in half is not an answer, but it is a shortlist', () => {
	// The last row of that shot has its island and its give good and
	// nothing else: the window was taller than the screenshot.
	const last = read('level1List').at(-1);
	assert.equal(last.isle.at, 'Staren Island');
	assert.equal(last.offer, null);
	assert.ok(last.near && last.near.length);
	assert.equal(last.near[0].deal.give, 'Brass Ingot');
});

test('nothing but the islands the window actually named', () => {
	// Every row starts with an island in its own column. A good in the
	// middle of a row that happens to be an island's name -- and there
	// are several -- must not open a row of its own.
	for (const key of ['level1List', 'fiveToSix', 'sixToSeven']) {
		const rows = rowsOf(shot(key), npcs);
		assert.ok(rows.length >= 6 && rows.length <= 8, `${key}: ${rows.length} rows`);
		// A name read only nearly -- "lliya Island" on the [Level 6] page --
		// is offered, not settled, so it has no island yet: it counts by
		// the island it could be.
		assert.equal(new Set(rows.map(r => r.isle ? r.isle.id : r.among.map(x => x.id).join())).size, rows.length, `${key}: an island twice`);
	}
});

/* ------------------------------------------------------------------ *
 * the pieces
 * ------------------------------------------------------------------ */

test('a name is compared without its tier, its case or its spaces', () => {
	assert.equal(plain('[Level 6] Golden Sand Ring'), 'goldensandring');
	assert.equal(plain("Rusalka's Thorny Bouquet"), 'rusalkasthornybouquet');
	assert.equal(tierIn('[Level 5] Faded Gold Dra...'), 5);
	assert.equal(tierIn('Powder of Darkness'), null);
});

test('a name the window cut short still counts as that name', () => {
	const row = plain('[Level 5] Faded Gold Dra... Parley: 9,247 required');
	assert.ok(cover('[Level 5] Faded Gold Dragon Figurine', row) > 0.9);
	assert.ok(cover('[Level 5] Faded Gold Dragon Figurine', plain('Faded Go')) < 1);
});

test('a name that wrapped is picked up where it broke off', () => {
	const row = plain('[Level 6] Shadow Exchanges Left: 5 Parley: 9,247 required Ornament Mirror');
	assert.equal(cover('[Level 6] Shadow Ornament Mirror', row), 1);
});

test('a short name has to be there in full', () => {
	assert.equal(cover('Beer', plain('Bee Keeper Exchanges Left: 10')), 0);
	assert.equal(cover('Beer', plain('Y Beer 3 Parley')), 1);
});

test('an island is read at the start of a row and nowhere else', () => {
	const words = [
		{ text: 'Iliya', x0: 10, y0: 0, x1: 60, y1: 20 },
		{ text: 'Island', x0: 62, y0: 0, x1: 120, y1: 20 },
		{ text: '[Level', x0: 300, y0: 0, x1: 340, y1: 20 },
		{ text: '6]', x0: 342, y0: 0, x1: 360, y1: 20 }
	];
	const line = linesOf(words)[0];
	assert.equal(isleAt(line, npcs, { left: 200 }).isle.at, 'Iliya Island');
	// the same words, but the island sits in the middle of the row
	const shifted = linesOf(words.map(w => ({ ...w, x0: w.x0 + 400, x1: w.x1 + 400 })))[0];
	assert.equal(isleAt(shifted, npcs, { left: 200 }), null);
});

test('the marks the arrow button leaves before a name are not part of it', () => {
	// As read off a coin window: "4" and a quote from the arrow, then the name.
	const line = linesOf([
		{ text: '4', x0: 28, y0: 2, x1: 40, y1: 20 },
		{ text: '"', x0: 55, y0: 0, x1: 60, y1: 18 },
		{ text: 'Baeza', x0: 74, y0: 2, x1: 112, y1: 20 },
		{ text: 'Island', x0: 117, y0: 2, x1: 160, y1: 20 }
	])[0];
	assert.equal(isleAt(line, npcs, { left: 200 }).isle.at, 'Baeza Island');
});

test('a cut name that several islands share names none of them; the next word decides', () => {
	// Five wrecks begin "Shipwrecked": the word alone used to name the one
	// with the shortest name, and the Ancient Relic wreck's row went under
	// Rickun's, where its offer fit nothing and the layout was lost.
	const alone = linesOf([{ text: 'Shipwrecked', x0: 10, y0: 0, x1: 110, y1: 20 }])[0];
	const open = isleAt(alone, npcs, { left: 200 });
	assert.equal(open.isle, null);
	assert.equal(open.among.length, 5);
	const cut = linesOf([
		{ text: 'Shipwrecked', x0: 10, y0: 0, x1: 110, y1: 20 },
		{ text: 'Ancie...', x0: 114, y0: 0, x1: 170, y1: 20 }
	])[0];
	assert.equal(isleAt(cut, npcs, { left: 200 }).isle.at, 'Shipwrecked Ancient Relic Cargo Ship');
	const other = linesOf([
		{ text: 'Shipwrecked', x0: 10, y0: 0, x1: 110, y1: 20 },
		{ text: "Rickun's", x0: 114, y0: 0, x1: 170, y1: 20 }
	])[0];
	assert.equal(isleAt(other, npcs, { left: 200 }).isle.at, "Shipwrecked Rickun's Ship");
});

test('a cut name several islands share is never settled: the row asks which, with each island’s reading', () => {
	// The column had room for "Shipwrecked" alone. Only the Ancient
	// Relic wreck pays Crow Coins for Ancient Orders, but the reader
	// guesses no island: the row carries the five wrecks, each with
	// what the exchange would be there, for the player to pick from --
	// instead of going under the row above.
	const page = (give, item) => [
		{ text: 'Shipwrecked', x0: 10, y0: 0, x1: 110, y1: 20 },
		{ text: give, x0: 300, y0: 0, x1: 420, y1: 20 },
		{ text: '>', x0: 430, y0: 0, x1: 440, y1: 20 },
		{ text: item, x0: 450, y0: 0, x1: 520, y1: 20 },
		{ text: '50', x0: 700, y0: 0, x1: 720, y1: 20 },
		{ text: 'Exchanges', x0: 10, y0: 30, x1: 90, y1: 50 },
		{ text: 'Left:', x0: 92, y0: 30, x1: 120, y1: 50 },
		{ text: '2', x0: 122, y0: 30, x1: 140, y1: 50 }
	];
	const asked = offersFrom(page('[Level 3] Ancient Orders', 'Crow Coin'), { isles: npcs, deals });
	assert.equal(asked.length, 1);
	assert.equal(asked[0].isle, null);
	assert.equal(asked[0].offer, null);
	assert.equal(asked[0].fits.length, 5);
	assert.match(asked[0].why, /pick which/);
	const relic = asked[0].fits.find(f => f.isle.at === 'Shipwrecked Ancient Relic Cargo Ship');
	assert.equal(relic.offer.give, '[Level 3] Ancient Orders');
	assert.equal(asked[0].fits.find(f => f.isle.at === "Shipwrecked Rickun's Ship").offer, null);
	// And a row read whole after it is its own, not the wreck's.
	const two = [...page('[Level 4] Bronze Candlestick', 'Crow Coin'), ...page('[Level 1] Dried Blue Rose', 'Crow Coin').map(w => ({ ...w, y0: w.y0 + 60, y1: w.y1 + 60 }))];
	two[8].text = 'Iliya'; two[8].x1 = 60; two.splice(9, 0, { text: 'Island', x0: 64, y0: 60, x1: 110, y1: 80 });
	const rows = rowsOf(two, npcs);
	assert.equal(rows.length, 2);
	assert.equal(rows[0].isle, null);
	assert.equal(rows[1].isle.at, 'Iliya Island');
	assert.doesNotMatch(rows[1].text, /candlestick/);
});

test('a name read only nearly is offered, not settled', () => {
	// "Padix lsland" -- an l for the I -- is a letter off Padix Island.
	// The row reads as that island and says so, for the player to tick.
	const line = linesOf([
		{ text: 'Padix', x0: 10, y0: 0, x1: 60, y1: 20 },
		{ text: 'lsland', x0: 64, y0: 0, x1: 110, y1: 20 }
	])[0];
	const hit = isleAt(line, npcs, { left: 200 });
	assert.equal(hit.isle, null);
	assert.equal(hit.among[0].at, 'Padix Island');
	const rows = offersFrom([...line.words, { text: 'Exchanges', x0: 10, y0: 30, x1: 90, y1: 50 }, { text: 'Left:', x0: 92, y0: 30, x1: 120, y1: 50 }], { isles: npcs, deals });
	assert.equal(rows.length, 1);
	assert.equal(rows[0].isle.at, 'Padix Island');
	assert.equal(rows[0].guessed, true);
	assert.match(rows[0].why, /nearly as Padix Island/);
});

test('a line of furniture is not an island', () => {
	const line = linesOf([
		{ text: 'Exchanges', x0: 10, y0: 0, x1: 90, y1: 20 },
		{ text: 'Left:', x0: 92, y0: 0, x1: 120, y1: 20 },
		{ text: '10', x0: 122, y0: 0, x1: 140, y1: 20 }
	])[0];
	assert.equal(isleAt(line, npcs, { left: 400 }), null);
});

// The head of the window, off a shot of the whole screen: the game's
// own Barter Information panel with the ship window beside it, the
// chat log under it, and the list filtered to the Crow Coin exchanges.
// The app had been planning this player's day against a full bar of a
// million Parley while the window said 269,692, and counting 1,957
// barters against the window's 2,048.
test('the window’s head gives up the sailor’s Parley and barter count', () => {
	assert.deepEqual(figuresFrom(shot('coinWindowFull')), { parley: 269692, barters: 2048 });
});

test('the "(?)" after Total Barters is not the figure, however it is read', () => {
	// A real shot of 24 September: the engine read the help mark as
	// "(7):", and the first box with a digit in it was taken for the
	// count -- 7 barters where the window says 4,334.
	assert.deepEqual(figuresFrom(shot('helpMarkSeven')), { parley: 1000000, barters: 4334 });
	const row = (...texts) => texts.map((text, i) => ({ text, x0: i * 120, y0: 0, x1: i * 120 + 100, y1: 30 }));
	for (const mark of ['(?)', '(?):', '(7):', '(2)', '[?]']) {
		assert.equal(figuresFrom(row('Total', 'Barters', mark, '4,334')).barters, 4334, mark);
	}
});

test('a shot of the rows alone offers no figures rather than the wrong ones', () => {
	// Every row says what its exchange costs in Parley. None of those is
	// the sailor's bar, and a reader that took the first of them would
	// write 13,829 into the profile and lay every run against it.
	for (const key of ['level1List', 'fiveToSix', 'sixToSeven']) {
		assert.deepEqual(figuresFrom(shot(key)), { parley: null, barters: null }, key);
	}
});

// The head as each client prints it, off players' screenshots found
// for the purpose: the label in the engine's boxes, then a "(?)" and a
// colon or not, then the figure, which in Japanese and Thai carries its
// unit.
test('the lifetime barter count is read by its label in every client’s words', () => {
	const row = (...texts) => {
		let x = 10;
		return texts.map(text => {
			const w = { text, x0: x, y0: 100, x1: x + text.length * 9, y1: 118 };
			x = w.x1 + 6;
			return w;
		});
	};
	const heads = [
		[['Total', 'Barters', '(?)', ':', '2048'], 2048],
		[['Nbr.', "d'échanges", 'accumulés', '(?)', ':', '0'], 0],
		[['Cantidad', 'acumulada', 'de', 'trueques', '(?):', '17'], 17],
		[['Mis', 'intercambios', 'acumulados', '(?)', ':', '0'], 0],
		[['Nº', 'de', 'Trocas', 'Acumuladas(?):', '39909', 'vezes'], 39909],
		[['N°', 'de', 'Trocas', 'Acumuladas', ':', '1,204'], 1204],
		[['Biriken', 'Takas', 'Sayımı', ':', '812'], 812],
		[['私の累積交換回数', '：', '2640回'], 2640],
		[['私の累積', '交換回数：2640回'], 2640],
		[['จำนวนการแลกเปลี่ยน', 'สะสม', ':', '50361ครั้ง'], 50361],
		[['누적', '교환', '횟수', ':', '3,120'], 3120],
		[['Суммарное', 'число', 'обменов', ':', '75'], 75]
	];
	for (const [texts, n] of heads) {
		assert.equal(figuresFrom(row(...texts)).barters, n, texts.join(' '));
	}
	// Words that are not the label leave the field alone.
	assert.equal(figuresFrom(row('Trocas', 'Restantes', ':', '4')).barters, null);
	assert.equal(figuresFrom(row('Tractations', ':', '1,000,000')).barters, null);
});

test('a figure is a figure, and a speed or a refresh count is not', () => {
	assert.equal(wholeIn('269,692'), 269692);
	assert.equal(wholeIn('1.234.567'), 1234567);
	assert.equal(wholeIn('2048'), 2048, 'the barter count is printed ungrouped');
	assert.equal(wholeIn('10/150'), null, 'the refreshes left');
	assert.equal(wholeIn('150.0'), null, 'a ship’s speed');
	assert.equal(wholeIn('1,23'), null, 'a group that is not three digits long');
	assert.equal(wholeIn('abc'), null);
});

// The same shot of the whole screen. Read as one page it gave up no row
// at all: the ship's window stands to the left of the list, so every
// line of the list began with the ship's words and an island is only
// looked for where a line begins. The window is found first now, by the
// two stacks every row repeats, and read on its own.
test('a shot of the whole screen reads, the window found inside it', () => {
	assert.deepEqual(said(read('coinWindowFull')), [
		["Crow's Nest", '[Level 4] Solidified Lava', 'Crow Coin'],
		['Kashuma Island', "[Level 4] Pirate's Key", 'Crow Coin'],
		['Derko Island', '[Level 4] Seashell Deco', 'Crow Coin'],
		["Pakio's Combat Raft", '[Level 4] Amethyst Fragment', 'Crow Coin'],
		["Shipwrecked Haran's Cargo Ship", "[Level 4] Boatman's Manual", 'Crow Coin'],
		["Lantinia's Combat Raft", '[Level 4] Opulent Thread Spool', 'Crow Coin']
	]);
	// The seventh row is cut in half by the foot of the screen, and is a
	// question rather than a guess.
	const cut = read('coinWindowFull').find(r => r.isle.at === 'Unfinished Adrift Vessel');
	assert.ok(cut && !cut.offer, 'a row the screen cut off is not answered for');
});

test('a bracket the engine never closed does not swallow the name after it', () => {
	assert.equal(plain("[Level 41 Boatman's Manual & 1 > [@] Crow Coin"), 'level41boatmansmanual1crowcoin');
	assert.equal(plain('[Level 4] Seashell Deco'), 'seashelldeco');
});

test('a shot that is already only the window loses no row to the cropping', () => {
	// What goes is the litter round the edge -- half a line of glyphs the
	// foot of the shot cut through -- and never a word of a row.
	for (const [key, rows] of [['level1List', 7], ['fiveToSix', 6], ['sixToSeven', 6]]) {
		assert.equal(rowsOf(shot(key), npcs).length, rows, key);
		assert.ok(windowWords(shot(key)).length >= shot(key).length * 0.85, `${key} keeps its words`);
	}
});

/* ------------------------------------------------------------------ *
 * a window in another language
 * ------------------------------------------------------------------ */

import { localized, inEnglish, dense } from '../js/barter-shot.js';

const pack = code => JSON.parse(readFileSync(new URL(`../js/lang/names.${code}.json`, import.meta.url), 'utf8'));
/** A window of rows as a client prints them: island at the left, the
 *  give and the pay to the right, one row a line. */
const windowOf = rows => rows.flatMap(([isle, give, pay], i) => {
	const y = 20 + i * 60;
	return [
		{ text: isle, x0: 10, y0: y, x1: 150, y1: y + 20 },
		{ text: give, x0: 300, y0: y, x1: 520, y1: y + 20 },
		{ text: pay, x0: 640, y0: y, x1: 860, y1: y + 20 }
	];
});
const byAt = at => npcs.find(n => n.at === at);

test('any script is compared without its accents, its tier or its spaces', () => {
	assert.equal(plain('[5단계] 고급 문양의 옷감'), '고급문양의옷감');
	assert.equal(plain("Île d'Orisha"), 'iledorisha');
	assert.equal(plain('[Stufe 5] Luxuriöser gemusterter Stoff'), 'luxuriosergemusterterstoff');
	assert.equal(tierIn('[5단계] 고급 문양의 옷감'), 5);
	assert.equal(tierIn('[Stufe 3] Rundmesser'), 3);
	assert.equal(tierIn('[+4] Panacea'), 4);
	assert.equal(dense('오리샤 섬'), true);
	assert.equal(dense('Insel Orisha'), false);
});

test('a Korean window reads against the game’s Korean names, and comes back in English', () => {
	const kr = pack('kr');
	const E = [['Orisha Island', '[Level 5] Luxury Patterned Fabric', 'Brilliant Pearl Shard'], ['Boa Island', 'Island Tree Coated Plywood', 'Rock Salt Ingot']];
	for (const r of E) for (const n of r) assert.ok(kr[n], `the pack names ${n}`);
	const words = windowOf(E.map(r => r.map(n => kr[n])));
	const rows = offersFrom(words, localized({ isles: npcs, deals }, kr)).map(inEnglish);
	assert.deepEqual(rows.filter(r => r.offer).map(r => [r.isle.at, r.offer.give, r.offer.item]), E);
	assert.equal(rows[0].isle, byAt('Orisha Island'), 'the island is the app’s own again');
});

test('a German window reads too, with the island’s name after its word for island', () => {
	const de = pack('de');
	const E = [['Orisha Island', '[Level 5] Luxury Patterned Fabric', 'Brilliant Pearl Shard']];
	const words = windowOf(E.map(r => r.map(n => de[n])));
	const rows = offersFrom(words, localized({ isles: npcs, deals }, de)).map(inEnglish);
	assert.deepEqual(rows.filter(r => r.offer).map(r => [r.isle.at, r.offer.give, r.offer.item]), E);
});

test('an English client with no pack is read exactly as before', () => {
	const t = localized({ isles: npcs, deals }, {});
	assert.equal(t.isles, npcs);
	assert.equal(t.deals, deals);
});

// Two shots of 2026-09 that read nothing at all. In the first the
// window's edge was taken from "Island" -- the second word of every
// name, whose column moves with the word before it -- and every name
// was cut in half. In the second, a single row, the icon's tall boxes
// between the two lines of writing walked the island's line down into
// "Exchanges Left" and the island was never found.
test('the window starts where the names start, not at their second word', () => {
	assert.deepEqual(said(read('nameShift')), [
		['Racid Island', '[Level 3] Skull Decorated Teacup', 'Deep Sea Memory Filled Glue'],
		['Arakil Island', '[Level 4] Old Chest with Gold Coins', 'Cox Pirates\' Artifact (Parley Expert)'],
		['Al-Naha Island', '[Level 4] Amethyst Fragment', 'Tide-Dyed Standardized Timber Square'],
		['Beiruwa Island', '[Level 4] Headless Dragon Figurine', 'Cox Pirates\' Artifact (Parley Expert)'],
		['Weita Island', '[Level 2] Urchin Spine', 'Island Tree Coated Plywood'],
		['Paratama Island', '[Level 4] Panacea', 'Great Ocean Dark Iron']
	]);
});

test('a shot of one row reads, the icon’s boxes between its lines notwithstanding', () => {
	assert.deepEqual(said(read('oneRow')), [['Padix Island', '[Level 4] Bronze Candlestick', '[Level 5] Mysterious Rock']]);
});

test('the game\u2019s own window, 2026-09-27: the islands that roll a good or coins read as what they showed, and settle layout 31\u2019s rolls', async () => {
	// Two shots of layout 31: the coin page (Ajir and Orffs paying coins)
	// and the [Level 4] -> [Level 5] page (Narvo paying its Elixir).
	const { useGame, fitsAt } = await import('../js/barter-layouts.js');
	const { candidates } = await import('../js/barter-board.js');
	const { combos } = useGame(await import('../js/barter_game.js'));
	const answers = [...read('coinRolls'), ...read('fourToFiveRolls')].filter(r => r.offer).map(r => ({ npcId: r.isle.id, give: r.offer.give, recv: r.offer.item }));
	const at = name => answers.find(a => npcs.find(n => n.id === a.npcId).at === name);
	assert.equal(at('Ajir Island').recv, 'Crow Coin');
	assert.equal(at('Orffs Island').recv, 'Crow Coin');
	assert.equal(at('Narvo Island').recv, '[Level 5] Elixir of Youth');
	const standing = candidates(combos, answers);
	assert.ok(standing.some(c => c.id === '31'), 'the readings leave layout 31 standing');
	const l31 = combos.find(c => c.id === '31');
	for (const name of ['Ajir Island', 'Orffs Island', 'Narvo Island']) {
		const a = at(name);
		assert.ok(l31.rolls[a.npcId], `${name} rolls on layout 31`);
		assert.ok(fitsAt(l31, a.npcId, a.give, a.recv), `${name}: what was read is one of its options`);
	}
});

/* ------------------------------------------------------------------ *
 * what an island pays, off its received icon
 * ------------------------------------------------------------------ */

// A real window: the rows as the reader found them and the strip of
// pixels round their received icons (fixtures/barter-paid.json).
const PAID = JSON.parse(readFileSync(new URL('./fixtures/barter-paid.json', import.meta.url), 'utf8'));
const COINS = JSON.parse(readFileSync(new URL('./fixtures/barter-paid-coins.json', import.meta.url), 'utf8'));
const paidRead = (fix, rows = fix.rows, all = []) => {
	const rgb = Buffer.from(fix.rgb, 'base64'), data = new Uint8ClampedArray(fix.w * fix.h * 4);
	for (let i = 0; i < fix.w * fix.h; i++) { data.set(rgb.subarray(i * 3, i * 3 + 3), i * 4); data[i * 4 + 3] = 255; }
	const word = ([text, x0, y0, x1, y1]) => ({ text, x0, y0, x1, y1 });
	const live = rows.map(r => ({ isle: { id: r.isle }, offer: { npcId: r.isle, give: r.give, item: r.item, recvMin: r.recvMin, recvMax: r.recvMax }, words: r.words.map(word) }));
	return paidFrom({ data, width: fix.w, height: fix.h }, fix.words.map(word), live, fix.scale, all);
};
const sure = read => new Map([...read].filter(([, x]) => x.n > 0).map(([id, x]) => [id, x]));
const paidShot = (rows = PAID.rows) => new Map([...sure(paidRead(PAID, rows))].map(([id, x]) => [id, x.n]));

test('the figure on a received icon is what an island paying a range pays, and one paying a fixed count is not read', () => {
	// Two islands paying 25-50 Cox seals, showing 25 and 34; one paying
	// 1-2 timber, showing 2; three paying one thing, read for nothing.
	assert.deepEqual(Object.fromEntries(paidShot()), { 58946: 25, 58947: 34, 58970: 2 });
});

test('a figure the island cannot pay is not taken, however plainly it reads', () => {
	// The 2 on the timber island, were its range 3-5: misread, or the
	// wrong exchange picked for the row. Left for the checklist to ask.
	const rows = PAID.rows.map(r => (r.isle === 58970 ? { ...r, recvMin: 3, recvMax: 5 } : r));
	const read = paidShot(rows);
	assert.equal(read.has(58970), false);
	// Its icon is still found, for the dialog to show it.
	assert.ok(paidRead(PAID, rows).get(58970).icon.side > 30);
	assert.equal(read.get(58946), 25);
});

test('a coin island dealing one good two ways is told apart by its figure: the exchange is the one whose range holds it', () => {
	// Rickun, Pakio and Haran read as their 90-200 and 175-325 exchanges,
	// and show 385, 426 and 400: their 360-440 twins, with the same words.
	const read = sure(paidRead(COINS, COINS.rows, deals));
	assert.deepEqual(Object.fromEntries([...read].map(([id, x]) => [id, [x.n, x.deal.recvMin, x.deal.recvMax]])),
		{ 50819: [385, 360, 440], 50826: [405, 360, 440], 50817: [426, 360, 440], 50814: [400, 360, 440], 50827: [363, 360, 440] });
	// Without the tables to find the twins in, those three are not taken.
	assert.deepEqual([...sure(paidRead(COINS)).keys()].sort(), [50826, 50827]);
});

// The app's own icons for those goods (fixtures/barter-icons.json), as
// the icon bank holds them: the received icon is a second witness.
const ICONS = JSON.parse(readFileSync(new URL('./fixtures/barter-icons.json', import.meta.url), 'utf8'));
const iconBank = Object.entries(ICONS.icons).map(([name, b64]) => bankEntry(name, new Uint8ClampedArray(Buffer.from(b64, 'base64')), ICONS.side, ICONS.side));
const iconRead = rows => {
	const rgb = Buffer.from(PAID.rgb, 'base64'), data = new Uint8ClampedArray(PAID.w * PAID.h * 4);
	for (let i = 0; i < PAID.w * PAID.h; i++) { data.set(rgb.subarray(i * 3, i * 3 + 3), i * 4); data[i * 4 + 3] = 255; }
	const word = ([text, x0, y0, x1, y1]) => ({ text, x0, y0, x1, y1 });
	return byIcon({ data, width: PAID.w, height: PAID.h }, PAID.words.map(word), rows, PAID.scale, iconBank);
};
const asRead = r => ({ isle: { id: r.isle }, offer: { npcId: r.isle, give: r.give, item: r.item, recvMin: r.recvMin, recvMax: r.recvMax }, words: r.words.map(([text, x0, y0, x1, y1]) => ({ text, x0, y0, x1, y1 })), near: [] });

test('the received icon settles a row the words could not, and sends back one whose words it contradicts', () => {
	const rows = PAID.rows.map(asRead);
	const weed = rows.findIndex(r => r.offer.item === 'Seaweed Stalk');
	const pearl = { ...rows[weed].offer, item: 'Pure Pearl Crystal' };
	// Words unsure between Seaweed Stalk and Pure Pearl Crystal: the icon is the stalk.
	const unsure = rows.map((r, i) => (i === weed ? { ...r, offer: null, near: [{ deal: pearl }, { deal: r.offer }] } : r));
	assert.equal(iconRead(unsure)[weed].offer.item, 'Seaweed Stalk');
	// Words sure of the pearl, the icon a stalk: the player is asked.
	const wrong = rows.map((r, i) => (i === weed ? { ...r, offer: pearl, near: [{ deal: pearl }, { deal: r.offer }] } : r));
	const back = iconRead(wrong)[weed];
	assert.equal(back.offer, null);
	assert.match(back.why, /icon/);
	// Words and icon agreeing: left as read. And an icon that is not
	// clear (a Cox seal scores no better than a Crow Coin) says nothing.
	const right = rows.map((r, i) => (i === weed ? { ...r, near: [{ deal: r.offer }, { deal: pearl }] } : r));
	assert.equal(iconRead(right)[weed].offer.item, 'Seaweed Stalk');
	const seal = rows.findIndex(r => r.offer.item === 'Cox Pirates Extermination Seal');
	const coin = { ...rows[seal].offer, item: 'Crow Coin' };
	const vague = rows.map((r, i) => (i === seal ? { ...r, offer: coin, near: [{ deal: coin }, { deal: r.offer }] } : r));
	assert.equal(iconRead(vague)[seal].offer.item, 'Crow Coin');
});
