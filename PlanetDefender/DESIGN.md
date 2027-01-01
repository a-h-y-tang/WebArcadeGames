# On Eagles' Wings: design

## Concept

A rescue game on a ring of land four screens round. You cannot see all of it, so the
game is reading the map, choosing which lamb to save, and getting there in time.

The game was Planet Defender: a spaceship, aliens and endless waves. The rules and
controls are the same. The theme, the twelve camps, flocks, great kites, the east
wind, the menus and the high scores are new. The folder, the game browser id and the
`planet-defender-` storage keys keep the old name, so links and best scores still work.

## Files

| File | What it holds |
|---|---|
| `camps.js` | the twelve camps: name, verse, difficulty, picture |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`, and uses
`BIRD_COLORS` from `draw.js` for feathers.

## Mechanics

**The ring.** An `x` is in `[0, 3200)`. `wrapDX(from, to)` is the short way between two,
and every distance, chase and hit uses it. The view is always 480 units tall and shows
480 to 800 across.

**The eagle** pushes and glides: speed builds while a key is held and fades after. The
camera looks ahead of it.

**Lambs** are `ground`, `carried`, `falling` or `held`. A fall of more than 130 units
loses the lamb unless it is caught.

**Kites** go to the nearest lamb on the ground, take it, and climb to `ESCAPE_Y`. There
the lamb is lost and the kite becomes a vulture. **Vultures** and **falcons** speed up
towards the eagle. Falcons start after `falconAfter` seconds, one every 12.

**Flocks.** A camp has one to three. The next comes when no kite is left, or after 20
seconds. `pace` speeds every bird up from camp to camp.

**The end of a camp** waits for a falling lamb, since it can still be caught. A lamb the
eagle holds is set down and paid for.

**Points.** Falcons never stop coming, so only the first three in a camp pay. Kites are
limited, so waiting about earns nothing.

**States.** `idle`, `playing`, `dying` (the pause after losing a life), `paused`,
`cleared` (the card between camps) and `over`, with `won` for Sinai.

**Time.** `advanceBy()` splits a slow frame into steps of at most 1/60 s, so a gust
cannot jump over a bird.

**Chance** comes from a seeded generator. The land has its own seed, so a camp always
looks the same.

## Screen

`fitBoard()` uses the window's full height and shows less of the land to the sides when
it is narrow. Upright phones have the touch buttons below the board, and sideways ones
have them either side. The canvas uses real device pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `planet-defender-best` | best score, also from before the list existed |
| `planet-defender-scores` | the top five: `[{ name, score, camp }]` |
| `planet-defender-reached` | how many camps are open |
| `planet-defender-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`on-eagles-wings.spec.js` has the original rules, `camps.spec.js` everything new, and
`on-eagles-wings.touch.spec.js` the phone. Tests turn `autoStep` off and call `step()`
themselves.

`playCamp` in `helpers.js` plays a whole camp with fixed seeds. It must clear each camp
three times, at least twice within three lives, so a change that makes a camp unfair
fails.

## Bugs fixed

- The land and hills were garbled where the ring joins.
- Distant stars jumped when the camera crossed the join.
- Holding fire when the last life went restarted the game before the result showed.
- On a slow computer shots could pass through enemies.
- A wave ended while somebody was still falling, so a catch was lost.
- Shots in the air stood still while a life was lost, then went on.
- Switching window left the ship flying and the game running.
- Fire could not be held on a touch screen.
- The smart bomb flashed the whole screen white. It is now streaks of wind.
- The game did not start when the browser blocked storage.
- The best score was saved only when a game ended.

## Assumptions

1. **The eagle is only an eagle.** Exodus 19:4 is a picture of the LORD's care. The
   player does not play the LORD, and no person in the game is in danger.
2. **Verses are from the King James Version,** which can be quoted freely. Some are part
   of a verse and begin with a capital.
3. **Rameses counts as the first camp.** Numbers 33 names it as the start of the road.
4. **Two strays come back at each camp.** Without that, one bad camp spoiled all the rest.
5. **A game over offers the same camp again** with the score back at zero. Starting from
   a later camp may reach the high scores.
6. **Hills do not stop the eagle.** They are only scenery, as before.
7. **Presses in the half second after a game stops are ignored,** as is a key held from
   before.
8. **The branch is named after the new game,** not the old folder.
