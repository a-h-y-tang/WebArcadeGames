# Clusters of Eshcol — Design

(First published as *Bubble Shooter*. The folder and the storage keys keep that name.)

## Concept

A bubble shooter on the story of the twelve spies (Numbers 13). They walked through the land
for forty days and came home with its fruit, one cluster of grapes so large that two men
carried it on a staff. Fruit hangs from a branch; toss more fruit up from the basket, and
where three alike touch they come down. Whatever hung from them falls too. Pick the branch
bare and the spies move on to the next place.

The fruit is that of Deuteronomy 8:8 and Numbers 13:23: pomegranates, olives, honey, grapes,
figs and barley.

## Mechanics

### The lattice

Even rows hold 10 fruits, odd rows 9, shifted right by one radius. A cell is `null`, a kind of
fruit, or `leaf`. `gridToPixel`, `pixelToGrid` and `neighbors` are the only code that knows the
geometry. When the branch sags the whole lattice is drawn `sag` rows lower; rows keep their
numbers, so nothing else changes.

### Tossing

`advance(ball)` moves a ball one fixed step (120 a second), turns it at the walls and says
whether it has touched something. The fruit in flight and the aiming guide (`traceShot`) both
use it, so the guide is always right. `landingCell` gives the nearest empty cell that touches
the branch or another fruit.

### Picking — `landBubble(r, c, kind)`

1. Three or more alike come down, 10 points each.
2. Everything no longer joined to the branch falls, 20 points each.
3. If nothing came down, it is a miss. After `sagEvery` misses the branch sags one row.
4. Bare branch: the place is cleared. Fruit past the line: a try is lost.

The fruit in hand and the next one are always kinds still on the branch. Dry leaves match
nothing and come down only by falling, so none may hang from the branch itself.

### Places, tries and score

- Twelve places, each with its own vine, number of kinds, sag and par (`places.js`). The
  letters in a vine are dealt to the fruits afresh every time.
- Clearing pays 100, and 20 for each toss under par.
- Three tries; one more after every fourth place, five at most. A lost try starts the place
  again with the score it was entered with, so a place cannot be picked twice for points.
- Any place reached can be started from the menu.

## Controls

| Input | Action |
|---|---|
| Mouse, or drag a finger | Aim |
| Click, or lift the finger | Toss (lift below the basket to change your mind) |
| `←` `→` | Aim: a tap for a fine turn, hold to sweep |
| `Space` / `Enter` | Toss, or the main button of a card |
| `↓` / `S`, or tap the basket | Swap the fruit in hand for the next |
| `P`, or the pause button | Pause |

## Code

| File | Holds |
|---|---|
| `places.js` | The twelve places |
| `scores.js` | Everything kept in `localStorage`, checked as it is read |
| `game.js` | State and rules; no DOM |
| `draw.js` | The canvas |
| `ui.js` | Figures, cards, input, fitting the screen, the main loop |

`state` is one of `idle`, `ready`, `firing`, `paused`, `spilled` (a try lost), `cleared`,
`lost`, `won`.

Storage keys: `bubble-shooter-best` (from the first version), `-reached`, `-scores` (five of
`{ name, score, place }`), `-name`.

## Bugs found in the first version

- The mouse aimed wrong whenever the canvas was not drawn at its own size.
- A shot could land on top of another bubble when every cell near it was full, or in a cell
  touching nothing.
- The next bubble was chosen before the shot in the air landed, so it could be a colour no
  longer on the board.
- Speed followed the screen: twice as fast at 120 Hz.
- One press of an arrow key turned the aim almost five degrees, too coarse for a far shot.
- Holding Space fired without stopping, and a press as the game ended skipped the result.
- Nothing pressed the player: the board never moved, and there was only one.
- Colour alone told the bubbles apart.

## Tests

`tests/` was written before the code. `places.spec.js` plays every place with a simulated
careful player, so a place nobody could clear fails the suite. Tests turn `autoStep` off and
call `step()` themselves; `random` can be replaced for a repeatable game.

## Assumptions

- "More levels" means a set of twelve, as in the other polished games here.
- The branch sags for misses, not for every toss: a player who keeps picking is never rushed.
- The places follow the spies north from Kadesh to Rehob and home by Eshcol. Numbers names
  only some of them; the rest are places in the land with a verse about its fruit.
- The title is new because "Bubble Shooter" named only the mechanic, and the project prefers a
  Bible theme where it fits.
- A game left halfway is a finished game: if its score is in the top five it is kept under
  the last name used, or "Friend".
- Verses are King James, checked against a published text.
