# Tents of Abraham: design

## Concept

The patience game TriPeaks: take cards one above or one below the last, until every
tent is down. There is no clock and no losing. The interest is in long runs, which pay
more with every card, and in not having to turn the pack.

The game was TriPeaks Solitaire: one layout, random deals, and a best score. How cards
are taken is the same. The theme, the camps, scoring, undo, hints, saving and high
scores are new. The folder and the catalogue id keep the old name, so links still work.

## Files

| File | What it holds |
|---|---|
| `rules.js` | tables, positions, moves, what they pay, and the search for a way through |
| `camps.js` | the twelve camps: name, verse, shape, pack, deals |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the journey and its score |
| `ui.js` | the cards on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`.

## Mechanics

**Positions.** A table is a deal as laid out and never changes. A position is a bit for
each card left, how many cards of the pack are turned, the card to match, the run, and
the points so far. `play` returns a new position, or null if the move is against the
rules.

**Moves.** The game keeps the list of moves, and the position is always what the rules
make of that list. Undo, restart and loading a save each replay it. What help has cost
is kept apart from the moves, so going back does not give it back.

**Shapes.** A camp is a few rows of text with a `#` for each card. A column is half a
card wide, so a card lies under the ones a column to either side in the next row. A
card with none above it is a peak, and its tent comes down when it is taken.

**Deals.** Each camp has six seeds. A throwaway script tried seeds in turn and kept
those that `findWay` could clear within 15,000 positions, and that a player choosing at
random, who turned the pack only when nothing fitted, cleared about as often as the
camp should allow (1,000 games each):

| Camp | Cleared at random | Camp | Cleared at random |
|---|---|---|---|
| 1 | 100% | 7 | 22–29% |
| 2 | 75–88% | 8 | 16–21% |
| 3 | 62–74% | 9 | 12–14% |
| 4 | 51–62% | 10 | 8–11% |
| 5 | 41–50% | 11 | 4–7% |
| 6 | 34–37% | 12 | 2–4% |

**Hints.** `findWay` searches depth first and remembers the positions it has seen. The
run and the points do not matter to it, so a hint shows a way through, not the way that
pays most. It stops after 60,000 positions; then the hint shows a card that fits, or
the pack, and says it is not sure.

**States.** `menu`, `playing`, `cleared` (the card between camps) and `over`, with `won`
for the last camp. `underway` says whether there is a journey to go on with.

## Screen

The cards are buttons, so the keyboard and screen readers can use them. `#live` tells a
screen reader which card was turned up. All sizes on the board come from `--w`, the
largest card width that fits the space the grid leaves. If height is left over, `--step`
moves the rows apart to show more of the covered cards. In a short, wide window the
figures and tools move beside the tents.

## Saves

| Key | Value |
|---|---|
| `tripeaks-journey` | `{ level, deal, before, cost, hinted, moves }` |
| `tripeaks-tops` | the most each camp has paid, which also says which are open |
| `tripeaks-scores` | the top five: `[{ name, score, camp }]` |
| `tripeaks-name` | the last name used |

If the browser blocks storage they last as long as the page. Saved moves go through the
rules again, so a damaged save cannot break the board, and a score higher than the
camps before it could have paid is refused. A top five score is kept the moment a journey
ends, under the last name used, and signing it changes the name. A journey dropped for
a new one is kept the same way.

The saved journey is the one to trust. If another tab changes it, or the browser brings
back an old copy of the page, the game goes to the menu and reads it again.

## Bugs fixed

- `N` dealt a new game even with `Ctrl`, `Cmd` or `Alt` held.
- The best score was saved only when a game was won.
- Covered cards showed so little on a phone that their ranks were hard to read.
- The game did not start when the browser blocked storage.
- The game could not be played from the keyboard.

## Assumptions

1. **Being stuck does not end the journey.** Undo and restart are there, and they cost
   points. **End and keep score** ends it when the player chooses.
2. **Covered cards stay face up**, as before, so a run can be planned.
3. **The cards not dealt are put away.** A camp uses its tents, one card to match and
   its pack; what is left of the 52 is not needed.
4. **The old best score is not carried over.** It counted one game on another scale.
   It stays in the browser under `tripeaks-best`, unread.
5. **`N` no longer deals a new game.** It would throw away a journey. New journeys
   start from the menu.
6. **Starting from a later camp is allowed to reach the high scores.** It means fewer
   camps to score on.
7. **The cards keep their usual faces.** The theme is in the journey. The verses are
   from the King James Version, some shortened. "The First Altar", "The Tent Door" and
   "The South" are names for places the text describes.
