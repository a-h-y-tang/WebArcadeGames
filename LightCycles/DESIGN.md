# Hand to the Plough: design

## Concept

A duel of trails: every team leaves a line that nobody may cross, and the last one
moving wins. The game was Light Cycles, a name and a look that belong to a film, so
it has new ones. The rules and the controls are the same.

A plough leaves such a line, and Luke 9:62 is about not turning back, which no team
can do. Elisha's twelve yoke of oxen (1 Kings 19:19) give the number of fields.

The fields, up to three neighbours, the points, the menus, the high scores and the
count before a round are new. The folder and the `light-cycles-` storage keys keep
the old name, so links and saves still work.

## Files

| File | What it holds |
|---|---|
| `fields.js` | the twelve fields: verse, layout, pace, neighbours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)`, `stride()` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**Ground.** 30 by 30 squares. Each holds nothing, the number of the team that
ploughed it, or `BLOCK`. A layout lists the left half only, and `thingsIn()` mirrors
it, so neither side is better.

**Strides.** Every team moves one square at the same moment, once each `pace` ms. A
team is stopped if its next square is not open, or if another team makes for the
same one.

**Turns.** Up to two presses wait in `turns`, and one is used for each stride. Each
is checked against the one before it, not against the way the team faces now. The
opposite of the last one waiting replaces it.

**Rounds.** `phase` goes `ready`, `go`, `done`. The round ends when you stop or when
every neighbour has. A field is counted as won there and then, before its card.

**Neighbours.** `think()` picks a way for each stride, among those that do not stop
the team at once:

- `stray` is how often it turns for no reason.
- `care` is how often it chooses by `roomFor()`, which spreads all the teams out over
  the field and counts the squares this one would reach first.
- Otherwise it goes straight on, then left, then right, as in the first game.

They choose before your turn is made, so they never see it coming.

**Chance.** Everything random goes through `random()`, so `seedRng(n)` replays a round.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between fields) and
`over`, with `won` after the last field.

## Screen

The field is square and always shown whole. Upright phones have the touch buttons
below it, and sideways ones have them either side. The hedge, soil and things in the
way are painted once and kept until the field or the size changes.

A team is drawn on its way to the square it holds, and gets there just as the next
stride is taken. So it turns and stops where it appears to be. Your furrow has green
shoots, so it can be told from the others without colour.

## Saves

| Key | Value |
|---|---|
| `light-cycles-best` | the longest run of rounds won, as in the first game |
| `light-cycles-scores` | the top five: `[{ name, score, field }]` |
| `light-cycles-reached` | how many fields are open |
| `light-cycles-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` has the rules of play, `fields.spec.js` the twelve fields,
`menus.spec.js` menus, scores, keys and window sizes, and
`hand-to-the-plough.touch.spec.js` the phone. Tests turn `autoStep` off and call
`step()` themselves.

`playField` in `helpers.js` plays through the controls. It thinks only every third
stride, misjudges how much room there is and is sometimes late to turn. It must win
every field in at least 4 of 24 tries. It wins the first about nine times in ten and
the last about four in ten, which is how `care` and `stray` were set. It is a rough
guide: no person has played it through.

## Bugs fixed

- Two quick turns within one stride became a turn back into your own furrow, and
  lost the round.
- The neighbour ploughed the same way every round, so one winning route always won.
- A new round began the instant the last one ended, with no time to see why.
- The game ran on when its window lost focus.
- Going on after a pause gave no time to find your team.
- A swipe turned only when the finger was lifted.
- An arrow key pressed as the match ended started a new one and skipped the result.
- The board was a fixed 600 pixels wide.
- It could not be loaded where the browser blocks storage.

## Assumptions

1. **The simplest story that fits the rules:** a ploughing match between neighbours.
   Nobody is hurt; a team that is stopped has just run out of ground.
2. **Verses are from the King James Version,** which can be quoted freely. Some are
   cut short. It spells the word both "plough" and "plow", and so do the quotes.
3. **The places are real, and their layouts are not.**
4. **Three rounds win a field, where five won the old match.** With twelve fields,
   five would make a game very long.
5. **The first field is slower than the old game, and the last is its old pace.**
6. **The old best streak is not a score,** so it is shown beside the top five and not
   in it.
7. **Starting from a later field is allowed to reach the high scores.** It means
   fewer fields to score in, so it is no advantage.
8. **The Tron folder holds a similar game** and is left as it is.
