# Untangle: design

## Concept

A puzzle about drawing a graph. Dots joined by lines lie in a tangle, and are dragged about
until no two lines cross. The rules and the four nets of the older game are kept. Eight more
nets, points, named scores, undo, hints, saving, keyboard play and the layout for phones are
new.

## Files

| File | What it holds |
|---|---|
| `rules.js` | crossings, how a net is made, and the search for a hint |
| `nets.js` | the twelve nets |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the net in hand, its clock and its score |
| `ui.js` | the net on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`.

## Mechanics

**Crossings.** Dots have whole-number places on a board 600 wide, so the test for a crossing
is exact. Lines that only touch count as crossing. Two lines from one dot cross only if one
lies along the other.

**Making a net.** A seeded generator makes the same net every time. There are two kinds, and
both begin from a drawing with no crossings, which is kept as the answer.

- *Stacked* (nets 1, 4, 7 and 9, the older four): each new dot goes inside a triangle and is
  joined to its corners.
- *Open* (the other eight): dots are scattered, the shortest lines that do not cross are
  drawn, and some are taken out. Every dot keeps at least two lines.

The dots are then laid at random to start. The answer is nudged until no dot is within 30
units of a line it is not joined to, so that a hint never points at a cramped spot.

**Moves.** Putting a dot down somewhere new is one move. The net is checked then, not while
the dot is in hand.

**Hints.** If one move would finish the net, that is the hint. If not, the answer is turned
and mirrored to fit the dots as they lie, and a dot is sent to its place in it. Each hint
followed puts one more dot in place, so hints alone finish any net in no more moves than it
has dots. A dot let go within 30 units of the ring falls into it.

**The order of the nets.** A throwaway script always took the best single move it could see,
12 games a net. It finished nets 1 to 3 every time, 4 to 6, 8 and 10 in some
games, 9 and 11 once each, and 7 and 12 never.

**States.** `menu`, `playing` and `over`.

## Controls

Pointer events serve mouse, pen and touch alike. The nearest dot within 26 screen pixels is
taken, and keeps its distance from the finger so that it does not jump. A second finger is
ignored, and a drag the browser breaks off puts the dot back. The dots are also buttons: one
is a Tab stop, and the arrows go between them. When a net is done, the screen that comes up
waits a second, to show the net and so that a stray tap cannot press it.

## Screen

The net is an SVG, so it is sharp at any size. It fills the space the figures and buttons
leave, and in a short, wide window they move beside it. Dots are at least 16 pixels across.

## Saves

| Key | Value |
|---|---|
| `untangle-games` | for each net, the game in hand or null; see `game` in `game.js` |
| `untangle-last` | the net last played |
| `untangle-nets` | `{ score, moves }` for each net untangled, the best of each |
| `untangle-scores` | the top five: `[{ name, score, net }]` |
| `untangle-name` | the last name used |
| `untangle.best.0` to `.3` | the fewest moves of the older game; read for nets 1, 4, 7 and 9 |

If the browser blocks storage they last as long as the page. A top five score is kept the
moment a net is done, under the last name used, and signing it changes the name. If another
tab moves the same net on, this one goes to the menu and reads it again.

## Bugs fixed

- Two lines from one dot could lie on top of each other and still count as clear.
- The solved net was covered at once.
- A dot jumped to the pointer when it was taken off centre.
- A drag that ended where it began counted as a move.
- Closing the page, `R` and `N` each lost the moves made, with no way back.
- `R` and `N` also answered with `Ctrl` or `Cmd` held.
- The canvas was a fixed 600 pixels: blurred and small on a phone, with dots hard to touch.
- It could not be played by keyboard or screen reader.

## Assumptions

1. **The name stays.** "Untangle" is a plain word for what the player does.
2. **The theme is in the nets' names and verses**, all about nets, cords and threads, from
   the King James Version, some shortened.
3. **Every net is open from the start**, as they always were, rather than unlocked in turn.
4. **Scores are for one net**, so the larger nets pay more.
5. **Undo and restart take moves off the count**, as the older restart did. The clock runs on
   and hints stay charged.
