# Dan's Rearguard — Design

## Concept

A twin-stick arena game: walking and slinging are separate, so you can back away from a
pack while driving it off. It was called Robot Arena, which is also the name of a
commercial series of games, so it has a new name and a theme of its own. The rules are the
same. Robots are now beasts of the wilderness, which run away and are not killed.
Scientists are now stragglers on the march.

## Mechanics

The rules and points are in the [README](README.md). Sizes, speeds and times are the
constants at the top of `places.js` and `game.js`.

- He walks at 190 px/s, no faster on a slant, and slings a stone every 0.14 seconds.
- Nothing starts within 110 px of him, and nothing can harm him for the first 1.5 seconds.
- Beasts are a little faster at each place (`gain` in `KINDS`), and ease apart when they
  overlap.
- A place is over 1.5 seconds after its last beast has gone.

| Place | New |
|---|---|
| 1 Mount Sinai | Scorpions |
| 2 Kibroth-hattaavah | Ostriches and an adder |
| 3 Hazeroth | A wolf |
| 4 Rithmah | More adders |
| 5 Rimmon-parez | Nine ostriches |
| 6 Libnah | Night |
| 7 Rissah | All four |
| 8 Mount Shapher | Wind |
| 9 Ezion-gaber | Eight wolves |
| 10 Kadesh | Night, with more adders |
| 11 Mount Hor | Wind, with eight adders |
| 12 The Plains of Moab | 24 beasts, six stragglers |

### High scores

The list holds five scores, best first; between equals the older stays ahead. A score that
makes it asks for a name. If the game is left, or the page closed, before one is given, it
is kept under the last name used.

## Controls

See the [README](README.md). Held keys come before a thumb on a stick. The sticks belong to
this game (`makeStick()`), because the shared touch pads give one direction to a thumb, and
aiming needs more. The menus ignore presses for the first half second after a game ends, and
ignore the repeats of a held key, so keys still held from play do nothing.

## Screens

`state` is `idle`, `running`, `paused`, `over` or `won`. One card (`showScreen()`) serves for
all but `running`.

`fitBoard()` makes the board as large as the window allows. On an upright phone the sticks
have a strip below it. Sideways they are on either side, with the figures at the top right,
and the verse is shown only on the pause screen. The canvas is drawn at the screen's own
resolution, and the ground is painted once for each place and size.

## Code layout

| File | Contents |
|---|---|
| `places.js` | Sizes, the beasts, the twelve places |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | The state of a game and `step()` |
| `draw.js` | Drawing only |
| `ui.js` | Menus, keys, sticks, fitting the screen, the main loop |
| `tests/rules.spec.js` | The rules, and a bot that must clear every place |
| `tests/game.spec.js` | Menus, scores, saves, keys, window sizes |
| `tests/game.touch.spec.js` | Play on an emulated phone |

The scripts share the global scope, as in the other games here, so that the tests can drive
the engine directly. `step()` works in slices of at most 1/120 s, so that a stone does not
jump over a beast when frames are slow. `seedRandom()` lets a test repeat a game exactly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `dansrearguard-reached` | How many places are open |
| `dansrearguard-scores` | The top five |
| `dansrearguard-name` | The last name signed |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. On a phone a thumb could only walk or shoot in four directions, never on a slant.
2. The game did not start in a browser that blocks storage.
3. Leaving the window did not pause.
4. Holding P flickered between paused and running.
5. Ctrl+P paused the game, and Ctrl+A, S, D and W were taken from the browser.
6. Space still held at the end started a new game before the result was seen.
7. The best score was saved only at the end of a game.
8. The board was a fixed 640 × 480: cut off in short windows and small on phones.
9. The player flickered quickly while safe. A steady ring now shows the time left.
10. Found in review: phones send no click for a second finger, so Pause did nothing while a
    thumb was on a stick.

## Assumptions

- The folder and catalogue id stay `RobotArena` and `robot-arena`, so links keep working.
- Twelve places replace the endless waves, because more levels were asked for. Their beasts
  are set by hand, in numbers close to the old waves. The old best score is not carried
  over, because it was from an endless game. It is left in the browser untouched.
- Night, wind and the points for lives left are new.
- "Accessible from the home screen" is taken to mean this game's own menu.
- Closing the page ends the game. Its score and the places it opened are kept.
- Verses follow the King James Version, some shortened. The camps keep the order of
  Numbers 33, with others left out.
- Difficulty was checked with simple bots only. One that reacts at once usually finishes the
  march; one that takes 0.4 seconds gets to places 4 to 10. No person has play-tested it.
