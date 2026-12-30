# Changelog

What arrived between one version of this app and the next, written for
someone who has been away. The same notes are in the app itself, under
**Menu → What's new** — this file is generated from them by
`node tools/build-changelog.mjs`, so the two cannot drift apart.

## 1.7.6 — The hold you will really have

*2026-12-29*

Two players compared the hold the app showed with the one they had, and the two did not match. They were right, and each case was reproduced before it was fixed.

### Asked for by you

Two players wrote in on the same day, both about the hold.

- **ccjmne** — *“Stuff we load isn't shown, stuff we haven't loaded is”* Saw that the hold was wrong for the stops ahead, and right after casting off. Both are fixed.
- **Liara** — *“It would be good if it is possible to say how many items it will actually trade to per trade.”* Added up a whole route by hand and found the goods the Map had added on its own. The three points of that report are fixed, and you can now choose 2 or 3.

### The hold at every stop

![In the hold, opened four stops ahead: before, what is aboard now; after, what will be aboard by then](docs/media/small/the-hold-at-every-stop.png)

- Open any stop of a run: *In the hold* now counts every stop before it, with what each one loads, trades and leaves ashore. It used to skip them.
- Islands ahead count for the least they pay. Say that one paid more, and the stops after it follow.
- At *Cast off* the whole load is aboard, even if you did not tick the goods at the wharf.

### Your own routes on the Map

![Three stops of a route on the Map, before and after: 13,750 LT at the wharf becomes 14,770, an island lets you choose 2 or 3, and a good is marked as not aboard](docs/media/small/the-hold-on-the-map.png)

- *hold after* counts the crew and the gear with the goods, as the game and the Barter tab do. It used to count the goods alone.
- No good is added on its own any more: a stop that needs one you have not picked up says so.
- Where an island pays 2-3, choose 2 or 3. Until you do, it counts 2.

## 1.7.5 — Yours first, and plans that make sense

*2026-12-29*

The last check made sure the figures were right. This one asked of each piece of advice: is it useful, can it be done, and do you not have it already?

### Asked for by you

Two players asked for the same thing a month apart, and one of them kept saying what still looked wrong.

- **ccjmne** — *“it'd be nice to not have to have these down in two separate runs”* Wanted a surplus used and the rest bought in one run, and was still told to get Rock Salt Ingot and Island Tree Coated Plywood for a Caravel already built. Both are fixed.
- **GodSpeedGT** — *“how would you set it to choose land goods when available and purchase if out of stock?”* Asked for it first, in November. It is now how every run starts.

### Yours first, then bought

![The same board before and after: everything bought and 1.06 billion silver, then two goods taken from storage and 1.57 billion](docs/media/small/yours-first.png)

- Land goods come from your storage first, and only what is missing is bought. To buy them all, or to use only what you hold, change *land goods* under *How to sail it*.
- On this board the Market had no Ground Bird Meat, and 804 lay in storage. One chain more, and 1.57 billion silver instead of 1.06.

### Do you have it?

![Builds before: 40 things short. After: the question about the Caravel, and 17 things short once it is answered](docs/media/small/do-you-have-it.png)

- You sail a ship or use a part that your inventory does not have, and a build makes another one: Builds now asks, and nothing is added without your answer. This list went from 40 things to 17.
- A part two builds need is counted once, and sailor certificates are asked for only where no hired sailor fits.

### Days you can believe

![The head of the plan in To Get: before, Done in 52 days; after, 25 days for what can be counted, and the list of what is not](docs/media/small/what-the-days-count.png)

- To Get says what its days leave out: drops with no known rate, goods the Market does not list, silver you do not have yet, ships still to build and parts to enhance.
- The Crow Coins your barters pay are counted. What sea monsters drop and the lists hardly ever show is a hunt, not months of refreshes.

### Runs

- A material run never gives a material you want for another one you want, and never asks you to buy what the Market does not list. When it has nothing to do, it says why.
- A quest is handed in after its hunt and after its barters, never before.
- No first call back at the wharf you sail from. The first voucher is drawn before casting off, so its two hours run while you sail.

### Fixes

- Quest rewards in To Get, trades in a refill, trades per good and counts of things are the right ones.
- Ticking a box at the wharf no longer closes the orders you had open.
- When your save comes in from another device, the first click no longer clears the board you had picked.

## 1.7.4 — Your bag, and a full check

*2026-12-28*

A player wrote that there were still a lot of bugs, and it was true. The whole app was checked, and more than twenty runs were sailed in it from the plan to the record, on the saves of nine players; every problem found was reproduced before it was fixed.

### Asked for by you

Four players: one sent four reports in a day, one came back to a run the app would not go on with, and two asked for what it could not do yet.

- **ccjmne** — *“it seems it's intent on dropping stuff at Velia all the time, and I would rather stick with everything barter-related in the Iliya storage”* Asked to keep everything at Iliya, was told to buy what the Market does not sell, was asked about Narvo before it opened, saw *nothing to hand over* beside five chests in storage, and found the bag never used. All of it is fixed.
- **lutta2** — *“running into this screen when restarting the app, any idea how to resume this?”* Reopened the app to a run it no longer took as under way, only as one to record. A run now goes on across the daily refill when the board is kept.
- **Liara** — *“I can't see when my hold would be overfull”* Makes their own way on the map and could not see where the hold would be overfull, nor leave goods at a wharf and pick them up later. Both can be done now, and a route file from an older version gives you back the stops you put in.
- **LightYagami** — *“it says 7 days with quest I don't wanna do”* Got *7 days* from To Get, counted with quests they do not run. You choose the quests now, and the days follow.

### Your bag

![Two wharf calls of one run: at the first a figurine goes into the bag, at the second it comes back aboard](docs/media/small/the-bag-at-a-wharf.png)

- With a bag set up, a run moves goods between the hold and the bag at any wharf: what the islands ahead take comes out, what the hold is in the way of goes in, and a storage wharf takes or buys goods straight out of it. On a test board: the same silver in 5.3 hours instead of 6.1, two sails home fewer.

### Climbs that fit your hold

![The same board on a small ship, before and after: 500 million in six trips, then 660 million in four](docs/media/small/a-hold-sized-run.png)

- A climb is asked for as far as your hold carries it. A small ship used to fill up half-way, and climbs worth taking looked worth nothing. Tried again on days you sailed: stock runs fill about 16 % more.
- One of these boards, one ship: 500 million silver became 660 million, in four trips instead of six.

### Go on with a run

![The notice over a run left under way: before, only Record it and let it go; after, Go on with it comes first](docs/media/small/go-on-with-it.png)

- A run whose plan changed under it has a *Go on with it* button, not only record or drop. Undoing a record brings the run back with its stops ticked.

### It says what it is working out

![The top of the page during a search: before, a thin line of light; after, a notice saying Searching for the best runs](docs/media/small/said-while-it-works.png)

- Every calculation is said in words at the top of the page for as long as it lasts, and how far it has got when there are several.
- A run still being worked out is drawn faded until its figures are final.
- The page no longer freezes. Long searches are made in the background; with chains ticked by hand, every press at sea could hold it for six seconds.

### Your own route on the map

![A route plotted by hand on the map: each stop with its trade, 21 goods left at a wharf, five picked up at a later call, and the hold after each](docs/media/small/your-own-route.png)

- On a route you plot yourself, set the trade at each island and how many times. The hold is shown after every stop that moves goods, and the stops where it is overfull are named above the list.
- At a wharf you put in yourself, *Leave or pick up goods*: goods left at one call and taken back at a later one are counted out of the hold in between.

### Choose your quests in To Get

- Under *Ways you are willing to use*, tick the quests you run. The plan counts those only.

### Runs

- Another goal, climb or harbour chosen, and the chains of the new plan are ticked, not what was left of the old one.
- Fewer trades than planned, or an island passed by: the stops ahead follow what is really aboard. A run ends at a wharf, unloaded.
- Under sail, one Undo takes back a stop with its goods, an island passed by stays passed by after a reload, and a stop ticked late neither makes nor loses goods. Putting everything back takes back the rewards of quests handed in too.

### Fixes

- Goods loaded at cast-off and then traded are no longer taken from storage twice and left in the hold as goods you do not have.
- A session in use is renewed instead of ending after 30 days without a word; a sign-out shows in red until you sign in again; a profile other than *Main* says it is not synced.
- Sync no longer stops after *Show me around* or on a save the server cannot read, and no longer asks which copy to keep when both are the same.
- To Get no longer sends you to the Central Market for goods no one lists and no one ever sold.
- The material run under way, the rolls count and the Special Barter gauge keep going across the refill and past 60 runs; Undo is no longer stuck on *Changed your profile*; a run recorded after a new board is read stays on its own board.
- The same ticks lay the same run whatever was ticked before; a climb the hold’s slots shut out says so; a hold too heavy to sail leaves its heaviest goods at the harbour first; a call that is there for an extra unit says what to leave.
- Choosing a way of sailing ticks its chains when none are ticked; a Silver card that sails nothing says your floors keep everything back.
- Two guild weeklies join the Map’s errands; To Get counts weeklies by the Thursday reset; the sail clock goes past 40 stops; a saved route keeps its calls; a paused build keeps its pace. Your timed speed, ration drain and reset times follow you to your other devices.
- The storage you pick under *Finish the run at* is the only one a run calls at, besides where it loads. Runs that keep to it are about 2 % longer for the same silver.
- A run under way when the daily refill passes is still the run on screen, as long as the board is kept. It used to be offered back only to be recorded.
- A material run buys only what the Market lists, and never trades one material you want for another.
- The material list asks only for islands your barter count has opened, on every layout still possible: no Narvo before 1,000 barters.
- A trade whose goods your stock target keeps says *your floor keeps them*, not *nothing to hand over*.

## 1.7.3 — Loads you trade, supplies in time

*2026-12-22*

One sailed run showed it all: goods loaded twice and islands cut to two trades, supplies picked up hours before their hand-in, a sail clock stuck at a quest stop. Each fix was replayed on the runs sailors sent the server since mid-November.

### Asked for by you

Three players: one caught the Parley going wrong, one a board the app kept too long, one a run that kept sailing home.

- **ShakeNBake** — *“I've been doing crow coin run and ending up w/less parley than the tracker would suggest after the margoria barters”* Saw more Parley left in the app than in game after the Margoria Crow Coin islands, and asked to set the hold right during a run. Each stop costs its own exchange now, and the hold opens from the cockpit.
- **Asteli** — *“The app does not have resplendent obsidian as an option for Eveto Island”* Came back after two months to an app still on the board of their last run, so Eveto offered only that layout’s exchange. A board a week old is put down now.
- **LightYagami** — *“why is it always letting me go back to port epheria”* Asked why their runs kept sailing back to Port Epheria. Routes are now tried stop by stop before you get them: on their day, eleven calls there became six, with a sale at Iliya on the way.

### Goods aboard are not loaded again

![The same run with five Stolen Pirate Daggers ticked aboard: before, Hakoven and Lema trade twice in a full hold and the Daggers are loaded again at Iliya; after, both trade five times](docs/media/small/aboard-not-again.png)

**Before:** Goods ticked aboard from an earlier list could be loaded a second time at a later call. The hold filled, and islands further on traded twice instead of five times: goods loaded, two traded, the rest brought back.

- What is aboard comes off every load of the run, not only the first.
- When more is aboard than the run starts with, the run is also laid again from the hold as it is, and the better of the two is kept.
- Replayed on 318 real days with goods ticked aboard early: units loaded and brought back went from 1,988 to none, ticked climbs left short from 213 to 32.

### Supplies delivered in time

![Before: the Oquilla’s Eye and Tinberra supplies handed in with no pick-up on the way; after: picked up at Iliya and Velia shortly before, with the time they keep](docs/media/small/supplies-in-time.png)

**Before:** Croix’s and Dario’s supplies keep an hour, Rovinia’s 23 minutes. A run took them as it set out and handed them in hours later, once they had spoiled.

- They are picked up at the last call near the giver before the hand-in, and the pick-up says how long they keep.
- Dario’s supplies for Oquilla’s Eye are picked up only once Croix’s are handed in to him, as the game gives them.
- A run that cannot make the time leaves the quest out and says why.
- On 134 real days with quests on, 74 of 171 supply pick-ups would have spoiled; none does now.

### Shorter routes

- Before a run is handed to you, each stop, and two or three together, is tried in every other place, wharf calls too; two calls in a row at one wharf become one.
- An island beside a wharf the run calls at anyway is traded at that call: Priko, next to the Iliya wharf, no longer waits for a later trip.
- A run edited by hand, or with goods aboard, is laid from the whole plan as well, and never earns less for the shorter way.
- Replayed on 1,513 plans from real days: 2,878 hours of sailing became 2,598, none got longer, and the plans with more than ten minutes to save went from 264 to one.

### Saw a Special Barter? Say so under sail

![The Special Barter gauge in the cockpit, before and with the I saw one button](docs/media/small/special-seen.png)

The gauge in the cockpit, at a glance, in full view and on the Map, has an *I saw one* button. Signed in, it reports the Special Barter; without an account, it starts the gauge again. The stops ticked so far count as its barters.

### The barter reader

- Each row is checked by its icon as well as its words: a clear icon settles a row the words were unsure of, and a row whose icon disagrees is left for you to pick.
- An island with two exchanges that look alike, Crow Coins at 90–200 and at 360–440, lists both with what they pay, and the figure read or typed picks the right one.
- The paid range is written beside the field instead of cut off inside it.

### Fixes

- Crow Coin trades were charged the Parley of a trade for goods, about a third short, so more Parley showed left than the game had. Each stop costs its own exchange now.
- Under sail, *In the hold* opens the hold: a good loaded short or left ashore is set right from the stop.
- A board read a week ago or more, or taken from a run that old, is no longer taken for today’s: every layout is open again, and each island offers all it can show.
- The sail clock stayed on *Arrived* after a quest stop and stopped for the rest of the run: a tick looked its stop up in the run laid again on screen, not in the one being sailed.

## 1.7.2 — A gauge for the Special Barter

*2026-11-27*

The game says only that the more barters you complete, the likelier a Special Barter becomes. The app now counts the barters you record since the last one into one pool, each kind weighed by the counts the community gathered on its Discord, and marks the zone where they saw it come. Signed in, you report the one that comes, and the Community tab adds the reports up into the fleet’s own table.

### Asked for by you

Three players: one whose counts the gauge stands on, one who asked for the put-away, one who showed a stock run sailed the long way round.

- **RENGEREL** — Counted, barter by barter, how many of each kind came before a Special Barter, and shared the table on the community’s Discord. The gauge weighs each kind by those counts.
- **ShakeNBake** — *“A button that condenses split storage between bags and a single storage city to only the storage.”* Asked for the dailies’ rewards to go from the bags to the storage in one click, as in the game. The put-away does that, and for the ship’s hold too.
- **GodSpeedGT** — *“Serca and Randis being right next to each other it seems odd to be routing over to ephde in between?”* Showed a stock run that sailed from Serca over to Ephde Rune and back to Randis, next door to Serca. It is laid the short way now: the same stock in about a third less time.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### A gauge for the Special Barter

![The Parley step in 1.7.1, and in 1.7.2 with the Special Barter gauge at 70%](docs/media/small/special-barter.png)

**Before:** The app did not follow the Special Barter: when the next one might come was yours to count.

- Beside the Parley, say once when the last one came: the barters recorded since then fill the gauge, and it says about how many more it takes.
- Each kind weighs what the community’s counts say: a Level 6 → 7 about twelve land goods → Level 1, and a Level 4 good traded for a [Great Ocean] one apart from one traded for a plain [Level 5].
- In the cockpit the gauge moves with each stop ticked, and the stop where it enters the zone says to watch for the message.

### Each kind of barter counted

![The Special Barter window: the gauge at 70%, the barters recorded kind by kind, and what one is worth](docs/media/small/special-barter-details.png)

*Details* lists the barters recorded since the last one, kind by kind, with what one is worth. Barters made without the app can be added by hand, and the date can be changed.

### The fleet’s table

![The Community tab: the community’s counts for each kind, and the fleet’s column waiting for its first reports](docs/media/small/special-barter-fleet.png)

Signed in, press *A Special Barter came — report it* when one comes: the barters it took go to *The fleet in numbers* on the Community tab, counts only, and the gauge starts again. The weights are the counts the community gathered on its Discord, and the reports refine them.

### Put it all away

![The Inventory’s Where everything is, the character bag left unticked in its bar, then the same bar on the Plan, the Quests and the Barter tab’s results](docs/media/small/put-away.png)

**Before:** Rewards logged from the dailies or a run landed in the bags, and taking them to a storage meant raising the storage’s count and lowering the total, item by item.

- On the Inventory, **Where everything is** shows a card a place: the bags, the character bag and the ship’s hold first, then every storage, with what each holds.
- Choose a storage once, and **Put away** notes what is carried there in one click; untick a place in the bar to leave it where it is, or use a card’s own button for that place alone. The totals do not change, and one Undo takes it back.
- The same bar shows on the Plan, the Quests and the Barter tab’s results whenever something is carried.

### Stock runs the short way

![The same stock run before and after: Serca, Ephde Rune, Randis in 22 km, then Ephde Rune, Staren, Serca, Randis in 14 km](docs/media/small/stock-run-order.png)

**Before:** A stock run that buys its land goods could be laid the long way round: Serca, then Ephde Rune across the water, then back to Randis beside Serca.

**Now:** It is laid the short way now, for the same stock: on this run 14 km instead of 22. Every run the app proposes is also checked at the end for a shorter order that brings in and fills no less and costs no more, quests or none.

### Fixes

- Pasting a screenshot into an open reader, and *Read more* after a barter window is read, work again: since 1.7.1 both stopped on an error.
- A chain greyed for want of its land good on the Central Market, when you keep enough of it, now says which order to change: *land goods* set to *from my storage*. The old line looked like a button and was not one.

## 1.7.1 — Shorter runs, and a stock of your own

*2026-11-25*

When two runs bring in the same, the app lays the one that leaves fewer of your quests out, then the shorter, and moves the islands round the quest stops so the ship stops doubling back. What a run earns still comes first. Goods are loaded at the call home before the island that takes them, not all at the start. A stock day keeps a number of each good of your own and can take the Crow Coin trades worth it. Lyngbakr’s parts trade for Tidal Black Stones, and the page is lighter and its heaviest searches faster. The goal step speaks the game’s words, and a run that comes to nothing says why.

### Asked for by you

Four players: two showed a run that sailed longer or heavier than it had to, and two asked for a stock day that does more.

- **Lufance** — Asked why his run sailed two climbs on separate trips from Iliya for the same silver. Of two runs that earn alike, the shorter is laid now.
- **GodSpeedGT** — Showed four Masts riding to the end of his run, and goods loaded at the start for an island twenty stops on. What an island pays past the count is left at the next storage call now, and goods are loaded at the last call home before the island that takes them.
- **Theophilos** — Asked for a target for each good, not only for each level: a stock of two Level 5 goods, and the rest of the level climbed. Each good can keep its own number now.
- **Oni** — Asked for the stock and the Crow Coins in one run: the coin trades worth their Parley first, the rest of the bar to the stock. A stock day can take them now.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### Shorter runs, your quests on the way

![The same board in 1.7.0 and in 1.7.1: the run that brings in the same 687.7m, seventeen minutes shorter](docs/media/small/same-silver-shorter.png)

**Before:** Of two runs that brought in the same, either could be laid, the longer one too, and goods for the end of a run were all loaded at its start.

- Of two runs that bring in the same, the one that leaves out fewer of the quests you picked is laid, then the shorter. What a run earns still comes first.
- The islands are moved round the quest stops: a run no longer sails home past a quest giver and comes back for the quest.
- A run calls at a quest giver once, fetching the quest needed soonest first. A quest stop in a harbour fills the rations, so no supply call follows it.
- What an island pays past the planned count is left at the next storage call instead of riding to the end of the run.
- On a stock day, of two runs that fill alike, the one that leaves fewer quests out comes before the one that buys a little less.
- A good from your storage that an island twenty stops on takes is loaded at the last call home before that island, not at the start, as long as the run loses nothing for it.
- A good bought at the Market for a later trip is bought before casting off and left in the storage at your harbour: the load list says so, and its tick puts it in the storage, not the hold. The trip it is for loads it on the way.

### The goal step in the game’s words

![The ladder in 1.7.0 and in 1.7.1: Level 5 T5, traded up, stock](docs/media/small/game-words.png)

**Before:** The goal step spoke the app’s own words: *Where today ends*, *climbs on*, *kept*.

**Now:** It is called *Your goal* now. Each level reads the game’s name and the players’ one, *Level 5 T5*; under it, *traded up*, *stock* or *sold*; and a stock level counts the exchanges *unlocked* at your *Total Barters*.

### A keep for each good

![Level 5 in 1.7.0, and in 1.7.1 with a keep of 12 and 8 on two goods](docs/media/small/a-keep-each.png)

**Before:** A stock target was one number for every good of a level.

**Now:** Each good can keep its own number: open a level under *Your goal* and type it under the good. Blank, it keeps the level’s.

### A stock and Crow Coins on one day

![A stock day in 1.7.0, and in 1.7.1 with the coin trades paying at least 100 a trade](docs/media/small/stock-and-coins.png)

**Before:** A stock day took no Crow Coins: coins were a day of their own.

**Now:** *And the Crow Coin trades paying at least*, under the ladder on a stock day: those trades come first, the rest of the Parley goes to the stock, and only goods over their target are cashed.

### The app says why

![A run that sells nothing, in 1.7.0 and in 1.7.1](docs/media/small/saying-why.png)

**Before:** A tile with nothing on it said only that: *no chain ticked sells*, *pick a chain*.

**Now:** A tile that comes to nothing names what stopped it and what to change: a hold too heavy for a fast pace, a chain cut short, a wharf that sells nothing, a climb that ends below where it sells, no stock target set, or no coin chain ticked. A greyed button says what it waits for, and To Get tells a price not fetched yet from a good no shop sells.

### Tidal Black Stones

At the Crow Coin exchanger, Lyngbakr’s parts trade for Tidal Black Stones: 8 for a Bone, 12 for a Scale, 20 for a Fluid. To Get lists the exchange as a way to get them.

### Fixes

- The Map keeps every call of a long run: past sixteen it dropped the last ones.
- The Map’s island rows are rows again: since 1.7.0 each drew as a small handle with its text spilling out.
- At a stop, the Parley box has room for seven figures.
- *All done…* stays where it is while its row is open: *Abandon* no longer slides under the pointer.
- Tabbing out of a quantity keeps the keyboard on the row, and changing the language redraws the top bar.
- The Ship tab’s advice fits the hull: a Caravel no longer gets the Carrack’s parts path.
- A price from the Central Market says so: in *What it costs*, every silver price read *Falasi vendor*.
- The Plan counts the units covered as the Builds card does, the build picker files the Caravel’s and Galleass’s green parts under Parts, and To Get names a drop source once.
- The heaviest stock days are searched about a third faster, the runs the same.
- The page loads 274 KB less at first: the release notes and the screenshot readers come when they are opened.

## 1.7.0 — What you asked for on the server

*2026-11-19*

A month of your messages on the server and in the box, and what they changed. A run you edit by hand keeps the plan it had found; a run can load at one port and end at another; a quest given by someone else is picked up on the way; the stops you plot on the Map move by hand and can sit at a wharf or a habitat; a coin day can leave out the trades that pay too few Crow Coins. The Barter tab reads as steps, and a phone takes your barter count again.

### Asked for by you

A month of questions, reports and wishes on the server and in the box: each of these is in this release because one of you wrote it down.

- **Liara** — Asked for five things in one message: the goods loaded at one port and the run ended at another, where to pick the quests up, the Map’s stops dragged up or down, and a stop at a habitat or a wharf. All five are in.
- **Simple maid** — Showed a run that loaded goods only to drop them a few stops later: a plan no longer loads what it brings back unused, and keeps itself while you tick the load list.
- **Aku** — Could not set the barter count or the level on a phone: an invisible touch zone lay over both fields. A tap reaches them again.
- **Final** — Put Kemeren’s question about Crow Coin trades in one line, *at least X crow coins per trade as a setting*: it is one now, on a coin day.
- **Kemeren** — Pasted thirteen pages of the barter window and found what the readers dropped: the second picture, the doubled island, a wreck cut to *Shipwrecked*, and three storage materials in two lights.
- **Nerlion** — Asked for a stock filled from the end: the high targets met first, and the low stock what is left below once they are.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### A chain taken off keeps the plan

![The same day in 1.6.0 and in 1.7.0, one chain taken off by hand: the silver the run brings in each](docs/media/small/a-chain-off.png)

**Before:** Taking a chain off the plan laid the whole run again from nothing, and the run could come back hundreds of millions poorer than the plan it was cut from.

**Now:** The run is now laid twice, afresh and from the plan already found with the chain left out, and the better of the two is kept. On 1,285 of your days kept by the study, taking one chain off now brings 5 % more silver and 8 % more stock than before.

### Quests picked up on the way

![A run from Iliya with a stop at Velia to pick up the delivery quests, handed in later at Baremi and Narvo](docs/media/small/quests-picked-up.png)

**Before:** A run handed in the quests on its way but took it that you had them already: nothing said where they were given.

**Now:** A quest given by someone other than whoever takes it in is picked up on the run: at a stop the run makes anyway, else at a stop of its own before the hand-in. It is on the sailing plan and on the Map, ticked as *Picked up*, and pays nothing until it is handed in.

### Your own stops on the Map

![A route on the Map: a stop dragged down the list, and a stop added at a wharf](docs/media/small/stops-by-hand.gif)

**Before:** A route on the Map sailed its stops in the order they were clicked, and a stop could only be a barterer.

**Now:** On a route you plot on the Map, drag a stop up or down the list by its handle, or move it with the arrow keys, and add a stop at a wharf or a habitat, picked from a list. Your stops are kept with the route, and stay when you change its islands.

### The Barter tab, step by step

![The Barter tab in 1.6.0 and in 1.7.0](docs/media/small/barter-steps.png)

The Barter tab is laid out as steps taken in order, and *Next* takes you to the next one; the chains open in a sheet of their own, the route reads as a list, and the tabs fit on one row.

### Load at one port, end at another

![One home port in 1.6.0; in 1.7.0, where the goods are loaded and where the run ends](docs/media/small/two-ports.png)

**Before:** A run had one home port: it loaded from that storage and came back to it.

**Now:** **Two ports.** *Load the goods at* is the port whose storage the run loads from, *Finish the run at* the storage it ends at: Iliya’s goods, and a run that ends at home in Velia.

### A floor of Crow Coins a trade

![A coin day in 1.6.0, and in 1.7.0 with a floor of 120 coins a trade: one chain fewer](docs/media/small/a-coin-floor.png)

**Before:** A coin day took every coin trade on the board, however few coins it paid.

**Now:** **A floor of Crow Coins.** On a coin day, *coins a trade, at least*: a trade paying fewer Crow Coins than that is left off the run.

### What each day does with the stock

![The goal step in 1.6.0, and in 1.7.0 with the table of what each day does](docs/media/small/which-day.png)

**The goal step says what each day does with the stock.** The silver card keeps and fills a floor of each level, the stock card fills a target of every good and sells nothing, and a *Which day is which?* table under the cards puts the three side by side. A floor reads *keep 10 each* and *10 of each [Level 1] good*, since *keeping 10 of Level 1* read as a total. Under a floored level, how many goods sit under the floor and how many stand above it; under a stock level, how many of the exchanges paying it your barter count opens.

### A stock filled from the top

![A stock day in 1.6.0, and in 1.7.0 with the choice to fill from the bottom or from the top](docs/media/small/filled-from-the-top.png)

**A stock filled from the top.** Beside the stock run’s aim, *from the bottom* or *from the top*. From the top, a lower level’s target holds as a floor only once every targeted level above it is full, so its goods climb freely until then: with the 1:2 and 1:3 rolls, the order that fills [Level 4] and [Level 5] first.

### Every good of a level

![The ladder in 1.6.0, and in 1.7.0 every good held at Level 4](docs/media/small/a-level-held.png)

Under each level of the ladder, the count held opens every good of that level: its icon, how many you hold, a bar to the keep number, and how many are short or spare.

### Reward counted already

![A quest row in 1.6.0, and in 1.7.0 with reward counted already](docs/media/small/reward-counted.png)

**A quest finished whose reward is in the storage already:** *reward counted already*, on the row and on the batch, ticks the quest and adds nothing to the stock.

### Fixes from your reports

- Ticking the load list no longer throws the plan away and lays another, and a plan no longer loads goods it brings back unused.
- A page reloaded while you load keeps the plan it had found.
- A good handed over partway up a chain stays on the load list once it is aboard.
- On a phone, the barter count and the barter level take a tap again.
- **The bag.** A run laid by the new planner said nothing went into the bag, whatever it carried; what goes into the bag is said again.

### The screenshot readers

Several pictures at once, and a row the reader is not sure of is asked, never guessed.

- **The barter window reader** says which two names it could not tell apart — Supreme Bear Hide from Supreme Boar Hide — and the warning gives way to *yours* once you have picked; a row read as an island another row of the same picture already is stays apart and unticked; and when no layout in the book fits what was read, the chains step offers *Sail what you saw*.
- **The storage reader** tells one drawing in two lights apart — Tide-Dyed and Deep Tide-Dyed Standardized Timber Square, Cobalt and Jade Coral Ingot, Island Tree Coated Plywood plain and Enhanced — by the square’s light against the screenshot’s own dimming, where it threw the three away as ties; and a second storage screenshot pasted adds to the first instead of starting over.
- A screenshot pasted at the Inventory or the Ship tab, with no dialog open, opens its reader with the picture in hand, as a paste at the Barter tab does: several pictures at once, for the readers that take them.
- A screenshot pasted while another is being read is read after it, in every reader: a second paste a moment after the first cut the first one’s reading short, and only the last paste was in the table.
- The paste zones say which browsers paste several screenshots at once: Chrome, Edge, Opera and the other Chromium browsers hand over every file copied, Firefox one a paste — drop or choose the files there.
- A row whose name the column cut to a word several islands share — *Shipwrecked* opens five wrecks — went under the row above, whose offer it muddled. It is a row of its own now, and it asks: which island, from the ones that begin so. A name read only nearly — a letter off — is shown as read but left unticked until you confirm it. The reader guesses no island.

### After the release, from your reports

Liara tried 1.7.0 the evening it came out and wrote back what was still missing and what broke. Here is what that changed.

- **Set out from one port, load at another.** *Set out from* comes before *Load the goods at*: the quests of the port you set out from are taken before casting off, the sail to the goods counts in the run’s time and comes off the hours you give, and the Map starts where you set out.
- A hunt given and handed in at Proix, *Wanted: Cox Scouts in Disguise*, is picked up before its grounds, at a stop of its own when the run does not start in Velia.
- On the Map, a wharf or a habitat clicked opens a card with *Add stop*, and a barterer’s card offers the wharf of its island, which its pin covers.
- A stop of your own on the Map stays between the islands it was put between when an island before it is taken off.
- Goods aboard past what the hull moves under no longer stop the run: the surplus is put in the harbour’s storage before casting off, for the run to load again. Left aboard, the ship never sailed and every ticked chain read *nothing left to hand over*.
- On a narrow screen, the handle that moves a stop is larger and easier to see.

## 1.6.0 — A new run planner

*2026-10-20*

The classic planner built a run chain by chain, each climb judged on its own, and read the board again at every tick. The new one searches: it lays a run trip by trip, then takes islands out and puts them back a thousand ways, sailing every candidate by the game’s rules — the hold’s weight and slots, the seven storages, rations and refills, Parley and vouchers, your own rules — and keeps the run that earns most an hour. It is the planner the Barter tab lays runs with from today.

### Asked for by you

The routes you questioned on the server are what the new planner was built against.

- **Nescapo** — Found a run that loaded less than the hold could take: a [Level 7] left aboard from the last run, which the wharf call that sells it now says, with the tick to hand.
- **Count** — Showed a run carrying goods one stop past where they could have been dropped, and a page refreshed on the Map that forgot its run; the planner weighs what it carries at every leg, and the chart keeps the run.
- **GriefLZ** — Three runs that sailed past the island on the way, took goods out of storage only to put them back, or climbed to Hakoven with two things aboard: the rules every run is now judged by.
- **Kemeren** — Asked why a run went to Hakoven, back to Iliya and west to Padix to bring five [Level 5] to Arehaza, and whether the tool could keep a stockpile: a run is now judged whole, as sailed, and the floor you keep is what a climb makes first.
- **Asteli** — Reported the otter weekly’s reward shown as 31 Seaweed Stalk where the game gives 45: To Get says the reward as given, with the part the plan needs beside it.
- **ledrain** — A coin day’s short trip wrote off the second island taking his Solidified Lava as having nothing to hand over, beside forty-nine in storage; and asked for the Panokseon’s skin, which the app said did not exist.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### A run searched, not assembled

**Before:** A climb worth taking only beside another was never begun, since each was judged alone; goods were loaded island by island as the run went; and a run that needed one drop on the way stalled at the hold and was written off.

**Now:** The search starts from the run laid trip by trip — a climb a trip, in the three orders worth trying — and improves it step by step, each candidate sailed whole: what the wharf loads, what each island takes and gives, what the hold weighs on every leg, the calls that let the ship sail lighter. The search is counted in steps, not seconds, so a board gives the same run on any machine.

- **The method** is adaptive large neighbourhood search — [Ropke and Pisinger, 2006](https://doi.org/10.1287/trsc.1050.0135) — the published method the routing literature settles on for problems of this shape, where goods are picked up, transformed and delivered across many depots and no exact search scales: tear part of the plan down, build it back, keep what is better, and lean on the moves that have been finding better plans. Measured in the real app on three of your boards, 288 runs sailed stop by stop: +40 % silver over the classic planner, 113 wins, 7 losses, 6 ties, no run short of rations, nothing stored twice. How a run is judged and found is written up in *docs/planner.md*.

### Everything the tab asks for, the planner lays

- **Hours under way** are its session: the most silver inside the hours you give, or the whole board when you give none.
- **Most silver, most coins, stock:** a coin outweighs any silver; a stock run is judged on what it fills, each good to its level’s target.
- **The bag:** a later trip’s goods carried from the start and brought aboard at the wharf nearest the way, where that beats a sail home.
- **Your edits** are laid as before: islands taken off, trips reordered, stops moved, the chain way.
- **A climb cut short** — an island dealt short of its top — is proposed as that climb cut there, ticked as a short trip is.
- **Refills** reckon each leg’s lag and try every wharf when the nearest cannot feed the ship; the cards under *How to sail it* are laid by the same search under each way’s orders.
- **The short trip** too: what each trade on the board would add beside the ones picked, and the minutes it costs, is laid by the new planner, as the trip itself is.
- **The classic planner** stays to fall back on: set `bdo-tracker/planner` to `classic` in the browser’s storage and the tab lays runs the old way.

### The runs it proposes are kept

Every plan the tab proposes is sent to the site with the board it was laid on and the steps the search took to find it, and the run as it went when you record it — stops, timer, silver, trades. It is kept, signed in or not, to measure the next planner against this one on the same days; your device’s name goes with it only where sync named it. How a run is judged and found is written up in *docs/planner.md*.

### Fixes from your reports

- A page refreshed on the Map keeps the run being sailed and stands at its stop; the Barter tab still sails it.
- A wharf call that sells, left unticked, says what is still aboard with the tick to hand, and the next plan no longer sells those goods again at its first call.
- To Get says a quest’s reward as the game gives it, with the part the plan needs beside it.
- The barter reader no longer files a cut name several islands share — *Shipwrecked* alone — under the wrong wreck.
- Lyngbakr’s Bone, Scale and Fluid are no longer said to trade at the Crow Coin Exchange; the 2026-09-10 patch took them off its list.
- The two Barter Goods Support dailies say where Baori and Maonil stand on Iliya and that the second opens once the first is handed in.
- Two trades on a short trip that start from the same stored good each load their own: the second counted the first one’s load aboard as its own, loaded nothing, and read *nothing to hand over* beside a storage full of it.
- The Panokseon has its skin: Dark Bonghwang’s Panokseon Set, in the Pearl Shop since 2026-08-27 — speed +3%, +600 LT, +100,000 durability, turn +5% — ticked per slot on the Ship tab as the Carrack’s overlay is.

## 1.5.3 — What each island pays, off the screenshot

*2026-10-06*

An island that pays a range — a [Level 2] paying 2 or 3, a coin island paying 90–200 — used to be planned at the least and asked at every stop. The screenshot you already paste for the board shows what each one pays today, so the app reads it, plans the run at that count and stops asking.

### Asked for by you

One player asked for it, and another found what it replaces.

- **Kairukae [靈花]** — Asked why the app made you say ×2 or ×3 at every stop when the barter window already shows it: paste the window, and let the app keep track.
- **Theophilos** — His runs that counted islands twice showed that laying the route again on the way was the trouble; a count said now goes to the hold, and the checklist stays as it was cast off.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### What each island pays, read off its icon

![A Crow Coin window read: each island’s icon corner beside its count, and the one the reader was unsure of typed from its picture](docs/media/small/counts-off-the-icon.gif)

**Before:** An island paying a range was planned at its least, weighed at its most, and asked what it paid at every stop.

**Now:** The figure on each received icon is read with the board: the ×2 or ×3, the Crow Coins, the seals. The run — trade goods, coins or materials — is laid at that count, carried and weighed alike, and the cockpit does not ask it again. A count holds until you refresh the board.

### Checked in the app, not in the game

![A Lv1 to Lv2 window read: the 2 each island pays, beside the corner of its icon](docs/media/small/twos-off-the-icon.png)

Beside every count is the corner of the icon it was read off, as your screenshot had it. One the reader was not sure of is left empty for you to type from that picture; one left empty is asked on the way, as before.

### A count said on the way is counted, not re-planned

- Saying what an island paid no longer lays the run again: the checklist stays as it was cast off, and the hold counts what was paid.
- An island dealing the same good for Crow Coins two ways — 90–200 or 360–440 — is told apart by the figure on its icon.
- An island whose name has the arrow button’s marks before it in the screenshot is read again: Baeza, Kuit and others.

## 1.5.2 — Runs that keep count

*2026-10-05*

Fixes from two players. Saying what an island paid lays a barter run again, and that laying could count an island you had already traded at a second time, or drop one still ahead; neither can happen now. And a ship seats as many sailors as its cabin space holds.

### Asked for by you

Two players found these, with the screenshots that pinned each one down.

- **Theophilos** — Sailed run after run while the hold kept doubling, and sent the stop lists that showed islands counted twice, one dropped, and a button that did nothing.
- **Danjorto** — Asked why a Carrack stopped at twenty sailors with cabin space to spare.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### Barter runs that keep count

- Saying what an island paid no longer puts an island you have already traded at back on the checklist, where its goods went into the hold twice and its Parley was spent twice.
- Nor does it drop an island still ahead — the one that makes what the next island takes.
- On a stock day, **drop the floor** drops that level’s stock target, as it says.

### A Carrack seats twenty-two

![A Carrack with twenty-two Confident dwarves aboard: eight positions and fourteen cabins, 110 of 110 cabin space](docs/media/small/carrack-seats.png)

**Before:** A Carrack stopped at twenty sailors, even with cabin space left over.

**Now:** A ship seats as many sailors as its cabin space holds of the smallest ones — five apiece — so a Carrack takes twenty-two and the Panokseon thirty. Cabin space still caps a crew of bigger sailors.

## 1.5.1 — Fixes from your reports

*2026-10-04*

A release of fixes, every one of them sent in by a player. Numbers you type keep their digits whatever your language, the barter run plans the whole day and loads only what it hands over, and the page holds still: no step sideways, no jump when you change tab or save.

### Asked for by you

Every fix in this release started as a report — with screenshots, and in one case a film of every jump.

- **GriefLZ** — Found the numbers that lost their digits, the runs that took goods from storage only to put them back, and the most-silver run that stopped half-way, each with the screenshots that showed why.
- **Smurfberry** — Caught the page stepping sideways, the storage reader’s unreadable list and the language buttons out of line, and drew a better storage card.
- **Oni** — Filmed every jump in the page — the tabs, the save, the ship on the chart — and drew the storage card the app now has.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### Storage cards that line up

![A storage of Level 2 goods: each card with its level in the corner, its name centred and its bar along the foot](docs/media/small/storage-cards.png)

**Before:** The level sat in front of the name, so each name started at a different place and the bar rode higher under a short name than a long one.

**Now:** The level is in the card’s corner now, the name is centred under the count, and the bar keeps the foot of the card, so every card in a row lines up.

### Numbers keep their digits

A number edited in its box — a digit added to 1,234 — came back as 1. A count is now read as its digits, whatever marks are in it, and **1.5k** or **2,25b** still read as you meant. A sailor’s stats and the bag’s weight take a decimal written either way.

- Sailing Mastery no longer clears itself when it is edited.

### Barter runs that make sense

- A run takes from storage only what it is short of: not goods it makes on the way, and no more than is already aboard. No more goods loaded, sailed round and put back.
- **The runs worth sailing** reach their full length on a slower computer too, rather than stopping at a few chains and half the Parley.
- A run that keeps a floor of a level makes enough for the floor and the island above, instead of sailing to the top of a chain for one trade.

### A page that holds still

- The page no longer steps sideways when a tab or filter is long enough to scroll.
- A tab left near its top comes back at the top, so the tabs do not jump when you change tab.
- Your name in the masthead keeps its width while saving, so the buttons beside it stay put.
- The Inventory’s level row keeps the right edge, under the filters.

### Around the app

- A dropdown’s list is readable in every browser — the storage reader’s was white on light grey.
- The language buttons set the code and the name on one line.
- The clip of the chart’s ship in these notes no longer hops.

## 1.5 — Plan, load, sail, results

*2026-10-01*

The Barter tab was one long page with a sheet over it, and the run was sailed somewhere else. It is **four steps** now, one on the page at a time: **Plan** the day, **Load** what goes aboard — a tick loads the hold for real — **Sail** it from a cockpit that waits at every island for you, and see the **Results** before they are recorded. Under it, the route is **searched by water** and cut into trips when the hold cannot carry everything at once. And the boards are **the game’s own** now: both barter lists come out of the client’s tables, the material list is one of its 41 layouts, and every route counts the rations it eats.

### Asked for by you

One player shaped most of this release, and a crew of others caught what was broken in it.

- **Oni** — Sent the most feedback and ideas behind 1.5: the short trip, the route sheet packed on the chart, and a good many of the fixes.

Bugs reported and runs tested by **TheRealDonia**, **Bevs**, **GriefLZ**, **Kairukae**, **BAYONET**, **Sam**, **RENGEREL**, **eavi**, **Fresh**, **Zelpha**.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### Four steps, one at a time

![A run in four steps: the plan with today’s board read, the packing list ticked aboard, the cockpit at sea, and the results](docs/media/small/four-steps.gif)

**Before:** The Barter tab was one long page, the run sheet opened over it, and the run itself was sailed from the Map.

**Now:** **Plan** starts with *Before you sail* — the Parley as the window reads it, the vouchers you carry, your home port — then a **ladder** that says where the day ends and what each level becomes, five **ways of sailing** each with the best run the search finds that way, and the chains on offer.

- **Load** is the packing list: buy at the Market, take from storage, put in your bag. A tick buys the goods or moves them out of the storage, and the route below is laid from what is ticked.
- **Sail** is a cockpit, large enough to read across the room. **Traded** writes the stop into the hold on every tab at once, and the clock waits at each island until you press it.
- **Results** shows what the run came to before **Record the trip** adds the Parley, Total Barters and the quests — one change, one Undo.

### Routes by water, and trips

Distances come from a table of every island, harbour and wharf bent round the land, and the route through a trip is searched for the shortest. A run the hold cannot carry at once is cut into **trips**, islands near one another on the same one, and a later trip’s goods come aboard early when the ship is back at the harbour with room.

- Every stop can be sailed sooner or later or skipped, a trip moved or left out, with a still of the chart for every leg — and Undo takes back each change.
- A run stopped part-way can be **continued**: the board keeps what each island has dealt until it is refreshed in game.

### Your bag as a second hold

Say what your Inventory window shows — or screenshot it — and the run can carry a later chain’s goods in your bag, off the ship’s weight, moving them at any wharf’s Load Cargo. Sales stay at the seven wharves with a storage keeper, now including Moodle Village and Byeot County. The run without the bag is kept when it pays better, and the plan says why.

### A short trip

![Short trip: every trade on the board with its minutes there and back, one picked, taken one island further, and a trade that fits round it added](docs/media/small/a-short-trip.gif)

**Before:** A run was always the best set of chains on the board, so fetching the one good you were low on meant planning a whole day.

**Now:** Pick one trade on today’s board and the plan lists what fits round it, each with what it adds and the minutes it costs — for the day you only need one good.

### Legs timed like the game

Legs are timed at the pace five legs timed in game gave, and *Arrived* in the cockpit learns your own hull’s. The Corsair’s class bonus and the sailing log (Loggia, Srulk, Manos) are switches in **The sailor**.

### Readers, links and words

The barter reader reads any client’s language, taken from the Menu; the material list has a book of its own, like the layouts. Signed in, a shared plan, ship, drawing or route is a **short link**, and a drawing holds several lines of stops. Every game word in the twelve languages was checked against the game’s own.

### The boards are the game’s own

The forty trade layouts and the material list are read out of the game client’s own barter tables, baked again after each patch; the community sheet they were first read from is kept only as how often each layout was seen. Every exchange carries what the game gives it: how many a day, what it pays, the Total Barters that open it, and its own **Parley** — a Crow Coin trade costs more than a trade good, and a run now spends what it says.

- A few slots on a layout are left to chance — a good or Crow Coins, one of an island’s [Level 7]s. **Today’s rolls** asks which, with the game’s odds and the fleet’s share beside each, and the board follows the answer.
- The trade layouts keep the islands paying something else — a ship material, a box, a rare good, a pool that pays one of several — so a run can end a chain at a material the builds need, and the Great Ocean goods can be left out with one switch.

### The material list is one of the game’s layouts

The material list is one of **41 layouts**, so a page read off the window names it and fills in the rest. The materials the builds need are chosen by themselves — or as many as the Parley buys — and the run packs at the wharf like a trade-goods run: one checklist, the route island by island, the Parley at every stop.

- A material run spends only the Parley it has, the best rates first, and takes as many trips as the hold needs.
- It can be taken up again at sea, from the island the ship is at, and a run recorded part-way leaves the islands what they have left today.
- How often a material is on the list is worked out from the game’s tables rather than sampled from a handful of boards.
- A refresh is a trade board *or* a material list, never both: reading one puts down the other.

### Rations, and what a wharf will load

Every barter route counts the **rations** it eats — a tick about every seven seconds of the hull’s take and every sailor’s appetite, with BreezySail on top — and puts a call for supplies in at a wharf where the pool would run low. The cockpit and the Map’s panel show what is left at every stop.

- A wharf loads no further than the hold’s limit, from storage, the bag or the Market; only the exchanges take the hold on to the barter ceiling. Every run keeps to it, a fast run included.

### To Get has today

To Get reads the board read on the Barter tab: the islands paying something you are short of, what each can bring today, and the ones that cannot be done with why. **Sail it** hands the Barter tab the run. Every barter figure on To Get is marked an estimate, and the days count both lists.

### Sailing it

![Cast off: the ship drops in close up, the clock takes over, and Traded sends it on to the next stop](docs/media/small/the-clock.gif)

**Before:** The clock was a bar that counted down to the end of the run.

**Now:** The sailing clock draws **your own ship** crossing the leg on a moving sea, making fast at the pier when the leg’s time comes. Casting off drops it in close up and pulls back into the clock, and the glance view and the full view grow one into the other.

- A stop that pays a range waits for **Traded** until its count is said — typed, or picked off the least, the middle, the most or what sailors were paid most.
- Under way, a voucher counts once it is drawn, and the Parley bar can be set from the game’s window.
- **Abandon** asks whether to keep what was traded — recorded as Record would — or put everything back, and Undo brings the run back either way.
- Where the ship is now is picked among every barterer, the island the last run stopped at first.

### The hold counts its slots

![A Carrack: Volante’s twenty slots on the Load gauge: each [Level 5] good a slot of its own, a [Level 3] stack one slot however many](docs/media/small/the-slots.gif)

**Before:** The hold counted only its weight, so a run could plan more [Level 5] goods than the hull has slots for.

**Now:** A [Level 5], [Level 6], [Level 7] or [Great Ocean] good takes a slot of its own — in the hold, in your bag and in a storage — and only the levels under them stack. Every run keeps to the hull’s slots as well as its LT, and the hold shows them beside its weight everywhere it is drawn.

- A press loads what fits and says what did not; a stack is never split across slots; a storage’s slots are shown and never capped.
- [Great Ocean] goods rank between a [Level 5] and a [Level 6] wherever goods are sorted, sold or kept.

### The chart’s ship sails with you

![During a run, the ship on the chart moving along the leg under way, as far along it as the run’s clock has run](docs/media/small/ship-on-the-chart.gif)

**Before:** The little ship on the chart looped round the whole route on its own, whatever the run was doing.

**Now:** Once you cast off, it sails **the leg under way**, as far along it as the run’s clock has run at your ship’s own pace — the clock the chimes and the cockpit keep — and waits at the island until you press **Traded**. A glance at the Map says roughly where your ship in game is.

### A failstack on every part

![Failed pressed three times on a Toro part: the FS box climbs 1, 2, 3 and the chance with it](docs/media/small/a-failstack.gif)

**Before:** Only a yellow-tier part counted its failures; a Caravel, Toro or Chiro part kept the failstack you typed until you typed another.

**Now:** **Failed** adds a stack on any part that can fail, as the game does at every level a ship part reaches; **Succeeded** spends it, and Undo takes the attempt and its stack back together. The chance and the stone forecast follow it.

### A shared link says what it is

![The picture a shared ship shows in a chat: the Ship tab with its figures and crew](docs/media/small/link-preview.png)

**Before:** Every link dropped in a chat showed the same old picture of the Plan, whatever it carried.

**Now:** A ship reads as that hull with its parts and crew, a drawing by its name and what is on it, a route by its stops and trades, a plan by its builds — each with a picture of that part of the app. The bare address changes its picture from day to day.

### The guide, in seventeen chapters

![Help: the film in seventeen chapters, each with its line and where it starts](docs/media/small/the-chapters.png)

**Before:** Seven chapters and eighteen minutes, with all of bartering in one of them.

**Now:** Forty-seven minutes under **Help**, re-shot step by step on today’s app, and **nine chapters of bartering**, one kind of day each: naming the board, a silver day, the wharf, under sail, a stock, Crow Coins, a material, a short trip and your bag. Start at any of them.

### A stock run, good by good

![A stock day: a target typed on the ladder, a level pressed, and the run that fills it](docs/media/small/a-stock.gif)

**Before:** A stock run started every chain from the bottom and could climb past a good you already had plenty of.

**Now:** A stock run starts each chain from the goods held over their target and stops below a good already full, says when a good is held elsewhere, and between two runs worth the same takes the cheaper.

### A correction: Total Barters adds nothing to Crow Coins

The diary of 14 September said **Total Barters adds a percent to every exchange**, up to +30% past 2,500. It does not: the barter window pays what the island states, and the client table that was read for it is about something else. The bonus is gone from every coin figure, so a coin run shows less than it did — and what it shows now is what lands in the purse.

### Around the app

- A chain card opens its climb step by step, and two ticked chains that want the same goods say so before both are sailed.
- Items can be removed from the Inventory, and reading a storage can replace it rather than add to it.
- A held count can be typed in place on the Builds blockers and every To Get row; crafting a build’s own item asks whether the build is done.
- The two Barter Goods Support dailies ask which [Level 1] good went.
- On a phone the sailing bar is half as tall.
- A level named in barter text is drawn in its level’s colour.
- A fast run may put in at a wharf on its way when selling there pays for the minute it costs.
- Numbers follow the app’s language, shown and typed: any common way of writing a million reads as one.
- Undo with two tabs open takes a change back once; the other tab says it is already undone.
- A deleted account’s posts keep their words and lose its name.
- The Central Market’s prices come through again.
- The guided tour fits a phone as well as a desktop, points at what is really on the screen, and covers the hold’s slots, the sailing clock and the menu.
- One button style across the app, and a button that deletes or abandons something looks like it.
- A lighter first load — the parts you have not opened yet arrive when you do — and a thin loading thread wherever the app is waiting.
- **The Vell timer is gone**: its countdown on the Plan and the Map, its own times and its reminder.

### Fixes, and a Map that fits a phone

A last sweep before the release, through saves, the clock, the Ship tab and the Map.

- **Your save is safer.** The tour over someone’s shared plan no longer keeps their plan as yours; *Replace mine* keeps your Map routes, drawings and run diary; *Make it my ship* brings their sailors aboard beside yours; signing in asks before replacing a save that holds only a crew or drawings; edits made offline go up without asking which copy; one Undo is never applied twice across two tabs; a run of more than eighty stops keeps them all.
- **The barter run.** The five [Great Ocean] goods sell at their 25 million and the rare goods are priced at last; a [Level 5] or higher takes a bag slot each; Undo after Record gives the islands their attempts back; route edits survive a reload with many chains ticked; a 2–3 range is recorded fairly; three Crow Coin Shop prices agree everywhere; Sail and Results say what to do when there is nothing to show.
- **The clock.** Resets hold across a clock change in a zone of your own; *the whole run* chime rings, and the end bell rings once; the stop count follows a run laid again under way.
- **The ship.** The Fleet list reads the ship as it sails — the Corsair point and the parts you own included; a crafting route no longer switches a thing from bought to crafted; auto-arrange leaves sick sailors ashore; a pool you watched is used by the barter routes too, ship by ship.
- **The Map.** Its tools fit a phone and have names, its tabs are *Who has it*, *Route*, *Draw*, *Hunt* and *Today*, the chart starts higher, and its labels keep their colours in the light theme.
- **The harbour.** On a weak signal the app opens from its offline copy after a few seconds instead of waiting on the network.
- **Parley after a run ticked off at once.** A run that spent past its bar and was ticked off with *All done* records the vouchers it must have drawn, rather than leaving the bar at nothing.
- **Around the app.** A first visit follows the system’s light or dark; a phone’s bar holds Plan, Inventory, Map and Barter for good; taps on a phone have room; the quests’ box says what it is for.

## 1.4 — The screenshots you already took

*2026-09-19*

Typing a storage in slot by slot is the dullest hour this app ever asked of anyone, and the game has been drawing it for you all along. So now **a screenshot is an entry**: a storage window becomes counts, a barter window becomes today’s board. The boards themselves got **a book of their own** — all forty layouts, what the fleet has read of them, and the ones nobody has on file — and a barter run finally asks the Central Market **whether there is anything to buy** before telling you to buy it. And the boats below a Carrack now draw **the row of cabins the game draws**, and nothing else: the seats the app had been putting on them were never there.

### Asked for by you

Five players are in this one. Two asked for what is here; one keeps the record the whole Barter tab stands on; and two, between them, caught a hull the app had been drawing wrong.

- **GloriousMadness** — *“One other thing I was looking at was OCR cuz i’m too lazy to manually input my inventories & barter exchanges”* Not lazy — right. Both of them are **read off a screenshot** now: a storage into counts, the barter window into today’s board.
- **Oni** — *“some item can be buy from CM, but some is a zero at stoke … but it not chek that items on CM or not”* The run priced a land good at its last sale and never asked whether any were for sale. It asks now: **a run buys only what the Market has**, and a chain that cannot start is not one you can tick. His screenshot also turned out to be in another font, which is why the reader now knows all of them.
- **RENGEREL** — *“they changed the one tear from dallae pier that might not show up to the butterfly which is always there … that should all be correct now”* The keeper of the community’s layout sheet, who had it updated before the patch was a day old. The game’s own files agree — one byte of them — and **layout 31** is right in the app because of it.
- **SaltySlimeGoblin** — *“How do i do that? … I don’t have the option to move em”* He was hunting for the seats on his Epheria Caravel because *this app* had drawn them. The game draws none there: his screenshot of that window — one row of cabins, a Save Preset button and nothing else — is what the board below a Carrack is built from now.
- **Salty_Scallywag** — *“small boats dont have dedicated spots … carracks do”* The whole bug, in one line, before anybody went looking for it. The positions are a Carrack’s and the Panokseon’s; everything smaller is cabins, and the speed, turn and brake that leaned on seats a small hull never had are back to what the ship’s own window reads.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### A storage reads itself

![Two screenshots of a storage read into a table, each count beside the corner of the slot it was read off](docs/media/small/read-a-storage.gif)

On the Inventory, **Read a storage** takes screenshots of the game’s storage window — a crop or the whole screen — and comes back with a line for everything the app keeps a count of.

- The slots are found by the spacing of their own borders, so **any resolution and any UI scale** read alike; each icon is matched against the five hundred the app carries, and one it is not sure of is left out rather than named wrong.
- The counts are read by **a small network taught on four hundred thousand made-up slots** — the game’s own fonts over the app’s own icons — and on no real ones. On five real screenshots from two players, 457 of 458 slots read right and none wrong that it was sure of.
- **Every line keeps the corner of its slot beside it**, so a count is checked at a glance; one the reader is unsure of is marked ⚠.
- **Scroll and shoot again**: the rows two screenshots share are found by their pictures and counted once.
- Nothing is written until you press the button, and what it writes is one change, with one Undo.

### So does the barter window

![A screenshot of the barter window read into six islands, and the board settling on a layout](docs/media/small/read-the-window.gif)

**Read the window** on the Barter tab answers every island in a screenshot at once. Six rows are usually enough to settle which of the forty layouts the sea is on.

- Each row is matched against the exchanges **that island is known to deal**, so a name the window cut short is as good as a whole one and a misread letter cannot invent an offer.
- A row two exchanges fit equally well is a list to pick from, not a guess.
- The islands paying ship materials go to the material list, since those roll on their own.

### The layout book

![The shelf of forty layouts, a board in no record, and a layout opened out level by level](docs/media/small/the-layout-book.gif)

**📖 The layout book**, on the board bar: every layout on file as a card, how often the record and the fleet have each seen it, and the boards sailors have read that are in no record at all.

- A card opens into the whole board — a tile an island, the goods drawn, a tab a level — marked where it agrees with what you saw today and where your barter count has not opened an exchange.
- A board nobody has on file says who read it, how many others saw the same, and **the layout it is nearest to**: parting at a slot or two is a layout the game has edited; parting at twenty is a slip.
- **Yours** shows the boards you have been dealt, commonest first — the app writes a board down by itself when it is settled — and the Community tab adds them up fleet-wide.
- Where sync is on, a reading goes up with its reader’s name on it, if they are shown by name on the community boards and not otherwise.

### A run buys only what the Market has

![A chain whose first land good the Central Market has none of, greyed and saying why](docs/media/small/a-dry-chain.gif)

With land goods *bought ashore*, a run is held to what the Central Market actually has listed.

- A chain whose first good nobody is selling **cannot be ticked**: its card is greyed and says *none on the Central Market* on its own face.
- Where you hold a good part-way up the same climb, the card **starts from that instead**, and the shore is struck out among its starts with the reason.
- Where you keep the land good yourself it offers *from my storage*; and *Before casting off* shows how many are listed beside each thing to buy.
- The Market is asked again every half hour while the page is open.

### Every language the game is played in

The language in the masthead now sets the app as well as the crew reader: twelve packs beside English — German, French, Russian, both Spanishes, Portuguese, Japanese, Korean, Chinese in both scripts, Thai and Turkish — covering every sentence a player reads, these notes among them.

- It is a **flag in the masthead** now rather than a line three presses into the menu — on a phone as on a desktop — and the picker names all sixteen beside their flags.
- Item, ship and island names stay the game’s own English, because that is what your client and BDOCodex will show you.
- A line with no translation yet falls back to the English rather than to a blank, since the English sentence **is** the key.

### An island shows something else

Once a board is settled, **✎ An island shows something else…** is the one door for everything the record can get wrong. Name the island, pick what its window shows from everything it is known to deal, or say it shows nothing.

- Islands whose exchange is above your barter count are greyed, with the count that opens them: a blank window there is the game, and not news.
- If what you saw fits one layout everywhere but an island or three, **the board is that layout with those islands as you saw them**, and the run is planned on it.
- **Telling the fleet is offered only then**, or when nothing fits at all. A reading that matches a layout on file is not news.

### The seats a boat actually has

The game offers a Sail, a Wheel, a Cannon, a Deck, a Mess and a First Mate on the four Carracks and the Panokseon. On an **Epheria Caravel** — or a Galleass, a frigate, a sailboat, the Bartali — it offers one row of cabins and nothing else. The app had been drawing a Carrack’s board on all of them.

- The cabins are drawn **on the deck**, where the game draws them, and the board says what it is: this hull has no crew positions.
- A sailor’s growths count **once** there. In the app’s Sail seat they were counted twice, which put the speed, acceleration, turn and brake of every small boat above what its own window reads — and with them the Map’s sailing times and the pace a run is planned at.
- The **ten per cent off Parley** asks for a First Mate seat, and a small hull has no box for one: the sailor’s bar no longer offers a cut there is nowhere to take.
- A crew arranged under the old drawing is **not put ashore** — they keep their places in the cabins, saved presets included.
- *Auto assign* on those hulls asks the one question left: **who comes aboard**, against the cabin space.

### What the game’s own files had to say

The client’s barter table ships with the app now, and three things came out of reading it properly.

- **Layout 31’s Dallae Pier takes the Stuffed Morpho Butterfly** since the patch of 17 September, not the Statue’s Tear.
- The barter count each exchange needs is known for **3,002 of 3,004 rows**, up from 2,917 — the client files some [Level 5] goods under another name, which had been hiding them.
- The islands missing from a layout in the community’s record are not gaps: the game shuts them on that layout **to everyone**. The ten rows that really were missing are filled in, and marked.

## 1.3 — The day the sea will actually give you

*2026-09-15*

Two things the app was guessing at, and it turns out the game says both of them out loud. A board is no longer everybody’s board — it is **the one your barter count can actually sail**, read from the game’s own table. And a day of dailies and weeklies is no longer a list to work out for yourself: it is **one loop**, with a ground picked for every hunt, the kills added up, and nothing hunted after the man who pays for it.

### Asked for by you

Two players wrote in, and both were right. One of them twice, about the same thing.

- **Zelpha** — *“rolled layout 5, i have the luivano/duch/randis chains but the other 3 arent available … picked eveto having liquor>urn but mariveno for example has nothin”* Not his luck: the game gates *each exchange* on its own barter count, and the app was drawing a board for an account that had unlocked everything. That is **the board you can sail**.
- **cdwg** — *“Equipped ship gear should be factored into the available hull weight; currently it does not appear so be factored into the available weight.”* It was not — and the ship’s own window is the figure to agree with. Ten to twenty LT on a fitted hull, which is exactly what it came to: **what is bolted on is cargo too**.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### The board you can sail — not everyone else’s

![The board bar saying how many islands the barter count leaves out, and the list of them](docs/media/small/your-own-board.gif)

An island can be open to you while the one thing it is offering today is not, and its barter window is then simply blank. The board now leaves those out and says so.

- The counts are the game’s own, baked out of the client: **every exchange has its own total**, not every island.
- At **150** barters a board is short 32 islands of 84; at **1,082**, 20; past 20,000, none.
- The bar says how many are left out and **what opens the next one**, and will list them with the offer each is showing.
- Where the client ships no row — two tiers it leaves out — you can still say **“it will not trade with me”** and that island leaves the board until your next unlock.

### Today’s errands — the whole day as one loop

![The errands panel: a call a line, what to kill and how many, and the loop drawn on the chart](docs/media/small/todays-errands.gif)

Every daily and weekly you have not done, in the order that sails shortest. On the chart’s **Grounds** tab: pick a harbour, press the button.

- A hunt is a **choice of grounds** — the Hekaru have four — and the one that suits the rest of the day wins.
- **Seven Black Rust**, not one and two and four: the kills at a call are added up, and the hand-ins at one wharf are one call.
- A ground is **never called at after the man who pays for it**.
- The Old Moon Guild lets you do one of its four hunts a day, so it takes the one whose species a weekly already wants — the same kill paying twice.
- The three quests that ask for young sea monsters take **any** young one, so they ride on whatever young ground the loop already passes.

### A call you can take hold of

![A call opened: every quest done there, what it wants, what it pays, and the ways out of it](docs/media/small/a-call-in-hand.gif)

Press a step and the chart flies there and the call opens — every quest done at it, with what it wants, where it hands in and what it pays.

- A way through to **its row on the Quests tab**, and a way to **drop it**.
- Dropping is not ticking off: the quest is not worth the detour *today*, so the loop is worked out again without it, and the panel says what was put aside and offers it back.
- **Draw it** puts the loop on the Draw tab as a trace — named, keepable, shareable as a link.
- **On the game’s map** writes it as bookmarks, numbered in sailing order and named by the work: *12: 7x Black Rust*.

### Hunt where the monsters are

A habitat marker is a caption. The game’s world map draws one icon per named ground, placed where the words want to sit — and the app was steering for it. The Black Rust marker is the better part of **ten kilometres** from the nearest Black Rust; the Ocean Stalker’s is five, the Nineshark’s three and a half.

- A ground is now the middle of a cluster of the species’ **own spawn points**.
- And a ground is water, not a point, so the call is put on the part of it the loop passes — and slides along it once the order is settled.

### The crocodiles are where the crocodiles are

The Lyngbakrs drove the Saltwater Crocodiles off that ground on 27 August, and the run in the Courses list was still pointing at it. It calls at their water off Cheongsa now, and is **shorter** than it was.

- The Lyngbakr ground is a course of its own: out and back from Gangman’s wharf, where its weekly is handed in.

### A quest wears its own picture

The icon BDOCodex draws beside each quest, on the Quests tab and small wherever else a quest is named. Twenty-three pictures for thirty-nine quests, which is the point — every Ravinia letter is one picture, every Old Moon Guild hunt another, so a long day’s list sorts itself by the kind of work in it.

### What is bolted on is cargo too

A part gives the hold its Weight Limit and then sits in it, like anything else you put aboard. The app counted only the giving, so every figure it quoted was a little larger than the one the ship’s own window shows — and a run is planned against that figure.

- **Every part weighs its own LT**, the same at +0 as at +10: a Chiro set is **9** off the hold, a Falasi set **18**.
- **The sea crystal is one litre** — all two hundred and ninety-five of them, Eltro to the Nol.
- **The Otter’s rod is another**, and only where there is a fishing place to install it: a Carrack has one, a Panokseon has none. A sailor in the Fish seat is a rod aboard.
- The hold’s line-by-line sum names them — *4 parts, the crystal and the Otter’s rod, their own weight −20* — and every chain, material run and stock run is planned against the smaller, truer number.

### And the release notes keep the old ones

This window now carries every release before this one, shut, each worth a line until you open it — for anyone who has been away longer than a week.

## 1.2 — What a day is for

*2026-09-14*

A day at sea had one shape: climb as high as the board goes, sell the top, count the silver. It has four now — **silver**, **a stock**, **Crow Coins**, **a material** — and the run is counted in whatever the day was for. Around them a clock that follows you out of the harbour, a sheet that says a thing once, and the bug that made “build the stocks” look mad.

### Asked for by you

Five players wrote in. One of them wrote most of this release.

- **Oni** — *“just wanna fill storage first. Have all 72 type of base matterial ready … the is any way to build road to fill all low lvl and storage them?”* That is **A stock**. The word that made it a goal rather than a setting is *sell*: a run that sells nothing cannot be scored in silver.
- **Oni** — *“can u add timer? that u can click and it start count time and make a sound like microwave when don’t xD bcs sometime I forget that I send a ship to route”* That is **the clock** — and the two windows he asked for an hour later are **the shelves** and **Today’s boards**.
- **Zelpha** — *“grabbing 16 marine helms for a barter that only has 6 trades available … it gives a comically large number for the hold before dumping it all back in”* Not misusing the site: **two bugs**, and the second was hiding the first. Both in *Put right*.
- **Fraul and RENGEREL** — *“can set run for cc? — crow coins?”* That is **Crow Coins**, the fourth kind of day.
- **Yuki** — *“Does it have the siren spawns? I can’t find an option for it in map”* It does now: the **Hollow Maretta**, and an ocean map read by its own marks rather than fitted by hand.

The box is under **Menu → Feedback**. It reaches whoever runs the site.

### A stock — a day that is not for silver

![The stock sheet: a target a level, a ceiling, and how many days it takes](docs/media/small/a-stock.gif)

Say the pile you want. Nothing is sold, the climbs stop where you say, and the run is scored on what it banks.

- A target is **per good**, and the row says what it comes to: thirty at Level 2 is thirty of each of the fourteen.
- It is a floor as well, so the rule is one line: **fill a level before you climb from it**.
- **Climb no higher than** — a [Level 4] you already hold is stock, not fuel.
- *1,517 goods short · 76 more runs · about 19 days · 56 storage slots.*
- The shore goods can come from **your own pile** rather than the Market, and a way of running can be **saved under a name**.

### Crow Coins — the fourth kind of day

![A run for Crow Coins: the chains that cash a Level 4, counted in coins](docs/media/small/crow-coins.gif)

Every board has ten to fourteen islands paying in coins, and they take a [Level 4] and nothing else. So a coin run is a climb to four, cashed in.

- Scored in coins: *the most coins*, *the most an hour*, *the most a Parley unit*.
- And it says what they are for: *3,715 this run · 17,600 short of the 19,600 your builds want · 5 more runs like this one*.

### The clock — a bell at every stop

![The clock started on a run, counting to the next stop](docs/media/small/the-clock.gif)

Sail this run starts it at that run’s own estimate. It counts up, and rings at every stop rather than only at the end.

- A **ship’s bell**: a pair struck as each stop comes up, eight bells when the run is done. Made, not fetched — it works offline.
- The stops carry **your own pace**: seconds for bartering and going on, seconds for a wharf or a quest.
- Ticking a stop off **re-bases the rest**, so a slow island does not make the whole run chime early.
- And it reaches **every device signed in to your account** — the phone in a pocket, with the tab shut.

### The run sheet — two shelves, and one list

![Load before casting off, and in the storage after](docs/media/small/two-shelves.gif)

What to load, and what is in the storage after, tiled the way the game’s own window is. Everything that used to be said twice is said once.



### Today’s boards

![Every run since the refill, what it loaded and what it brought back](docs/media/small/todays-boards.gif)

Every run recorded since the refill: what it loaded, what it came back with, and the day’s totals across the Parley bar.

- What it will **not** do is guess the next board. A refresh deals a different layout, and the panel says so.

### Put right

- **A chain loaded the whole storage** — sixteen helms for an island with six trades in it, ninety-seven thousand LT in a hull that carries eleven, and the rest put back at the first wharf. It loads what the first rung can take now.
- **A floor was measured against the hold**, so “keep forty” meant *carrying* forty before you could spend one. It counts the pile now, wherever it is kept.
- **Notifications did nothing on a phone.** They go through the service worker, and where they cannot work the button says why.
- **Vouchers are a choice**, and go in as soon as the run needs one and a whole quarter fits — which starts the two-hour cooldown as early as it can be started.
- **“Build the stocks” is now “Sell the top, keep a floor.”** It sells; the floors are there so that selling does not strip the pile.
- The hold bar is **two columns** — what the hull carries, what there is to spend — with a real way into the hold.

### The chart — the siren, and a map read rather than traced

The **Hollow Maretta** is a habitat with its portrait and its thirty-eight ringing spots. The ocean map behind them is no longer fitted by hand: the crosses are found by their glow and the transform solved for — twenty world units to the pixel, landing within half a pixel on 325 marks.



### And the app has a name

**Sailor’s Log.** *BDO Ship Upgrade Tracker* described what it did in its first week. It plans parts, quests, barter routes and the sea itself.



## 1.1 — The plan, and the sea you can actually reach

*2026-09-11*

Two players asked for the two big things in this one, and both asks turned out to be the same complaint from different ends: the app knew a great deal and left the deciding to you. **To Get** now says how each thing *should* be got rather than only how it can be — one route through everything left, in the order it is done — and every barter plan is cut to the islands your own **total barters** have opened. Around those: the chart **stands up** on the game’s own terrain, the barter forecast counts how often the offer is really on the list, a crew reads off your own screenshots, the numbers about you — the nest of Bos’n Jacks among them — are typed once and read everywhere, and the boards keep up with your save.

### Asked for by you

Four players wrote in. Two of them set the shape of this release; two more put right things the app had wrong — a barter slot the game had quietly changed, and a nest of birds it was not counting at all. Every one of the four was a better question than the ones being asked inside. Thank you.

- **Kristofer** — *“it would be really convenient if, after you input what you currently have, it could suggest the most efficient way to obtain the remaining resources … it tells you how each **can** be obtained, but a logic to suggest how each remaining resource **should** be obtained would be fantastic.”* That is the whole of **the way to get it**, and the word *should* is what sent it after the places the sources compete rather than after a longer list.
- **Zelpha** — *“I wanna use the barter planning page but I’m only at 480 total barters, it would be nice if I could put that in somewhere and it’d limit the routes based on what I have available.”* That is **the barter count deciding which islands exist** — and it was worth more than a filter: fifteen of the forty recorded boards’ chains climb through an island 480 barters cannot reach, so that page had been quietly wrong for everyone below the thresholds.
- **RENGEREL** — *“They did change the octagonal box from my combo 16 in grandiha to a statue’s tear. Not sure when they did that, but must have missed it. Next maint they should be changing the tear in my combo 31 at dallae pier … also 7A, just finally got the wandering merchant trade”* That is a **layout drifting**, and it is the one way this record goes wrong: the game edits a single slot at a maintenance and leaves the layout’s number alone, so the island and the reward still match and only the good the slot eats has moved. A stale give is worse than a missing one — the board rules a layout out on an island that disagrees, and one wrong row can leave a real refresh unnamed. The record was refetched the same day, 444 refreshes now where it had 420, and both of his were already in it: Sabnipu at **Grándiha** on layout 16 eats a *Statue’s Tear* for the same Moonlit Crystal Lamp, and **7A** has the Wandering Merchant’s row at last — a Green Salt Lump for Crow Coins, at the barterer three thousand barters opens. The fetching tool carries an override now for a change reported before the sheet has it, and says at every run which of its entries the sheet has caught up with. Gangdalpo at **Dallae Pier** on layout 31 is the one being watched for.
- **NatSoFun** — *“is there a way to a[dd] pet weight stats for boat, its showing I got 200 less weight than I’m supposed to have … I was thinking maybe I take off one of my sailors but the boat speed would drop”* There was not, and the app was wrong for it. **Bos’n Jack** is the one pet in the game whose talent is ship weight — *Big Ship Inventory Weight*, fifty LT a tier, stacking across the five pets the game lets out at once — so a hold was short by the whole nest, and two hundred is exactly what one tier-4 bird carries. The birds are in the bar now with the rest of the numbers about you — and the second half of what he wrote is the reason it mattered: he was about to unseat a sailor, and pay for a wrong number in speed.

The box is under **Menu → Feedback**: something wrong, an idea, or something else, with the section and the build attached. It reaches whoever runs the site.

### To Get — one route through what is left, in the order you do it

![The plan: where it lands, what it costs, and the steps in order](docs/media/small/the-plan.png)

To Get answered “where does this come from?” for every line and left “so what do I do?” to you. The trouble is that the sources compete: a Candidum daily pays fourteen Tidal Black Stones *or* one Violent Wave Plywood and never both, the Crow Coins spent on plywood are not there for the tendons, and two materials off the ship-material list wait on the same three draws a day. Read one line at a time, every material’s best answer is “buy it”. Read together, the purse runs out and the answer changes. So the first view of To Get reads the whole list at once and gives every thing **one** way, with its reason on the line.

- It reads as **numbered steps in the order they are done** — run these quests, take these as quest rewards, buy at the Crow Coin Shop, barter for these at sea, hunt these, and on down to what has no rate at all — because the quests pay the coins that buy the shop’s half, and buying first empties the purse before the quests come round. Each step says where it happens, carries its own total, and folds away when you are done with it.
- Where the plan lands and every dial that moved it there are **one card**: *done in seven days*, the thing that sets that pace, the coins and silver it wants against what you can spare, and how many things across how many steps.
- It follows a **goal you state**, because what is scarce is yours to say and not the app’s to decide: **Soonest** spends the purse wherever it buys days, **Keep the coins** spends them only where nothing else sells the thing, **Keep the silver** leaves the Central Market alone. Beside them, how many days a week you are at sea, and coins you keep back that the plan will never spend.
- Three switches for **what you are actually willing to do**: the dailies and weeklies, bartering, and *hunt what drops*. The last takes every dropped material off the shopping list and never claims a rate for it, because none is published anywhere — on a two-part Carrack that is the difference between forty-three days and thirty.
- The quests are **errands**, not a list of names: how often, where it is done, the reward to take with its picture, the coins it pays — and when a pick-one was a real choice, what it was chosen over and why the other one is got another way. **Make it my pick** remembers it, so Claimed on the Quests screen records that reward in one press, and the Quests screen says the same thing beside a quest whose remembered pick differs.
- **What this plan will never do** is a line you can open, and it describes *this* plan rather than the idea of one: the rules in force right now, including the ones your own orders added.
- Every row names the ways the plan **could not put a number on** — what drops it, the worker node, the bulk exchange, the shop it did not use. Khan’s Tendon read as “nothing else sells it” beside a price, which is true of shops and false of Khan, and that is how somebody ends up buying a thing they could have killed for.
- The old reading is one chip away as **Every way**, and Copy and Copy as CSV follow whichever is showing. The Plan’s **Next** line names today’s first quest and what to take off it.

### Barter — only the islands your count has opened

The game opens the trade routes as your total barters climb: 150 opens Shipwrecked Haran’s Cargo Ship, 600 Lantinia’s Combat Raft, 3,000 the Wandering Merchant’s Ship. The app knew that table only well enough to print what the next threshold unlocks, and planned everything as though all ninety-one barterers were open to everyone. On the forty recorded boards, fifteen chains climb through an island a sailor at 480 barters cannot reach — and Tear of the Ocean is dealt at exactly one barterer, the one that opens at three thousand. Your count is part of every plan now.

- The join is the patch note’s own words: *opens* names a place and the chart says who stands there, so **twelve barterers are gated at the twelve counts the note states** and nothing is guessed. The seventy-nine it never names — the coastal [Level 6] and [Level 7] dealers among them — are open from the first day.
- What is behind a door is **said, not hidden**: the chains on the Barter tab sit locked and untickable under the ones that are yours, with a line above saying how many and what opens them; so do a material’s island chips and the islands the board question offers. The Map still draws the island and its card says what opens it, but no pin is lit there for something on your list.
- A forecast folds through the islands you can actually reach — a rung dealt in two places is priced at the open one — so where none is open the answer is the door itself: *locked, 2,520 more barters open the Wandering Merchant’s Ship*.
- **The whole table** is one press away, from the bar and from that line: every threshold, the island it opens and its barterer, ticked where it is already yours.
- **Nought barters is a real answer**, not a missing one. A sailor who has never bartered has the three routes the game starts them with and no more, and the app plans on that — so the bar asks for the number until it is given.

### Barter — how often the offer is really there

Every barter figure in the app assumed that what you want is on the list every time you draw it. It is not, and it is not a rounding error: of the four whole ship-material boards recorded, a Saltwater Crocodile’s Scale exchange was on *one*. A hundred of them read as five days where the boards say about eleven, and a plan wanting four materials off one list quietly assumed all four turned up, every day. The forecast now reads both records that ride with the barter table — those four complete boards, and the forty trade-list layouts seen across four hundred and twenty refreshes — and paces every rung by how often it was actually there.

- The old figure survives as the floor, with the sample named beside it: *about 11 days, 5 if the offer is always up · on 1 of the 4 boards recorded*.
- What is measured is **presence**, not how many islands showed it, so the change can only ever lengthen a forecast and never shorten one. A thing on every board recorded reads exactly as it did.
- Anything **no board has recorded** keeps the old best-case number and says so on the row, rather than passing it off as measured.
- Your own material-board diary is deliberately left out of the arithmetic: it records where a thing was and never where it was not, and a sample with no absences in it cannot measure absence.
- **A layout is not frozen.** The game edits one island’s slot at a maintenance and leaves the layout’s number alone — the island and the reward stay, only the good the slot eats changes — and a record that has not caught up is worse than no record, since the board rules a layout out on an island that disagrees. The forty layouts were **refetched**, 444 refreshes deep now: layout 16’s Grándiha slot takes a Statue’s Tear, and 7A carries the Wandering Merchant’s row that was missing from it. The tool that fetches them holds a correction for a drift reported before the sheet has it, and says at every run which of them the sheet has caught up with.

### The sailor — the numbers about you, typed once

The barter count, your level, the Parley, the vouchers and the Value Pack were entered on To Get — the one screen that is not about the sea — with a second copy of two of them on the Barter tab and Sailing Mastery off on the Ship tab, all of them read everywhere. They are **the sailor** now: one group beside the pouch, in the strip that follows you from tab to tab, typed once and read by every plan. Folded, that group still says the lot — *4,205 barters · Master 5 · 3+3 draws · NA* — and one press opens the fields.

- **The nest of Bos’n Jacks is part of the hold.** It is the one pet talent in the game that is ship weight — fifty LT a tier, stacking across the five the game lets out at once, and a tier 5 set as your Alpha carries 250 — so a sailor with five of them was being told a limit two hundred to a thousand LT under the one the game shows. It counts on the Epheria line, the Carracks and the Panokseon, and on nothing smaller: a Cog, a rowboat and the Bartali are not Big Ships, and the game does not pay them either. Five slots and six tiers, one press a bird and one for all five, and the whole nest lands as a single change.
- **The region belongs to the sailor**, not to a screen. Every Market price in the app is quoted in one region’s silver and Vell’s times are read off it, and it used to be set from a select inside one summary card. It is a chip in the bar now, with how old the prices are beside it and a refresh that says so.
- **On a phone the strip is one line.** Nine chips will not fit across 390 pixels, so the row scrolled sideways and half of it was a swipe away. A phone gets the reading — what is held, in red what is short, and the barter count — on a single line, and pressing it opens **Carrying** as a sheet where every field has the width of the screen.
- **How many sailors are out**, in the masthead, and beside it the crew — the accounts that have ever signed in. The first counts the browsers with the tracker open this minute. It needs no sign-in and keeps no address: a random token the browser makes for itself and two timestamps, which is why it says browsers rather than people.

### Ship — a crew read off your own screenshots, in any language the game is played in

Open Manage Sailors in game, screenshot it — or crop the Selected Sailor panel, either reads, and a mixture of both is fine — and drop the lot in. Names, levels, condition and every growth come back in a table to check before a single thing is written, and a sailor already on the roster is brought up to date rather than hired twice.

- **It reads every language the game runs in.** Say which one yours is and the reader speaks it: 식성 and 생활 물자 and Требуется кают are labels like any other, and a Cyrillic or Hangul or Han name comes back as the name. The Latin services read on the model already aboard; Русский, 日本語, 한국어, 中文, 繁體中文 and ภาษาไทย each fetch a megabyte or two more, once, the first time you pick them.
- Under the words is something none of the fifteen change — the weight carries LT, the condition is a pair over a slash, and the eight growths sit in the same order whatever they are called. So a label the scan could not make out costs nothing: the figure is still the fifth down the column, and a screenshot in a language nobody here can check still reads.
- It matters because the growths are the one thing the app could never estimate its way round. A levelled sailor rolls inside a hidden band, so a crew was worth its **average** roll and the ship’s speed came out under the game’s — 196.4% against 198.1% on a full Carrack, all of it in the crew. Read in, the rolls are the game’s and so is the number.
- The **ten per cent off Parley** is no longer a tick. It is Cleia’s skill and nothing else, so it is read off who is sitting at the First Mate seat: aboard, the Bartering line says so and names her; hired but ashore, it says what seating her would be worth.

### Ship — what a boat is for

Every hull now says what it is for, which the game’s own numbers never do: the Advance for bartering (the biggest hold, and a run pays by what it carries), the Volante for speed, the Valor and the Panokseon for sea monsters, the Balance for not choosing. It is on the ship card and in the picker — where searching “barter” finds the barter hulls — and the crystal picker marks the crystals that suit each.

- **Auto assign asks what the boat is for.** It used to add up the growths a seat doubles and take the biggest sum, which is a question nobody asked: the Sail doubles Endurance and Wits together, so a sailor with 1.1 speed and 4.8 acceleration beat one with 3.9 and 1.5, and the ship lost five per cent of its speed while the arithmetic said it had gained. It lays out every goal now and seats the crew for the one you pick.
- The **sailor list sorts by any growth** — Endurance, Wits, Awareness, Strength and the four cannon ones — as well as by type, condition and level, and the growth it was ordered by is shown on every card. Finding the fastest of eighteen sailors meant opening them one at a time before.

### Map — the chart, stood up

![The chart leaning over onto the game’s own terrain, and painted both ways](docs/media/small/stand-it-up.gif)

The chart has always drawn the sea from directly overhead, which is the right way to read a route and the wrong way to read a coast. The game’s own 3D map is not a picture anyone can copy — the client builds it on the graphics card every frame — but the terrain it is built *from* is in your own installed client, one mesh per 12,800-unit sector, on exactly the grid the flat chart’s squares are cut on. So the chart can be stood up: **⛰** on the zoom bar leans it over and puts the real ground under the sea.

- It is the **same chart**, not a second one. The same centre, the same zoom, the same barterers, wharves, habitats, traces and plotted loop — every one of them placed by the camera now instead of by the flat scaling, so they sit on the ground rather than beside it, and the switch either way lands on the water you were already looking at.
- **The world curves away** towards a hazed horizon, the way the game’s own map does and the way a planet does — it is what makes it read as a world rather than a diagram, and the pins, the route and the traces all bend with it.
- The ground **wears the chart’s own squares**: the islands are the colours you know, with the relief of the actual terrain under them. **Neon** draws contour lines over dark water instead, the way the game’s own world map does, and the interval widens as you step back so the lines stay lines.
- **Shift-drag leans and turns it**, an ordinary drag takes hold of the water and carries it, and **Level** puts you straight back overhead facing north. Where you left it is where it opens next time.
- The terrain is cut into the same kind of pyramid as the tiles — the far view draws a few hundred tiles instead of thirty thousand, and the closest zoom draws **the mesh the game itself draws from**, vertex for vertex. Tiles travel packed, a few kilobytes each, with the chart’s own thread of light along the top edge while they are coming — and **Keep this area offline** keeps the ground with the squares, so a crossing with no signal still has islands in it.

### The guide — seven chapters, narrated, and shot against the app as it is

The film was one thirteen-minute run at the whole app. It is **seven chapters** now, each a file of its own with its own subtitles and transcript, and it plays inside the app under **Help** with the seven listed as jump-to points — so the answer to “how does a run work?” is ninety seconds in, not a scrub through a film. Whatever is being named is lit on screen as it is said.

- **To Get has a chapter of its own**, because it is a planner now and not a list: the goal, the days a week you actually sail, the coins held back, what you are willing to do at all, and the day count moving under every one of those choices.
- The Yard opens on **the sailor’s numbers** and types them in, since the barter count decides which islands will deal with you at all and a plan made before it is given is a plan for somebody else’s account. The Map chapter leans the chart over onto the terrain, and the Ship chapter reads a crew off the game’s own screenshots.
- None of it is a mock-up: every frame is the real app being driven, and the only invented thing anywhere in it is the handful of sailors on the community boards, since a machine shooting a film has no deployment with players on it. Every picture in the README was re-shot the same way.

### Community — boards that keep up, and say how they count

What the boards show about you is worked out from the copy the server holds, and that copy is redrawn within seconds of a save reaching it — so a ship fitted, a sailor hired or a run logged is on the boards by the time you walk to them. Before, a change waited on the boards’ own window, and a card once opened never changed at all.

- Signing in puts you **on the boards by name** rather than leaving it to whoever went looking for the switch. The tab says so the first time you open it, **Leave the boards** is one press from there, and leaving is remembered — signing in again does not put you back. You can still be shown as an unnamed sailor, and what would be shared is still listed before you agree.
- Every board says **how it is counted**: a “?” opens the rule in full, and Best ship shows the sum behind the number — *hull 4,000 + parts 194 + crystal 20* — for the top of the board and for your own row.
- **The room the app was written for has a door now.** Discord stands in the masthead beside Help — the sailing server where the routes, the crew builds and what a patch moved are actually worked out, and where three of the four corrections in this release came from. On a phone it keeps its mark and drops the word.
- Your **fleet and your inventory are one fleet**. Keeping a setup puts its hull in the Inventory if none was recorded there, and a hull in the Inventory is a ship in your fleet, listed, sailable and counted on the boards, whether or not a setup was ever named for it.

### The yard — buying with coins, and a count that keeps itself

The app knew what a thing costs at Oquilla’s Eye and knew how many coins you held, and still made you do both halves of the sum by hand.

- Every Crow Coin line on **To Get**, and every coin-priced thing in the **Inventory** panel, carries a **Buy**: it asks how many, says what that costs and what is left of the purse, records the goods in and the coins out as one change, and opens on what the purse can actually cover. A sum that does not work is said rather than quietly clamped.
- **Total Barters follows the runs you sail.** The count that opens the next trade route was typed once and then left to rot while the app watched the very trades it counts go by. Recording a run adds its trades to it in the same change as the goods and the silver, so one Undo takes back all of it, and a run that carries you past a threshold says which route it opened. It is still a field you can type over.

### Put right

Things that were wrong, and are not now.

- **A hold barters to seventy per cent over its limit, not a quarter.** The islands deal right up to the point the hull stops moving, so there is no band where you can sail but not trade. The old figure came from one session in which a 27,000 LT hold seemed to refuse past about 34,000 — which is what a quarter over looks like, and is why it was believed. Chains that were cut short climb further for it, and material runs that were split into several departures go out in one.
- A **named first mate** has no growths of their own. The app credited each of the three half a point of speed, acceleration, turn and brake, which the game’s own panel shows none of, and fed them 100 rations a day where they eat 150.
- **Best ship** was <code>hull tier × 100 + enhancement levels</code>, which rated a +10 green Toro cannon exactly as highly as a +10 yellow Falasi one — three quite different Carracks all landed on 440 and shared first place. A slot is worth its part’s set first and its enhancement second.
- Ticking a stop **Done** on the Map’s run sheet no longer throws the list back to the top — on a nineteen-stop run that was a scroll back down every single time.
- The **hold bar** no longer prints its weight over its own second line, and the parley controls no longer run 613 pixels wide inside a 390-pixel screen.
- On a run’s checklist the **fourth** of an island’s four [Level 7]s can be tapped: the chips ran wider than the column and the last one sat under the hold beside it, taking every click aimed at it.
- Writing a route into <code>gameVariable.xml</code> keeps the untouched original aside as <code>.orig</code> and never writes it again. Before, the second write copied the first write’s output over the only backup.
- Two setups kept in the same moment are two setups; they shared an id before, and the second quietly replaced the first.
- Setting a nest of pets was **twenty presses and twenty saves**: each bird was a button stepped round its six tiers, and every step wrote the save, added an entry to the history and redrew every screen that plans against the hold. That is where the lag came from. The editor holds a draft and lands it in one change.
- On the chart, **Ground, Neon and Level shared a row with the step player** whenever a route was plotted — at twelve hundred pixels as well as on a phone — and the two-finger twist turned the chart against the fingers.
- A stored digest from an older build is **worked out again** rather than left standing, so a scoring change does not leave half a board wearing its old number.

## 1.0 — The yard and the sea

*2026-09-07*

The yard was here already: one inventory, the builds that draw on it, the Workshop and the shopping list. This release adds the sea you cross to pay for it — a **Map** with every barterer on it and the loop through them timed at your own hull’s speed, a **Barter** tab that plans a run on today’s board and sails it on the chart, the **Quests** the ocean hands out free, the **Ship** you sail it in, and a **Community** harbour — and the yard picks up what the sea brings back.

### Map — a chart of the sea, with your shopping list on it

![The Map, a pin for every barterer holding something on the list](docs/media/small/map.png)

A new tab. The **Map** is the To Get list drawn on the game’s own chart. Every pin is one of the 91 barterers, holding something you are short of; open one and it says what it hands over, how many exchanges are left and what the parley costs at your own Barter level.

- All 91 barterers, Levels 1 to 7, on the game’s own tiles, placed from client positions to within a pixel; the chart zooms from the whole sea to an island’s rooftops.
- One strip of switches — *On the chart* — says what is drawn: barterers, monster habitats, the 58 wharf managers, guild wharves, island names, your own traced routes.
- Monster habitats stand at the centre of each species’ spawns, kept to open water, each with its picture from the codex, and a ground switched on is drawn as its water.
- Two community maps are fitted to the chart on their island names: Awabi’s *Road to Cox*, and Vell’s waters from gpw’s ocean map.
- A ruler measures any two points, with the game’s own coordinates under the pointer, and a minimap you can drag out of the way.
- The sea’s clocks sit over the chart: the time to the daily, weekly and barter resets, and when Vell is next up on your servers.
- **Keep this area offline**: the tiles of the view you are on, a level either side, kept in a store the cache never sweeps.

### Map — a loop that says how long it takes

![Plotting a barter loop; every leg gets a distance and a time](docs/media/small/chart-the-loop.gif)

Plot the loop through everything you are short of and every leg comes back with its length and its minutes — bent round the land, at the speed *that* hull actually makes with those parts and those sail seats.

- What 100% is in metres the game never says, so the chart uses what legs timed in game gave — 8.75 m/s at 100%, and 23 s a leg getting under way and coming in — as a range a tenth either way. A ship that keeps another pace is timed with **Arrived** on the Barter tab’s cockpit, and after five legs its own figure is used.
- The **rations** aboard drain over the route at an estimated rate; the Route tab says the stop they run low after and puts a rations call in at the nearest wharf manager. An overweight leg sails slower, and its minutes say so.
- Parley is budgeted at one trade a stop or at every attempt the offer allows; the stops past what your bar covers are marked, and a button trims to them.
- A leg the router could not bend round the land is drawn dashed and red and named in the panel, never a straight line through an island passed off as a course.
- Routes are kept by name, a replaced one is kept as the previous, and a route travels in a link or a small JSON file.
- **Put it on the game’s map** writes the stops into your own world map as favourites, or as one of its three navigation loops, the untouched file kept beside it — and the game’s map comes the other way, its bookmarks and loops landing on the chart.

### Map — draw a route the list cannot express

![Three stops, a freehand line and a word, drawn straight onto the sea](docs/media/small/draw-a-route.gif)

Click the sea for a numbered stop, drag to sketch a line, or type a word straight onto the water. Every mark is a place on the chart, so it all pans and zooms with the tiles.

- Eight inks, three pen widths, three sizes of writing, a shaded area, and an undo that walks back through stops, strokes and words in the order they were made.
- Legs bend round the land like a barter route’s, and a stop dropped on a headland steps off into the water beside it.
- A trace is kept by name and travels in a link or a file; twenty live on a shelf, and **Browse all** opens a library with a search over names, notes and the words written on them.
- A kept trace can be a **lane**: every route near it is drawn along it and timed as the game sails it.

### Map — a drawing in a link

![Three stops, a line and a word named and copied as a link; opened on another save, the chart flies to the drawing](docs/media/small/share-a-drawing.gif)

A drawing is a thing to hand round. **Copy link** puts the whole trace — stops, notes, line and words — into one address; whoever opens it gets the chart flown to the drawing, on any browser, with nothing to install and nothing of their own touched.

- The link carries the drawing itself, not a pointer to it, so it works for someone who has never opened the app before.
- A trace taken in from a link is on the water like one drawn here: to draw on, keep by name on the shelf, lay over the chart with its eye, or send on again.
- The same drawing goes into the game’s own world map as favourites, and out as a small JSON file for a guild’s records.

### Barter — a run planned on today’s board, and sailed on the chart

![Answering what one island shows; the whole board follows, a run is laid out, and Sail this run draws it on the Map](docs/media/small/plan-a-run.gif)

A new tab. The trade-goods barters are not rolled island by island: every refresh the whole sea shows one of forty fixed layouts. So the **Barter** tab asks what one island is showing — tap it from that island’s possible offers — and the whole board follows: every chain the day allows, listed by how far it reaches and what it pays, and the ones ticked are one run.

- The hold is **what is aboard**, weighed against the ship as fitted and the ceiling the islands still deal under; goods ashore are listed by harbour with a Load button.
- The **sailing orders**: cash out today or build the stocks, which levels a wharf sells, land goods on or off, a cap on time under way — and three paces: *fast* keeps under the limit with no calls, *full* does every attempt and leaves the surplus at a wharf before the hull slows, *full, loaded* takes the hold to the barter ceiling.
- **Runs worth sailing**: a search over the board’s chains proposes the most silver, the most an hour and the most a Parley unit; one tap lays a run out.
- Or a run for **a material**: one route through every island ticked, the harbour a give is kept at called at before the first island that needs it, and what to have before casting off named — bought ashore, brought from another storage, or got first.
- The **quests come along**: handed in where the run passes anyway, a stop put in for a taker a short way off, a hunt given a stop at its grounds; the barter quests are counted off the run’s trades.
- **Sail this run** draws the route on the Map and the chart’s panel becomes the run sheet: the trades, the hold and the Parley after each stop, the wharf calls, Done stepping on to the next stop. Saying what an island paid re-counts the rest, and **Record the trip** puts the whole of it in the Inventory as one undoable change.
- What islands paid goes into your own record, and the runs worth sailing are worked out off the page, in a worker with a budget of a second and a half.

### Quests — what the sea hands out free

![The Quests screen, grouped by how often each comes round](docs/media/small/quests.png)

A new tab. Every quest that pays in a ship material, grouped by how often it comes round, with the ones paying in something your plan still wants marked. Claiming puts the reward in stock and ticks the quest until its own reset.

- Tick several and **Finish** records them together as one undoable change.
- A pick-one reward is remembered, so the next claim takes the same one in a single press.
- Keep a set you run every day as a named group, star the ones that matter, and filter by what is still to do, what your plan wants, or one reward in particular.

### Ship — the other half of a ship

![A Carrack with two of its parts on; typing in the Sailing Mastery moves every number](docs/media/small/fit-a-ship.gif)

A new tab. The **Ship** screen carries every hull in the game’s own numbers and fits it out as five slots — the four parts and the sea crystal — each taking the best you already hold, or one you choose.

- All 287 sea crystals from Eltro to Rusalka, plus Ebenruth’s Nol and the Oceanteared Nol, chosen by grade with the effect beside the name.
- A crew planned against the hull’s seats and cabin space: contracts, condition, food, first mates, and the certificates on the shopping list; a sailor’s real numbers can be typed in and are judged against the band their level can hold, and a log of the levels reached tells a fast grower from a slow one.
- Your Sailing Mastery counts toward speed, acceleration, turn and brake; the hold reads as a sum of lines, and says how far past its limit the hull will still sail.
- Keep a whole fit-out as a named **setup** and switch between them here or from the Map, where the route is timed.

### Ship — your build in a link

![Copy link on the Ship tab; opened on an empty save, the link says what the ship is, lists its parts, and one press makes it yours](docs/media/small/share-a-ship.gif)

The hull, its four parts, the crystal, the roster and who sits where, in one **Copy link**. Opened at the other end it says whose ship it is and what is on it, marks each part you already hold, and offers **Make it my ship** — or queues the missing parts as builds, so the Plan prices the way to it.

- Looking costs nothing; taking it replaces that hull’s parts and seats and your roster, and one Undo takes it back.
- A sailor’s typed numbers travel with the roster, so a crew someone has measured is the crew you get.
- On the Community tab a place on the Best ship board opens the same way: that sailor’s boat stood up on the Ship tab, to look at and not to keep.

### Community — the harbour

![The hall of fame: sixteen boards, with your own places at the head of it](docs/media/small/community.png)

A new tab, where there is sign-in: sixteen boards — mastery, the best ship, the best sailor, the most silver from runs, the most monsters hunted, the luckiest at the anvil and the rest — and the fleet in numbers: the hulls most sailed, the parts most fitted, the islands most plotted, the quests most done.

- Only the sailors who take part are on it, by name or as an unnamed sailor, and what would be shared is shown before anyone agrees.
- A place on a board opens what it is about: the Ship tab stood up on that sailor’s boat, to look at and not to keep, one press back to yours.
- The profile keeps a **tally** of the career — quests claimed, runs sailed, things made, attempts at the anvil; Undo takes a count back with the thing it counted.
- **Menu → Feedback**: something wrong, an idea, or something else, with the section and the build attached; it reaches whoever runs the site.

### The yard — what the sea brings back to it

The Plan, the Inventory, the Workshop and To Get are as they were, with what the new tabs feed them: a **Today** strip on the Plan with the quests still open that pay in something on your list, the time to the daily, weekly and barter resets, when Vell is next up on your servers, and the pace each build has been moving at.

- Anything the Central Market sells is priced from the Market itself, per region, and the app says how old the number is; the last prices a browser saw stay on hand offline.
- Vell’s EU and NA timetables, correctable where they are shown, with a reminder a quarter of an hour before — by push, where the deployment has a key pair.
- The trophies the sea monsters drop are in the book: a Usable Pirate Ship’s Remains chops into a Deep Tide-Dyed Standardized Timber Square, a Khan’s Tendon dries into ten Moon Vein Flax Fabric, ten Broken Cannons or two hundred seals make a Cox Pirates’ Artifact. The plan still buys those unless you switch one to *Craft it*, since the shop is the road and the trophy a side door.
- The small craft too: a Cog two ways, three rowboats and a raft.
- Every kind of item has a **home**: an item’s count is what is in your bags plus every storage you have noted it at, a trade good is never in the bags, and new goods can land at Iliya instead.
- **Redo** beside Undo; Import asks whether to replace or merge, keeping the higher count of anything counted twice; exports are dated; the shopping list copies as **CSV** and prints legibly on white.
- A field guide behind one quiet dot: the game’s own windows, so a number here can be traced to the screen it came from.

### Around the app

Every section sits in a **dock** across the top of a wide screen, the icon over the name; on a phone four sit at the thumb and the last slot opens the menu. That **Menu** — `M` on the keyboard — is the one menu the app has: every section, Find, the trip log, Undo and Redo, your save, the help and the settings.

- **Find** on Ctrl+K (or `/`): an item opens in the Inventory’s panel, a tab opens; the digits 1–9 switch tabs, `0` the tenth.
- **Log a trip** records everything you brought back in one box, as one undoable change.
- **Profiles**: separate saves on one browser, for an alt or a what-if; the Map’s routes and traces and the Barter tab’s board and run belong to the profile, so they export, sync and switch with it.
- Every choice the app asks for goes through one picker: pictures, a fact beside each name, a search that ranks a name starting with your letters first.
- The address bar names the tab and the open item, so a place survives a reload, travels in a link, and Back retraces your steps.
- Quantities read the way your browser writes them, and item look-ups open BDOCodex in any of twelve languages.
- A **light theme**, under Menu → Theme, that follows the system when asked. One phone query, so a phone on its side gets the phone’s shell — and on the Map, the chart — instead of the desktop’s header eating the screen.
- Hit areas of forty pixels under a finger; the faint inks lifted to read against the ground; the bottom sheets clear a phone’s gesture bar; a name on every search box, a state on every filter, a name on every dialog; Escape shuts the menus.
- A thing done is answered with a small burst of light where the tap landed — a soft glow instead when motion is asked to keep still.

### What the save keeps

A build’s route choice, the sort and the filters on the Plan and the Inventory, each tab’s place on the page — all kept across a reload.

- A **named route** is never dropped to make room for “Previous route”, which has a slot of its own; a ninth asks which to replace.
- The undo history remembers only the fields a change touched and is trimmed to a budget in bytes; a write the browser refuses is said out loud, with **Export now** beside it, and a save that will not parse is copied aside before anything is written over it.
- An import says which names this version does not know. A link travels slim, says how long it is, and warns when a chat would cut it.
- The game file’s **Restore** puts the old block back byte for byte, whatever Version the client writes, BOM kept; the file from before the first write stays beside it as <code>gameVariable.xml.orig</code>.

### Underneath

None of this is visible, and all of it is why the rest works.

- Every screen is its own module; the planner stays pure, and each screen is a projection of it.
- Offline, the app runs from a snapshot of one deploy — never a mixture of two; a newer deploy installs behind the page and waits for the next visit.
- The barter catalogue is served as data rather than as script, and everything heavy travels compressed; the tiles are told to be kept for a year by every cache on the way.
- The tour’s library is vendored, so the page needs no CDN and the CSP can stay shut.
- <code>/healthz</code> says whether the database answers; push subscriptions go only to the real push services; an Origin check on every write; a schema version and a runner for the next change; <code>npm run backup</code> and <code>restore</code>.
- The Market relay spends at most twenty-five seconds on a call and answers the rest from the copy it holds.
- A test suite of 561, run on every push, covering the cost model, the sync API and the client in a real browser.

### The tour, and the film

The guided tour walks the new sections as well as the yard, pointing at each thing on your own screen, and the walkthrough film goes on from the yard to the sea and the harbour — a run on today’s board, sailed on the chart. Neither is a mock-up: they drive the real app, so a screen that changes makes them wrong until they are shot again.
