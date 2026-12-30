# Temple Stones — Design

A Bible-themed falling-block puzzle about the building of Solomon's temple, where
*"only blocks dressed at the quarry were used, and no hammer, chisel or any
other iron tool was heard at the temple site"* (1 Kings 6:7).

## Concept

Seven stone shapes fall one at a time into a 10 × 20 well. The player slides and
turns them to fill rows. A full row is set in place, scores, and is cleared; every
ten rows bring the next course of the temple, and the stones fall faster. The game
ends when a new stone cannot fit at the top.

## Files

Plain HTML and CSS with classic (non-module) scripts sharing one global scope, so
`index.html` runs from the file system and the tests can reach the state. They
load in this order:

| File | Holds |
|---|---|
| `courses.js` | The twenty courses: name and note |
| `scores.js` | Everything kept in `localStorage`, checked as it is read |
| `game.js` | The rules, the clock, and saving a game |
| `draw.js` | Page layout and canvas drawing |
| `ui.js` | Menu and other screens, keys, dragging on the well |

## Mechanics

- **Turning** a stone rotates its square matrix, then tries it where it is and up
  to two columns either side; failing that, one and then two rows higher, so a
  long stone can stand up from the floor.
- **Landing**: a stone on the floor locks after `LOCK_MS` (500 ms). Each slide or
  turn starts that time again, at most `MAX_RESETS` (15) times until the stone
  falls lower than it has been. Lifting off the floor stops at the same limit, so
  a stone cannot be kept up for ever. A drop locks at once.
- **Rows** score `[100, 300, 500, 800][n-1] × level` for 1–4 at once, using the
  level after the clear. Lowering scores 1 a row, dropping 2.
- **Seven-bag**: each bag holds one of every shape, shuffled. The next three
  stones are always shown.
- **Hold**: one stone can be set aside, once per stone (`holdUsed`).
- **Clock**: `step(ms)` moves the game on by real time, so its pace does not
  depend on the frame rate. One step counts at most 250 ms, so a stalled page
  does not drop stones to catch up.
- The row flash and the news banner are only drawn; nothing waits for them.

## Levels and courses

`level = min(20, start + floor(rows / 10))`, where `start` is the course chosen on
the menu from those already reached. A row takes `max(60, 800 × 0.85^(level−1))`
ms: 800 at level 1, 185 at level 10, and the floor of 60 from level 17. Ten rows
on the twentieth course finish the house, which is announced and named at the end
of the game; play goes on.

| Level | Course | Level | Course |
|---|---|---|---|
| 1 | Foundation Stones | 11 | Gold Overlay |
| 2 | Quarry Gate | 12 | Cherubim Wings |
| 3 | Cedar Beams | 13 | Lampstands |
| 4 | Outer Court | 14 | Table of Bread |
| 5 | Bronze Sea | 15 | Altar of Incense |
| 6 | Pillar Jachin | 16 | Veil of Blue |
| 7 | Pillar Boaz | 17 | Most Holy Place |
| 8 | Great Court | 18 | Ark Brought Up |
| 9 | Olive Doors | 19 | Dedication Feast |
| 10 | Holy Place | 20 | Glory Fills the House |

## What the browser remembers

| Key | Value |
|---|---|
| `temple-stones-scores` | Top five: `[{ name, score, course }]`, best first |
| `temple-stones-name` | The last name signed, offered next time |
| `temple-stones-reached` | The furthest course reached |
| `temple-stones-game` | The unfinished game |

- A top five score is written the moment the game ends, under the last name, and
  renamed when it is signed. Closing the page early loses the name, not the score.
- The game is saved with each new stone, on pause and as the page closes.
- What is read back is checked field by field; anything unsound counts as absent.
- If the browser blocks storage, everything is kept in memory for the visit.

## Layout

`fitBoard()` tries the side panel beside the well and above it and keeps whichever
gives bigger squares (11–36 px). It measures the room the page and the shared touch
buttons leave. On a touch screen held sideways the well stands in the middle, with
the buttons in the corners either side and the figures above them. Canvases are
drawn at the screen's own pixel density.

On touch, dragging moves the stone square by square. A drag belongs to the stone
it began on, so it cannot run on into the next one.

## Controls

| Key | Touch | Action |
|---|---|---|
| ← / → | ◀ ▶ or drag sideways | Slide |
| ↑ or X | ▲, tap or flick up | Turn clockwise |
| Z | | Turn back |
| ↓ | ▼ or drag down | Lower one row |
| Space | **Drop** | Drop and lock |
| C | **Hold** | Hold / swap |
| P | **❚❚** | Pause / resume |
| Any arrow or Space | the main button | Start, continue, resume or play again |

## Bugs fixed

- An arrow key or Space while paused threw the game away and started another.
- `Enter` restarted a game in progress, because the hidden Start button kept the focus.
- Holding Space dropped stone after stone, and keys still being pressed as the
  game ended started the next one before the score could be read.
- `Ctrl+P` and `Ctrl+C` paused the game and held a stone.
- Stones locked the moment they landed, which made the last courses barely playable.
- A long stone flat on the floor could not be turned.
- A new stone could fall early, on time left over from the one before.
- Held sideways, a phone was only asked to be turned upright.
- The canvas was blurred on high-density screens.

## Assumptions

- **More levels** was read as making the twenty that exist reachable and playable:
  a start from any course reached, time to place a landed stone, and an ending.
- **The old best score** joins the list as "Earlier best", since points are counted
  as before. It has no course, so a dash is shown.
- **Starting on a later course** scores at that course's rate, as is usual.
- **A new game over an unfinished one** enters the old score in the top five, if it
  belongs there, under the last name used.
- **Touch** has no button for turning back; one way of turning is enough there.
- The notes retell their verses in our own words rather than quoting a translation.
