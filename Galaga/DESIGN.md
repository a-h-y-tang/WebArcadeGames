# Abram's Watch — Design

## Concept

A fixed shooter in which the flock stays in the sky and single birds break away to
swoop. It was built here as a homage to a trademarked arcade game. It keeps those
rules, with a name and a theme of its own: Abram drives the birds from his offering
(Genesis 15:11). Birds are frightened off and fly away; none is hurt.

## Mechanics

### An hour

1. The birds of a flock fly in along curves, row by row, from alternate sides. They can
   be hit on the way but do nothing yet.
2. Once all are in place, birds swoop and twigs fall on timers. With four birds or
   fewer left the swoops come faster.
3. When the first flock is gone a second comes. When that is gone the hour is done.

`HOURS` in `hours.js` holds everything that differs:

| Hour | Name | New |
|---|---|---|
| 1 | Sunrise | Ravens |
| 2 | Long Shadows | Kites |
| 3 | The Morning Breeze | A flock that drifts farther |
| 4 | Falcons Overhead | Falcons |
| 5 | Two by Two | Swoops in pairs |
| 6 | The Heat of the Day | Vultures |
| 7 | The Hot Wind | Wind on pebbles and twigs |
| 8 | The Wheeling Flock | A flock that widens and circles |
| 9 | Three Together | Swoops in threes |
| 10 | The Long Afternoon | The largest flock |
| 11 | The Evening Wind | Stronger wind, pairs |
| 12 | The Sun Goes Down | All of it |

### Birds

A bird's `mode` is `coming`, `resting`, `swooping` or `returning`. Only a swooping one
can strike Abram. One that passes him spoils the nearest piece that is left and
comes back in from the top. A falcon picks its line once, as it drops, so it can be
side-stepped.

### Being struck

It costs one strength, clears the twigs, sends every swooping bird home and gives
1.6 s in which nothing can strike him.

### Points and high scores

Points are in the [README](README.md). The list holds five scores, best first; between
equals the older stays ahead. A score that makes it asks for a name. If the watch is
left, or the page closed, before one is given, it is kept under the last name used.

## Controls

See the [README](README.md). Keys come before a finger. A finger or the mouse leads
Abram to where it is held.

Play can stop between a press and its landing, so menus ignore presses for the first
half second after an hour or a watch ends, and ignore the repeats of a held key.

## Screens

`state` is `idle`, `running`, `paused`, `cleared` (an hour done), `over` or `won`. One
card (`showScreen()`) serves for all but `running`.

`fitBoard()` makes the field as large as the window allows. Upright phones have the
touch buttons in a strip below it; in a short, wide window the figures move beside it.
The canvas is drawn at the screen's own resolution.

## Code layout

| File | Contents |
|---|---|
| `hours.js` | Sizes, the birds, the twelve hours |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | The state of a watch and `step()` |
| `draw.js` | Drawing only |
| `ui.js` | Menus, input, fitting the screen, the main loop |
| `tests/rules.spec.js` | The rules, and a bot that must get through every hour |
| `tests/watch.spec.js` | Menus, scores, saves, keys, mouse, window sizes |
| `tests/watch.touch.spec.js` | Play on an emulated phone |

The scripts share the global scope, as in the other games here, so that the tests can
drive the engine directly. `step()` cuts a slow frame into pieces of 16 ms at most, and
random numbers come from a seeded generator, so a watch can be repeated exactly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `abramswatch-reached` | How many hours are open |
| `abramswatch-scores` | The top five |
| `abramswatch-name` | The last name signed |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. A key still held when the last life went started a new game at once, so the result
   was never seen.
2. Losing a life gave no moment of safety.
3. The game did not start in a browser that blocks storage.
4. Ctrl+P paused the game, and Ctrl+A or Ctrl+D started it.
5. Leaving the window did not pause, and a key held then stayed down. So did A or D
   let go with Shift down.
6. A bird that had swooped jumped from the bottom of the field to its place.
7. The best score was saved only at the end of a game, so closing the page lost it.
8. The field was a fixed 500 × 500: cut off in short windows and blurred on phones.

## Assumptions

- The folder and catalogue id stay `Galaga` and `galaga`, so links keep working.
- Twelve hours replace the endless waves: more levels were asked for, and Genesis 15
  has an end. The old best score is not carried over, because it was from an endless
  game with other points. It is left in the browser untouched.
- In the first version a bird that got past did nothing. Now it spoils a piece, which
  costs points but no strength, so that stepping aside is still always safe.
- After losing, the same hour can be tried again with a score of 0.
- Closing the page ends the watch. Its score and the hours it opened are kept, but it
  cannot be taken up again halfway.
- The offering is drawn covered, as this is a family site.
- Verses follow the King James Version, some shortened.
- Difficulty was set with a simple bot. No person has play-tested it.
