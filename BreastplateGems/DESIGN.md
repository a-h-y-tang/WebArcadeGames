# Breastplate Gems — Design Document

## Game concept

A match-three puzzle on the breastplate of Exodus 28:15-21. The board is filled
with cut stones in gold mounts; swapping two neighbours to line up three or more
clears them. Twelve stages set the twelve stones in the order of Exodus 28:17-20,
and the menu *is* the breastplate: four rows of three, filling up as you play.
Free Play keeps the original 25-move score game.

## Mechanics

- **Board.** 8×8, with five or six kinds of stone. A new board never has a line on
  it already and always has a legal swap.
- **Swapping.** Only orthogonal neighbours. A swap that makes no line springs back
  and spends nothing.
- **Lines.** Every run of three or more, across and down, clears together.
- **Free moves.** If a swapped stone lands in a line of four or more, the move is not spent.
- **Falling.** Survivors drop, then gaps fill from above. A new stone never
  completes a line on arrival, so chains come from the player's own stones.
- **Score.** `10 × chain step` per stone; `50` per spare move on winning a stage.
- **Shuffle.** With no legal swap left, the board is dealt again and a message says so.
- **Goals.** Any mix of stones to clear, points to reach and gold settings to clear a
  line over (once or twice). They are checked after the whole chain settles, so
  meeting them on the last move wins.
- **Losing** offers the same stage again. There are no lives.
- **Hints** are free. One also shows by itself after ten idle seconds. `findHint()`
  scores each legal swap by the goals it serves.

### Stages

| # | Stone | Kinds | Moves | Goal |
|---|---|---|---|---|
| 1 | Carnelian | 5 | 18 | 15 carnelian |
| 2 | Chrysolite | 5 | 18 | 900 points |
| 3 | Beryl | 5 | 20 | 16 gold settings |
| 4 | Turquoise | 5 | 22 | 18 turquoise, 12 topaz |
| 5 | Lapis lazuli | 5 | 30 | 20 gold settings |
| 6 | Emerald | 5 | 24 | 21 emerald; 1100 points |
| 7 | Jacinth | 6 | 26 | 18 jacinth |
| 8 | Agate | 6 | 34 | 16 gold settings |
| 9 | Amethyst | 6 | 27 | 15 amethyst, 12 emerald, 12 topaz |
| 10 | Topaz | 6 | 34 | 15 topaz; 16 gold settings |
| 11 | Onyx | 6 | 34 | 15 onyx; 16 double settings |
| 12 | Jasper | 6 | 38 | 15 jasper; 8 gold settings and 8 double settings |

The numbers were tuned by simulation, with a player that follows the hint half of
the time and otherwise swaps at random (80 games a stage). It wins nearly every game
of the early stages and between half and three quarters of stages 8, 10 and 12. A first draft with gold
settings in the board's corners was won 2-3% of the time: corner stones hardly
ever change, so settings now stay clear of the side edges.

## Controls

| Input | Action |
|---|---|
| Click or tap a gem, then a neighbour | Swap |
| Drag or swipe a gem | Swap in that direction |
| Arrows, Space / Enter | Cursor and choose; in the menu, pick a stage and start |
| `H`, `Esc` | Hint; menu and back |

## Architecture

Static files, no build step: `index.html`, `style.css`, `stages.js` (stones and
stages, data only) and `game.js` (rules, then drawing, then input).

**Rules are synchronous.** `trySwap(a, b)` settles the whole board, score and goals
before it returns, so tests can lay out a board and check the result at once.

**Animation is a playback.** `resolveBoard()` also writes each step to `timeline`
(`swap`, `clear`, `fall`, `deal`), with a copy of the board as it looked. `frame()`
plays the phases and `render()` draws the first of them, or the real board when
there are none. While stones are clearing the picture is behind the real board, so
input waits; during the final fall it cuts the animation short. The result screen
opens when the timeline ends (`whenStill`). With *reduced motion* set in the system,
the timeline is skipped.

**State** is `idle → running ⇄ paused`, `running → over → running`. `stage` is an
index, or `null` in Free Play.

**Stones.** `grid` holds indexes into `pool`, the names on this stage's board. Each
stone has a cut as well as a colour. Two stones share each cut and never meet on one
board (a test checks this), so colour is never the only difference.

**Fitting.** `fitBoard()` measures everything around the board and gives the board
the rest. A short, wide window puts the text beside the board. The canvas is backed
by device pixels, and all drawing is in 480×480 units.

**Saving.** `gemmatch-best` is the Free Play best, under the game's first name so
existing scores survive. `breastplate-gems-progress` holds `{ cleared, bests }`.

## Bugs found and fixed

Each has a regression test in `tests/stages.spec.js`.

1. Equalling the best score, or scoring 0, was announced as "A new best!".
2. Clicks were read two pixels off because of the canvas border, and the board's
   right and bottom edge did not respond.
3. Blocked browser storage stopped the game from loading, and a damaged save showed
   `NaN` as the best score.
4. Holding Space flicked the selection on and off.
5. The hidden start button could still be reached with Tab during play.
6. A reshuffle changed the whole board without a word.
7. A chain resolved in one instant, so the player never saw what had happened.
8. The board was a fixed 480 px, so the whole page was zoomed out on a phone.

Found while building this version: the menu swallowed taps while it faded out, and
key presses left over from the last move could skip the result screen.

## Testing

`tests/breastplate-gems.spec.js` covers the match-three rules through Free Play,
`tests/stages.spec.js` everything added since, and
`tests/breastplate-gems.touch.spec.js` plays by touch on an emulated phone.

```
npx playwright test BreastplateGems/tests/
```

## Assumptions

- **Branch** `breastplate-gems`, as the task asked for one named after the game.
- **"More levels"** means twelve stages, one per stone.
- **Bible wording** follows the NIV, as the title verse already did. NIV has *lapis
  lazuli* where some translations have *sapphire*, so that stone was renamed.
- **No stone is matched to a tribe.** Exodus 28:21 says there was one for each
  tribe, but not which.
- **Stone colours** are ordinary modern ones. What some of the Hebrew names meant is
  not certain, and the game does not claim to know.
- **Free Play's stones** are the original six, except that turquoise replaces agate,
  which shares its cut with amethyst.
- **The free move for a line of four** also applies in Free Play. One set of rules
  is easier to learn, although scores can run a little higher than old bests.
- **New stones never complete a line on arrival**, and **moves, not a clock**, end
  the game. Both are kept from the original.
- **`DESIGN.md`** replaces `design.md`, since the task names the file that way.
