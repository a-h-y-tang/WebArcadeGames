# The Lion and the Bear — Design

## Concept

A single-screen twin-stick game. It began as Droid Arena, an endless robot
shooter; the controls and the core rules are the same, and the theme is now
1 Samuel 17:34-37. Raiders run away when struck; nothing is killed. The twelve
nights take their names from Psalm 23, in verse order.

## Mechanics

- **Aiming is slinging.** There is no fire button; stones leave every
  `SLING_INTERVAL` while an aim is held. Movement speed is the same in every direction.
- **Nights.** `NIGHTS` lists each night's wolves, thieves, bears, lambs, lion and
  features. `extraPacks(n)` adds wolves from the edge once the first are gone: no
  extra packs on nights 1-2, one on 3-8, two on 9-12. Raiders hold still for
  `INTRO_DELAY` while the night is named.
- **The Long Watch** (`longWatchNight(n)`) is the original endless game: nearly the
  same counts per wave, one pack a night, over the twelve fields in turn.
- **Bear.** Walks along one axis at a time, 60% of the time toward the nearest lamb.
  Carrying a lamb it heads for the nearest edge. `BEAR_GRIP` stones make it let go;
  bears then leave that lamb alone for `LAMB_SHAKEN` seconds.
- **Lion.** `prowl → crouch → spring → rest`. The crouch is a fixed 0.65 s warning,
  and the direction of the spring is fixed when it begins.
- **Losing a life** keeps the night as it was. Raiders within `MIN_SPAWN_DIST` of
  the centre are moved away, and David is safe for `RESPAWN_INVULN` seconds.
- **Rocks and pools** are circles, far enough apart (and from the walls) for a bear
  to pass between; a test checks this. That is why walkers need no path-finding:
  `confine()` pushes them out of a circle and they slide round it.

## Controls and touch

- Letter keys go by `event.code`, so WASD sits in the same place on any layout.
- Each thumb has a floating stick that centres where the thumb lands and gives every
  angle. The shared d-pads allowed only four directions for one thumb, so this game
  uses the shared touch script only for its wording. `touchstart` is prevented during
  play: otherwise the browser reads a quick flick as a fling and drops the next tap.

## Code structure

`game.js` is one classic script, so tests reach its state as globals.

- `step(dt)` is one slice of the rules. `advance(dt)` cuts a frame into slices of at
  most 1/60 s, so a stone (520 px/s) cannot jump over a wolf.
- `draw()` only reads state. The ground is painted once a night to an off-screen canvas.
- `fitField()` sizes the field from the window. The style sheet reserves room for the
  sticks as body padding: below the field upright, beside it sideways. The canvas is
  drawn at the screen's own resolution; game units stay 640 × 480.
- Saved data: `droid-arena-best` (score) and `lion-and-bear-stars` (twelve numbers,
  0-3). Nights reached are worked out from the stars.

## Bugs fixed

1. Losing a life refilled the field, so rescue points could be farmed for endless lives.
2. A hulk (now the bear) touching a wall walked along it and never left it.
3. After the last droid fell, shots in flight and hulks could still take a life, and
   the whole wave had to be played again.
4. On a phone, one thumb could not move or shoot diagonally.
5. The board was a fixed 640 × 480, and blurred on a phone.
6. On a slow frame, shots passed through droids.
7. The best score was saved only at game over, and lost if the page was closed.
8. The game did not load where storage is blocked.
9. Ctrl+P, Ctrl+S and similar shortcuts were taken by the game.
10. Leaving the window or tab did not pause.
11. Holding P flickered, and the pause screen's button said "Start Run".
12. Leftover civilians were lost when a wave ended, which rewarded leaving one droid alive.

## Assumptions

1. "Polish" includes a new name and theme, as `CLAUDE.md` asks when a game is
   reworked. The folder, catalogue id and score key keep their old names.
2. More levels means a set of designed nights with an ending; the endless game stays.
3. Thieves (John 10:10) stand in for the sentries, since the passage has no raider that
   attacks from a distance.
4. All scores share one best score, whichever night or mode they came from.
5. Difficulty was set with a simple scripted player, not with people.
6. The branch is named after the game's new name, `the-lion-and-the-bear`.
