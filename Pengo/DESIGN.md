# Benaiah's Snowy Day: Design

## Concept

A real-time maze game whose one weapon is the scenery: push a block and it slides
as a projectile. The hero, setting and stages come from 2 Samuel 23, where Benaiah
faces a lion in a pit on a snowy day. The lions vanish in a puff of snow; nothing
gorier is shown.

It replaces an earlier version named after an arcade title. The name, characters,
art and stage maps are now this game's own. The folder, the catalogue `id` and the
storage key `pengo-best` keep the old name so links and saved scores survive.

## The board

- `grid[r][c]`, 13 by 13: `EMPTY 0`, `SNOW 1`, `SHIELD 2`, `ROCK 3`. Row 0 is the top.
- `player = {r, c}` and `enemies = [{r, c, alive, digger}]` stand on `EMPTY` cells.
- `STAGES` holds twelve maps, each written as its left half and centre column and
  mirrored by `buildLevel()`. A test checks that every map is sound.

## Mechanics

- **Pushing** (`pushBlock`): the rules are settled at once, and the slide is only
  drawn afterwards (`slides`), so the logic never depends on the animation.
- **Holding a direction** (`held`): one step at once, then one every 110 ms after a
  230 ms wait. The game does this itself, so it is the same for keys, buttons and
  swipes. A held direction pushes a block once and never breaks one.
- **Lions** (`enemyStep`): each takes the shortest way round the blocks
  (`distances`). Every fifth step, or when there is no way, it wanders. For a digger
  snow is passable at a cost of 4 steps, and clearing a block takes its turn.
- **Calm** (`calm`): the lions wait 1.3 s when a stage or life starts, and 4 s when
  the shields are lined up.
- **Snowfall**: below 8 snow blocks, one falls every 2.5 s, never on a lion or
  within two cells of Benaiah. So a stage can always be finished.

| Stages | Lions | Step | New |
|---|---|---|---|
| 1 to 2 | 3 | 600 to 570 ms | |
| 3 to 4 | 3 to 4 | 550 to 530 ms | rocks |
| 5 to 8 | 3 to 5 | 520 to 460 ms | diggers |
| 9 to 12 | 5 to 7 | 450 to 390 ms | |
| Open Field | 3 to 6 | 580 down to 200 ms | the original endless layout |

## States

`idle` → `playing` ⇄ `paused`; `playing` → `cleared` (1 s) → `playing`; the last
stage goes `winning` → `won`; losing the last life goes to `over`.
All time passes through `update(dt)`, which tests call directly after `stopLoop()`.

## Any screen

`fitBoard()` gives the board all the room left by the title, the numbers and the
touch buttons, and draws at the screen's own pixel density. On a phone held sideways
the numbers sit above the d-pad and the board fills the height.

## Bugs fixed

Each has a regression test.

1. Losing a life brought back every lion already buried.
2. Benaiah or a lion could come back inside a block that had slid onto their
   starting place; that lion was then stuck and the stage could not be finished.
3. With every block broken, a stage could not be finished.
4. Lions stopped for good behind the first block in their way.
5. Coming back to a hidden tab let the lions take all the missed steps at once.
   Hiding the tab now pauses.
6. Pausing repeatedly held the lions back, as each pause reset their clock.
7. Clicking Start on the pause screen restarted the game. It now says Resume.
8. Ctrl+R, Ctrl+P, Ctrl+S and Ctrl+D were taken by the game.
9. Holding P flickered, holding R restarted over and over, and a held arrow
   skipped the game over screen.
10. The best score was lost on a restart or when the page was closed mid-game.
11. Clearing stage 1 paid the bonus for stage 2.

## Assumptions

1. The site's rules ask for original names, so a polish of this game includes a new
   name and theme. Only names that affect links and saved data are kept.
2. The stages are places and moments near Benaiah and David. The lions there are the
   game's invention; only the snowy pit is in the text.
3. Restarting after a game over begins at the stage where you fell, with no score.
4. The best score is shared between the stages and the Open Field.
5. The difficulty was tuned with a simulated player, not with people.
