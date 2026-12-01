# Actions

`decision.action` is one of two kinds, by the observation's `phase`:

```ts
type Action = PlayAction | ChoiceAction;
```

## Play: `PlayAction` (phase `play`)

Held for one decision interval: 3 simulation steps at 60 Hz, that is 1/20 s of the run's clock.

```ts
interface PlayAction {
  type: 'play';
  move: 'none' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | number;
  jump?: boolean;
  dash?: boolean;
  ultimate?: boolean;
  interact?: boolean;
  form?: boolean;
  incense?: boolean;
  fuse?: boolean;
}
```

| Field | Meaning |
|---|---|
| `type` | `'play'`. |
| `move` | The direction to walk, **relative to the world, not the camera**: `n` is −z (north of the map), `e` is +x, clockwise; `none` stands still. Also accepted as its index 0–8 in that order (`MOVES`). To carry it out with keys, turn it by the camera's yaw (`observation.snapshot.camYaw`): the keyboard's "up" walks along (−sin camYaw, −cos camYaw). |
| `jump` | Press jump once. Always accepted; the game decides the effect (extra jumps left: `snapshot.player.jumpsLeft`). |
| `dash` | Press dash once (the slide). Always accepted; it has an effect only when `snapshot.player.dashReady`. |
| `ultimate` | Press the ultimate. Only when the mask allows it (charged and not running). |
| `interact` | Press interact (the game's E key): open the chest, use the altar, the shop, the portal… in reach. Only when the mask allows it. |
| `form` | Max form (the game's F key): spend one charge to transform. Only when the mask allows it. |
| `incense` | Burn one Incense to open a rift ahead (the game's C key). Only when the mask allows it. |
| `fuse` | Burn three Incense for a fused rift (the game's X key). Only when the mask allows it. |

A button left out is not pressed. Every button is pressed once per decision (the game sees one key press, not a held
key).

## Choice: `ChoiceAction` (phase `choice`)

The answer to the open dialog (`observation.decision`, [decisions.md](decisions.md)).

```ts
type ChoiceAction =
  | { type: 'choice'; option: number }
  | { type: 'choice'; extra: ExtraAction; target?: number };

type ExtraAction = 'refresh' | 'skip' | 'banish' | 'banishKit' | 'take' | 'sell' | 'decline' | 'leave' | 'confirm' | 'reroll';
```

| Field | Meaning |
|---|---|
| `option` | Pick the option at this index of `decision.options` (allowed when `mask.options[option]` is true). |
| `extra` | Instead of an option, one of the dialog's extra actions (listed in `decision.extras`, allowed by `mask.extras`). |
| `target` | For an extra action aimed at an option (`decision.extras[extra].needsTarget`: `banish`, `banishKit`): that option's index. |

What each extra does in each dialog is in [decisions.md](decisions.md). In short: `refresh` draws new offers, `skip`
takes none, `banish` removes the target offer from the run, `banishKit` banishes a move of the Pokémon's own kit,
`sell` sells (an item found, or opens the shop's sell list), `decline` closes the dialog without taking anything,
`leave` leaves (the shop, the slot machine, Hypno, Bill's machine), `reroll` restocks the shop, `take` and `confirm`
are in the type, but no dialog of this game build offers them.

## Examples

```json
{ "type": "play", "move": "se", "jump": false, "dash": true, "interact": false }
{ "type": "choice", "option": 1 }
{ "type": "choice", "extra": "banish", "target": 2 }
{ "type": "choice", "extra": "leave" }
```
