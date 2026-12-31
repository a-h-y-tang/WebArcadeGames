# Gomoku — Design

## Concept

Five in a row on a lined board, against the computer, in twelve places from the life of
David, who chose five smooth stones out of the brook. Gomoku is the game's traditional
name and nobody's trademark, so it stays.

## Mechanics

The rules are unchanged: take turns, and five or more in an unbroken row wins. There are
no opening restrictions.

A draw used to need all 225 points filled. It is now called as soon as no five can be
made by either side, which cannot change who wins.

### The twelve places

`places.js` holds each place's board size, opening side, verse, tip and the strength of
the computer. Eight places use the usual 15 lines; the others have 11 or 13. White opens
in three of them, which is harder, because the first side to play has the advantage.

### Journey, tries and score

- A win pays `winPoints()`, then the next place opens. A loss takes one of three tries.
  A draw takes nothing and is played again.
- Hints, undos and restarts cost points, never tries.
- The journey ends at the last try, after place twelve, or by choice from the menu.

## The computer

A *five* here is any run of five points in a line; the big board has 572. `Table` keeps
the number of each side's stones in every five, and sums built from them. A stone changes
at most 20 fives, so moves are cheap to try and to take back.

`bestPoint()` works in this order:

1. Make five, or else block one. It never misses either.
2. For the share of moves given by `slip`, play a loose move from its list.
3. Look for a win made only of fours (`fourWin()`). Each four has one answer, so this
   can look a long way ahead for little work.
4. Otherwise search with alpha-beta, one move deeper each time, until it has looked at
   `nodes` positions. Each line ends with a short look for a win by fours.

Counting positions rather than time makes its strength the same on every device. Near
ties are settled by chance, so games differ.

The strengths were tuned with simulated games (the script is not in the repository).
Players of four strengths met each place's computer 10 to 60 times. The three weaker
players did worse from first place to last, with small bumps along the way. The strongest
won most games up to place nine, and was held at place ten in a run of only ten games.
The slowest reply in simulated games was 108 ms on a desktop machine, and the slowest
hint 138 ms. No person has play-tested the places.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every device, so
the shared touch layer adds no bar and only hides the keyboard help.

On an iPhone 13 the points of the big board are 25 pixels apart, too close to tap
reliably. When points are under 40 pixels apart on a touch screen, a tap only marks one
(`marksFirst()`), with lines across the board that show past the finger. **Place stone**
or a second tap plays it. Letting go off the board cancels, with a finger or a mouse.

Turns, hints and marked points are read out through a live region, with columns a to o
and rows counted from the bottom.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | The board, the rules and the computer. Never touches the page |
| `places.js` | The twelve places |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the journey |
| `draw.js` | The board |
| `ui.js` | Words, menus, input and fitting the screen |

- The list of moves is the whole state of a game. Undo shortens it, saving writes it
  down, and a `Table` is rebuilt from it.
- The computer thinks on its own copy of the table.
- There is one timer, for White's reply or the coming result. Anything that changes the
  turn clears it first.
- `fitBoard()` makes the board the largest square the window has room for, and puts
  everything else beside it in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `gomoku.scores` | Top five: name, score, place |
| `gomoku.name` | The last name signed |
| `gomoku.reached` | The last place that may be started from |
| `gomoku.journey` | The journey, with the moves so far |
| `gomoku.wins` | Games won, carried on from the first version |

A finished journey stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **The fixed 540 pixel board** was cut off in short windows, blurry on sharp screens,
   and on a phone a tap could land on the wrong point with no way to take it back.
2. **The computer looked one move ahead** and played the same game every time.
3. **The result covered the board at once**, before the winning five could be seen. The
   five is now ringed, and there is a pause.
4. **No way to restart, leave or undo** a game under way.
5. **A refused click said nothing.**
6. **No keyboard play**, and nothing for screen readers.
7. **One opponent and no score**, and a game was lost if the page closed.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"Levels" are places with a stronger computer**, and in some of them a smaller board
  or White to open. The rules of a win are the same everywhere.
- **The setting is light**: names, verses and tips. A classic board game does not need
  more.
- **The top five is for journeys**, not single games.
- **R clears the board**, costs points like an undo, and can itself be undone until your
  next stone or until the page is reloaded.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `gomoku-polish`**, because `gomoku` was used by the pull request that
  first added the game.
