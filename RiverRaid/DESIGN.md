# Bread upon the Waters: design

## Concept

> Cast thy bread upon the waters: for thou shalt find it after many days.
> — Ecclesiastes 11:1

Row a boat of bread up twelve rivers of the Bible. Throw a loaf to every hungry
boat you meet, stop at the resting places to keep up the rowers' strength, and
throw one to the keeper of each water gate so that he opens it.

The game was River Raid: a jet with missiles, one endless river, one saved score
and a trademarked name. The rules and controls are the same. The theme, the rivers,
rocks and currents, the menus and the high scores are new. The folder and the
`riverraid-` storage keys keep the old name, so links and saved best scores still
work.

| Was | Now |
|---|---|
| jet, missile | boat, loaf |
| ship 30, helicopter 60, enemy jet 100 | raft, reed boat, swift boat, for the same points |
| fuel, depot 80 | strength, resting place |
| bridge 500 | water gate |

## Files

| File | What it holds |
|---|---|
| `rivers.js` | the twelve rivers: name, verse, difficulty, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 480 units wide. `y` grows up the river, and `distance` is the boat's own
`y`. The boat is drawn `BOAT_FOOT` above the bottom of the board and the river
slides past it: `screenY = viewH - BOAT_FOOT - (y - distance)`.

**River.** A list of rows 20 units deep, each with a `left` and `right` bank, made as
the boat comes near. The maker picks a width and place, eases towards them, holds
them 6 to 16 rows, and picks again. `riverAt(y)` blends between rows, for both the
picture and the rules. A river is new each time it is rowed.

**Gates.** One every 45 rows. Only a loaf opens one. A boat that runs into a shut gate
loses a life and the gate opens, unpaid; so does one reached in the safe moment
after a mishap. 90 units past the last gate the river is done.

**What is on the water.** Nothing appears near the start or near a gate, and never on
two rows running. Rafts, reed boats and swift boats cross between the banks. From
Kishon on there are rocks, which stop bread, and always leave 56 units of water on
one side. Some rivers have a current that carries the boat to one side, slower than
it can steer.

**Bread.** One loaf in the air at a time, which is what makes aiming matter. It flies
at `LOAF_SPEED` as seen from the boat, so its reach (`LOAF_RANGE`) and the wait after
a miss are the same at any speed. Holding the key throws again as soon as it can.

**Strength.** Goes down 6.5 a second, and up 70 a second at a resting place. A resting
place is also worth 80 if you throw it a loaf, but then its keeper goes home and
you cannot rest there. That choice is the heart of the game. Burning is taken off
before resting is added, so a full boat stays exactly full.

**Being fair.** The boat is a little smaller to the rules than in the picture, and the
water 160 units either way is cleared after a mishap.

**A step**, in order: the boat, new river, other boats, the loaf, what the boat
touches, strength, the end of the river.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between rivers) and
`over`, with `won` for the Jordan.

## Screen

The board always shows the river's full width. `fitBoard()` makes it as large as
fits; spare height shows more of the river ahead (`viewH`, 480 to 760). A loaf's
reach does not depend on `viewH`, so no screen has an advantage in throwing.
Upright phones have the touch buttons below the board, and sideways ones have them
either side. The canvas uses real device pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `riverraid-best` | best score, from before the list existed |
| `riverraid-scores` | the top five: `[{ name, score, river }]` |
| `riverraid-reached` | how many rivers are open |
| `riverraid-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`bread-upon-the-waters.spec.js` has the rules, `rivers.spec.js` the rivers, scores,
saves, keys and window sizes, and `bread-upon-the-waters.touch.spec.js` the phone.
Tests turn `autoStep` off and call `step()` themselves.

`playRiver` in `helpers.js` rows a whole river as a careful person might. Each river
must be cleared with eight seeds, at least six of them within three lives, so a
change that makes a river unfair or impossible fails.

## Bugs fixed

- Depots came at random, so a tank could run dry with none on the way. A resting
  place now comes within a set number of rows.
- After a missed shot at full speed the next could wait almost four seconds.
- A bridge crossed in the safe moment after a crash was never counted, so its
  section never ended.
- When one step could reach two targets, the missile hit the older, not the nearer.
- A best score was lost if the page closed before the game ended.
- Keys held when the last life went could restart the game before the result was read.
- Switching window with a key down left the jet turning, and the game running.
- `Ctrl` with a letter was taken as steering.
- On a phone the page was shrunk to fit, which made its text tiny.

## Assumptions

1. **The rivers are real and so are the verses; the boats, gates and keepers are made
   up.** Verses are from the King James Version, which can be quoted freely. Some
   are part of a longer verse.
2. **Nobody is hurt.** Boats that are fed sail on. A mishap costs a life and the crew
   sets out again.
3. **Twelve rivers instead of one without end.** An endless river cannot be finished,
   and gives no reason to come back but the score.
4. **The boat comes back where it was,** not at the last gate as in the arcade
   original. It is kinder, and was already so.
5. **Points are for giving, not for distance,** with 1000 and what strength is left
   (5 a point, less the row past the last gate) for finishing a river.
6. **A game over offers the same river again** with the score back at zero.
7. **Starting from a later river is allowed to reach the high scores.** It means
   fewer rivers to score in, so it is no advantage.
8. **`Space` starts, goes on and throws.** Presses in the half second after a game
   stops are ignored, as is a key held from before.
