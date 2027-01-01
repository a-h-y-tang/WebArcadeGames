# Tower Defense: design notes

## Concept

Pests walk a winding road towards the harvest. You spend gold on watchtowers beside the
road, and the towers drive the pests off. Every pest that reaches the end of the road
takes sheaves with it. Keep the harvest for twenty waves and it is home; lose all twenty
sheaves and the game is over.

There are twelve places, each with its own road, ground and verse. The theme comes from
Isaiah 5:2, where the keeper of a vineyard "built a tower in the midst of it", and from
2 Chronicles 26, where King Uzziah built towers, dug wells, and had engines "to shoot
arrows and great stones". Those are the three towers: Arrow, Stones and Well.

"Tower defense" is the name of a kind of game and nobody's trademark, so the name stays.

## Files

| File | Holds |
|---|---|
| `places.js` | the twelve places: name, verse, road, toughness, ground, colours |
| `scores.js` | everything in `localStorage`, checked when read |
| `game.js` | the rules; draws nothing and knows nothing of the page |
| `draw.js` | the canvas |
| `ui.js` | figures, menus, mouse, keys, touch, fitting the screen, the main loop |

They are plain scripts that share globals, loaded in that order, so the game opens from
disk without a build. The tests use the same globals. `autoRun = false` stops the clock,
and `step(seconds)` moves the game on.

`game.js` calls three functions that `ui.js` supplies: `updateHud()`, `showScreen(name)`
and `hideOverlay()`.

## Mechanics

The simulation has no randomness, so the same play always gives the same result. Only the
sparks use `Math.random`, and no rule reads them. `step(dt)` moves on in pieces of 1/120 s,
so results do not depend on the frame rate.

### The map and the road

The map is 20 by 15 cells of 32 logical pixels. A road is a list of corners in cells; the
first and last are just off the map. `loadPlace(n)` turns it into segments and the set of
cells it covers. A road may cross itself, because a pest knows only how far along it is.
Nothing can be built on the road, on rock, trees or water, or where a tower stands.

### Towers

| Tower | In code | Cost | Range (cells) | Damage | Every | Special |
|---|---|---|---|---|---|---|
| Arrow | `arrow` | 20 | 2.6 | 6 | 0.5 s | |
| Stones | `cannon` | 45 | 2.2 | 14 | 1.6 s | hits everything within 1 cell |
| Well | `frost` | 35 | 2.4 | 3 | 0.9 s | slows to 45% for 1.5 s |

- A tower aims at the pest in range that is furthest along the road.
- Shots home in. If the pest is gone first, an arrow vanishes and a stone still lands.
- An upgrade costs the tower's price again, multiplies damage by 1.6 and adds 0.3 cells of
  range. There are five levels, shown as gold marks.

### Pests

Each is the wave's base pest multiplied by its kind.

| Pest | In code | Strength | Speed | Gold | Sheaves taken | Comes |
|---|---|---|---|---|---|---|
| Locust | `grunt` | 1 | 1 | 1 | 1 | from wave 1 |
| Fox | `runner` | 0.55 | 1.75 | 1 | 1 | from wave 3 |
| Boar | `brute` | 2.8 | 0.72 | 2 | 2 | from wave 6, more from 12 |
| Bear | `boss` | 10 | 0.6 | 10 | 5 | ends waves 5, 10, 15; two end wave 20 |

The base pest of wave `w` has `18 × 1.25^(w-1) × tough` strength, walks `1.5 + 0.045(w-1)`
cells a second and pays `2 + ceil(0.75w)`. A wave has `4 + 2w` pests and then its bears.

### The places

Every place plays all twenty waves with the same towers and pests. What differs is the
length and shape of the road, how much ground there is beside it, and `tough`, which
multiplies the strength of the pests. The first place is the road the game always had, with
nothing changed.

`tough` was set with a scripted careful player (`tests/bot.js`), so that every place can be
kept with the same plain approach. A scripted careless player, with six towers and no
upgrades, loses at every place. Both run as tests.

### Gold, score and the end

- Start with 100 gold and 20 sheaves. Driving a pest off pays its gold, and the same in
  points. Clearing a wave pays `20 + 5 × wave` in both.
- Keeping a place adds 25 points for each sheaf left, and 250 for each place down the list
  from the first, so that a harder place is worth choosing.

## Controls

| Key | Mouse or touch | Action |
|---|---|---|
| `Space` | Start / Send Wave | start, send the next wave |
| `1` `2` `3` | the tower buttons | choose Arrow, Stones or Well |
| arrow keys, then `Enter` | click or tap the map | build there, or upgrade the tower there |
| `F` | ▶ | double speed |
| `P` | ❚❚ | pause |
| `R` | Start again, on the pause screen | start again, after asking |

On a touch screen a cell is smaller than a fingertip, so the first tap only aims. The bar
under the board says what would happen there, and a second tap or the Build button does it.
The bar keeps its place for the whole game so the board never shifts under the finger.

Keys held with Ctrl, Alt or Cmd belong to the browser and are left alone.

## Screens

`showScreen(name)` fills one card: `menu`, `scores`, `paused`, `confirm`, `over`, `won`. It
covers the window and scrolls if it must. All places are open from the start. The menu shows
a small map of the one chosen, and ticks the places you have kept.

For half a second after a game ends the card ignores presses, because they were meant for
the game.

## What the browser remembers

| Key | Holds |
|---|---|
| `tower-defense-save` | the game in hand, as it was at the last moment between waves |
| `tower-defense-scores` | the top five: name, score, place |
| `tower-defense-name` | the last name used |
| `tower-defense-kept` | the numbers of the places kept |
| `tower-defense-best` | the best score of the old version; read, never written |

Twenty waves is a long sitting, so the game saves itself between waves: after each tower
built or raised, and as each wave is sent. Closing the page in the middle of a wave goes
back to the start of that wave. Winning or losing removes the save.

Everything read back is checked, because it can be old, cut short or edited by hand. A save
that could not have come from play is passed over whole. If the browser will not store
anything, the page remembers for as long as it is open.

Names are cut to 12 characters and only ever written as text.

## Fitting the screen

`fitBoard()` gives the board the largest 4:3 shape that fits beside or below the figures
and buttons. In a short, wide window the stylesheet moves those into a column beside the
board. The canvas is backed with real device pixels, up to three to one. The ground is
drawn once for each place and size, then copied each frame.

The shared touch layer is used only to change the wording: the buttons are part of the
page, so there is no second bar of them over the board.

## Bugs found and fixed

- Ctrl+R was taken as `R`: it threw the game away and stopped the browser from reloading.
  Ctrl+F and Ctrl+P were taken in the same way.
- One press of `R`, or a slip of the thumb on Restart beside Pause, threw away a game of
  twenty waves. It now asks.
- Closing the page lost the game.
- The menu sat inside the board, which on a phone left no room for more than four lines.
- The map could only be built on with a mouse or a finger.
- A press meant for the last moment of a game could skip its result.

## Assumptions

1. "More levels" means more places. The twenty waves are the same at each, as the brief was
   to keep the game as it is.
2. The repository asks for a Christian theme where one fits, and the task says not to change
   the game. So words and pictures changed, and the rules, prices, keys and name did not.
   The code keeps its old names for towers and pests.
3. "Home screen" for the high scores means the game's own menu, as in the other games.
4. One top five covers all the places, with the place beside each score.
5. All places are open from the start, because the old game never locked anything.
6. A game in hand is saved, not scored, when you leave it. Starting another gives it up,
   after asking.
7. Reloading in the middle of a wave lets a player try that wave again. That is harmless.
8. The old best score counts points the same way, so it still shows as the best until it is
   beaten. It has no name, so it is not in the list.
9. Towers still cannot be sold or moved.
10. The review guide named in the task (skills.addy.ie) could not be reached. The review went
    over correctness, readability, architecture, security and performance instead.
