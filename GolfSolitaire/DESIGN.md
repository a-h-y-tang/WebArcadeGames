# Golf Solitaire: design

## Concept

The patience game Golf: seven columns of five cards, all face up, cleared onto one
foundation by going up or down a rank. The rules are as they were. The twelve holes,
points, named scores, hints, undo, restart, saving, number keys and the layout for phones
are new.

## Files

| File | What it holds |
|---|---|
| `rules.js` | cards, dealing, moves, and the search for a way to clear the columns |
| `holes.js` | the twelve holes, and how a random deal is chosen |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the game in hand and its score |
| `ui.js` | the cards on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`.

## Mechanics

**Moves.** A move is the number of a column, or 7 to flip. `play` returns a new position,
or null if the move is against the rules. The game keeps the list of moves, and undo,
restart and loading a save replay it from the deal.

**Dealing.** A deal is a number, shuffled by a seeded generator, so a number is always the
same cards.

**The search.** `findWay` tries every move from a position and never looks at the same
position twice. Only the height of each column, the cards left in the stock and the rank
on the foundation matter, so one bit each is enough to remember them. On about 2,400
deals it took 45 ms on average and 0.4 s at worst, on a desktop. It is exact: when it
finds no way, there is none. A test checks it against a plain search.

**Random deals.** Only about 47% of deals can be cleared, so numbers are drawn until one
can.

**The twelve holes.** A throwaway script played each of 1,101 deals that can be cleared
1,500 times, playing any card that goes at random and flipping when none does.

| Hole | Cleared by random play |
|---|---|
| 1–3 | 41%, 30%, 20% |
| 4–6 | 13%, 9%, 6% |
| 7–9 | 4%, 2.5%, 1.5% |
| 10–11 | 0.8%, 0.3% |
| 12 | never; about 19 cards left on average |

**Hints.** The way `findWay` finds is kept while it is followed, so one hint cannot undo
the last. Asking again before moving is free, and so is hearing that no way is left.

**States.** `menu`, `playing`, `stuck` (no move left) and `over`. A stuck game is still in
hand: it can be taken back, restarted or finished.

## Controls

The columns and the stock are buttons, so the keyboard and screen readers can use them.
Clicking anywhere on a column plays its bottom card, as before. A button that was clicked
gives up the focus, so that Space goes on flipping the stock. One reached with Tab keeps
it, and there Space and Enter press the button.

When a hole ends, the screen that comes up answers to nothing for half a second, so a tap
or key meant for the cards cannot press it.

## Screen

All sizes come from `--w`, the largest card width that fits. The columns are spread out as
far as the height allows. In a short, wide window the figures and buttons move beside the
cards.

## Saves

| Key | Value |
|---|---|
| `golf-solitaire-game` | the game in hand; see `game` in `game.js` |
| `golf-solitaire-holes` | the best score each hole was cleared with, which also says which are open |
| `golf-solitaire-best` | the most cards cleared in one deal, kept from the older version |
| `golf-solitaire-scores` | the top five: `[{ name, score, hole }]`, with hole 0 for a random deal |
| `golf-solitaire-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score is kept the
moment a hole is over, under the last name used, and signing it changes the name. If
another tab moves the game on, this one goes to the menu and reads it again.

## Bugs fixed

- More than half of all deals could not be cleared, and nothing said so.
- `N` threw away a game in progress without asking, and closing the page lost it.
- `Space` or `Enter`, pressed once more as the last card was flipped, skipped the result
  and dealt a new game.
- `N` with `Ctrl` or `Cmd` held also dealt a new game.
- The game did not start when the browser blocked storage.
- A card that did not go gave no reason.
- The canvas shrank on a phone, and could not be used by keyboard or screen reader.

## Assumptions

1. **The name stays.** Golf is the common name of this patience game. Classic card games
   may stay unthemed, so only the names of the holes and the verses are themed. The verses
   are from the King James Version, some shortened.
2. **Each hole is scored by itself**, and more points are better, not fewer as in golf. A
   top five of high scores is what was asked for.
3. **Runs pay more**, so there is a reason to plan beyond clearing the columns.
4. **An uncleared hole still scores**, as before, but does not open the next.
5. **Restarting is free, but undos and hints stay charged.** Dealing again from the menu
   starts clean.
6. **Best** beside the score is now the top score. The old record of most cards cleared is
   kept, and shown on the menu until all 35 have been.
