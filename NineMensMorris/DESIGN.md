# Nine Men's Morris — Design

## Concept

The old board game of making mills, played against the computer in twelve places
around an abbey. The setting is a real one: morris boards can still be seen cut into
the cloister seats of English cathedrals. The name is the game's traditional one and
nobody's trademark, so it stays.

## Mechanics

The rules of nine men's morris are unchanged: place nine stones each, then slide them
along the lines, then fly with the last three. Three in a line is a mill and takes a
stone, from outside a mill if there is one. A side with two stones left, or no move,
loses.

Draws are new. Before, two careful players could slide back and forth for ever. A
game is drawn when a position comes up three times, when 50 turns pass without a
mill, or when the placing fills the board (possible only with twelve men).

### The boards

All three are traditional forms of the game, built by one function, `makeBoard()`.

| Board | Points | Stones | Differs in |
|---|---|---|---|
| Six | 16 | 6 | Two squares, mills only on their sides, no flying |
| Nine | 24 | 9 | — |
| Twelve | 24 | 12 | Lines across the corners, which also make mills |

Points are numbered in reading order.

### The twelve places

`places.js` holds each place's board, verse, tip and the strength of the computer
there.

### Journey, tries and score

- A win pays `winPoints()`, then the next place opens. A loss takes one of three
  tries. A draw takes nothing and is played again.
- Hints, undos and restarts each cost points, never tries. Taking back a mill before
  choosing a stone is free, since nothing has been learnt by it.
- The journey ends at the last try, after place twelve, or by choice from the menu.

## The computer

`bestTurn()` in `rules.js` is alpha-beta search, going one turn deeper each time until
it has looked at `nodes` positions. Counting positions rather than time makes its
strength the same on every device. `slip` is the share of turns it plays at random.
Equal turns are settled by chance, so games differ. A turn that brings back an earlier
position is worth no more than a draw, so it does not shuffle about when it is winning.

`judge()` counts stones first, then lines nearly made, then empty points within reach.

The strengths were tuned with simulated games (the script is not in the repository):
players of four strengths met each place's computer 8 to 16 times each. On that measure the
places get harder from first to last, with small dips at the six and twelve men's
boards. The hint player, which looks at 15,000 positions, is stronger than any of them.
The slowest reply seen on a desktop machine was 59 ms. No person has play-tested the
places.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every device, so
the shared touch layer adds no bar and only hides the keyboard help. Turns, hints and
the point under the keyboard cursor are read out through a live region, with points
named a1 to g7 as is usual for this game.

A point answers anywhere in its own square of the grid. On an iPhone 13 that is 53
pixels across, where it was about 33 before.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | The boards, the rules and the computer. Never touches the page |
| `places.js` | The twelve places |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the journey |
| `draw.js` | The board |
| `ui.js` | Words, menus, input and fitting the screen |

- `eachTurn()` is the only place that knows what may be played. The computer, the
  marked points and the check for a side shut in all use it.
- Positions are never changed, only replaced, so undo is a list of them.
- A turn is one thing, stone taken included. While you choose that stone,
  `game.draft` holds the first half and `game.pos` is still the position before.
- There is one timer, for Black's reply or the coming result. Anything that changes
  the turn clears it first.
- The rules change at once; sliding is only drawing, and is skipped under
  `prefers-reduced-motion`.
- `fitBoard()` makes the board the largest square the window has room for, and puts
  everything else beside it in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `ninemensmorris-scores` | Top five: name, score, place |
| `ninemensmorris-name` | The last name signed |
| `ninemensmorris-reached` | The last place that may be started from |
| `ninemensmorris-journey` | The journey, with the position after each turn |

A finished journey stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **A game could go on for ever**, with no draw and no way to restart or leave it.
2. **A win by shutting Black in** was announced as grinding it down to two stones.
3. **The fixed 500 pixel board** was cut off in short windows and blurry on phones,
   and its inner points were hard to tap.
4. **The result covered the last move at once.** There is now a pause.
5. **A refused click said nothing**, such as on a stone safe in a mill.
6. **The computer looked one move ahead** and played the same game every time.
7. **No keyboard play**, and nothing for screen readers.
8. **One board, one opponent, no score, hint or undo**, and nothing kept between visits.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"Levels" are places with a stronger computer and, in four of them, another
  traditional board.** The nine men's rules are not altered.
- **No flying in six men's morris.** Rules differ; this is a common one, and with so
  few stones flying would take over the game.
- **Winning at once when the other side is short of three stones** counts those in
  hand as well as on the board.
- **The top five is for journeys**, not single games.
- **R restarts the game**, costs points like an undo, and can itself be undone.
- **Undo, and the count towards a draw, do not reach back past reloading the page.**
  Only the position is saved.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `nine-mens-morris-polish`**, because `nine-mens-morris` is still
  there from the pull request that first added the game.
