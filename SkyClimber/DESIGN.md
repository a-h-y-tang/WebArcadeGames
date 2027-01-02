# Clefts of the Rock: design

## Concept

> And Jonathan climbed up upon his hands and upon his feet, and his armourbearer after him.
> — 1 Samuel 14:13

A climb in which each hand is a cursor of its own. There is no "move" key: the hands may not
be far apart, so climbing is taking turns, and going sideways is a small puzzle.

This was *Sky Climber*, a man on a skyscraper with shutters and flower pots. The controls and
the rules of the hands are the same. Windows are now clefts, shutters are loose stones, pots
are falling stones and the roof is a summit.

## Files

| File | What it holds |
|---|---|
| `mountains.js` | the twelve mountains: name, verse, colours and where the rock is bare |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)`, `moveHand()` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay`, `updateHud` and `say` in `ui.js`.

## Mechanics

**The rock** is 7 columns wide. Row 0 is the foot and `roofRow` the summit: 20 rows on the
first mountain and 5 more on each, to 75. A cleft is `open`, `closing`, `closed` or `bare`.

**A move** goes one cleft. `blockOf()` decides, and names what is wrong: `edge`, `taken` (the
other hand is there), `cross` (the left hand past the right), `reach` (more than a row or a
column apart) or `shut`. The board shows the reason for a second.

**Loose clefts.** Every 1.6 s, and 0.06 s less on each mountain, a place in view is chosen. If
it is an open cleft it turns amber for 0.7 s, is full of stones for 3 s and then clears. The
summit never comes loose.

**Falling stones** come every 2.2 s, and 0.09 s less on each mountain, in any column. They
fall 4 rows a second and 0.25 more on each mountain. They start 7 rows above the summit and
are marked from 6 rows above the view, which gives at least 0.8 s of warning everywhere.

**A slip** costs a life. The climber goes down three rows to the nearest two clefts side by
side, or further if the rock is bare there, and is safe for 1.5 s.

**Points.** 10 for each new row once both hands are on it, 500 × the mountain at the summit,
and 10 for each whole second left of two a row. A summit gives back one lost life.

**Bare rock** is laid out by hand in `face`, a few rows that repeat up the mountain. Going
sideways takes two open rows together, as the hands must be staggered to pass.

**States.** `idle`, `running`, `paused`, `cleared` (the card at a summit) and `over`, with
`won` after the twelfth.

**Time.** The frame loop calls `step()` in fixed parts of 1/120 s, so a game plays the same
on any screen.

## Controls

| Keyboard | Phone | |
|---|---|---|
| `W` `A` `S` `D` | left pad | left hand |
| arrows | right pad | right hand |
| `P` | ❚❚ | pause |

A held key counts once. The left hand is blue and the right amber everywhere: on the pads, on
the rock, and with an L and an R for those who cannot tell the colours apart.

## Screen

`fitBoard()` makes the board as large as fits, always 7:6. Upright phones have the pads below
it, sideways ones either side. The canvas uses real device pixels, up to three per CSS pixel,
and its lettering never goes below 12 CSS pixels.

## Saves

| Key | Value |
|---|---|
| `clefts-scores` | the top five: `[{ name, score, mountain }]` |
| `clefts-best` | the best score |
| `skyclimber-best` | the best score of the first version; read, never written |
| `clefts-reached` | how many mountains are open |
| `clefts-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody signs,
or a climb left halfway, is kept under the last name used.

## Tests

`climb.spec.js` has the rules, `mountains.spec.js` the mountains, `menus.spec.js` scores,
saves, keys and window sizes, and `clefts-of-the-rock.touch.spec.js` the phone. Tests turn
`autoStep` off and call `step()` themselves.

`climbMountain` in `helpers.js` climbs as a fair player might: five presses a second, and a
quarter of a second late to see danger. It must reach every summit, with three lives at
least twice in three tries. Someone who only hangs on must slip three times. Another test
follows every possible move to show that no slip can leave a climber where there is no way up.

## Bugs fixed

- A stone could start two rows above the top and strike with half a second's warning.
- A cleft that filled just after a slip left the climber hanging from a shut window.
- A row climbed in the same moment as the last slip was not paid.
- The danger came in the same order every time the page was opened.
- Switching window left the game running.
- `Ctrl`, `Alt` or `Cmd` with a game key was taken by the game.
- `Space` held or pressed as the game ended started a new one before the score was read.
- On a phone the page was shrunk to fit, which made its text tiny.
- `Tab` could reach a button behind an open menu, and `Space` then did nothing.
- A refused press gave no sign of why.
- Two touch pads were both read aloud as "Up, Left, Right, Down".

## Assumptions

1. **The name had to change.** The game copied the arcade game *Crazy Climber*, its old name
   came close to that one, and Sky Climber is also the name of a company. The folder and the
   id in the game browser stay, so that links keep working.
2. **The verses are from the King James Version,** which can be quoted freely. Some are part
   of a longer verse. The climber is nobody in particular.
3. **Twelve mountains, then the game is won.** The first version went on for ever with nothing
   new. Danger grows a little more slowly now, as bare rock makes the later climbs longer.
4. **Points for speed are new.** Without them everyone who finished would have the same score.
   So is the life given back at a summit, as the whole climb is 570 rows.
5. **A game over offers the same mountain again** with the score back at zero. Starting from a
   later mountain is allowed, and its score counts; it misses the points of those before.
6. **The branch is named after the game,** as the task asks.
