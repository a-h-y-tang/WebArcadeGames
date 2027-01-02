# Little Ships: design

## Concept

This was Rush Hour, with four short puzzles, one saved number and a red car. That
name belongs to a puzzle maker, so the game has a new name and setting. The rules
are unchanged: a six by six board, pieces of two or three squares that slide along
their own length, and one to bring out on the right.

The setting is the evening of Mark 4:35-36, when the disciples put out from the
shore and "there were also with him other little ships". Each harbour is named
after, and shows, a verse from the Gospels about ships on the sea of Galilee.

## Files

| File | What it holds |
|---|---|
| `rules.js` | The twelve harbours, how ships move, and points. No page access. |
| `solver.js` | The search behind the hints. No page access. |
| `scores.js` | Everything in localStorage, checked as it is read. |
| `game.js` | State, screens, input and drawing. |
| `index.html`, `style.css` | The page, the ship pictures (SVG), and the layout. |

## Rules and harbours

A ship is `{ id, r, c, len, across }`. A board is
`{ level, ships, moves, dropped, hints, paid }`, and `slide`, `takeBack` and
`startOver` are the only things that change it.

`slide` joins a slide to the last move if the same ship made it, and drops the move
if the ship ends where it began. Without this, a ship sent four squares with the
arrow keys would cost four moves and the aim could not be met by keyboard.

`dropped` keeps the moves given up by a start over, so a slip on the R key can be
taken back.

The harbours are original. They were made by a search over random boards that kept,
for each, the position furthest from the gate. The tests work out every aim again
with a separate search.

There is no way to get stuck, since every move can be made backwards.

## The solver

`shortestWay(ships)` is a breadth-first search. Each ship has one number that
changes, its place on its line, so a position packs into one number in base six.
Thirteen ships fit well inside a safe integer. The largest harbours have about
20,000 positions, and on a desktop each harbour's first hint took under 20 ms, so
it runs in one go when a hint is asked for.

`bestMove(board)` picks the move to hint at. Because more slides of the same ship
are one move, it also tries each place the ship that moved last could stop. That
is at most five searches; the slowest hint took about 90 ms.

## State

`state` is `title`, `playing`, `paused` or `cleared`. `run` is the journey, or
`null` in practice. `boardChanged` is called after every move or take-back and
drops whatever was true only of the old position: the hint and any ship being held.

Two tabs can hold the same journey. Each save has the journey's `id` and a count,
and `saveRun` refuses if the stored ones are not those this tab last saw. The tab
left behind goes to the menu and says why.

## Input and drawing

- Ships are buttons, so touch, mouse, keyboard and screen readers share one path.
  Getting focus picks a ship.
- A ship is placed by `--r` and `--c`. A drag sets the same two values to
  fractions, kept within the room the ship has, and letting go rounds them.
- The board is as large as its space allows (container units). On a phone on its
  side, everything else moves beside it.

## Saving

| Key | Value |
|---|---|
| `rushhour-scores` | The top five: `{ name, score, ms }`, best first |
| `rushhour-name` | The last name entered |
| `rushhour-run` | The journey: harbours cleared, points, time, and the moves made |
| `rushhour-progress` | The highest harbour open |
| `rushhour-bests` | The fewest moves made in each harbour |

A saved harbour is its list of moves, made again by the rules when loaded, so an
edited or broken save cannot make an impossible position. If the browser blocks
storage, everything is kept in memory until the page is closed.

## Bugs found and fixed

- The game did not start if the browser blocked storage.
- A saved best that was not a number showed as `NaN`.
- Arrow keys cost a move for each square, and no ship could be picked by keyboard.
- Any key, even Tab, left a cleared board before the result could be read.
- The best was one number for all levels, so only the easiest level could set it.
- Found in review: a hint asked for part-way through a slide could cost a move over
  the aim, and hints and moves were not put into words for a screen reader.

## Tests

- `rules.spec.js`: rules, harbours, points, solver and saving.
- `little-ships.spec.js`: play by mouse and keyboard, the whole journey, two tabs,
  and six window sizes from 320×568 to 1920×1080.
- `little-ships.touch.spec.js`: play by touch on an emulated iPhone 13.

The old suite was rewritten because the state and the harbours changed. What it
checked of the rules is still checked.

## Assumptions

- The folder, page address and storage keys keep the old name, so links still work.
- The four old puzzles needed very few moves, so they gave way to the twelve new
  ones. The old single best (`rushhour-best`) did not say which puzzle it was for,
  so it is left alone and not shown.
- The old N key skipped a level. It is gone, because harbours now open in turn.
- Only a journey can enter the top five, since practice can be repeated.
- Practising a harbour before playing it on the journey is allowed, hints and all.
- Taking back is free: working out the way by trying is how this puzzle is played.
- Quotations are from the King James Version, as elsewhere in the collection. Some
  begin or end part-way through the verse.
