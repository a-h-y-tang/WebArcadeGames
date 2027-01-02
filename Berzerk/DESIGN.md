# Doubting Castle — Design

## Concept

A maze shooter: walled rooms, foes that chase and shoot, and a pursuer who cannot be
stopped. It was built here as a homage to a trademarked arcade game. It keeps those
rules, with a name and theme of its own from *The Pilgrim's Progress*, which is in the
public domain. The foes are doubts, not people, and nobody is hurt.

## Mechanics

### A chamber

- A grid of 20 × 15 cells of 32 px, with a doorway in each side. Inner walls are three
  cells long and start on every third cell. A layout that cuts off a doorway is
  rejected and the next one tried.
- Doubts start in open cells at least five away from Christian. They walk along the
  longer way towards him, or the other if a wall is there. They do not find paths.
- Leaving by one side brings him in at the opposite side of the next chamber.

`CHAMBERS` in `chambers.js` holds what differs. Walls get denser and doubts faster
(`speedFor()`) with each chamber.

| Chamber | Name | New |
|---|---|---|
| 1 | The Dungeon Door | Fears |
| 2 | The Lower Cells | |
| 3 | The Long Passage | Worries |
| 4 | The Winding Stair | |
| 5 | The Guardroom | Murmurs |
| 6 | The Empty Storehouse | Three kinds at once |
| 7 | The Cold Kitchen | Old doubts |
| 8 | The Great Hall | All four, and the giant sooner |
| 9 | The Unlit Gallery | Dark, except for eyes, darts and doorways |
| 10 | The Battlements | Mostly murmurs |
| 11 | The Castle Yard | The giant sooner again |
| 12 | The Iron Gate | All four, and 14 seconds |

### Giant Despair

He starts at 70 px/s, gains 22 px/s each second, and stops at 175. Christian walks at
145. He comes in at the corner farthest from Christian, with five seconds' warning.

### Points and high scores

Points are in the [README](README.md). The list holds five scores, best first; between
equals the older stays ahead. A score that makes it asks for a name. If the game is
left, or the page closed, before one is given, it is kept under the last name used.

## Controls

See the [README](README.md). Keys come before a thumb on the board. The menus ignore
presses for the first half second after a game ends, and ignore the repeats of a held
key, so keys still held from play do nothing.

## Screens

`state` is `idle`, `running`, `paused`, `over` or `won`. One card (`showScreen()`)
serves for all but `running`.

`fitBoard()` makes the board as large as the window allows. Upright phones have the
touch buttons in a strip below it. Sideways they are on either side, the figures stand
beside the board, and the verse is shown only on the pause screen. The canvas is drawn
at the screen's own resolution.

## Code layout

| File | Contents |
|---|---|
| `chambers.js` | Sizes, the doubts, the twelve chambers |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | The state of a game and `step()` |
| `draw.js` | Drawing only |
| `ui.js` | Menus, input, fitting the screen, the main loop |
| `tests/rules.spec.js` | The rules, and a bot that must get out of every chamber |
| `tests/castle.spec.js` | Menus, scores, saves, keys, window sizes |
| `tests/castle.touch.spec.js` | Play on an emulated phone |

The scripts share the global scope, as in the other games here, so that the tests can
drive the engine directly. `step()` works in slices of 1/240 s, so that no shot jumps
over a wall, and random numbers are seeded by the chamber, so it is the same each time.

### Saved in localStorage

| Key | Contents |
|---|---|
| `doubtingcastle-reached` | How many chambers are open |
| `doubtingcastle-scores` | The top five |
| `doubtingcastle-name` | The last name signed |

If the browser refuses storage, all of this is kept in memory until the page closes.

## Bugs fixed

1. A foe that shot on a slant was hit by its own shot at once and vanished.
2. The pursuer always came in at the top left, even on top of the player.
3. He was meant to come five seconds after a room was emptied, but came at once if the
   player had already been there five seconds.
4. A key still held when the last life went started a new game, so the result was
   never seen.
5. Holding P flickered between paused and running.
6. Walking stopped at each doorway though the key was still held.
7. The game did not start in a browser that blocks storage.
8. Ctrl+P paused the game, and Ctrl+A, S, D and W were taken from the browser.
9. Leaving the window did not pause, and a key held then stayed down. So did a letter
   let go with Shift down.
10. The best score was saved only at the end of a game.
11. The board was a fixed 640 × 480: cut off in short windows and blurred on phones.

## Assumptions

- The folder and catalogue id stay `Berzerk` and `berzerk`, so links keep working.
- Twelve chambers replace the endless rooms: more levels were asked for, and Bunyan's
  story ends with Christian outside. The old best score is not carried over, because it
  was from an endless game. It is left in the browser untouched.
- As before, a chamber can be left without answering its doubts, for fewer points.
- The three new kinds of doubt vary the foe there was. The moment of safety on
  entering is new too.
- After losing, the same chamber can be tried again with a score of 0.
- Closing the page ends the game. Its score and the chambers it opened are kept.
- Verses follow the King James Version, some shortened.
- Difficulty was checked with simple bots only. One that just runs for the doors gets
  to about chamber 8 of 12 and rarely wins. No person has play-tested it.
