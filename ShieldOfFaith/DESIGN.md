# Shield of Faith: design

## Concept

"Above all, taking the shield of faith, wherewith ye shall be able to quench all the fiery
darts of the wicked" (Ephesians 6:16). Fiery darts fall on six villages. From a watchtower
between them the player sends rays of light up into the sky, and where each one arrives a
shield opens for a moment and quenches every dart it touches. A village that is struck goes
dark. When the last one has, the game is over.

The rules are those the game always had. This pass gives it an end to reach (twelve places
instead of the same hillside for ever), a named top five, and a field that fits any screen.

## Files

Classic scripts, loaded in this order, so the tests reach every name.

| File | Holds |
|---|---|
| `places.js` | The twelve places as data: a name, a verse, the colours of the scene |
| `game.js` | The rules. They work on a plain `run` object and touch neither the page nor the clock |
| `scores.js` | Everything in `localStorage`, checked on the way back in |
| `draw.js` | The picture. Reads a run, never changes one |
| `ui.js` | Figures, cards, mouse, touch, keys, fitting the screen and the frame loop |

`step(run)` returns what happened (`quenched`, `opened`, `struck`, `end`, ...) and the
interface shows it.
