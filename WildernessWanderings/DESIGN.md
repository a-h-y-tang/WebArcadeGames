# Wilderness Wanderings — Design

A maze game on Israel's journey from Egypt to the Jordan (Exodus 12 to Numbers 33).

## Concept

You lead a small company through the canyons to the next camp before the day is
spent. There are twelve camps, in the order of Numbers 33. The mazes are new every
game, and larger as the journey goes on.

The player used to *be* the pillar of fire. Now the pillar stands over the camp
ahead and shows the way when it is waited for, which is what Exodus 13:21 says it did.

## Mechanics

- **Maze** — `makeMaze()` carves a perfect maze (a randomised depth-first search,
  without recursion), so every cell can be reached. From camp 4 on, a share of the
  dead ends (`loops`) is opened, which gives some mazes more than one way round.
- **Walking** — one cell a press; held, ten cells a second. With two ways held, the
  newest that is open wins, so a turn can be held before the corner is reached.
- **Running** — a swipe follows the passage round its bends and stops at a fork, a
  dead end or the camp. A swipe made on the run is kept for the next opening that way.
- **Bread** — 20 points each. All of it: 50 more.
- **Wells** — ten seconds more, once each.
- **Standards** — Judah, Reuben, Ephraim and Dan (Numbers 2). Where they are out,
  the camp does not open until all four are found. The screen calls them flags, which
  is shorter and plainer.
- **Night** — only what is near the company is lit. Ground already seen stays faintly
  visible, and the pillar of fire over the camp always shows.
- **Waiting for the pillar** — costs five seconds of the day and marks the next twelve
  steps to the nearest standard, or to the camp. It is refused with five seconds or
  fewer left, so it can never end a try.
- **Time** — `dayLength()` grows with the size of the maze *and* the length of its
  shortest route. Two mazes of one size can differ threefold in route.
- **Tries** — three a game. A try lost starts the same maze again, with the score the
  camp began with, so what was learnt counts.
- **Score** — 100 a camp, 2 for each second left, and the bread.

## Controls

See the table in [README.md](README.md).

## State machine

`idle → playing ⇄ paused`, `playing → lost → playing` (a try gone),
`playing → arrived → playing`, `playing → over` (with `won` set after camp 12).
Every state can go back to `idle` (the menu).

The pause screen hides the board, so that a maze cannot be studied with the clock stopped.

## Files

| File | Holds |
|---|---|
| `stages.js` | the twelve camps, as data |
| `maze.js` | carving, dead ends and shortest routes; it knows nothing of the game |
| `scores.js` | everything in `localStorage`, checked as it is read |
| `game.js` | the rules; it only calls out to `updateHud()`, `say()` and `showScreen()` |
| `draw.js` | the board, drawn in cells and scaled to the real pixels |
| `ui.js` | HUD, menus, input, `fitBoard()` and the main loop |

They are plain scripts sharing one global scope, so the page opens from disk with no
build step, and the tests can read and set the state.

## Saved in the browser

| Key | Value |
|---|---|
| `wilderness-scores` | the top five: `[{ name, score, camp }]` |
| `wilderness-best` | the best score |
| `wilderness-reached` | the furthest camp open on the menu |
| `wilderness-name` | the last name signed |
| `maze-best` | from the first version: mazes solved. Only read, to open camps already earned |

If the browser refuses storage, all this is kept for as long as the page is open.

## Bugs fixed

- A swipe moved one cell, so a phone needed a hundred swipes or more for one maze.
- Holding a key relied on the keyboard's own repeat: a half-second stall at each turn.
- Keys pressed with Ctrl were taken as moves (Ctrl+S, Ctrl+A, Ctrl+D).
- The clock ran on behind another window, and there was no pause.
- Time depended on the size of the maze alone, so a long route could be close to
  hopeless and a short one trivial.
- Finishing a maze gave no sign: the next one simply appeared.
- An arrow still held when time ran out started a new game before the result was read.

## Assumptions

- "Home screen" for the high scores means the game's own menu, as in the other games.
- The score counts points now, so the old best (mazes solved) cannot be compared. It
  opens that many camps instead.
- The folder, catalogue id and name are unchanged, so links still work.
- The clock was set with a bot that tries passages without a plan, and by the length of
  the best route (`camps.spec.js`), not by watching people play. It always allows that
  route at a third of walking speed.
- The arrows no longer start a game: on the menu they choose the camp.
- Numbers 33 lists more than forty camps. The twelve here are the best known, in order.
- A game left from the pause screen has ended. If its score is in the top five, the
  name is asked for first.
- Verses are from the King James Version, which is free to quote.
