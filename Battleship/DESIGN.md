# A Draught of Fishes: design

## Concept

A searching game on Luke 5. Simon's boat and the boat of James and John, "which were
partners with Simon" (Luke 5:10), each keep one half of the water. Each crew knows where
the shoals lie in its own half; the other crew has to find them, one cast at a time.
The first to find every shoal has the morning.

It was Battleship: one game against one opponent, with fleets, shots and a single saved
number. The rules are the same. The ships are shoals of fish and a shot is a cast of the net.

Twelve waters, each with a verse about the sea, its boats or its fish.

## Files

| File | What it holds |
|---|---|
| `waters.js` | the twelve waters: verse, size, shoals, rocks, nets and the other crew's eye |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules, the other crew and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay`, `updateHud` and `say` in `ui.js`, and
otherwise does not touch the page.

## Mechanics

**Laying.** A shoal lies along or down, on open water, and may touch another. It is laid
so that it always fits: near an edge it is moved in. Tapping a shoal already laid takes it
up again. Casting starts only when the player says they are ready.

**Casting.** A cast finds a fish or nothing. When the last fish of a shoal is found, the
whole shoal is shown. The crews take turns, and the player goes first.

**Rocks** lie in the same places in both halves. No shoal lies on one, and nobody can cast there.

**Two nets.** In deep water each crew casts twice a turn.

**The other crew** gets `look(board)`: what has been cast for, and the sizes still to be
found. Where the shoals lie is not in it, and a test holds that true. It tries every way a
shoal still missing could lie, and counts for each square how many of them cross it. A way
that runs through a fish already found counts far more, and one through two more still.
Each water has an `eye` from 0 to 1: how often the crew casts at the best square. Otherwise
it casts beside a fish it has found, or, with none, anywhere.

**States.** `idle`, `placing`, `casting`, `ending` (a moment to see the board before the
card), `paused`, `cleared` and `lost` (the cards between waters) and `over`, with `won` for
the last water.

## Saved in the browser

| Key | What |
|---|---|
| `battleship-scores` | the top five: name, score, water |
| `battleship-reached` | the furthest water open |
| `battleship-name` | the last name signed |

If storage is refused, the page keeps them in memory until it is closed.

The first game's `battleship-best` was a count of shots, fewest best, so it cannot join the
list. It is left where it is and not shown.

## Bugs in the first game

- With both 10 by 10 boards side by side, a square on a phone was about 17 pixels wide.
- The computer searched every board in the same order from the top left, so ships along the
  bottom were always found last.
- A misplaced ship could not be moved, and the battle began with the last one laid.
- The computer's shot landed at the same instant as the player's, so it was easy to miss.
- The result covered the board at once, so the last shot was never seen.
- A press on the page's button and Space could both be used only for starting: there was no
  way to play with the keys.
- Refused storage stopped the game from loading.

## Assumptions

- The folder and the catalogue id stay `Battleship` and `battleship`, so links go on working.
- The contest between the boats is the game's own. In Luke they are partners who help each
  other fill both ships.
- Lost, a water is tried again with the score kept, for one of three lives. Nothing is
  scored for a water lost, so losing never pays.
- A game may start at any water reached, so the score list shows the water.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- No sound, like the other games here.
