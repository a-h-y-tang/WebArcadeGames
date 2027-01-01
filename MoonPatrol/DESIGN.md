# Wagons to Goshen: design

## Concept

A wagon rolls along a rough road at its own pace. Leap the pits, break the stones in
the way, and drive off the kites that dive at the bread. Three broken wheels end the
journey.

The game was Moon Patrol, a moon buggy with craters, rocks and flying saucers. That is
the name of a 1982 arcade game, so the name, the words and the picture are new. What
you do is the same: one key jumps, one key shoots ahead and overhead at once. The stone thrown ahead still flies at the height of a rock even in
mid-leap, as the buggy's shot did.

Joseph, governor of Egypt, sent wagons to Canaan to fetch his father (Genesis 45:19-21).
When Jacob saw them his spirit revived (45:27), and they carried him, the little ones
and the wives down to Goshen (46:5), where Joseph met him (46:29). Roads 1 to 8 go up to
Hebron with corn; roads 9 to 12 bring Jacob home.

The folder and the `moonpatrol-` storage keys keep the old name, so links and saved best
scores still work.

## Files

| File | What it holds |
|---|---|
| `roads.js` | the twelve roads: name, verse, hazards, pace, light |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)`, `jump()`, `sling()` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 600 by 260 units, the ground at 210, as before. The wagon stays at x = 90 and
the road moves. Gravity, the leap and the speed of a stone are unchanged.

**Leaping.** One leap at a time. A press up to `JUMP_BUFFER` before landing counts when
the wagon lands.

**Slinging.** One press throws two stones: one ahead at the height of a rock, one straight
up. Presses are unlimited, as before, but holding the key throws once.

**Pits** break a wheel if the wagon is on the ground with a wheel over one. The ends of
the wagon may overhang by `WHEEL_IN`.

**Rocks** break with one stone for 50 points, **boulders** with two for 150. Either can be
leapt.

**Kites** (100 points) fly in, hover over the wagon for the road's `hover` seconds, then
dive. A stone sends them off unhurt.

**Roads.** `planRoad` puts a road's hazards in a random order. The gap between two is
measured in seconds at the speed the wagon will have there, and is never shorter than a
leap. The last is never a kite, so nothing is in the air when a road ends.

**Wheels.** A crash costs one of three, clears the way ahead and gives `INVULN_TIME` of
grace. Finishing a road mends one.

**Points.** One for every ten units travelled, plus the above, 200 for a road with no
crash, and at the very end 300 for each wheel left.

**Chance.** Everything random goes through `random()`, so `seedRng(n)` replays a road.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between roads) and `over`,
with `won` after Goshen.

## Controls

| Input | Action |
|---|---|
| `Space`, `↑` or `W` | leap |
| `F`, `↓` or `S` | sling |
| `P` / `R` | pause / new game from this road, once play has stopped |
| `Space` or `Enter` | the main button of any menu |
| `←` `→` | choose a road on the menu |
| Touch | Leap, Sling and pause buttons |

## Screen

The board always shows the full 600 units of road, so every screen gives the same
warning. `fitBoard()` makes it as wide as fits, then gives spare height to the sky and
the ground (`viewH`, 260 to 620), where nothing happens. The canvas uses real device
pixels, up to three per CSS pixel.

## Saves

| Key | Value |
|---|---|
| `moonpatrol-best` | best score, from before the list existed |
| `moonpatrol-scores` | the top five: `[{ name, score, road }]` |
| `moonpatrol-reached` | how many roads are open |
| `moonpatrol-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` has the rules of play, `roads.spec.js` the twelve roads, `menus.spec.js`
menus, scores, keys and window sizes, and `wagons.touch.spec.js` the phone. Tests turn
`autoStep` off and call `step()` themselves. `playRoad` in `helpers.js` drives a road with
unsteady timing.

## Bugs fixed

- As the game sped up, the flying saucers passed over a buggy on the ground without ever
  coming low enough to touch it. The kites that replace them stop above and dive.
- Hazards were spaced in distance, not time, so at full speed two could come closer
  together than one jump.
- The board was a fixed 600 pixels wide.
- Switching window left the game running.
- A key held or pressed as the game ended skipped the result.
- A jump pressed a moment before landing was lost.
- Every game sent the same hazards in the same order after the page loaded.

## Assumptions

1. **Twelve roads replace the endless run,** so a journey can be finished. The old best
   score is kept.
2. **The hazards are made up.** The Bible tells of the wagons and the places, not of pits
   or kites. Kites are borrowed from the birds that ate from Pharaoh's baker's basket
   (Genesis 40:17).
3. **The wells on the way are Isaac's and Hagar's.** Genesis names no stops between Egypt
   and Hebron except Beersheba, so the others are places it puts in that country.
4. **The wagon always drives to the right,** on the way home too.
5. **Starting from a later road may reach the high scores.** It means fewer roads to score
   on, so it is no advantage.
6. **Verses are from the King James Version,** which can be quoted freely.
