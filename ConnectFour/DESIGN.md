# Four Anchors: design

## Concept

The classic drop-and-line-up game on seven columns and six rows, set on Paul's voyage in
Acts 27. It was called Connect Four until this version. That name is a trademark, so the
game was renamed; the rules are the same. The folder and the catalogue id keep the old
name so that links and saved results still work.

## Mechanics

- An anchor falls to the lowest free place in its column. Four in a line wins, and a full
  board without one is a draw.
- **Red is iron anchors, Yellow is pierced stone ones**, so colour is never the only difference.
- **Hint** shows the computer's best column, looking further ahead than Yellow ever does.
- **Undo** goes back to your last turn. **Restart** can itself be undone.

### The twelve places

They differ in three ways: who casts first, which places on the bed are rock, and how well
Yellow plays (`skill` in `places.js`).

The strengths were tuned with simulated games (the script is not in the repository). A
casual computer player, which makes 30% of its moves at random, won 89% of its games at
place 1, about half at places 4 and 5, and 3% at place 12. A player as strong as the hints
won at least 69% of 16 games at every place, so all can be won. Place 10 is a little harder than
place 11. No person has play-tested them.

### Voyage, tries and score

- A win pays `winPoints()` and opens the next place. A loss takes one of three tries. A
  draw takes nothing and is played again.
- The voyage ends at the last try, after place twelve, or by choice from the menu.

## The computer

`bestMove()` in `rules.js` is alpha-beta search, going one move deeper each time until it
has looked at `nodes` positions. Counting positions rather than time makes its strength
the same on every device. `slip` is the share of moves made at random. It never misses a
win at hand, and unless it slips it always blocks one.

`weigh()` scores the lines of four still open to each side by how many anchors are in them.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every device, so the
shared touch layer adds no bar and only hides the keyboard help. A cast is made when the
press ends, so a finger on a small screen can slide to the right column first. Moves,
hints and the chosen column are read out through a live region.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | Rules and the computer. Never touches the page |
| `places.js` | The twelve places |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the voyage |
| `draw.js` | The board |
| `ui.js` | Words, menus, input and fitting the screen |

- A position is `{ cells, turn }`. `makePosition()` builds one for a new place, a saved
  game or a test.
- There is one timer, for Yellow's reply or the coming result. Anything that changes the
  turn clears it first.
- `fitBoard()` makes the board the largest square the window has room for, and puts
  everything else beside it in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `four-anchors-topfive` | Top five: name, score, place |
| `four-anchors-name` | The last name signed |
| `four-anchors-reached` | The last place that may be started from |
| `four-anchors-voyage` | The voyage, with the position after each move |
| `connect-four-score` | Games won, drawn and lost, carried on from the first version |

A finished voyage stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **Ctrl+R and Cmd+R started a new game** as well as reloading the page.
2. **A new game kept the old reply timer.** Casting quickly after New Game could bring
   Yellow's answer early.
3. **The board was a fixed 560 by 480 pixels**, so short windows scrolled and it was
   blurry on phones.
4. **Yellow was the same every time** and looked one move ahead, so one winning line could
   be repeated for ever.
5. **Red and yellow discs differed only in colour.**
6. **No arrow keys**, and nothing for screen readers.
7. **No levels, score, hint, undo or two player game**, and a game was lost when the page closed.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **Rocks and Yellow casting first are what make the levels**; the rules do not change.
- **The top five is for voyages**, not single games or two player games.
- **A draw is played again at no cost**, the gentlest reading.
- **Red always starts a two player game**, as in the first version.
- **The first version's tests were replaced**, because they were written for its internals.
  The rules they covered are in `rules.spec.js`.
