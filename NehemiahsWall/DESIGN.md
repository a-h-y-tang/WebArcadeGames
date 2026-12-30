# Nehemiah's Wall — Design

A Bible-themed siege game (Nehemiah 3 to 6). The code keeps the genre's internal
names: `cannons` are catapults, `ships` are the raiders' wagons and `castles` are
the city's towers.

## Concept

Your walls are not a health bar, they are a *shape*. A tower is held only while a
closed line of wall goes round it, and one missing stone undoes the whole ring.
Raiders knock holes; you mend them against the clock with pieces you do not choose.

There are twelve gates: the ten repaired in Nehemiah 3 and the two passed at the
dedication (12:39). Each has its own map and is held for two watches.

## Mechanics

- **Enclosure** — `computeOutside()` walks in from the border through everything
  but `WALL`, in four directions, so walls touching at a corner leave no gap.
  Whatever it cannot reach is yours. It runs whenever a wall falls or is built.
- **Place** (15 s) — `catapultGrant()` gives two catapults, one per tower held, and
  one or two more in the first watch of gates 5 to 8 and 9 to 12, which start with
  an empty courtyard against tougher raiders.
- **Battle** (30 s, or until every raider is gone) — `fireAt()` sends a stone from
  every loaded catapult within `CANNON_RANGE`. Stones are timed, not simulated:
  each lands where it was aimed. `explode()` is the only thing that does damage.
  Either side's stones break walls; only raiders' stones break catapults.
- **Range** — the ghost shows a dashed ring as far as it would throw, and the sights
  turn red where no catapult reaches.
- **Repair** (25 s falling to 15 s) — pieces come from a shuffled bag of the seven
  tetrominoes and a single stone.
- **Checkpoint** — no tower held ends the run. Otherwise 150 per tower, and 500
  when the gate is finished.
- **Ready** — ends *place* or *repair* early. It is refused in *repair* while no
  tower is held, so it can never lose the game.
- **Raiders** (`RAIDERS`) — carts; scouts from gate 4 (1.8 times the speed); heavy
  wagons from gate 6 (slower, one more hit). All take one more hit from gate 7.

## Controls

See the table in [README.md](README.md). On touch, a quick tap builds on the spot.
A finger that moves 8 px or rests 220 ms *carries* the piece one row clear of
itself and sets it down on release. A release after the phase has changed, or
far off the board, does nothing. A tap for a catapult also accepts any free
2 × 2 space covering the cell tapped.

## State machine

`idle → running ⇄ paused`, `running → gate → running`, `running → over | won → running`,
and every state but `running` can go back to `idle` (the menu).

## Files

| File | Holds |
|---|---|
| `gates.js` | the twelve maps, as data |
| `scores.js` | everything in `localStorage`, checked as it is read |
| `game.js` | the rules; it only calls out to the banner, HUD and menus |
| `draw.js` | the board, drawn in 560 × 440 units and scaled to the real pixels |
| `ui.js` | HUD, menus, input, `fitBoard()` and the main loop |

They are classic scripts sharing globals, so tests can set up a position and call
`step(dt)`. `autoStep` and `shipSpawnEnabled` turn off the clock and the raiders.

A gate's map always comes from the same seed. The pieces and raiders are seeded
per run: fixed in tests, from the clock in play.

### Adding a gate

Add an entry to `GATES`. `gates.spec.js` checks that everything stands on open
ground, that exactly one tower starts walled in, that every tower has room for a
wall, and that a simulated steady player (one stone every 1.6 s) can finish it.

## Saved in the browser

| Key | Value |
|---|---|
| `nehemiahswall-scores` | top five: `{ name, score, gate }`, best first |
| `nehemiahswall-name` | the last name used |
| `nehemiahswall-reached` | how many gates the menu offers |
| `rampart-best` | best score; the old key, so earlier bests still count |

A top five score that is not signed, or a run left for the menu, is kept under the
last name used. If storage is blocked, scores last until the page is closed.

## Bugs found and fixed

- Towers stayed gold after their wall was breached, and grey after it was mended,
  because enclosure was only worked out between rounds.
- On a phone the board filled little of the screen, a tap built at once with no
  way to see where, and held sideways the page ran off the bottom.
- Pieces could be rotated while paused.
- A press left over from play could skip the end screen.
- The best score was saved only on losing.
- The game failed to start when the browser blocked storage.
- Keys held when the city fell were typed into the name box.
- There was no ending, and no way to move on once the work was done.
- The raiders came by sea, but Jerusalem has no coast. They now come up the valley.

## Tests

`nehemiahs-wall.spec.js` covers the rules; `gates.spec.js` the gates, menus, scores
and window sizes; `nehemiahs-wall.touch.spec.js` plays on an iPhone by touch only.

## Assumptions

- "More levels" means the twelve gates. Two watches each keeps a full run to
  roughly twenty minutes.
- A run is not saved part way; the gate reached is, so play can go on from there.
  A page closed in mid-run keeps the best score but adds nothing to the top five.
- Starting from a later gate can still earn a high score. Starting earlier earns
  more, and the table shows the gate each run ended at.
- Towers cannot be destroyed, so enclosure stays the only thing that matters.
- Catapults stay from watch to watch but not from gate to gate.
- The "sling-stone wagons" are the genre's, not the Bible's: Nehemiah 4 records the
  threat of attack and the armed guard, not a bombardment.
