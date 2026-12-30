# Balm in Gilead: design

## Concept

A falling-pair colour puzzle. Hurts sit still at the bottom of a board 8 wide
and 16 high. Pairs of balm fall from the top, each half its own colour, and four
or more alike in a line clear. Soothing every hurt clears the place.

The game was Pill Drop, with viruses and capsules. The rules are the same; the
theme is now the balm of Gilead (Jeremiah 8:22), and each of the twelve places is
one where the Bible tells of healing. The folder is still `PillDrop`, so that
links and saved scores go on working.

## Files

| File | What it holds |
|---|---|
| `places.js` | The twelve places: name, reference, note, speed and layout |
| `scores.js` | All that is saved in the browser, and the checks on reading it back |
| `game.js` | The rules: the board, the pair, matching, falling, a run, the clock |
| `draw.js` | The canvas: pieces, landing outline, effects, the next pair |
| `ui.js` | HUD, menus, keyboard, pointer, fitting the screen, the main loop |

They are plain scripts sharing one scope, loaded in that order, so that the game
opens straight from disk. The tests reach the same names.

## Mechanics

- **State** is `idle`, `playing`, `paused`, `cleared`, `lost`, `over` or `won`.
  While playing, **phase** is `falling`, `clearing` or `settling`.
- **The pair** is `{ r, c, orient, colors }`. `pairCells()` gives its two cells.
  Turning tries the spot itself, then one to the right, left and down, and in a
  slot one cell wide turns the pair end over end.
- **Landing** writes two cells with the same `pair` number, then `resolve()`
  looks for lines. If there are any they show for 0.32 s, clear, and whatever is
  loose falls a row at a time; then it looks again. If not, the next pair comes.
- **Falling together.** Two neighbours with the same `pair` number are joined. A
  joined pair lying down falls only if there is room under both halves. Clearing
  one half leaves the other with no partner, so it falls alone.
- **Deep hurts** lose their bandage the first time and clear the second.
- **Time** is in seconds, given to `step(dt)`, so the speed does not depend on the
  display. Held keys are timed there too, not by the keyboard's own repeat.
- **Lives.** Three. Losing one starts the place again and keeps the score.

## Places

A layout is a small map of hurts, deep hurts and stone, in `places.js`. Colours
are dealt afresh each time, never three alike in a line. Each place has more to
soothe than the last and falls faster, from 0.8 s a row to 0.35 s. No layout is
higher than eight rows, which leaves eight to steer in.

A test plays every place 24 times with a simple player that looks only at the
pair in hand, and must clear it more often than not. That player takes its time, so it says nothing about
speed.

## High scores

The best five runs are kept in `localStorage` as `{ name, score, place }`. A run
that makes the list asks for a name of up to 12 letters. If nobody signs it, or
the run is left for the menu, it is kept under the last name used, or
"Traveller". A save that is damaged or edited is filtered, and if storage is
blocked the scores last as long as the page is open.

| Key | Holds |
|---|---|
| `pilldrop.best` | Best score, carried over from Pill Drop |
| `pilldrop-scores` | The top five |
| `pilldrop-reached` | How many places can be chosen on the menu |
| `pilldrop-name` | The last name signed |

## Controls and screens

`README.md` lists the controls. `fitBoard()` works out the board's size with the
HUD above it and with a column on either side, and uses whichever is larger. On a
phone held upright the touch buttons have a strip along the bottom; held sideways
they sit in the corners. The canvas is backed with real device pixels.

On the board a pointer drags the pair by whole cells, and a tap turns it. A drag
ends with the pair it began on.

## Bugs found and fixed

- The speed was counted in frames, so the game ran over twice as fast on a 144 Hz
  screen.
- Loose halves hung in the air until some later line cleared, and then every
  joined pair on the board came apart.
- Holding Space poured every following pair to the bottom, and ran straight
  through the result screens.
- A pair on the top row stuck after two turns.
- Pairs could not be turned in a slot one cell wide.
- With browser storage blocked the game did not start.
- Ctrl and Alt shortcuts such as Ctrl+D and Ctrl+S were taken as moves.
- The game went on when its window lost focus.
- The board was always 240 × 480, tiny on a large screen, and phones shrank the
  whole page to fit a large pad.
- The colours could not be told apart without colour vision.
- Clearing was instant, so a chain could not be seen.

## Assumptions

- The task asks for more levels. The old game had endless levels that differed
  only in number and speed, so twelve designed places and an ending replace them.
- Keeping joined halves together corrects the falling, which the old design had
  noted as a simplification. It is how players of this kind of game expect it.
- A run started from a later place can still make the high scores: it is easier
  to reach that place, but there are fewer places left to score in.
- An old Pill Drop best still counts, even though the old game had no end.
- Closing the page in the middle of a run ends it without scoring it. The place
  reached is kept.
- There is no lower button on phones, to leave the board more room: drag down.
