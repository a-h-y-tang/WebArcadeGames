# Jacob's Ladder — Design

Jacob's Ladder is a Bible-themed version of the classic ladders board game
(Genesis 28:10-22). The code keeps the classic names: `LADDERS` are the golden
ladders and `SNAKES` are the serpents.

## Game concept

A race-to-100 board game on an HTML5 canvas. You (a blue token) race a computer
opponent (a red token) up a 10×10 board numbered 1–100. Roll a die, advance,
and hope to land on the foot of a **ladder** (climb up) while dodging the head
of a **serpent** (slide down). First to land *exactly* on square 100 wins.

There are twelve boards, which follow Jacob's life from his dream at Bethel to
his reunion with Joseph in Goshen. Winning on one opens the next.

It is a game of pure luck, with no decisions, as the classic is.

## Mechanics

- **Board:** squares 1–100 in boustrophedon ("ox-turning") order: square 1 is
  bottom-left, the first row runs left→right, the next right→left, up to square
  100 at the top-left. Below it is a **start strip**, "square 0", where both
  tokens wait to set out.
- **Turn:** the current player rolls one six-sided die and advances that many.
- **Overshoot rule:** you must land *exactly* on 100. A roll that would take you
  past it does not move you, and the turn passes.
- **Ladders** (foot → top) move you *up*; **serpents** (head → tail) move you
  *down*. Applied once, on the square you land on.
- **Angel squares** (boards 4 to 12) give whoever lands on one another roll. An
  overshooting roll made *from* an angel square does not count as landing on it.
- **Win:** landing on 100, by die or by ladder, wins at once.

### The boards

`STAGES` holds each board's name, reference, layout and colours.

| # | Board | Reference | Ladders | Serpents | Angels | Turns to finish alone |
|---|---|---|---|---|---|---|
| 1 | Bethel (the classic layout) | Genesis 28:12 | 9 | 10 | 0 | 39 |
| 2 | The Well at Haran | Genesis 29:10 | 8 | 5 | 0 | 27 |
| 3 | Seven Years | Genesis 29:20 | 8 | 6 | 0 | 27 |
| 4 | Speckled Flocks | Genesis 30:32 | 8 | 6 | 3 | 27 |
| 5 | The Heap of Stones | Genesis 31:46 | 8 | 7 | 3 | 27 |
| 6 | Mahanaim | Genesis 32:1 | 7 | 6 | 5 | 27 |
| 7 | Peniel | Genesis 32:30 | 7 | 8 | 3 | 29 |
| 8 | Esau's Welcome | Genesis 33:4 | 8 | 8 | 4 | 33 |
| 9 | Succoth | Genesis 33:17 | 7 | 8 | 4 | 33 |
| 10 | Bethel Again | Genesis 35:7 | 7 | 9 | 4 | 35 |
| 11 | Mamre | Genesis 35:27 | 6 | 9 | 5 | 35 |
| 12 | Goshen | Genesis 46:29 | 7 | 10 | 5 | 36 |

The last column is the exact mean for one player, counting an angel's extra roll
as part of the same turn. A race ends sooner, when the first of the two arrives.

Boards 2–12 came from a throwaway random search that kept only layouts in which
no ladder or serpent crosses another or runs through another's end square, then
picked for length. The layouts are fixed data; nothing is generated in the game.
The tests check every board: no chained jumps, no shared squares, no angel on a
ladder or serpent, and never six serpent heads in a row (which could not be
passed).

## Controls

- **Roll Die**, or **Space** / **Enter**: roll on your turn; start or carry on
  from the menu and the result.
- **◀ ▶** on the menu, or the left and right arrow keys: choose among the boards
  opened so far.
- **Boards**: leave the game for the menu.
- On a phone everything is a button on the page, so no touch bar is needed.

Saved in `localStorage`: games won (`snakes-and-ladders-wins`, the original key,
so old totals are kept) and the furthest board opened (`jacobs-ladder-unlocked`).

## Code structure

`game.js` is a single classic (non-module) script so its state and logic are
reachable as plain globals from Playwright's `page.evaluate`.

- **Pure logic:** `applyJump(pos)`, `computeMove(pos, roll)`, `rollDie()`.
- **State:** `stage`, `positions`, `currentPlayer`, `phase` (`idle` | `playing` |
  `over`), `winner`, `lastRoll`, `unlocked`, `wins`.
- **A turn** is worked out at once by `takeTurn()`, which then queues `anim`, a
  list of segments that only *show* it: the die, a hop per square, the ladder or
  serpent, a short rest. The HUD, message and result follow the animation, so
  they never give the outcome away early.
- **Time** all goes through `advance(ms)`, called from `requestAnimationFrame`.
  That includes the computer's pause before rolling (`cpuWait`). Frames run only
  while something is moving. A hidden tab gets no frames, so the game waits.
- **Test seams:** `forcedRolls` scripts the die; `advance(ms)` and `settle()`
  move the animation without waiting for real time.
- **Size:** everything is drawn in a fixed 500×536 world. `fitBoard()` finds the
  largest board that leaves room for the text and buttons, below it on an upright
  screen and beside it on a wide one, and backs the canvas with device pixels.
  The still parts are painted once per size into `boardArt`.
- **Reduced motion:** with `prefers-reduced-motion`, tokens go straight to where
  they end up.

## Bugs fixed

1. Holding Space rolled on every key repeat, and pressing it as the winning roll
   landed skipped the result. Repeats are ignored, nothing can be pressed while
   a token is moving, and keys wait half a second after a result.
2. The game did not start at all when the browser blocked storage.
3. Tokens that had not set out were drawn on square 1.
4. On a phone the status line still said "press Roll (or Space)".
5. Tokens jumped straight to their final square, so a ladder, a serpent or a
   wasted roll near 100 went unexplained. Moves are now shown and described.
6. The board was a fixed 500×500 image: blurred and hard to read on a phone, and
   taller than a small laptop window.
7. A corrupt saved total showed as `NaN`.

## Assumptions

- **Two players only:** one human against one computer.
- **No bonus turn on a six.** Only angel squares give another roll.
- **No difficulty levels.** With no choices to make, the computer cannot play
  better or worse, so later boards differ in length and danger, equally for both.
  Opening a board is therefore partly luck; you can try again as often as you like.
- **The first board stays the classic one**, for returning players, though it is
  longer than those after it.
- The notes under each board's name are short paraphrases, not quotations.
- The angel squares are an addition to the classic rules, prompted by Genesis
  28:12 and 32:1.
