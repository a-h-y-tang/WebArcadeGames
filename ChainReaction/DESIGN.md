# Chain Reaction — Design

## Concept

A strategy game for a grid. Players take turns planting flowers. A plot with as many
flowers as it has neighbours bursts, sending one into each and taking over what is
there, which can set off the next. Take every flower to win.

It began as a game of plain orbs for two people at one screen. The orbs are now
flowers, red poppies against blue cornflowers, in twelve fields with a verse each: the
goodness of creation fits a game about growing and scattering. The rules are the same.
"Chain Reaction" describes the game and has long been used for it by many makers, so
the name stays.

## Mechanics

- Red plays first. You may plant in an empty plot or one of your own colour.
- A plot bursts when it holds one flower for each plot beside it (up, down, left and
  right): 2 in a corner, 3 on an edge, 4 inside. Stones are not plots, so they lower the
  number beside them.
- Bursts go in rounds: every plot that is full bursts together, then every plot that
  filled.
- Once both have played, a side with no flowers has lost. There are no draws: each turn
  adds a flower and none is ever removed, so sooner or later the field is too full to
  settle, and the bursting then takes everything.

### The twelve fields

`fields.js` holds each field's shape, verse, tip and the strength of Blue there. Every
field is joined up, has at least two neighbours for each plot, and is at most eight
plots wide or tall so that a finger can hit them on a phone.

### Journey, tries and score

- A win pays `winPoints()` and opens the next field. A loss takes one of three tries.
- Hints, undos and restarts each cost points, never tries.
- The journey ends at the last try, after field twelve, or by choice from the menu.

### Two players

The original game, on its original six by six board. It has its own save, so a journey
can be left and gone back to. Undo and hints are free, and nothing is scored.

## The computer

`bestPlot()` in `rules.js` is alpha-beta search, going one turn deeper each time until
it has looked at `nodes` positions. Counting positions rather than time makes its
strength the same on every device. `slip` is the share of turns it plays at random.
Equal turns are settled by chance, so games differ.

`judge()` counts flowers, then favours plots with few neighbours and plots ready to
burst, and marks down plots beside a ready one of the other colour.

The strengths were set from simulated games (the script is not in the repository):
players of four strengths met the computer 8 times on each field. Fields get harder from
first to last on the whole, with small dips such as field 10. The slowest reply was 35 ms
on a desktop machine. No person has play-tested them.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every device, so
the shared touch layer adds no bar and only hides the keyboard help. Turns, hints and
the plot under the keyboard cursor are read out through a live region.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | The board, the rules and the computer. Never touches the page |
| `fields.js` | The twelve fields and the board for two |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the journey |
| `draw.js` | The field, and showing bursts |
| `ui.js` | Words, menus, input and fitting the screen |

- A position is a list with one number for each plot: its flowers, above zero for red
  and below for blue. The total is the number of turns played, so whose turn it is need
  not be stored.
- Positions are never changed, only replaced, so undo is a list of them.
- `play()` settles a whole turn at once and can list the rounds of bursts. `animate()`
  shows that list afterwards, in at most three seconds however long it is.
  `shownPosition()` is what is on the screen meanwhile. Under `prefers-reduced-motion`
  the bursts are not shown.
- There is one timer, for Blue's reply or the coming result. `goTo()` clears it.
- `fitField()` makes the plots as large as the window has room for, and puts everything
  else beside the field in a short, wide window.

### Storage

| Key | Holds |
|---|---|
| `chainreaction-scores` | Top five: name, score, field |
| `chainreaction-name` | The last name signed |
| `chainreaction-reached` | The last field that may be started from |
| `chainreaction-journey` | The journey, with the position after each turn |
| `chainreaction-pair` | The unfinished two player game |

A finished journey stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **The chain reaction could not be seen.** The board jumped straight to the end.
2. **The help was wrong**: it said a cell bursts when filled *past* its neighbour
   count. It bursts *at* it.
3. **The result covered the last move at once.** There is now a pause.
4. **The fixed 408 pixel board** did not use the screen, large or small, and was blurry
   on phones.
5. **R wiped the game** at a touch. It can now be undone.
6. **A refused click said nothing.**
7. **Colour alone told the sides apart.** The flowers differ in shape too.
8. **No opponent, levels, score, hint, undo or keyboard play**, and nothing kept
   between visits.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"Levels" are fields of different shapes with a stronger computer.** The rules are
  not altered.
- **You are always Red, and Red always begins**, as before.
- **The top five is for journeys**, not single fields or two player games.
- **R restarts the field**, costs points like an undo, and can itself be undone.
- **Undo does not reach back past reloading the page** or leaving the game for the other
  one. Only the position is saved.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `chain-reaction-polish`**, because `chain-reaction` is still there
  from the pull request that first added the game.
