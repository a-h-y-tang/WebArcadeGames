# Twelve Foundations — Design

## Concept

A falling-jewel puzzle. Upright groups of three jewels fall into a 6×14 well; the
player slides a group and cycles its colours, and lines of three or more in any of
the four directions clear, collapse and chain. Twelve stages follow the stones of
Revelation 21:19-20 in order, and a thirteenth choice is the original endless game.

## Mechanics

### Board values

A cell is `null`, a jewel (`0` to `NUM_COLORS - 1`), `ROUGH` (6) or `PEARL` (7).
`findMatches()` ignores the last two.

### Stages

`STAGES` is a plain table:

| Field | Meaning |
|---|---|
| `name`, `stone` | the stone and its colour on the wall |
| `colors` | how many jewel colours are dealt: 4, then 5, then 6 |
| `goal` | jewels to clear; `Infinity` for the endless game |
| `ms` | time per row, 800 down to 280 |
| `rows` | starting layout: `#` rough stone, digit = jewel, `.` = empty |
| `tip` | shown before the stage instead of its goal, to introduce something new |

`chosen` is the stage being played or lined up and `unlocked` the furthest reached,
saved as `columns-unlocked`. The best score keeps its old key, `columns-best`.

### A landing

1. `settle()` sets the group into the board. If it is a pearl, `pearlHit()` lists
   what it clears; otherwise `findMatches()` does.
2. `follow()` starts a glow (`flash`) if anything matched. `withRough()` adds the
   rough stones that touch a matched jewel.
3. After `FLASH_MS`, `tick()` calls `clearCells()`, which scores 10 × chain link per
   jewel and collapses the columns, then goes back to step 2.
4. When nothing matches, the stage ends if the goal is met; otherwise the next group
   enters. So a stage never ends halfway through a chain.

`resolveBoard()` does the same without the glow. Play does not use it: it lets tests
settle a board in one call.

### Time

`tick(ms)` is the only thing that moves the game on. A falling group drops a row
every `dropInterval`. A resting group sets after `LOCK_MS` (450 ms) however fast the
stage is. Moving it gives it a fresh moment, up to `LOCK_MAX_MS` (1500 ms) in all.

| Constant | Value | Meaning |
|---|---|---|
| `PEARL_EVERY` | 15 | one group in this many is a pearl |
| `LOCK_MS` / `LOCK_MAX_MS` | 450 / 1500 | wait before a resting group sets |
| `FLASH_MS` | 260 | glow before a match clears |
| `RESULT_GRACE_MS` | 500 | input ignored after a result appears |
| `JEWELS_PER_LEVEL` | 30 | jewels per level, endless game only |

## Controls

| Action | Keys | Pointer on the well |
|---|---|---|
| Move | ← → / A D | drag sideways |
| Cycle colours | ↑ / W | tap, or flick up |
| Lower | ↓ / S | drag down |
| Drop | Space | flick down |
| Pause | P | ❚❚ button |
| Start / continue | Space, Enter, ↑, ↓ | the big button |
| Choose a stage | ← → on the menus | ◀ ▶ |

- A fresh press of ↓ on a resting group sets it at once. A held ↓ stops when its
  group lands (`downSpent`), so it cannot run on into the next one. This works for
  the touch buttons too, whose repeats do not carry the browser's `repeat` flag.
- A drag keeps to the axis it began on and to the group it began with.

## Fitting any screen

The rules use a fixed 320×560 world (240 for the well, 80 for the panel).
`fitWell()` measures what is left of the window after the title, the numbers, the
hint and the touch buttons, and `draw()` applies the scale as one transform. The
canvas is backed by real device pixels, so it is sharp on a phone.

The shared touch layer's page zoom is turned off (`fit: false`). `touchRoom()` keeps
a strip free under the well when upright and both lower corners when sideways.
`maybeFit()` compares a small key each frame, because the buttons appearing and an
address bar sliding away do not reliably send a resize event.

## Code structure

One classic script with plain globals, like the rest of this repo, so tests can
build an exact board and call `tick()`. `state` is one of `idle`, `running`,
`paused`, `clear`, `over`, `won`.

| Area | Functions |
|---|---|
| Group | `dealGroup`, `spawnPiece`, `movePiece`, `cyclePiece`, `softDrop`, `hardDrop`, `landingRow` |
| Board | `findMatches`, `pearlHit`, `withRough`, `clearCells`, `collapse`, `settle`, `follow` |
| Flow | `startGame`, `beginStage`, `stageClear`, `endGame`, `confirmOverlay`, `chooseStage`, `stepStage` |
| Screen | `fitWell`, `maybeFit`, `draw`, `drawPanel`, `drawStone` |

## Balance

A simulated player that looks one group ahead, and makes a random move part of the
time, played each stage 25 times. It has no time pressure, so it measures the
layouts and goals, not the speed.

| Random moves | Stages 1 to 9 | 10 | 11 | 12 |
|---|---|---|---|---|
| 1 in 5 | 24 or 25 of 25 | 25 | 25 | 25 |
| 1 in 2 | 23 to 25 of 25 | 22 | 22 | 14 |

Stages take about 14 groups at the start and 40 at the end. The first draft had
goals of 24 to 42 jewels and was over in under 20 groups throughout, before a pearl
ever appeared. The curve has not been tuned with real players.

## Bugs found and fixed

Each has a regression test. All of them failed on the old code, though the tests for
9 and 13 also need the new `tick()`, so those two were found by reading the code.

1. **Space could restart the game mid-play.** After clicking Start the hidden button
   kept the focus, so the next Space pressed it again and wiped the score.
2. **The game over screen could be skipped unseen.** Any arrow started a new game, so
   a held ↓ did. Input is now ignored for half a second.
3. **Holding P flickered** between paused and running.
4. **Pausing and resuming within one frame left two loops running** until reload.
5. **Browser shortcuts were taken by the game**, such as Ctrl+P and Ctrl+D.
6. **Hiding the tab did not pause.**
7. **The best score was lost** if the page was closed before game over.
8. **The game did not load when browser storage was blocked.**
9. **A soft drop could skip a row**, because the fall timer kept its old value.
10. **A held ↓ ran on into the next group.**
11. **Two jewel colours, amber and yellow, were almost the same.** The palette is
    wider now and each colour has its own cut, so colour is never the only clue.
12. **The well was a fixed 240×560**, taller than many windows and blurry on a phone.
13. **At high speed a group set almost as it landed**: at the fastest level there was
    at most 120 ms to slide it.

## Assumptions

- **Name.** `CLAUDE.md` asks for original names in place of arcade titles, so the
  game is now shown as Twelve Foundations. The folder, link, catalogue id and saved
  best score are unchanged.
- **Theme.** The stones and their order come from Revelation 21:19-20 (KJV
  spellings, with "chrysoprase" for "chrysoprasus"). Pearls echo the gates of verse
  21. The player sorts jewels; the game does not claim to build the city or offer it
  as a prize. The jewels in the well are game colours, not the stones themselves.
- **"More levels"** means stages. The old endless game stays, open from the start.
- **No lives.** Topping out ends the run and offers the same stage again, with the
  score back at zero.
- **Best score** is shared by the stages and the endless game, as they score alike.
- **Cycling goes one way only.** Two presses reach every order.
- **Updated tests.** Five old tests changed: the title, the fixed canvas size, ← as a
  start key (it now chooses a stage), levels every 30 jewels (endless game only) and
  the pause before a key leaves the game over screen.
- **Branch.** Made on `columns-polish`. The task asked for a branch named after the
  game, but `columns` was still in use by the pull request that first added it.
