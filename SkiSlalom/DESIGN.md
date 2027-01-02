# Ski Slalom: design

## Concept

A downhill slalom. Two things make you fast, a tuck and a tight line, and two things punish
you: a gate missed costs two seconds, and a tree costs a life and a second in the snow. There
are twelve hills, each narrower and more wooded than the last.

## Files

| File | What it holds |
|---|---|
| `hills.js` | the twelve hills: name, verse, light, and how hard each is |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: laying out a hill, `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name. `game.js` calls
`showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**The skier** gathers speed at 220 a second to 260, or to 380 in a tuck. A turn takes 70 off
that, and goes across at 230 a second. There is no brake. The hill is 600 units across.

**A gate** is judged once, as the skier crosses its line.

**A tree** is hit within 20 units each way of its trunk. The skier is down for 1.1 s, and then
trees do no harm for 1 s, so a thicket takes one life and not several.

**The finish** pays 500, 300 for no gate missed, and 25 for each second under par. It gives a
life back, up to five.

**States.** `idle`, `running`, `paused`, `cleared` (the card between hills) and `over`, with
`won` after the twelfth.

**Time.** The frame loop calls `step()` in fixed parts of 1/120 s, so a game plays the same on
any screen and nothing jumps over anything.

### Laying out a hill

`buildCourse(n)` makes hill `n` from a seeded random source, so it is the same every time.

1. **Gates** go left and right by turns, 260 apart. From one to the next the line goes across by
   a distance within the hill's `swing`, and up to 25 more as the middle of the line drifts. So
   it is never further than a skier can carve.
2. **Two skiers run the bare hill** (`lineThrough`), with the real physics. One turns for the
   next gate at once, the other 0.2 s late.
3. **Trees** are planted at random, but never in a gate, on top of each other, or between those
   two lines and a little `room` either side.
4. **Par** is the first skier's time. That is a clean run without a tuck, so every tuck is time
   gained.

| | Hill 1 | Hill 12 |
|---|---|---|
| Gates | 12 | 16 |
| Half the width of a gate | 62 | 34 |
| Trees | 26 | 125 |
| `swing` | 110–180 | 180–230 |
| `room` | 30 | 13 |

## Controls

| Keyboard | Mouse | Phone | |
|---|---|---|---|
| `←` `→`, `A` `D` | point | ◀ ▶, or a finger on the hill | carve |
| `↓`, `S` | hold the button | Tuck | tuck |
| `P` | | ❚❚ | pause |
| `Space`, `Enter` | the buttons | the buttons | start, go on |

The skier makes for the pointer. A key has the last word: the mouse takes over again when it
moves after the key is let go.

## Screen

`fitBoard()` makes the board as large as fits, from 3:2 to 2:3. The hill is always 600 units
across, so a phone held upright sees further ahead instead of getting a tiny picture. Upright
phones have the touch buttons below the board, sideways ones either side. The canvas uses real
device pixels, up to three per CSS pixel, and its lettering never goes below 12 CSS pixels.

## Saves

| Key | Value |
|---|---|
| `ski-slalom-scores` | the top five: `[{ name, score, hill }]` |
| `ski-slalom-best` | the best score, under the same key as in the first version |
| `ski-slalom-reached` | how many hills are open |
| `ski-slalom-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody signs, or
a game left halfway, is kept under the last name used. Another tab's progress is read again
before anything is written over it.

## Tests

`play.spec.js` has the rules, `hills.spec.js` the hills, `menus.spec.js` scores, saves, keys,
the mouse and window sizes, and `ski-slalom.touch.spec.js` the phone. Tests turn `autoStep` off
and call `step()` themselves.

`skiHill` in `helpers.js` skis a whole hill through the real rules. It must get down every hill
clean, at once and 0.1 and 0.2 s late, so a change that makes a hill unfair fails.

## Bugs fixed

- **No clean run was possible from the fourth hill on.** A search with the
  game's own physics, over the first fourteen, found a clean line down only the first three. Some gates were further
  apart than the skier can carve, and elsewhere trees closed the way.
- One thicket could take several lives, as the skier got up already inside the next tree.
- A tuck stuck if the mouse button was let go outside the board.
- Knocking the mouse while an arrow was held dropped the arrow.
- Switching window left the game running with its keys stuck down.
- `Ctrl` with `P`, `A`, `S` or `D` was taken by the game.
- A best score was lost if the page closed before the game ended.
- On a phone the board was a small strip.

## Assumptions

1. **The name stays.** "Ski slalom" is the plain name of the sport and not a trademark.
2. **The theme is light.** A sport needs no story, so the rules and the look stay. The hills have
   names and verses on the snow and the hills, from the King James Version. Some are part of a
   longer verse.
3. **Twelve hills and then home.** The first version went on for ever, but past the third hill
   it could not be skied clean. An end gives every player a finish to reach. Gate widths and
   tree counts start the same, and end where the old twelfth hill had them.
4. **Par has changed** from a figure by length alone, which the winding later hills could not
   meet, to the time of a clean run.
5. **A card between hills** shows the verse and the points, and gives a rest. Before, the next
   hill began at once.
6. **Starting from a later hill counts for the high scores,** with the score from zero.
7. **Presses in the half second after play stops are ignored,** as is a key held from before.
8. **No sound,** as before.
