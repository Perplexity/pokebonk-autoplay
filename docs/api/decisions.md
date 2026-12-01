# Dialogs (`observation.decision`)

In the choice phase the observation carries the open dialog:

```ts
interface Decision {
  kind: DecisionKind;      // one of the 23 kinds below
  method: string;          // the game's own name for the dialog it opened
  title: string;           // its title or context line
  options: { id: string; label: string; data: Record<string, unknown> }[];
  extras: Partial<Record<ExtraAction, { needsTarget: boolean; effect: string }>>;
  context: Record<string, unknown>;   // facts of the whole dialog
  serial: number;          // the dialog's number in the run, from 1
}
```

An option's `id` is short and stable within its dialog; `label` is for people (in the game's language when the game
gives one); `data` is the game's own data for the option, copied. The answer is a `ChoiceAction`: an option's index,
or one of `extras` ([actions.md](actions.md)). What may be answered is in `observation.mask`.

Each section below gives what the game asks, the options and their `data`, the extras, the `context`, and **what the
player answers and why** (the player's own rules; the plan's settings it names are data of the plan). Recorded
examples, request and response, are in [examples/](examples/) under the kind's name where a recorded run met it.

## `levelup`: a level-up

The game offers cards for a level gained. **Options:** the offers; `id` is `<kind>:<key>` (`newMove:…`, `upMove:…`,
`newVit:…`, `upVit:…`, …); `data` is the game's offer: `kind`; `rarity` (0 common upward); `key`; for a move, its
number `id` (a move of another League member also has `from`, that member) and for a level of a held move its `slot`
and `ups` (each `{ key, value, label }`, e.g. `{ "key": "area", "value": 0.15, "label": "+15% area" }`); for a vitamin,
`vit` (its key). `label` is the offer's name when the game's offer carries one, else its key (`m540`, `vcalcium`, as level-up
offers are recorded today): look a move up by its `id` in the tables. **Extras:** `refresh` (new offers, one refresh), `skip` (take nothing, gain Pokédollars, one
skip), `banish` (target: remove that offer from the run, then new offers), `banishKit` (target: banish the move and
every move of the same kit; for moves of another League member only). **Context:** `rerolls`, `skips`, `banishes`
(uses left), `pendingLevels`, `level`.

**The player:** scores each offer: a new move or a level for a move by the plan's build for the Pokémon (the fusion
and the kit first, then what the move's damage and shape are worth); a vitamin by what its levels are worth to the
build in the current phase of the plan (farm vitamins early, final vitamins late), with the godroll (a vitamin
forgotten at Hypno and taken again on legendary cards once luck is high) and its sink. It banishes an offer the build
must never take, or junk, while banishes are spare; refreshes when the best scores under `rerollBelow`; skips (for
Pokédollars) when it scores under `skipBelow`, keeping back the refreshes and skips the godroll and the final stage
need; otherwise takes the best. The reason names the offer and its score.

## `evolution`: an evolution branch

**Options:** the forms (`id` the species number; `data.species`). **Extras:** `decline` (stay as it is) when the game
allows it. **Context:** `from`, `stay`, `stone`, `baby`.

**The player:** evolves into the first form it may take.

## `item`: an item found

**Options:** one, the item (`data.key`, `data.owned`: how many are held). **Extras:** `sell` (Pokédollars instead).
**Context:** `gold`.

**The player:** takes it, unless it is worth less than `itemSellBelow` to the build: then sells it.

## `itemChoice`: take one of several items

**Options:** the items (`data.key`, `data.owned`). **Extras:** `sell` (take none, gain Pokédollars). **Context:** `gold`.

**The player:** the one worth most to the build; none worth `itemSellBelow`: sells.

## `blessing`: a blessing

**Options:** the blessings (`data`: the game's blessing with its `mods`, the stat changes, and `rarity`). **Context:**
`subtitle`.

**The player:** the first stat of the plan's blessing order that is offered (of two cards of one stat, the rarer);
otherwise the one whose stat changes are worth most to the build.

## `seals`: waking the zone's guardian

The game offers seals to put on the fight (harder fight, more reward). **Options:** every subset of the offered seals
(`id` `none` or the seals joined by `+`; `data.seals`). **Extras:** `decline` (not now: the guardian stays asleep).
**Context:** `species`, `legendary`, `offers`, `kept`.

**The player:** the subset with the most seals of the plan's list, at most `sealMax` for the zone (of equal size, the
one whose seals come first in the list); none of them offered: wakes it without seals.

## `sanctuaryPath`: the portal to the sanctuary

**Options:** `sanct` (the classic path: fight the legendary; `data.species`) and `direct` (straight to Overtime, no
legendary fight). **Extras:** `decline` (stay in the zone). **Context:** `species`, `competitive`, `sealsKept`.

**The player:** `sanct`.

## `leaveSanctuary`: leaving the sanctuary

**Options:** `ot` (go on to the Overtime dialog; `data.opensOvertimeDialog`) and `leave` (end the run now, a victory).
**Extras:** `decline` (stay). **Context:** `shrineRelit`.

**The player:** `ot`.

## `overtimeStart`: start Overtime

**Options:** `start`. **Extras:** `decline` (not now). **Context:** `sealsKept`.

**The player:** starts it.

## `overtimeOffer`: an Overtime offering

Between rounds, the tide offers a modifier. **Options:** the offerings (`data.key`). **Extras:** `decline` (take
none). **Context:** `round`, `held` (offerings taken), `bonus` (the bonus so far).

**The player:** the first offering of the plan's list that is offered; none: declines.

## `trade`: a trade (Porygon's altar, the fossil ruins)

**Options:** the trades (`data`: the game's offer; Porygon's ids are `<stat up>><stat down>`, with `boon` and
`bane`), masked where the game marks one off. **Extras:** `decline`. **Context:** `species`, `help`.

**The player:** at Porygon, the first stat of the plan's list that an offer raises without lowering another of the
list; at the fossil ruins, the plan's fossil; otherwise declines.

## `shop`: the shop

**Options:** the stock (`data.key`, `data.price`, `data.sold`, `data.owned`), masked when sold, too dear or at its
maximum; the shop stays open after a purchase. **Extras:** `reroll` (pay for a new stock), `sell` (open the sell
list: `shopSell`), `leave`. **Context:** `gold`, `rerollCost`.

**The player:** buys the item worth most to the build while it is worth at least `shopMinWorth`; when nothing is,
restocks while the price is at most `restockShare` of the Pokédollars held; otherwise leaves.

## `shopSell`: the shop's sell list

**Options:** the items held (`data.key`, `data.owned`, `data.refund`: what the shop pays, `data.rarity`). **Extras:**
`leave` (back to the shop). **Context:** `gold`.

**The player:** sells nothing: leaves.

## `ditto`: Ditto copies an item

**Options:** the items held (`data.key`, `data.owned`), masked at their maximum. **Extras:** `decline`.

**The player:** copies the one worth most to the build.

## `party`: a Pokémon wants to join the team

**Options:** the allies to release for it (`data.species`, `name`, `shiny`, `bst`), the shiny partner masked.
**Extras:** `decline` (the newcomer leaves). **Context:** `incoming` (`species`, `name`, `bst`).

**The player:** releases the weakest ally (by base stat total) when the newcomer is stronger; otherwise declines.
(Never met in real play so far.)

## `shinySwap`: a second shiny partner

**Options:** `swap` (`data.current`, `data.incoming`). **Extras:** `decline` (keep the current partner).

**The player:** keeps the current partner. (Never met in real play so far.)

## `relic`: rift relics

**Options:** the relics, or, with three held, relic × the held relic it would replace (`id` `<relic>@<slot>`;
`data`: the game's relic, its `rarity` and `mods`, and `replaces`). **Extras:** `decline`. **Context:** `held`.

**The player:** a relic of the plan's take-at-sight list first; otherwise the best by rank (rarity, then what its
stats are worth to the build), and with three held only one that ranks above the worst held, in its place.

## `dojo`: the Karate dojo's trials

**Options:** the three trials offered (`id` `<trial>:<belt>`; `data.key`, `data.belt`, and the trial's numbers:
goal, time limit, …). **Extras:** `decline` (close the dojo). **Context:** `lastStat`, `onFailure` (a failed trial
closes the dojo for the rest of the zone).

**The player:** the trial with the highest belt the plan takes it at; none: declines.

## `dojoPrize`: the blessing a trial is fought for

**Options:** the blessings (`id` the stat; `data`: `mods`, …). **Extras:** `decline`. **Context:** `trial` (`key`,
`belt`), `lastStat`.

**The player:** the first stat of the plan's prize list that is offered; otherwise the one worth most to the build.

## `slots`: the slot machine

**Options:** `spin` (`data.price`), masked when too dear; the machine stays open after a spin that pays no item.
**Extras:** `leave`. **Context:** `gold`, `cost`, `spins`, `spinsUntilInsured`, `curseSpent`, `last` (the last
spin's result), `notExposed` (the ×10 batch and holding the key are not offered: the game gives them the price and odds
of single spins).

**The player:** spins while one spin costs at most `slotShare` of the Pokédollars held (or always, at the luck the plan
names); otherwise leaves.

## `forget`: Hypno

**Options:** each move held (`id` `move:<slot>`; `data.what` `move`, `slot`, `key`, `level`, `refund`, `fusion`,
`linked`; the last move masked), each vitamin (`id` `vitamin:<key>`; `data.what` `vitamin`, `key`, `level`, `refund`),
and `lesson` (Hypno's lesson for a free slot). **Extras:** `leave`. **Context:** `gold`, `lessonReady`,
`freeMoveSlot`, `rule`.

**The player:** forgets a move the build has no place for; takes the zone's lesson for a free slot once; forgets the
godroll's vitamin once luck is high enough; in the final stage forgets the vitamins that are not the final ones;
otherwise leaves.

## `lesson`: Hypno's lesson

**Options:** the lesson's three offers, shaped like level-up offers. **Extras:** `decline` (the lesson is kept).
**Context:** `zoneKey`.

**The player:** the offer that is the best-placed move of the build's kit; none of the kit offered: declines.

## `fusion`: Bill's machine

**Options:** for every pair of moves that is ready, `fuse` and, where the game allows it, `link` (`id`
`<how>:<a>+<b>`; `data.how`, `a`, `b`, `moveA`, `moveB`, `recipe`, `recipeKind`). **Extras:** `leave`. **Context:**
`notReady` (pairs not ready, and why), `rule` (a machine works once).

**The player:** fuses the build's fusion once both moves are at the level the plan names; otherwise links two moves of
the kit; otherwise leaves.
