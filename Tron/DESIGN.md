# Pleasant Places: design

## Concept

A duel of trails: each player leaves a line that nobody may cross, and the last one
moving wins. The game was called Tron, which is a film's name and trademark, and it had
the film's look, so it has new ones. The rules and the controls are the same.

Psalm 16:6 speaks of measuring lines falling in pleasant places, and boundary lines are
lines that do not cross. The game goes through twelve places in the Bible.

The places, open sides, points, menus, high scores and the count before a round are
new. The folder and the `tron-` storage keys keep the old name, so links and saves
still work.

## Files

| File | What it holds |
|---|---|
| `places.js` | the twelve places: verse, layout, open sides, pace, and how the neighbour plays |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)`, `stride()` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**Ground.** 40 by 40 squares, as before. Each holds nothing, the number of the walker
whose line is on it, or `BLOCK`. A layout lists the left half only, and `thingsIn()`
mirrors it, so neither side is better.

**Strides.** Both move one square at the same moment, once each `pace` ms. A walker is
stopped if the next square is not open, or if both make for the same one.

**Open sides.** `sides` is a range of rows, and `ends` a range of columns, where the
wall is open. `ahead()` is the one place that knows this: it gives the next square from
any square, so moving, the neighbour's choices and its counting of room all agree.

**Turns.** Up to two presses wait in `turns`, and one is used for each stride. Each is
checked against the one before it, not against the way you face now. The opposite of the
last one waiting replaces it.

**Rounds.** `phase` goes `ready`, `go`, `done`. A place is counted as won when its last
round is, before its card.

**The neighbour.** `think()` picks a way for each stride, among those that do not stop
them at once:

- `stray` is how often they turn for no reason.
- `care` is how often they choose by `roomFor()`, which spreads both walkers out over
  the land and counts the squares this one would reach first.
- Otherwise it is straight on, then left, then right, as in the first game.

They choose before your turn is made, so they never see it coming.

**Chance.** Everything random goes through `random()`, so `seedRng(n)` replays a round.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between places) and `over`,
with `won` after the last place.

## Screen

The land is square and always shown whole. Upright phones have the touch buttons below
it, and sideways ones have them either side. The wall, grass and things in the way are
painted once and kept until the place or the size changes.

A walker is drawn on the way to the square they hold, and gets there just as the next
stride is taken, so they turn and stop where they appear to be. Crossing an open side
they are drawn twice, going out and coming in. Your line is plain and your neighbour's
is broken, so the two can be told apart without colour.

## Saves

| Key | Value |
|---|---|
| `tron-best` | the most rounds won in one game, as before |
| `tron-scores` | the top five: `[{ name, score, place }]` |
| `tron-reached` | how many places are open |
| `tron-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` has the rules of play, `places.spec.js` the twelve places,
`menus.spec.js` menus, scores, keys and window sizes, and
`pleasant-places.touch.spec.js` the phone. Tests turn `autoStep` off and call `step()`
themselves.

`playPlace` in `helpers.js` plays through the controls. It thinks only every third
stride, misjudges how much room there is and is sometimes late to turn. It must win
every place in at least 4 of 24 tries. It wins the first in 21 and the last in 7. It is
a rough guide: no person has played it through.

## Bugs fixed

- Of two quick turns within one stride, the first was lost.
- The computer never chose by chance, so one winning route always won.
- The game ran on when its window lost focus.
- Going on after a pause gave no time to find yourself.
- An arrow key pressed as the match ended started a new one and skipped the result.
- A swipe turned only when the finger was lifted.
- The board was a fixed 480 pixels wide.
- It could not be loaded where the browser blocks storage.

## Assumptions

1. **The simplest story that fits the rules:** two neighbours measuring land. Nobody is
   hurt; whoever is stopped has just run out of ground.
2. **Verses are from the King James Version,** which can be quoted freely. Some are cut
   short.
3. **The places are real, and their layouts are not.** Elim does have its twelve wells.
4. **Three rounds win a place, where five won the old match.** With twelve places, five
   would make a game very long.
5. **The first place is slower than the old game, and the last is its old pace.**
6. **The old best is a count of rounds, not a score,** so it is shown beside the top
   five and not in it.
7. **Starting from a later place is allowed to reach the high scores.** It means fewer
   places to score in, so it is no advantage.
8. **The LightCycles folder holds a similar game,** being reworked separately as a
   ploughing match for up to four. This one stays a duel on a larger board, and has open
   sides. The menus, saving and screen fitting are the same code in both, as each game
   here is a folder that stands alone.
