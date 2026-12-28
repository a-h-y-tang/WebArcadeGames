# The Little Foxes — Design

## Concept

*"Take us the foxes, the little foxes, that spoil the vines."* — Song of Solomon
2:15

Fox and Hounds, a game of pure blocking, set in a vineyard: earth paths are the
playable squares, vines the others, and the row the hounds guard is in fruit.

## Mechanics

- 8×8 board, dark squares only. Hounds start at the top, the fox at the bottom,
  and the fox moves first.
- Everything steps one square diagonally. Hounds only go down the board.
- The fox wins as soon as every hound is on its row or below, since hounds never
  turn back. It is then drawn running home to the vines.
- The hounds win when it is the fox's turn and it cannot move.
- Hounds with no move miss their turn, and the game says so.

### Stars and help

Hints and undos count as helps: none is three stars, one or two is two stars,
more is one. Only the best result is kept. Restarting is free.

After a loss, `turningPoint()` finds your last move that turned a won position
into a lost one, and offers to go back to just before it.

### The twelve nights

| # | Night | Reference | You play | Computer |
|---|---|---|---|---|
| 1 | Take Us the Foxes | Song of Solomon 2:15 | Hounds | Perfect |
| 2 | If a Fox Go Up | Nehemiah 4:3 | Fox | Perfect |
| 3 | A Vine out of Egypt | Psalm 80:8 | Hounds, from the opening | Slips half the time |
| 4 | The Broken Hedge | Psalm 80:12 | Fox | Perfect |
| 5 | Foxes Have Holes | Matthew 8:20 | Fox | Perfect |
| 6 | The Choicest Vine | Isaiah 5:2 | Hounds | Perfect |
| 7 | Vineyards of En-gedi | Song of Solomon 1:14 | Fox | Perfect |
| 8 | Early in the Morning | Matthew 20:1 | Hounds | Perfect |
| 9 | The Brook of Eshcol | Numbers 13:23 | Fox | Perfect |
| 10 | What of the Night? | Isaiah 21:11 | Hounds | Perfect |
| 11 | A Path of the Vineyards | Numbers 22:24 | Fox | Perfect |
| 12 | Night and Day | Isaiah 27:3 | Hounds, from the opening | Perfect |

The positions came from a throwaway search script (not in the repository). It
collected positions from simulated games and ranked them by how often a careless
player would win against a perfect opponent. On that measure the nights get
harder for each side (2 and 4 are about equal); no person has play-tested them.

## The solution

The whole game is solved in the browser, so hints, the computer and the turning
point are exact, not guesses.

- A position is the set of four hound squares (35,960 of them), the fox's square
  and whose turn it is: about 2.3 million, in two `Int8Array`s.
- Each entry is `+n` (the fox gets through) or `-n` (the hounds win), smaller
  `n` being sooner.
- A hound's move always leads to a set with a higher rank, so working down from
  the highest rank needs one pass. Positions where the hounds miss a turn stay
  within one set and are settled by repeating until nothing changes.
- It takes about 0.6 seconds, done in 8 ms slices while the title is showing.
  `valueOf()` finishes the job at once if it is needed sooner.

`bestMove()` wins as soon as it can. In a lost position it picks the move that
leaves the opponent the smallest share of right answers. `computerMove()` adds
slips: gentle 35%, steady 12%, perfect none. It never overlooks a win in one.

## Controls

Listed in [README.md](README.md). The game's own buttons are used on every
device, so the shared touch layer adds no bar; it only hides the keyboard help.
Moves are also read out through an `aria-live` region.

## Fitting any screen

`fitBoard()` measures what is stacked around the board and makes the canvas the
largest square that fits, from 200 to 760 pixels. In a wide window under 640
pixels high, everything else goes in a column beside the board. It looks again
every 150 ms, because a phone's address bar can change the room without a
`resize`. The backing store follows `devicePixelRatio`.

## Code shape

- `rules.js` — rules, solution, move choice and the nights. Never touches the
  screen.
- `game.js` — turns, menus, drawing and input, over global state the tests can
  set up and read.
- `state` is `idle`, `playing`, `fox` or `hounds`; the last two name the winner.
  `menuOpen` means a screen covers the board, which also pauses the computer.
- Pieces slide, but the rules change at once. Nothing slides under
  `prefers-reduced-motion`.
- Progress is saved under `the-little-foxes`.

## Bugs and gaps fixed

1. **There was nobody to play against**, no levels, no undo and no hint.
2. **The fixed 520px board** was cut off in a short window and blurry on phones.
3. **Ctrl+R also restarted the game.**
4. **The result covered the final position at once.** There is now a pause.
5. **A decided game dragged on**: a fox already past the pack still had to walk
   to the top.
6. **The hounds missed a turn without a word.**
7. **R started a game from behind the title screen.**

## Assumptions

This pass ran unattended, so each ambiguity was settled the simpler way.

- **Renamed and themed**, though classic board games may stay plain, because the
  verse fits the game exactly. The folder and catalogue id are unchanged.
- **The player is sometimes the fox.** It is the other half of the game, and the
  fox is only a hungry animal, not a figure of evil.
- **The fox winning early** does not change who wins, only when it is announced.
- **Quotations are from the King James Version**, some shortened.
- **The branch is named after the game**, as the task asks.
