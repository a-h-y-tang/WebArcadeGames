# Dots and Boxes — Design

## Concept

The pencil and paper game for two, against a computer that gets better over twelve
fields. Lines are fences, and a closed box becomes a pen: a sheep for blue, an ox for
red. Each field has a verse about pasture, flocks or sharing the land.

The rules are those the game had before. "Dots and Boxes" is the common name of a game
from the nineteenth century, not anyone's trademark, so it stays.

## Mechanics

- Blue, the player, goes first. A turn is one undrawn line between neighbouring dots.
- Whoever draws the last side of a box owns it and goes again. One line can close two.
- When every box is closed, the side with more wins.

### The twelve fields

`fields.js` holds each field's shape, verse, tip and the strength of red there. Every
field is joined up and at most six boxes by seven, so that a finger can hit the lines on
a phone. Each has an odd number of boxes, so none can be drawn.

### Journey, tries and score

- A win pays `winPoints()` and opens the next field. A loss takes one of three tries.
- Hints, undos and restarts each cost points, never tries.
- The journey ends at the last try, after field twelve, or by choice from the menu.

### Two players

On the original four by four board, where a draw is possible. It has its own save, so a
journey can be left and gone back to. Undo and hints are free, and nothing is scored.

## The computer

`bestLine()` in `rules.js`. Two numbers set its strength:

- `slip` is the share of turns on which it draws any line at all.
- `playouts` at 0 is the player the game had before: take a box, else avoid giving one
  away. But it picks its harmless lines by chance, and with none left opens the smallest
  chain rather than the first line on the list.
- `playouts` above 0 plays the rest of the game out that many times for each line worth
  considering, and draws the one that came out best. Counting games rather than time
  makes its strength the same on every device.

A **chain** is a run of boxes that can all be taken once one is opened. Strong players
leave the last two boxes of a chain (four of a closed ring), so that the other side must
open the next one. `leaveLast()` finds that line. `worthOf()` estimates who gains from
the chains left, assuming they are separate and the smallest is opened first. That is
not always so, so the computer is good rather than perfect. Nor does it consider giving
a box away while harmless lines are left.

The strengths were set from simulated games (the script is not in the repository).
Share of fields won by a simulated blue:

| Field | 1 | 4 | 7 | 9 | 12 |
|---|---|---|---|---|---|
| Careless: one line in four at random | 72% | 35% | 5% | 10% | 4% |
| Plays like the old computer | 85% | 69% | 28% | 63% | 42% |
| Plays ahead as red does, 8 to 12 playouts | 94% | 100% | 91% | 85% | 76% |

Fields 7 and later come from 40 to 150 games each, so they are rough. Field 7 is hard
for a small field. Red's slowest reply was 17 ms on a desktop machine. No person has
play-tested them.

## Controls

Listed in [README.md](README.md). The line nearest the mouse or finger lights up while
it is pressed and is drawn on release, so a finger can correct itself. The game's own
buttons are used on every device; the shared touch layer adds no bar and only hides the
keyboard help. Lines, hints and the keyboard cursor are read out through a live region.

Arrow keys go to the nearest line that way, so they pass through lines going across and
up and down in turn.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | The board, the rules and the computer. Never touches the page |
| `fields.js` | The twelve fields and the board for two |
| `scores.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game, turns, help and the journey |
| `draw.js` | The field, and a line growing from dot to dot |
| `ui.js` | Words, menus, input and fitting the screen |

- A position is `{ lines, boxes, turn }`. Positions are never changed, only replaced, so
  undo is a list of them. The computer tries lines on a `sketch`, which it may change.
- A line is drawn at once in the position. `animate()` only shows it growing, and nobody
  waits for it. Under `prefers-reduced-motion` it is not shown.
- There is one timer, for red's next line or the coming result. `goTo()` clears it.
- `fitField()` makes the boxes as large as the window has room for, and puts everything
  else beside the field in a short, wide window.

The menus, journey and storage follow Chain Reaction, which has the same shape. Games in
this repository do not share such code, so that each folder stands alone.

### Storage

| Key | Holds |
|---|---|
| `dotsandboxes-scores` | Top five: name, score, field |
| `dotsandboxes-name` | The last name signed |
| `dotsandboxes-reached` | The last field that may be started from |
| `dotsandboxes-journey` | The journey, with the position after each line |
| `dotsandboxes-pair` | The unfinished two player game |

A finished journey stays saved, marked `ended`, until it is signed. If the page closes
first, the next visit puts the score in the list under the last name used. With storage
blocked, everything is kept in memory until the page closes.

## Bugs and gaps fixed

1. **A click on a drawn line drew the one beside it**, since clicks went to the nearest
   *undrawn* line. Now the nearest line is the one meant, and a drawn one says so.
2. **Clicks near a dot did nothing**, as distance was measured to the middle of a line.
3. **A tap was final and unseen**: on a phone the line only showed once drawn.
4. **The same game every time.** The computer played from a fixed list, so one winning
   game could be repeated for ever.
5. **With only bad lines left the computer drew the first on its list**, however many
   boxes that gave away.
6. **The result covered the last box at once.** There is now a pause.
7. **The fixed 450 pixel board** did not use the screen, and was blurry on phones.
8. **No levels, score, hint, undo, two player game or keyboard play**, and nothing kept
   between visits.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **"Levels" are fields of different shapes with a stronger computer.** The rules are
  not altered.
- **You are always blue, and blue always begins**, as before.
- **The top five is for journeys**, not single fields or two player games.
- **The old four by four board is now the two player board**, since it can end in a draw.
- **R restarts the field**, costs points like an undo, and can itself be undone.
- **Undo does not reach back past reloading the page** or leaving the game for the other
  one. Only the position is saved.
- **Quotations are from the King James Version**, some shortened.
- **The branch is `dots-and-boxes-polish`**, as other polish branches are named.
