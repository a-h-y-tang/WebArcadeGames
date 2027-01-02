# Ultimate Tic-Tac-Toe — Design

## Concept

Noughts and crosses on a 3 x 3 grid of 3 x 3 boards. The cell you play sends your
opponent to the matching board, so every move is both an attack and a choice of where
the next one is made.

## Mechanics

The rules are those of the first version. X is the player and O the computer. A side sent to
a decided board has a free choice. A full board with no line counts for neither side.

### The twelve rounds

`rounds.js` holds each round's proverb, tip, start and the skill of O. A round can
differ in three ways, none of which adds a rule:

- `first: O` lets O start.
- `marks` begins the game part-way, the same for both sides by symmetry.
- `closed` takes a board out. It is treated as a drawn board from the start, so being
  sent there gives a free choice.

The rounds were tuned with simulated games (the script is not in the repository). A
casual computer player won nearly every game in rounds 1 and 2 and few from round 10,
with small dips on the way. A player as strong as the game's hints won most of its 12
games in every round but 11, where it won 4 and drew 3. No person has play-tested them.

Closing the centre, or two opposite corners, was dropped: between equal players 63% and
78% of 60 games were drawn. Closing one side board draws about 40%, and fewer between
unequal players.

### Journey, tries and score

- A win pays `winPoints()`, then the next round opens. A loss takes one of three
  tries. A draw takes nothing and is played again.
- Hints, undos and restarts each cost points, never tries.
- The journey ends at the last try, after round twelve, or by choice from the menu.

## The computer

`bestMove()` in `rules.js` is alpha-beta search, going one move deeper each time
until it has looked at `nodes` positions. Counting positions rather than time makes
its strength the same on every device. `slip` is the share of moves it makes at
random, but it never misses a move that wins the game.

`weigh()` adds up the eight lines of the big board for each side. A line that is
blocked is worth nothing. Otherwise it is worth more for each board already won, and
for the unblocked lines inside the boards still open. A small board that is in no live line
is therefore worth nothing, without a special case.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every device, so
the shared touch layer adds no bar and only hides the keyboard help. Moves, hints and
the cell under the keyboard cursor, with where it sends the other side, are read out through
a live region.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | Rules and the computer. Never touches the page |
| `rounds.js` | The twelve rounds |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the journey |
| `draw.js` | The board |
| `ui.js` | Words, menus, input and fitting the screen |

- A position is `{ cells, boards, active, turn }`. `makePosition()` is the only way one
  is built, for a new round, a saved game or a test, and it works out `boards` itself.
- There is one timer, for O's reply or the coming result. Anything that changes the
  turn clears it first.
- `fitBoard()` makes the board the largest square the window has room for, and puts
  everything else beside it in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `uttt-topfive` | Top five: name, score, round |
| `uttt-name` | The last name signed |
| `uttt-reached` | The last round that may be started from |
| `uttt-journey` | The journey, with the position after each move |
| `uttt-score` | Games won, drawn and lost, carried on from the first version |

A finished journey stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With
storage blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **The board did not fit.** It was at most 540 pixels whatever the window, so short
   windows had to scroll, and it was blurry on phones.
2. **Ctrl+R and Cmd+R restarted the game** as well as reloading the page.
3. **R threw the game away** with no way back. Restart can now be undone.
4. **O was the same every time**: one opponent with no randomness, so a winning line could
   be repeated for ever.
5. **No keyboard play**, and nothing for screen readers.
6. **No levels, score, hint or undo**, and a game was lost when the page closed.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **The name and look stay.** The name is the usual, generic one, not a trademark. Abstract
  games may stay plain under `CLAUDE.md`, so the theme is only the proverb with each round.
- **The top five is for journeys**, not single games or two player games.
- **A draw is played again at no cost**, the gentlest reading.
- **The first version's tests were replaced**, because they were written for its
  internals. The rules they covered are in `rules.spec.js`.
