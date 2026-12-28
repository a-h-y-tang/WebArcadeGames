# Good Ground: design

## Concept

A fixed tower, a sky full of things coming down, and ground the player cannot
reach. Everything has to be stopped in the air, and what is missed stays.

The game was Paratrooper: helicopters, soldiers, one endless run and one saved
score. The rules and controls are the same. Thistledown is a parachute already, and
the parable of the sower (Matthew 13:3-8) has both the birds and the thorns that
choke the seed. The fields, three kinds of bird, the wind, the harvest, the streak,
aiming by mouse or touch, the menus and the high scores are new. The folder and the
`paratrooper-` storage keys keep the old name, so links and saved best scores still
work.

## Files

| File | What it holds |
|---|---|
| `fields.js` | the twelve fields: name, verse, flock, pace, wind, light |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 600 units wide, ground at 430, the tower in the middle.

**The sling** turns up to `MAX_ANGLE` (1.3 rad) from straight up, so it never
reaches the horizon. By key it starts slowly and gathers speed, so a tap is a fine
adjustment. A click or a finger gives it an angle to turn to, and the stone goes
when it gets there. Five stones at most are in the air, 0.16 s apart.

**Birds.** A field's flock is a fixed number of each kind in a random order, one
every `every` seconds or so. They never drop by an edge or over the tower. A field
ends when the flock has passed and nothing is left in the air or rolling.

**Thistles** go through `float`, `roll` and `root`. Only a floating one can be hit.
A rolling one makes for the next free place, which moves outwards if another gets
there first. Wind moves floating ones only, and can carry them off the field.

**Losing.** `ROOT_LIMIT` (4) on one side costs a sowing. The field starts again with
`fieldScore`, the points it began with, so it cannot be played over for points.

**Points.** `payHit` pays at the streak's present multiplier, then lengthens the
streak. A flock is finite, so waiting never pays.

**Chance.** Everything random goes through `random()`, so `seedRng(n)` replays a field.

**States.** `idle`, `playing`, `paused`, `choked` (a sowing lost), `cleared` (the
card between fields) and `over`, with `won` after Galilee.

## Screen

The board always shows the field's full width. `fitBoard()` makes it as wide as
fits, then gives spare height to the wheat in front (`viewH`, 480 to 640), so a tall
phone and a wide monitor play the same field. Upright phones have the touch buttons
below the board, and sideways ones have them either side. The canvas uses real
device pixels, up to three per CSS pixel.

The wheat grows and turns gold as the flock goes by. The rows in front are painted
on a spare canvas only when they have grown: drawing them every frame took 17 ms at
phone size.

## Saves

| Key | Value |
|---|---|
| `paratrooper-best` | best score, from before the list existed |
| `paratrooper-scores` | the top five: `[{ name, score, field }]` |
| `paratrooper-reached` | how many fields are open |
| `paratrooper-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` has the rules of play, `fields.spec.js` the twelve fields and the
harvest, `menus.spec.js` menus, scores, keys, the mouse and window sizes, and
`good-ground.touch.spec.js` the phone. Tests turn `autoStep` off and call `step()`
themselves.

`playField` in `helpers.js` plays a field with a slow eye and a poor judge of
distance. It must keep every field in at least two of five tries, and find the last
four harder than the first four. Standing by without throwing must lose them all.

## Bugs fixed

- The board was a fixed 640 pixels wide.
- Holding `Space` waited for the keyboard's own repeat, and the touch Fire button
  threw once however long it was held.
- Switching window with a key down left the gun turning, and the game running.
- Ctrl+R started a new run while the page reloaded.
- A key pressed just as the run ended skipped the result.
- `R`, near the keys that turn the gun, threw away a run in play. It now waits until
  play has stopped.
- A man who landed inside the row jumped out to his place.

## Assumptions

1. **Stones frighten birds and do not hurt them.** They fly off the top of the sky.
2. **Verses are from the King James Version,** which can be quoted freely. Some are
   cut short, at the start with an ellipsis.
3. **Lehi** (2 Samuel 23:11) is the place name some translations give where the King
   James has "into a troop".
4. **Twelve fields replace the endless run,** so a game can be finished. The old best
   score is kept, though it was earned under other rules.
5. **Starting from a later field is allowed to reach the high scores.** It means
   fewer fields to score in, so it is no advantage.
6. **`Space` starts, goes on and throws.** Presses in the half second after play
   stops are ignored, as is a key held from before.
