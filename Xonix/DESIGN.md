# Proud Waves: design notes

## Concept

A territory game. The board is a sea with a border of land. You steer a **builder** who walks
freely on land and, stepping off it, lays a **bank** of stones behind them. When the bank
meets land again, every part of the sea that no **wave** can reach becomes dry land. Claim
75% of the sea to clear the coast. A wave that meets an unfinished bank breaks it.

The game takes its name from Job 38:11: "Hitherto shalt thou come, but no further: and here
shall thy proud waves be stayed?" It visits twelve shores, in the order the Bible names them.

It was called Xonix, after a computer game of 1984. `CLAUDE.md` asks for original names and a
Christian theme, so the name, the story and the art changed and the rules did not. The folder
is still `Xonix/` and the game browser's id is still `xonix`, so old links and scores work.

## Files

| File | Holds |
|---|---|
| `coasts.js` | the twelve coasts: name, verse, land, waves, colours |
| `scores.js` | everything in `localStorage`, checked when read |
| `game.js` | the rules; draws nothing |
| `draw.js` | the canvas |
| `ui.js` | figures, menus, keys, touch, fitting the screen, the main loop |

They are plain scripts that share globals, loaded in that order, so the game opens from disk
without a build. The tests use the same globals: `autoRun = false` stops the clock, `tick()`
moves the game on one step, and `loadMap()` builds a small scene from text.

## Mechanics

### The grid

40 by 30 cells, each `SEA`, `LAND` or `BANK` (a bank not yet finished). The builder and the
waves stand on cells and move one cell a tick, every 0.085 s, the builder first. The screen
glides between ticks; the rules know only whole cells.

### Claiming

`closeBank()` turns the bank into land. `cutOff()` then floods the sea from every wave, and
whatever the flood did not reach becomes land as well. Each cell claimed, the bank's own
included, is one point.

### The waves

A wave runs slantwise. `moveWave()` decides each step in this order:

1. Land beside it turns it back in that direction. If only the cell slantwise ahead is land,
   the corner of a headland, it goes back the way it came.
2. In a channel one cell wide it runs along the channel.
3. If the bank is in any cell it would touch on the way, the bank breaks.

A wave can never be claimed, since the flood starts from it, so its cell is always sea.

### Steering

One press sets the builder walking until the next. `turns` holds up to two presses, taken one
a tick, so a quick corner is never lost. A press straight back along the bank is ignored.

### Losing and winning

You have three lives. One goes, and the bank in hand, when a wave breaks the bank, when you
walk into a wave, or when you cross your own bank. Clearing a coast gives one back, up to
three. The twelfth coast ends the game.

### The coasts

`land` in `coasts.js` lists blocks of land, which do not count towards the 75%. The first
coast is exactly the board the game always had. Later ones have headlands and islands, and
the waves grow from three to six. `coasts.spec.js` checks that every coast is a single sea and
that no wave starts on land or near the builder.

The bot in `tests/bot.js` plays each coast with three lives, 12 times over. It works out where
the waves will be for a set time after it leaves the land and then trusts to luck. Looking 5
seconds ahead it cleared every coast 12 times in 12, in about 20 to 45 seconds. Looking 1.7 seconds
ahead it cleared between 1 (coasts 6 and 12) and 11 (coast 10). It never waits for a better
moment, which a person can. No person has play-tested the difficulty.

### Saved in the browser

| Key | Holds |
|---|---|
| `proud-waves-scores` | up to five `{ name, score, coast }`, best first |
| `proud-waves-reached` | the last coast that can be chosen |
| `proud-waves-name` | the last name signed |
| `xonix-best` | read only: the best score of the first version |

If the browser refuses storage, the same things are kept until the page closes.

## Controls

| Keys | Touch | |
|---|---|---|
| Arrows or WASD | arrow buttons, or swipe over the sea | steer |
| P | ❚❚ | pause |
| R | **Start again**, on the pause screen | start again |
| Space or Enter | the buttons shown | start, go on |

## Bugs fixed

- A wave that met the corner of a headland slantwise stopped there for good. Any claim makes
  such corners, so the waves died one by one.
- A wave in a channel one cell wide stopped for good too.
- The builder could walk straight through a wave.
- A wave bounced off the end of an unfinished bank instead of breaking it.
- A press straight back while building cost a life, and so did two quick turns in one tick.
- After a lost life, a key still held sent the builder straight out again.
- The bank's own cells counted towards the 75% but scored nothing.
- 74.5% was rounded up, shown as 75% and won.
- `Ctrl R` restarted the game instead of reloading the page.
- Leaving the window left the game running.
- The text on the start screen was printed over itself.
- The best score was lost if the page closed before the game ended.

## Assumptions

1. "Home screen" for the high scores means the game's own menu, as in the other games.
2. Twelve coasts replace the single board. The speed is the same on all of them.
3. Lives carry over from coast to coast. Giving one back for each coast is new, because three
   lives were meant for one board.
4. The old best score is carried over, as points are counted nearly the same way. It has no
   name, so it shows as the best but is not in the list.
5. Starting from a later coast starts at no points, so the whole journey scores most.
6. A game left from the pause screen, started again, or closed with the page has ended. Its
   score is kept if it is in the top five.
7. In Job it is God who bounds the sea. The builder only lays stones on the shore, and no
   screen gives the builder those words.
8. The review guide named in the task (skills.addy.ie) could not be reached. The review went
   over correctness, readability, architecture, security and performance instead.
