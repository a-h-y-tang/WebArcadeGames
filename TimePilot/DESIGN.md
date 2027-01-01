# Honey out of the Rock: design

## Concept

A free-flight shooter seen from above. The player is always in the middle of the board and
always flying forward; to turn is to turn the world. Foes chase, overshoot and come round
again.

The game was Time Pilot, which is the name of a 1982 arcade game: a fighter plane shooting
down planes in five eras. The rules, sizes, speeds of flight and points are the same. The
name, theme, twelve meadows, menus and high scores are new. The folder and catalogue id
keep the old name, so links still work.

| Was | Now |
|---|---|
| fighter plane, bullets | honeybee, pollen |
| biplane, prop fighter, jet, gunship, saucer | wasp, hornet, robber fly, dragonfly, bee-eater |
| enemy bullets | gusts of wind |
| pilot on a parachute | lost young bee |
| five eras, over and over | twelve meadows, then the end |

Nobody is hurt. Foes dusted with pollen turn and leave, and a bee that is blown down goes
back to the hive while another sets out.

## Mechanics

| | |
|---|---|
| Bee | 150 units a second, turns 2.6 radians a second |
| Foes | 95 to 146 units a second, turn 1.8 radians a second |
| Pollen | 430 units a second for 1.1 s; six in the air, 0.18 s apart |
| Gust | 190 units a second for 2.6 s |
| Safe time after losing a bee | 2.5 s, shown by a ring that runs out |

**Foes** arrive just out of sight, 0.9 s apart, up to the meadow's `most`. One blows when its
wait is over, the bee is within 320 units and in view, and it points within half a radian of
the bee.

**The next meadow** opens when `quota` foes are gone. Play does not stop: gusts vanish, the
foes still about leave without harm or points, and the ground fades into the new one.

**Young bees** appear 200 to 320 units away, ahead of the bee, because one behind would have
drifted off before the bee came round. There are three at most, one every 4 s. A meadow
has ten to bring home: when there was no end to them, the best score came from sending
nobody away and waiting for more.

**Meadows** are listed in `meadows.js`. Foes get faster and blow more often, and each of the
five kinds is worth 100 more than the last.

**States** are `idle`, `running`, `paused`, `over` and `won`.

## Controls

See the [README](README.md). A finger on the board sets `steer.aim`, and the bee turns that
way as fast as the keys would. Keys come before a finger. The mouse throws but does not
steer, as before. The menus ignore presses for half a second after a game ends, and ignore
the repeats of a held key.

## Screen

`fitBoard()` makes the board as large as the window allows, in the window's own shape up to
3:2. The shorter side always shows 560 units. Upright phones have the buttons below the
board, sideways ones either side.

The ground is one square tile per meadow, painted once and repeated. The last two are kept,
for the fade.

## Code layout

| File | Contents |
|---|---|
| `meadows.js` | The foes and the twelve meadows |
| `scores.js` | Everything saved in the browser, checked as it is read |
| `game.js` | The rules: all state, and `step(dt)` |
| `draw.js` | The picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the main loop |
| `tests/rules.spec.js` | The rules, and a bot that must clear every meadow |
| `tests/game.spec.js` | Menus, scores, saves, keys, window sizes |
| `tests/game.touch.spec.js` | Play on an emulated phone |

They are classic scripts loaded in that order, so the tests reach every name. `game.js` calls
`showScreen`, `hideOverlay` and `showMeadow` in `ui.js`. The game runs in steps of 1/120 s
whatever the frame rate, and `seedRandom()` lets a test repeat a game exactly.

### Saved in localStorage

| Key | Contents |
|---|---|
| `honeyrock-scores` | The top five: `[{ name, score, meadow }]` |
| `honeyrock-reached` | How many meadows are open |
| `honeyrock-name` | The last name signed |

If the browser refuses storage, this is kept in memory until the page closes. A top five
score nobody signs, or a game left halfway, is kept under the last name used.

## Bugs fixed

1. Enemies could appear in plain sight in the corners of the board.
2. At a change of era the planes already there turned into the next kind, and scored as it.
3. The last eras had planes faster than the player, so nothing could shake them off.
4. Waiting for parachutes scored more than playing. See Young bees.
5. Enemies could shoot from outside the view on a board that is not square.
6. Space still held at the end started a new game before the score was seen.
7. Holding `P` flickered between paused and running.
8. Leaving the window left keys stuck down and the game running.
9. `Ctrl` with `A`, `D` or `P` was taken as play.
10. The best score was lost if the page closed before the game ended.
11. The board was a fixed 640 × 640: cut off in short windows, and shrunk on phones with its text.
12. Firing by touch needed a tap for every shot.

## Assumptions

1. **Twelve meadows replace the endless eras,** because more levels were asked for. The old
   best score is not carried over, because it came from an endless game. It is left in the
   browser untouched.
2. **The bee and its foes are made up; the places and verses are from the Bible** (King James
   Version, some shortened). The kinds of foe do hunt bees.
3. **"Accessible from the home screen"** is taken to mean this game's own menu.
4. **A game over offers the same meadow again** with the score back at zero. Starting late
   leaves fewer meadows to score in.
5. **Difficulty was checked with a bot only.** It cleared each meadow in one to six tries out
   of six, less often in the last four. No person has play-tested it.
6. **The branch is named after the new name,** `honey-out-of-the-rock`.
7. **No sound,** as before.
