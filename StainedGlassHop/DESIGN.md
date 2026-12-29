# Stained Glass Hop: design

## Concept

A chorister hops from pane to pane of a stained glass window that is built like a
pyramid, and each pane he lands on lights up. Light them all and the window is
done. Stones roll down it, draughts blow panes out, and the church cat gives chase.
Twelve windows, each a scene of light from Genesis to Revelation.

The first version had one pyramid that sped up for ever, one hazard and one saved
score. The hops, the controls and the 25 points a pane are the same.

## Files

| File | What it holds |
|---|---|
| `windows.js` | the twelve windows: name, verse, shape, colours, difficulty |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**Window.** Seven rows; row `r` has places `0..r`. A place is a pane or a gap.
`panes[r][c]` is `null` for a gap, or `{ lit, paid }`. The top pane is always there,
and starts lit, because the chorister stands on it.

**Hops.** From `(r, c)`: up-left `(r-1, c-1)`, up-right `(r-1, c)`, down-left
`(r+1, c)`, down-right `(r+1, c+1)`. A hop takes `HOP_S`, and everything it does
happens on landing. One more press is remembered during a hop, so quick playing
works; a key held down does not repeat. Off the window, or into a gap, is a fall.

**Panes.** `coats` landings light a pane. A window that `fades` puts a full pane out
again if he lands on it. `paid` counts the coats a pane has paid for, so putting
panes out and lighting them again earns nothing.

**Movers.** All of them stand for a while (`wait`), then hop (`air`).

| Kind | Moves | Touching it |
|---|---|---|
| stone | down at random, over the panes there are, then off | costs a life |
| draught | like a stone; takes one coat off each pane it lands on | catches it: 300, for the first three in a window |
| cat | the shortest way to the chorister | costs a life |

They drop in from above onto a pane, with a shadow to show where for `DROP_S`
seconds, and never onto the pane he is on or heading for. The cat takes the pane
furthest from him.

**Touching** means standing on the same pane, or two hops that cross. Leaving a pane
before a stone lands on it is safe.

**Doves.** A dove waits just off the window. Hop to it and it flies him to the top;
the cat, if it is about, goes after the dove: 500. Each dove carries once.

**Lives.** Three, and one more after the fourth and eighth windows, up to five. After
losing one he is back at the top, panes as they were, movers gone, and nothing can
hurt him for `GRACE_S` seconds.

**A step**, in order: the chorister (landing, lighting, clearing), new movers,
movers, touching.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between windows) and
`over`, with `won` for the last window.

## Screen

The board is always 620 by 540 units. `fitBoard()` makes it as large as the window
allows, in real device pixels. Upright phones have the buttons below the board, and
sideways ones have them either side: left hops under the left thumb, right hops
under the right. Tapping or clicking the board hops towards that point.

## Saves

| Key | Value |
|---|---|
| `qbert-best` | best score, from before the list existed; only read |
| `stainedglass-best` | best score |
| `stainedglass-scores` | the top five: `[{ name, score, window }]` |
| `stainedglass-reached` | how many windows are open |
| `stainedglass-name` | the last name used |

Two tabs never undo each other: the higher number wins. The best score is saved at
every pause too, as a phone may close a background page without warning.

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`stained-glass-hop.spec.js` has the original rules, `windows.spec.js` everything new,
and `stained-glass-hop.touch.spec.js` the phone. Tests turn `autoStep` off and call
`step()` themselves.

`playWindow` in `helpers.js` plays a whole window as a careful person might. Each
window must be cleared with three seeds, at least two of them within three lives, so
a change that makes a window unfair or impossible fails.

## Bugs fixed

- A key held at the edge repeated, and could cost all three lives at once.
- Any key at all, even Shift, skipped the game over card and lost the score on it.
- A stone was counted as landed the moment it left the pane above.
- Stones appeared without warning, sometimes on the chorister's own pane.
- Nothing protected him just after losing a life.
- Every window from the sixth on was the same.
- Switching away did not pause, and Ctrl+P paused instead of printing.
- The best score was saved only when a window or a game ended.
- On a phone the four hop buttons stood in one row, out of order for a diagonal hop.

## Assumptions

1. **The name stays.** It is original and already fits the site.
2. **Verses are from the King James Version,** which can be quoted freely. Some are
   parts of a verse.
3. **The pyramid is not drawn as each scene.** Shape and colours only hint at it.
4. **The cat and the stones are not foes.** Nobody is hurt; he is bumped back up.
5. **Clearing wins ties.** Lighting the last pane ends the window even if a stone is
   there.
6. **A dove or a new life does not light or fade the top pane.** Only hops do.
7. **A game over offers the same window again** with the score back at zero.
8. **Starting from a later window can reach the high scores.** It means fewer windows
   to score in, so it is no advantage.
9. **`Space` starts and goes on.** Presses in the half second after play stops are
   ignored, as is a key held from before.
