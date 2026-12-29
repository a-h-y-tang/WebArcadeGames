# Gideon's Few: design

## Concept

Peg solitaire was one board, one saved number, and no help when stuck. It is now
twelve boards that follow Gideon from the winepress (Judges 6:11) to the camp at
Harod (Judges 7:3). The rules of peg solitaire are unchanged. The theme fits the
rules: a full English board has 32 pegs, Gideon's camp had 32,000 men, and both
are about sending most of them home. Nobody is hurt; jars that are jumped over
go home.

## Files

| File | What it holds |
|---|---|
| `rules.js` | The holes, the jumps, the twelve boards, and points. No page access. |
| `solver.js` | The search behind the hints. No page access. |
| `scores.js` | Everything in localStorage, checked as it is read. |
| `game.js` | State, screens, input and drawing. |
| `index.html`, `style.css` | The page, the jar and flame pictures (SVG), and the layout. |

## Rules and boards

The 33 holes are numbered along the rows (`HOLES`), and `JUMPS` lists all 76
jumps as `{ from, over, to }`. A board is
`{ level, jars, jumps, back, hints, paid }`, where `jars` is 33 true/false values.
Taking back a jump reverses the last one in `jumps`.

The boards are drawn as text in `BOARDS`. They mostly get harder, with two easier
ones (The Trumpet, The Hill of Moreh) as a rest. The tests solve each one, so a
board that cannot be finished in the centre fails the suite.

A board has no "game over". When no jumps are left the message says so and
**Take back** lights up, with the board still in view.

## The solver

`seek(board)` is a depth-first search that remembers lost positions. It also
stops early when a weighing (a "pagoda function") proves a position lost: each
hole has a number, chosen so that no jump can raise the total of the holes with
jars, so a total below the centre's own number can never end there. The weights
were found by linear programming over random positions. A test checks that no
jump raises a total, and another compares the solver with a plain search.

If the position is lost, the search steps back through the jumps made until it
finds one that is not, and the hint says how many to take back.

The search is a generator. `askHint` runs it for 12 ms at a time so the page never
freezes. On about 380 random positions from the last three boards, half were
answered within about 20 ms, 90% within 0.4 s and all within 2.1 s on a desktop.
It gives up after 800,000 positions, about 2% of the time, and says so. Once a way
is found it is kept (`plan`), so following hints does not search again. It is
dropped when a jump leaves it or another board is set out.

## State

`state` is `title`, `playing`, `paused` or `cleared`. `run` is the journey, or
`null` in practice. `boardChanged` is called after every jump or take-back and
drops whatever was true only of the old position: the picked jar, the hint, and
any search still running.

Two tabs can hold the same journey. Each save has the journey's `id` and a count,
and `saveRun` refuses if the stored ones are not those this tab last saw. The tab
left behind then goes to the menu and says why. Best results and open boards are
read again before they are written, so neither tab loses the other's.

## Input

- Holes are buttons, so touch, mouse, keyboard and screen readers share one path
  (`pick`). Arrows move between holes and stop at the edge of the cross.
- A jar can also be dragged. The button stays still and only its picture moves,
  so the hole under the pointer can be found with `elementFromPoint`.

## Saving

| Key | Value |
|---|---|
| `peg-solitaire-scores` | The top five: `{ name, score, ms }`, best first; the quicker of two equals leads |
| `peg-solitaire-name` | The last name entered |
| `peg-solitaire-run` | The journey: boards cleared, points, time, and the jumps made |
| `peg-solitaire-progress` | The highest board open |
| `peg-solitaire-bests` | The best result on each board: `{ left, centre }` |
| `peg-solitaire-best` | From the old version, read only: most pegs removed |

A saved board is its list of jumps, played again by the rules when loaded, so an
edited or broken save cannot make an impossible position. If the browser blocks
storage, everything is kept in memory until the page is closed.

## Bugs found and fixed

- The game did not start if the browser blocked storage.
- A saved best that was not a number showed as `NaN`.
- Any key, even Tab, restarted a finished game before the result could be read.
- The game could not be played with a keyboard.
- A finished board covered the jars with a panel, so you could not see how you
  got stuck.
- On a phone, a tap soon after a drag was lost, because the browser took the end
  of the drag for a fling. The board now cancels `touchmove` while a jar is held.

- Found in review: a finished set of hints was carried to the next board, and an
  old tab could overwrite a newer journey.

## Tests

- `rules.spec.js`: rules, boards, points, solver and saving.
- `gideons-few.spec.js`: play by mouse and keyboard, the whole journey, and six
  window sizes from 320×568 to 1920×1080.
- `gideons-few.touch.spec.js`: play by touch on an emulated iPhone 13.

The old suite was rewritten because the game's state changed shape. Its rule
checks (33 holes, 32 pegs, four opening jumps, no diagonal jumps, and so on) are
all still there.

## Assumptions

- The folder, page address and storage keys keep the old name, so links and
  saved results still work.
- The old single best counts as a result on The Whole Camp. Someone who had
  solved the old board finds every board open, but the last jar's place was not
  saved, so it does not count as the centre.
- Only a journey can enter the top five, since practice boards can be repeated.
- Practising a board before playing it on the journey is allowed, hints and all.
- Starting a board again costs the same as taking back each of its jumps.
  Otherwise it would be a free way around the cost.
- Quotations are from the King James Version, as elsewhere in the collection.
