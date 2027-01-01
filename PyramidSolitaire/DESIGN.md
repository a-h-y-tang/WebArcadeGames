# Unto the Hills: design

## Concept

The patience game Pyramid: take away pairs that make 13 until the pyramid is gone.
There is no clock and no losing, only a wish to reach the top without going back.

The game was Pyramid Solitaire: one hill, random deals that often could not be won,
and a best score. How cards are taken is the same. The theme, the hills, a limit on
the pack, scoring, undo, hints, saving and high scores are new. The folder and the
catalogue id keep the old name, so links still work.

## Files

| File | What it holds |
|---|---|
| `rules.js` | tables, positions, moves, and the search for a way to the top |
| `hills.js` | the twelve hills: name, verse, shape, deals |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the journey and its score |
| `ui.js` | the cards on the page, menus, mouse, touch and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `showBoard` in `ui.js`.

## Mechanics

**Positions.** A table is a deal as laid out and never changes. A position is four
numbers: a bit for each card left on the hill, a bit for each left in the pack, how
far through the pack we are, and which time through it is. `play` returns a new
position, or null if the move is against the rules.

**Moves.** The game keeps the list of moves, and the position is always what the rules
make of that list. Undo, restart and loading a save each replay it.

**Shapes.** Every hill is a pyramid of up to seven rows, some with places left empty:
a flat top, or the two peaks of Ebal and Gerizim. A card always lies under two others
unless it is at the foot.

**Deals.** Each hill has six seeds. A throwaway script tried seeds in turn and kept
those that `findWay` could clear and that a player choosing pairs at random cleared
about as often as the hill should allow (1,000 games each):

| Hill | Cleared at random | Hill | Cleared at random |
|---|---|---|---|
| 1 | 55–100% | 7 | 11–14% |
| 2 | 48–52% | 8 | 8–9% |
| 3 | 26–36% | 9 | 5–7% |
| 4 | 25–26% | 10 | 4–6% |
| 5 | 25–34% | 11 | 2.5–4% |
| 6 | 12–17% | 12 | 1–2.5% |

**Hints.** `findWay` searches depth first and remembers the positions it has seen. A
King is always taken at once, which can never hurt. A hint shows the first move of the
way it finds. It stops after 60,000 positions, about a quarter of a second on a desktop;
then it shows any pair that fits and says it is not sure.

**States.** `menu`, `playing`, `cleared` (the card between hills) and `over`, with `won`
for the last hill. `underway` says whether there is a journey to go on with.

## Screen

The cards are buttons, so the keyboard and screen readers can use them. `#live` tells a
screen reader which card was turned up. All sizes on the board come from `--w`, the
largest card width that fits the space the grid leaves. The pack and the turned card
use the empty corners beside the peak. In a short, wide window the figures and tools
move beside the hill.

## Saves

| Key | Value |
|---|---|
| `pyramid-journey` | `{ level, deal, before, slips, moves }` |
| `pyramid-tops` | the most each hill has paid, which also says which are open |
| `pyramid-scores` | the top five: `[{ name, score, hill }]` |
| `pyramid-name` | the last name used |

If the browser blocks storage they last as long as the page. Saved moves go through the
rules again, so a damaged save cannot break the board, and a score higher than the
hills before it could have paid is refused. A top five score nobody signs, or a journey
dropped for a new one, is kept under the last name used.

## Bugs fixed

- Picking up the turned card and then turning another left the first one picked up.
  A click on the hill could then take it from under the new card.
- Most deals gave no sign when there was nothing left to do.
- `Ctrl`+`N` and `Cmd`+`N` also dealt a new game.
- The cards were drawn at a fixed size and shrank to about 30 pixels wide on a phone.
- The game did not start when the browser blocked storage.
- The game could not be played from the keyboard.

## Assumptions

1. **The pack is limited.** It could be gone through without end, so there was never
   anything to decide about it. Three times is the usual rule.
2. **The pack is always 24 cards.** On the smaller hills the rest of the 52 are put
   away, so the first hills are not the longest. Each deal still has a way up.
3. **Two turned cards cannot be paired with each other**, as before.
4. **The old best score is not carried over.** It counted one hill at 5 a card, so it
   does not compare. It stays in the browser under `pyramid-best`, unread.
5. **`N` no longer deals a new game.** It would throw away a journey. New journeys
   start from the menu.
6. **Starting from a later hill is allowed to reach the high scores.** It means fewer
   hills to score on, so it is no advantage.
7. **The cards keep their usual faces.** The theme is in the journey. The verses are
   from the King James Version, some shortened. The hill in Galilee has no name there.
