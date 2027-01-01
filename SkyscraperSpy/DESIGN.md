# Down in a Basket: design

## Concept

A descent through a sixteen-floor tower in a city wall. Take every scroll, work
the baskets down their ropes, leave by the gate. The puzzle is the route, because
no basket serves every floor; the pressure is the night watch.

The game was Skyscraper Spy: a spy with a gun, three buildings, one saved score.
The rules and controls are the same. The theme, the cities, two kinds of guard,
the menus and the high scores are new. The folder and the `skyscraperspy-` storage
keys keep the old name, so links and saved best scores still work.

## Files

| File | What it holds |
|---|---|
| `cities.js` | the twelve cities: name, verse, shafts, doors, difficulty |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 720 units wide, 16 floors of 60. `y` is always the line somebody stands
on. Doors sit in four fixed slots a floor, and shafts go between them. Floors are
solid across a shaft: nobody falls.

**Baskets.** Up or down in a shaft moves its basket towards the player at
`CALL_SPEED`. Within `SNAP` of level the player is aboard, and the key works it at
`BASKET_SPEED`. Left or right steps out when level, or glides to the nearest floor
first. Walking wins over the basket on a floor, so holding down and right together
steps out instead of out and straight back in.

**Height.** Nets fly at 22, over a crouching player (18 tall). A sack thrown from a
crouch flies at 10. A shield covers a guard from the front up to 16. So crouching
beats a watchman and standing beats a shield bearer.

**Guards.** One comes out every `spawnInterval` seconds, up to `guards` at once,
from a room within two floors of the player and never within 70 units, or 240 for a
runner. On the
player's floor he walks up to 90 units away and, within 260, lifts his arm for
0.4 s and throws. Runners do not stop or throw. On other floors guards pace.

**Points.** Guards never stop coming, so only the first twelve in a city pay.
Otherwise the best score would go to whoever waited longest.

**A step**, in order: the player, scrolls, new guards, guards, sacks and nets,
baskets sweeping up guards, being caught, the gate. Baskets come before being
caught, so landing on a guard counts for the player.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between cities) and
`over`, with `won` for Rome.

## Screen

The board always shows the tower's full width. `fitBoard()` makes it as wide as
fits, then gives spare height to more floors (`viewH`, 480 to 960). Upright phones
have the touch buttons below the board, and sideways ones have them either side.
The canvas uses real device pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `skyscraperspy-best` | best score, from before the list existed |
| `skyscraperspy-scores` | the top five: `[{ name, score, city }]` |
| `skyscraperspy-reached` | how many cities are open |
| `skyscraperspy-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`down-in-a-basket.spec.js` has the original rules, `cities.spec.js` everything
new, and `down-in-a-basket.touch.spec.js` the phone. Tests turn `autoStep` off and
call `step()` themselves.

`playCity` in `helpers.js` plays a whole city as a careful person might. Each city
must be cleared with three seeds, at least two of them within three lives, so a
change that makes a city unfair or impossible fails.

## Bugs fixed

- Holding fire when the last life went restarted the game before the result could
  be read.
- Stepping out while still holding down put the player straight back in.
- A basket stopped between floors could not be left without inching it level, which
  was very hard by touch.
- Nets were thrown with no warning, from too near to dodge.
- Guards paid without limit, so waiting by a door beat playing on.
- A basket held against the end of its rope still counted as moving.
- Switching window with a key down left the player walking, and the game running.
- The game did not start when the browser blocked storage.
- The best score was saved only when a game ended.

## Assumptions

1. **The player is one of Paul's friends, not Paul,** so nobody throws anything at a
   biblical figure. Flour and nets replace guns, and nobody is hurt.
2. **Verses are from the King James Version,** which can be quoted freely. The one
   for Rome is shortened, and says so with an ellipsis.
3. **Being caught sends the player to the top** with the scrolls kept, as before.
4. **Guards do not ride baskets.** They would fight the player for them.
5. **A game over offers the same city again** with the score back at zero.
6. **Starting from a later city is allowed to reach the high scores.** It means
   fewer cities to score in, so it is no advantage.
7. **`Space` starts, goes on and throws.** Presses in the half second after a game
   stops are ignored, as is a key held from before.
