# Two Great Lights — Design

## Concept

Reversi themed on Genesis 1:16. A disc with a sun on one face and a moon on the
other suits a game about turning discs over. The night is not a villain here: both
lights are God's work, and the moon is only the other player.

## Mechanics

The rules of Reversi are unchanged: suns (the player) move first, a move must turn
at least one disc, a side that cannot move misses its turn, and the game ends when
neither can. Clouds are squares taken out of the board.

### The twelve skies

`skies.js` holds each board, verse and tip, and how the moon plays there. Boards are
6 x 6 for the first two skies and 8 x 8 after that; five have clouds and one starts from two
groups of discs.

The boards and strengths were tuned with simulated games (the script is not in the
repository). Two computer players of equal strength met on each board to check that
neither side had a clear advantage, and players of four strengths played each sky's
moon. On that measure the skies get harder from first to last, with small dips. A
player as strong as the game's own hints won most games on every sky. No person has
play-tested them.

Layouts dropped on the way: a board with turned symmetry, where the moon could
force a draw by copying each move, and two that favoured the moon.

### Journey, tries and score

- A win pays `winPoints()`, then the next sky opens. A loss takes one of three
  tries. A draw takes nothing and is played again.
- Hints, undos and restarts each cost points, never tries.
- The journey ends at the last try, after sky twelve, or by choice from the menu.

## The computer

`bestMove()` in `rules.js` is alpha-beta search, going one move deeper each time
until it has looked at `nodes` positions. Counting positions rather than time makes
its strength the same on every device. With `end` squares or fewer left it plays the rest
exactly. `slip` is the share of moves it makes at random. Its first reply is always
random, so games differ.

`weigh()` values squares from the board's shape: a square closed on all four axes, by
edges or clouds, can never be turned, and its neighbours are worth avoiding while
it is empty. No table of weights is needed for each layout.

The last moon looks at up to 4,000 positions a move; the slowest seen in testing on
a desktop machine was under 0.1 seconds.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every device,
so the shared touch layer adds no bar and only hides the keyboard help. Moves, missed
turns, hints and the square under the keyboard cursor are read out through a live
region.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | Rules and the computer. Never touches the page |
| `skies.js` | The twelve skies |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the journey |
| `draw.js` | The board |
| `ui.js` | Words, menus, input and fitting the screen |

- `cells` is a flat 10 x 10 array with a rim of clouds, so lines end without edge
  checks. `game.board` gives the same squares as rows, for tests.
- There is one timer, for the moon's reply or the coming result. Anything that
  changes the turn clears it first.
- The rules change at once; discs turning over is only drawing, and is skipped under
  `prefers-reduced-motion`.
- `fitBoard()` makes the board the largest square the window has room for, and puts
  everything else beside it in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `twogreatlights-scores` | Top five: name, score, sky |
| `twogreatlights-name` | The last name signed |
| `twogreatlights-reached` | The last sky that may be started from |
| `twogreatlights-journey` | The journey, with the board after each move |

A finished journey stays saved, marked `ended`, until it is signed. If the page
closes first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **Stray moves by the computer.** New Game left the old reply timer running, so the
   computer could answer the next game's first move early.
2. **Clicks landed on the wrong square** whenever the board was not drawn at exactly
   480 pixels.
3. **The fixed 480 pixel board** was cut off in short windows and blurry on phones.
4. **Missed turns went unannounced**, so the computer seemed to play twice.
5. **Ctrl+R restarted the game.**
6. **No keyboard play**, and nothing for screen readers.
7. **One board, one opponent, no score, no undo** and nothing kept between visits.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **Renamed and themed**, though classic board games may stay plain, because the verse
  fits the discs so well. "Othello" is a trademark and is gone. The folder and
  catalogue id are unchanged, so links still work.
- **The top five is for journeys**, not single games or two player games.
- **R restarts the current game** as before, but now costs points like an undo, and
  can itself be undone.
- **Undo does not reach back past reloading the page.** Only the position is saved.
- **Quotations are from the King James Version**, some shortened.
- **The branch is named after the game**, as the task asks.
