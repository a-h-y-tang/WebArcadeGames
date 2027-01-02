# Ice Like Morsels: design

## Concept

A wrap-around shooter with inertia, in the manner of the late 1970s: big things break
into smaller ones. The theme is Psalm 147:16-18, where ice is cast forth "like
morsels" and then melts.

Earlier it was called Asteroids, which is a trademark, and was one endless game with one
unnamed best score. The boat keeps the old handling, shots and points. The folder and the
catalogue id are still `Asteroids`, so links go on working.

## Files

| File | What it holds |
|---|---|
| `waters.js` | the twelve waters: name, verse, floes, pace, wind, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and otherwise
does not touch the page.

## Mechanics

**World.** 500 by 500 units, whatever the size on the screen. `across(a, b)` is the
short way between two points when the edges meet; every hit is judged with it, and
`drawAt` draws a thing on both sides while it is over an edge.

**Ticks.** `step(ms)` moves on in ticks of at most 10 ms. Salt moves 8 units in one at
the most, less than a small floe is wide, so it cannot pass through.

**Order in a tick.** Boat, throw, ice, salt, cruse, then the water is cleared or a bump
costs a life. Salt comes before the bump, so a last throw that lands in time counts.

**Salt.** One throw every 180 ms and five on the water, a wide throw counting as one. A tap that comes too soon is
remembered until the next throw is ready.

**Chance.** Each water has its own seeded generator, so it starts the same way every
time, and the same play gives the same result.

**Aim by finger or mouse.** The boat turns to the point no faster than by key. Turning
by key wins over it.

**Wind.** A push a twenty-fifth as strong as rowing. It moves only the boat.

**States.** `idle`, `running`, `paused`, `cleared` (the card between waters) and
`over`, with `won` for the last water.

## Levels

New things come one at a time: blue ice in water 4, green in 6, wind in 7. The pace only
rises. `playWater` in `tests/helpers.js` is a simple player that thinks every 120, 200 or
300 ms. The tests require it to clear every water, losing at most three lives in each of
the first six and six in the rest. When this was written it lost at most three anywhere.
No person's play was measured.

## Saved in the browser

| Key | What |
|---|---|
| `icelikemorsels-scores` | the top five: name, score, water |
| `icelikemorsels-reached` | the furthest water open |
| `icelikemorsels-name` | the last name signed |
| `asteroids-best` | the best score, under the game's first key so old bests count |

If storage is refused, the page keeps them in memory until it is closed.

## Bugs fixed

- Ice half over an edge vanished from one side and could not be hit on the other.
- On a slow frame a shot could pass right through a small rock.
- Holding fire fired once only, on keys and on a phone.
- `Space` still held at the end of a game started the next one at once.
- Leaving the window left keys held down and the game running. It now pauses.
- Ctrl+P and the like also worked the game.
- The game did not start when the browser blocked storage.
- The board was a fixed 500 pixels, whatever the screen.

## Assumptions

- Lost, a water is tried again with a score of 0. A game may start at any water
  reached, so the score list shows the water.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- The old best score is kept, since the points for ice are the same, although it came
  from an endless game.
- Salt is made up for the game: it does melt ice, and Elisha's cruse of salt healed
  waters, but the Psalm does not mention it.
- No sound, like the other games here.
