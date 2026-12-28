# Lamps Burning — Design

## Concept

*"Be dressed ready for service and keep your lamps burning."* — Luke 12:35 (NIV)

A light-toggling puzzle. Press a lamp and it changes, and so do its neighbours
above, below, left and right. Light every lamp on the board. There are twelve
boards, each shaped after a light in Scripture, running from *Let There Be
Light* (Genesis 1) to *The City Foursquare* (Revelation 21).

The folder is still `LightsOut/`, and the catalogue id is still `lights-out`, so
existing links work.

## Mechanics

- **The rule.** `press(r, c)` flips a cross of up to five lamps. Neighbours off
  the edge, or in a gap in the board, are ignored.
- **Presses and par.** Every press counts, and undoing one gives it back. Par is
  the *fewest presses possible*, not an estimate.
- **Stars.** Three for par, two for up to one and a half times par, one for
  lighting the board at all. Using a hint limits a board to two, and resetting
  does not lift that. A new deal does.
- **Hint.** Rings a lamp on a shortest route from the board as it stands now, so
  it stays right after a mistake.
- **New.** Deals a random board with the same shape and the same par.
- **Boards.** Lighting a board opens the next. Any open board can be replayed.
  Best and stars are kept per board and only improve.

### The twelve boards

| # | Board | Reference | Lamps | Par |
|---|---|---|---|---|
| 1 | Let There Be Light | Genesis 1:3 | 9 | 1 |
| 2 | The Lamp Between the Pieces | Genesis 15:17 | 12 | 3 |
| 3 | The Burning Bush | Exodus 3:2 | 17 | 4 |
| 4 | The Pillar of Fire | Exodus 13:21 | 18 | 5 |
| 5 | The Seven Lamps | Exodus 25:37 | 21 | 6 |
| 6 | Gideon's Pitchers | Judges 7:16 | 24 | 7 |
| 7 | Samuel in the Night | 1 Samuel 3:3 | 20 | 8 |
| 8 | Solomon's Candlesticks | 1 Kings 7:49 | 21 | 8 |
| 9 | The Star in the East | Matthew 2:9 | 27 | 9 |
| 10 | Light to All in the House | Matthew 5:15 | 26 | 10 |
| 11 | Oil in Their Vessels | Matthew 25:4 | 30 | 11 |
| 12 | The City Foursquare | Revelation 21:23 | 49 | 12 |

Board 1 is one press in the middle, which teaches the rule. The shortest answer
to board 12 is the city's twelve gates, three on each side (Revelation 21:13).

### The solver

The order of presses never matters, and pressing a lamp twice does nothing. So a
solution is a *set* of lamps, and finding one means solving linear equations over
{0, 1}. `solveBoard()` does it by elimination, with each lamp as a bit in a BigInt.

On some shapes there are "quiet" sets of presses that change nothing. Adding one
to a solution gives another solution, so the solver tries every combination and
keeps the shortest. No board here has more than two independent quiet sets, so
that is at most four candidates.

The tests do not trust this: they work out every par again with a different
method, a row-by-row search over press patterns.

## Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Press a lamp | Click or tap it | Arrows, then Enter or Space |
| Undo | Undo | U |
| Hint | Hint | H |
| Reset the board | Reset | R |
| New board, same shape and par | New | N |
| Choose a board | Boards | L (Esc closes it) |
| Begin / next board | The gold button | Enter or Space |

## Fitting any screen

The canvas is a square, `viewSize` CSS pixels a side. `fitBoard()` measures what
is stacked around it and takes the largest size that fits, from 200 to 720. In a
short, wide window (a phone turned sideways) it puts the HUD and buttons in a
column beside the board. The backing store follows `devicePixelRatio`.

The loop re-measures every 150 ms, because the shared touch layer and a phone's
address bar can change the room available without firing `resize`. It redraws only
when something has changed.

The game's own buttons are used on every device, so the shared touch layer adds
no button bar of its own; it only hides the keyboard help.

## Code shape

- `grid[r][c]` is `true` (lit), `false` (dark) or `null` (no lamp).
- The rules are plain functions over global state, with no drawing or timing in
  them, so tests set up a position and call them directly.
- `state` is `idle`, `playing` or `won`. `menuOpen` means the board list is
  covering a board. `canPlay()` combines the two and guards every action.
- `glow` holds the brightness being drawn and eases towards `grid`. It is
  cosmetic, and instant under `prefers-reduced-motion`.
- Progress is saved under `lampsburning-progress`.

## Bugs found and fixed

1. **Levels stopped getting harder.** Boards were made with `3 + 2 × level`
   random presses, but repeats cancel, and no 5×5 board ever needs more than 15.
   A late level could be a press or two from solved. Par is now exact.
2. **"Best" meant nothing.** One fewest-presses record was shared by all levels,
   so an easy early board held it for good. It is now kept per board.
3. **Any key started the game or skipped the win screen**, including Shift, Tab
   and the Ctrl of a browser shortcut. Only Enter and Space do now.
4. **Ctrl+N and Ctrl+R also acted on the board.** Key combinations are ignored.
5. **The finished board was never seen**, because the overlay covered it in the
   same instant, right under the player's finger. There is now a short pause.
6. **It could not be played from the keyboard.**
7. **Progress was lost on reload.** Only the shared "best" was saved.
8. **The game would not load where the browser blocks storage.**
9. **The canvas was a fixed 400×400**, blurry on high-density screens and small
   on large ones.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way and
written down here.

- **Renamed.** *Lights Out* is a commercial title, and `CLAUDE.md` asks for
  original names.
- **The goal is to light the lamps, not put them out.** Lighting suits the theme;
  darkness as the prize would not. The puzzle is the same with the two colours
  swapped, so the rules are unchanged.
- **Fixed boards instead of endless random ones.** "More levels" was read as a
  journey with an end. New still gives an endless supply.
- **Not a duplicate.** *Light of the World* and *Lamp unto My Feet* are about
  turning mirrors to steer a beam; *Light Up* is about placing bulbs.
- **The shapes are suggestions, not diagrams.** Seven lamps in a row on a stand
  stand for the lampstand of Exodus 25, for example.
- **Quotations on the boards are from the King James Version**, shortened to the
  phrase about light.
- **The old `lightsout-best` value is not carried over**, since it cannot be tied
  to any board.
