# Prepare the Way — Design

A marble shooter on the theme of Isaiah 62:10. It was called Marble Loop, and the
folder, the storage keys and the names in the code (`chain`, `MARBLE_R`) keep that
history.

## Concept

A line of stones rolls down a road to a gate. Clearing three alike leaves a gap that
the stones behind rush to close, so the good player sets up a second clearing inside
the first. Twelve roads, each with its own shape, get longer lines, more colours and
a quicker crawl.

## Mechanics

- **The road** is a list of points. `loadRoad()` measures it, and from then on a place
  on it is one number, the distance from the start. `pointAt()` and `tangentAt()` turn
  that into coordinates, so the rules never depend on a road's shape.
- **The line** is `chain`, nearest the gate first. Stones are never closer than
  `MARBLE_D`. The leader sets the pace; the rest close any gap at `CATCH_UP`.
- **Coming on.** While stones are still to come the line moves at `FEED_SPEED`, then
  settles to the road's own speed. The feed never makes three alike by itself.
- **Throwing.** A thrown stone goes in ahead of or behind the one it touches, by which
  side it arrived on (`slotFor()`). It pushes stones back, never forward.
- **The sight line** (`castRay()`) uses the same contact test as a real throw, so the
  ring shows where the stone will land if the line stays still.
- **Loaded colours** come from those on the road. When no more stones are coming, a
  loaded colour that has left the road is changed for one still on it.
- **Marked stones** (`mark`): `rest` stops the line for 4 s; `back` rolls it back at
  110 units a second for 1.2 s. If both are won at once, the rest starts afterwards.
- **Losing a life** starts the road again with `roadScore`, the score brought to it,
  so failing a road cannot be used to collect points.

## Controls

See the table in [README.md](README.md). A mouse throws on the press. A finger aims
while it is down and throws when it lifts, because it hides what it points at.

## State machine

`idle → running ⇄ paused`; `running → cleared → running` (next road);
`running → lost → running` (same road); `running → over | won → running`. Every state
but `running` can go back to `idle`, the menu.

## Files

| File | Holds |
|---|---|
| `roads.js` | the twelve roads, as data, and the two curves they are drawn from |
| `scores.js` | everything in `localStorage`, checked as it is read |
| `game.js` | the rules; it only calls out to the HUD, menus and banner |
| `draw.js` | the board, drawn in 640 × 480 units and scaled to the real pixels |
| `ui.js` | HUD, menus, input, `fitBoard()` and the main loop |

They are classic scripts sharing globals, so tests can set up a position and call
`step(dt)`. `autoStep` turns off the clock.

**Any screen.** `fitBoard()` tries the board as it is and turned a quarter, and keeps
the larger. Only drawing and `boardPoint()` know about the turn; the rules do not.

### Adding a road

Add an entry to `ROADS`. `roads.spec.js` checks that it stays on the board, clear of
the player and of itself, that its stones fill at most 55% of it, and that a simulated
player throwing every 0.9 s clears it on at least two seeds of three.

## Saved in the browser

| Key | Value |
|---|---|
| `marbleloop-scores` | top five: `{ name, score, road }`, best first |
| `marbleloop-name` | the last name used |
| `marbleloop-reached` | how many roads the menu offers |
| `marbleloop-best` | best score; the old key, so earlier bests still count |

A top five score that is not signed, or a run left for the menu, is kept under the
last name used. If storage is blocked, scores last until the page is closed.

## Bugs found and fixed

- From level 11 the line was longer than the track: it reached the pit before all of it
  had come on, so the level could not be won.
- Loaded colours could be ones no longer on the track, though the README said never.
- Letting go of A or D while Shift was down, or switching window with an arrow held,
  left the launcher turning.
- Holding Space ran straight through the result screens, and a click left over from
  play could skip them.
- The game went on without the player when the window lost focus.
- The game did not start when the browser blocked storage.
- Decorative sparks used up the seeded random numbers, so a seed did not repeat a run.
- Stones pushed back off the start of the track could still be hit there, unseen.
- On a phone held upright the board filled less than half the screen, with stones too
  small to aim at. Colour alone told them apart.

## Tests

`prepare-the-way.spec.js` covers the rules; `roads.spec.js` the roads, lives, marked
stones, menus, scores and window sizes; `prepare-the-way.touch.spec.js` plays on an
iPhone by touch only.

## Assumptions

- "More levels" means twelve different roads in place of one track that sped up without
  end. The endless mode is gone.
- Not every road is a place on a map: the Ancient Paths, the Highway to Zion and the Way
  of Holiness are the prophets' and psalmist's pictures. The bends are invented.
- Marble Shooter and Marble Spiral are similar games in this collection. They are left
  alone; this one now differs in its roads, marked stones and theme.
- Starting from a later road can still earn a high score. Starting earlier earns more,
  and the table shows the road each run ended on.
- A run is not saved part way; the road reached is. Closing the page in mid-road adds
  nothing to the top five.
