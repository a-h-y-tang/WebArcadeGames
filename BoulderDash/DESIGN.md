# Place of Sapphires — Design

## Concept

A dig-and-push physics game. A miner tunnels through earth for sapphires while
the stones above obey gravity, so clearing a path can bring the roof down. The
theme is Job 28, which describes miners overturning mountains and damming floods
for precious stones, then asks: "But where shall wisdom be found?" Shaft *n* is
named after verse *n*, and finishing the twelfth shows the answer in verse 28.

## Mechanics

- **Grid.** 20 × 14 cells: open, earth, wall, stone, sapphire, way out, or water.
- **Moving.** One cell at a time. Earth is dug, sapphires are collected, and
  stones are pushed sideways into open space or water. Walls and water block.
- **Falling.** Once per tick (`STEP_S`, 0.15 s) each stone or sapphire with open
  space or water below falls one cell. On top of another rounded object it rolls
  off, left first, if the side and the cell below that are open.
- **Being struck.** Only something that was *already falling* hurts. A resting
  stone directly overhead is held up.
- **Water.** Every `FLOW_TICKS` (4) ticks each water cell fills the open cell
  below it or, if there is none, those on either side. It never rises, so the
  height of a spring tells you which tunnels it can flood.
- **Lamp.** Counts down in real time. The light draws in over the last 20 s.
- **Way out.** Barred until the quota is met. Every shaft has spare sapphires.

| Scoring | Points |
|---|---|
| Sapphire, up to the quota | 25 |
| Sapphire beyond the quota | 50 |
| Each whole second of oil left | 2 |

A lost life returns the score to what it was on entering the shaft, so repeating
a shaft cannot be used to build up points.

## Controls

See the table in [README.md](README.md). A direction acts at once, again after
`FIRST_MOVE_S` (0.2 s), and then every `MOVE_S` (0.12 s) while held. That is a
little faster than a stone falls.

## The shafts

`LEVELS` holds a name, verse, quota, lamp time, earth colour and text map for each.

| # | Name | What is new |
|---|---|---|
| 1 | A Vein for the Silver | The original level |
| 2 | Out of the Earth | Three galleries joined at the ends |
| 3 | An End to Darkness | Rooms with narrow doorways |
| 4 | The Flood Breaketh Out | The first water |
| 5 | As It Were Fire | Many more stones |
| 6 | The Place of Sapphires | A rich vein, and a big quota |
| 7 | A Path No Fowl Knoweth | Narrow winding passages |
| 8 | Where No Lion Passed | A great open hall |
| 9 | Mountains by the Roots | The most stones |
| 10 | Rivers Among the Rocks | A pool in the middle |
| 11 | The Floods Bound | Springs on every side |
| 12 | Where Shall Wisdom Be Found? | The way out is walled in at the centre |

The walls of shafts 2–12 were drawn by hand. Stones and sapphires were scattered
by a seeded script and left to settle, and a layout was kept only if a search
could finish it. The moves it found are in `tests/solutions.json`, and the tests
play them through the real engine. **If you change a map or the physics, those
solutions need to be found again.** Every lamp lasts over five times as long as
its solution.

## Code structure

One classic script, with its state in plain globals so tests can reach it.

| Area | Functions |
|---|---|
| Simulation | `movePlayer()`, `step()`, `flow()`, `update(dt)` |
| Flow | `startGame()`, `enterLevel()`, `proceed()`, `win()`, `loseLife()`, `gameOver()`, `pauseGame()`, `restartShaft()` |
| Screen | `fitBoard()`, `maybeFit()`, `syncHud()`, `showOverlay()`, `updatePicker()` |
| Drawing | `render()` and the `draw…()` functions |

`state` is `ready`, `running`, `paused`, `lost` (a life), `cleared` (a shaft),
`won` (all twelve) or `over`.

`step()` works from the bottom up, so each object settles before the one above
it. The simulation uses no randomness. The gliding between cells is only drawn:
`slides` records where each object came from in the last tick.

## Fitting any screen

`fitBoard()` picks the largest 10:7 board the window has room for (200 to 1000 px
wide) and backs it with real device pixels, a whole number per cell so no seams
show. The shared touch layer's page zoom is turned off (`fit: false`). The buttons
go below the board when upright and either side of it when sideways.

## Bugs found and fixed

Each has a regression test.

1. **A stone rolling right moved two cells in one tick**, because the
   left-to-right scan met it again. Rolling left moved one.
2. **Walking speed depended on the keyboard's repeat setting.** There was a long
   pause after the first step, then a run that could outpace anything falling.
3. **The pause screen's button said "Start Game" or "Play Again"** but resumed.
4. **No way out of a sealed tunnel** except reloading the page. The pause screen
   now has Restart Shaft.
5. **The game did not load when browser storage was blocked.**
6. **Space on a result screen could restart before the result was seen.** Keys
   are ignored for the first 0.4 s.
7. **Ctrl+S and similar shortcuts were swallowed** and moved the miner.
8. **Hiding the tab did not pause.**
9. **Every win gave much the same score**, so Best meant little. The oil bonus and
   double points for spare sapphires fix that.
10. **The board was a fixed 640 × 448**, shrunk and blurred on a phone.

Found while making this version: a key could stick after Caps Lock or a loss of
focus, Space after clicking the shaft picker pressed the picker again, and the
read-out could wrap and push the board off a short window.

## Testing

```powershell
npx playwright test BoulderDash/tests/
```

- `place-of-sapphires.spec.js` — the original suite, updated for lives and shafts
- `place-of-sapphires.levels.spec.js` — shafts, lamp, water, fitting, and the bugs
- `place-of-sapphires.touch.spec.js` — play by touch on an emulated phone

## Assumptions

- **Renamed.** "Boulder Dash" is a trademarked arcade title, which `CLAUDE.md`
  rules out. The folder, the catalogue id and the storage keys keep the old name,
  so links and saved scores still work.
- **Branch.** Named after the new title, because an old `boulder-dash` branch
  already exists on the remote.
- **"More levels" means twelve shafts**, like the other polished games here.
- **No creatures.** The arcade genre usually has them, but verses 7 and 8 say no
  beast has walked these paths, so water and the lamp bring the variety.
- **Restarting costs a life**, and is on the pause screen so it is not hit by
  accident.
- **Verses are from the King James Version**, some of them shortened.
- **The whole board stays on screen on a phone** rather than scrolling, because
  you need to see what is about to fall.
- **Difficulty was checked by the solver, not by people**, so lamp times and
  quotas may want adjusting after real play.
