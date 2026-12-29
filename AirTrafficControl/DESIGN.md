# Doves to Their Windows: design

## Concept

Birds cross a field on their own, and the player draws the way home for each. One
bird is easy. The game is in timing several lines so that no two birds meet.

The game was Air Traffic Control: one endless screen with a runway, a helipad and
one saved score. Leading by drawn paths, landing, warnings and turning back at the
edges are kept. The theme, evenings, lives, rain, menus and high scores are new.
The folder and the `air-traffic-control-` storage keys keep the old name, so links
and saved best scores still work.

## Files

| File | What it holds |
|---|---|
| `evenings.js` | the four birds and the twelve evenings |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**Paths.** A path is a list of points. `fly()` spends `speed * dt` along it, passing
several points in one step if need be, and then goes straight on. `drag()` adds
points while the pointer moves, so the bird follows at once. `lead()` ends the path
at a home of the bird's own kind as soon as the line comes within 24 of it, even
between two points of a quick stroke.

**A step**, in order: arrivals, birds, rain, homes, frights. Homes come before
frights, so a bird that reaches its window is safe there.

**Frights.** Birds within 52 are marked; within 20 both leave and a life goes. They
do not count as home, so others come in their place.

**Arrivals.** Each is shown at the edge for 1.5 s, then waits there while another
bird is within 60. The gap between them shrinks as the evening goes on. No more
come than the evening still needs, so points per evening are limited and waiting
about earns nothing.

**Rain.** Clouds drift by a sine of the time played. A path is wiped only on the way
in, so a bird inside can be led out again.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between evenings) and
`over`, with `won` after the twelfth.

## Screen

The field is always 720 by 480 in the rules. In an upright window the picture
changes x and y over (`at()` in `draw.js`, `toField()` in `ui.js`), so a phone gets
a board that fills it, and turning the phone in mid-flight changes nothing else.

A press takes the nearest bird within 22 units, or 30 CSS pixels for a finger if
that is more. The land is painted once for each evening and size, and kept.

## Saves

| Key | Value |
|---|---|
| `air-traffic-control-best` | birds landed in the old game; read as 100 points each |
| `air-traffic-control-scores` | the top five: `[{ name, score, evening }]` |
| `air-traffic-control-reached` | how many evenings are open |
| `air-traffic-control-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` covers the rules, `evenings.spec.js` the twelve evenings,
`menus.spec.js` input, scores, saves and window sizes, and `doves.touch.spec.js`
the phone. Tests turn `autoStep` off and call `step()` themselves.

`playEvening` in `helpers.js` plays a whole evening. As a careful player it must
finish each one within three lives in at least two of three tries. Sending every
bird straight home must do for the first evenings but not for the last. Doing
nothing must fail everywhere.

## Bugs fixed

- A path drawn to the very edge trapped the aircraft there: it turned back before
  reaching the point, for ever.
- A path took effect only when the button was let go, so the aircraft flew on and
  then doubled back to where the press had been.
- A slightly unsteady click counted as a drag.
- A second finger pulled the path about.
- Arrivals appeared with no warning.
- Leaving the window did not pause.
- The game did not start when the browser blocked storage.
- On an upright phone the board was a strip, and aircraft were too small to touch.

## Assumptions

1. **Birds take fright and fly off** when they meet. Nobody is hurt.
2. **Verses are from the King James Version,** which can be quoted freely. An
   ellipsis marks one that is cut short. The lands and homes are made up.
3. **Swallows, storks and sparrows join the doves** because Psalms 84 and 104 give
   each of them a home.
4. **Old best scores count 100 points a landing,** the worth of one bird now.
5. **A game over offers the same evening again** with the score back at zero.
6. **Starting from a later evening is allowed to reach the high scores.** It means
   fewer evenings to score in, so it is no advantage.
7. **Birds are led by pointer only,** as before. The menus work by keyboard too.
8. **Presses in the half second after play stops are ignored,** so a stroke in
   progress cannot dismiss a card.
