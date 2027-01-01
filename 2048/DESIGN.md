# 2048 — Design

## Concept

The sliding tile puzzle. Slide every tile at once; equal tiles that meet join into one
worth double, and a new tile arrives after each turn. Reach the goal, then go on for
as long as there is a move left.

The original board, rules and goal are unchanged. Around them there are now eleven more
boards, a signed top five for each, and undo.

## Mechanics

- Tiles slide as far as they can. Two equal tiles join once per turn, those nearest the
  edge first: `2 2 2` slid left is `4 2`.
- A turn that moves something adds a tile to a random empty place: a 2 nine times in
  ten, otherwise a 4. A slide that moves nothing is not a turn.
- Joining scores the value of the new tile.
- Some boards have stones. A tile stops at a stone and cannot join across it.
- The goal is celebrated once and opens the next board. The game goes on until no move
  is left.
- Each game has three undos. Each takes back one turn, the score with it. The last one
  can still be used after the final move, until the score is signed.

### The twelve boards

`boards.js` holds each board's shape and goal. Classic and Open Field are open from the
start; every other board opens when the goal of the one before it is reached.

The goals were set by simulation. A simple player looked one turn ahead and made a
random move 15% of the time. It played 300 games on each board:

| Board | Places | Goal | Reached the goal |
|---|---|---|---|
| Classic | 16 | 2048 | under 1% (33% with no random moves) |
| Open Field | 25 | 512 | 100% |
| Middle Post | 24 | 512 | 99% |
| Narrow Lane | 15 | 256 | 91% |
| Long Hall | 18 | 512 | 89% |
| Cut Corners | 21 | 1024 | 86% |
| Zigzag | 19 | 512 | 84% |
| Three by Three | 9 | 64 | 80% |
| Four Pillars | 21 | 256 | 75% |
| Loose Stone | 15 | 256 | 52% |
| Two Rooms | 21 | 512 | 48% |
| The Ring | 16 | 64 | 40% |

The simulation is not in the repository. No person has play-tested the boards.

## Scores

Each board has its own top five, because a large board pays far more than a small one.
A game that ends with a top five score asks for a name. Between equal scores the older
one stays ahead. Choosing New game without pressing Save still keeps the score, under the name
in the box. Going to the menu keeps the game itself, so it can be signed later.

## Controls

Listed in [README.md](README.md). On a phone the shared touch layer turns a swipe into an
arrow key. The game sizes itself, so the layer's own scaling is off.

## Code shape

| File | Holds |
|---|---|
| `rules.js` | Boards, slides and new tiles. Never touches the page |
| `boards.js` | The twelve boards |
| `store.js` | Everything saved, and the checks on reading it back |
| `game.js` | The game being played: turns, undo, goal, end and signing |
| `ui.js` | Drawing, the cards, and input |

- `makeBoard()` lists, for each direction, the lines tiles slide along, cut at the
  stones. `slide()` only follows those lines, so shapes and stones need no special case.
- `slide()` also returns where each tile went. `drawBoard()` puts every tile in its final
  place at once and then animates it from where it came. Play never waits for the
  picture, however fast the keys come.
- Tiles are page elements, not a canvas, so they are sharp on every screen and CSS alone
  fits the board to the space left (`--cell` in `style.css`).
- `currentView` says which card is up: `play` (none), `menu`, `help`, `scores`, `goal` or
  `end`. The game behind a card is `inert`.
- One timer: the pause before a goal or an end, so that the last move is seen.

### Storage

| Key | Holds |
|---|---|
| `2048-scores` | Per board, up to five of name, score and highest tile |
| `2048-games` | Per board, the unfinished game |
| `2048-reached` | How many boards are open |
| `2048-board` | The board last chosen |
| `2048-name` | The name last signed |
| `best-2048` | The old version's best score. Read once, to start the Classic list |

If storage is blocked, everything is kept in memory until the page closes. If another tab
plays on with the same game or signs it, this one returns to the menu, so a game cannot be
signed twice.

## Bugs fixed

1. **A game could hang.** If the move that made 2048 also filled the board, play went on
   with no move possible and the game never ended.
2. **The result vanished.** Any arrow key dismissed the win or game over card, so one key
   press too many wiped it. Cards now wait for a button, and appear after a short pause.
3. **Browser shortcuts were swallowed.** Ctrl+S, Ctrl+A and Ctrl+D slid the tiles.
4. **The title card's text overlapped itself.**
5. **Tiles jumped** with nothing to show what had joined, and the fixed 400 pixel canvas
   was blurry on phones and small on large screens.
6. **White on orange was hard to read.** Every number now has a contrast above 4.5 to 1.
7. **The game failed to load where storage is blocked.**
8. **Leaving the page lost the game.** Only one unsigned best score was kept.

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **The name stays.** 2048 is a number and the usual name for this puzzle.
- **No Bible theme.** The project's guide lets number games stay unthemed where a theme
  would only be decoration.
- **"More levels" means more boards.** The rules are the same on all of them.
- **"Up to five high scores" is per board,** since scores do not compare across boards.
- **Undo is an addition,** limited to three so that a score still means something.
- **The old best score is signed "Friend",** as nobody was asked for a name then.
