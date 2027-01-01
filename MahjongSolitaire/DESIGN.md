# Mahjong Solitaire: design

## Concept

The tile-matching patience game. Tiles lie in stacks, and free pairs with the same face are
taken until the board is clear. The rules are as they were. The twelve boards, points, named
scores, restart, saving, hints that lead somewhere, keyboard play and the layout for phones
are new.

## Files

| File | What it holds |
|---|---|
| `rules.js` | tiles, dealing, which are free, and the search for a way to clear a board |
| `boards.js` | the twelve boards |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the game in hand, its clock and its score |
| `ui.js` | the tiles on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`.

## Mechanics

**Free.** A tile is free when nothing lies on it and the place to its left or right on the
same layer is empty. Two free tiles with one face can be taken.

**Boards.** A plan gives the height of the stack at each place, one digit a place. Board 1
is the pyramid the game has always had.

**Dealing.** Two free tiles at a time are taken from a board without faces until none is
left, starting over if the last ones lie on each other. Each two pairs in a row then get one
face. That order is a way to clear the board, so every deal has one. It is drawn from a
seeded generator, so a number is always the same deal.

**The search.** `findWay` tries every pair from a position and never looks at the same
position twice. If every tile left of a face is free it takes them at once, since that can
only help. It gives up after 8,000 positions and says so.

**Hints.** The way from the deal, or the last one found, is kept as long as the pairs taken
are in it. Taking one of its later pairs early does no harm, because a tile that goes only
frees others. When the way is lost, `findWay` looks for another.

**How hard the boards are.** A throwaway script took any pair at random until none was left,
480 games a board.

| Boards | Cleared by random play |
|---|---|
| 1–4 | 55%, 62%, 59%, 57% |
| 5–8 | 51%, 47%, 47%, 45% |
| 9–12 | 48%, 41%, 39%, 42% |

The same script asked `findWay` for a way after six random pairs, 60 times a board. It gave
up 27 times in 720, and took 0.4 s at worst on a desktop.

**States.** `menu`, `playing`, `stuck` (no pair left) and `over`. A stuck game is still in
hand: it can be taken back, restarted or finished.

## Controls

The tiles are buttons. Only one of them is a Tab stop, and the arrow keys go to the nearest
uncovered tile that way. When a board ends, the screen that comes up answers to nothing for
half a second, so a tap or key meant for the tiles cannot press it.

## Screen

All sizes come from `--w`, the largest tile width that fits. In a short, wide window the
figures and buttons move beside the board.

## Saves

| Key | Value |
|---|---|
| `mahjong-game` | the game in hand, with the pair last hinted; see `game` in `game.js` |
| `mahjong-boards` | `{ score, time }` for each board cleared, the best of each; time in milliseconds |
| `mahjong-scores` | the top five: `[{ name, score, board }]` |
| `mahjong-name` | the last name used |
| `mahjong-best` | the fastest time of the older version, in seconds; read as a time for board 1 |

If the browser blocks storage they last as long as the page. A top five score is kept the
moment a board is over, under the last name used, and signing it changes the name. If
another tab moves the game on, this one goes to the menu and reads it again.

## Bugs fixed

- A hint was any pair, and following hints could lose the board.
- Nothing said when a board could no longer be cleared.
- After a win, `U` brought the last pair back, and it could be won again.
- `N` threw away a game in progress without asking, and closing the page lost it.
- The clock ran on while the page was hidden.
- `H`, `U` and `N` also answered with `Ctrl` or `Cmd` held.
- The game did not start when the browser blocked storage.
- A tile that could not be taken gave no reason.
- The canvas shrank on a phone, and could not be used by keyboard or screen reader.
- Several faces were hard to tell apart when small: three green leaves and three red
  lanterns and cards.

## Assumptions

1. **The name stays.** Mahjong solitaire is the common name of this game, and is played
   alone with no stakes.
2. **The faces are things God made**, 24 of them, to go with Psalm 104:24. One of the old
   ones, a hanafuda card, came from a gambling game.
3. **The theme is in the boards' names, shapes and verses**, from the King James Version,
   some shortened. Their shapes are only likenesses.
4. **Tiles lie whole on each other**, as before, not half across two.
5. **Points, not time, rank the scores**, as the boards differ in size. Speed still pays.
6. **A board not cleared still scores** for its tiles, but does not open the next.
7. **Restarting is free, but time, undos and hints stay charged.** A new deal starts clean.
8. **Free tiles are brighter**, which shows what the rules already tell.
