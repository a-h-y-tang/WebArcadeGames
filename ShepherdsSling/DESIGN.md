# Shepherd's Sling: design

## Concept

> He chose David also his servant, and took him from the sheepfolds.
> — Psalm 78:70

David rides a basket up and down a rope beside the sheepfold. Wolves, bears and lions
drift in from the left under balloons. Match one's height and sling a stone through
its balloon before it reaches the flock.

It was one endless run of faster and faster wolves, with one saved score. It is now
twelve folds that follow David from his father's sheep at Bethlehem to Hebron, where he
is told, "Thou shalt feed my people Israel". The bears and lions are from
1 Samuel 17:34. The rules it had, the controls and the points are the same.

## Files

| File | What it holds |
|---|---|
| `folds.js` | the twelve folds: name, verse, difficulty, colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(dt)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 640 by 480 units, `y` down. Everything is placed by its middle. The basket
stays at `BASKET_X` and rides between `BASKET_TOP` and `BASKET_BOTTOM`.

**Stones.** Three in the air at most, which is what makes aiming matter. Holding the
key slings again every 0.3 seconds while there is room. A stone hits only the nearest
thing it reaches in a step.

**Beasts.** Each fold sends a set number (`count`), one about every `every` seconds. Its
share of bears and lions is exact, and only their order is shuffled, so a fold that says
it has lions always does.

| Beast | Balloons | Pace | Points | Rocks | From |
|---|---|---|---|---|---|
| Wolf | 1 | 1 | 100 | yes | Bethlehem |
| Bear | 2 | 0.75 | 100 a balloon | yes | Gibeah |
| Lion | 1 | 1.5 | 200 | no | Adullam |

From Ramah on there is wind in some folds, and beasts sway up and down (`sway`), so a
far one needs a stone slung ahead of it.

**Rocks.** Thrown straight at the basket's rope. None is thrown past `THROW_UNTIL`, so
there is always time to see one and ride clear. A stone knocks one down for 25.

**The boulder.** Drifts by once a fold, when half the beasts have come. Hit it and it
falls, sweeping every beast below it for 200 each.

**Losing a life.** A beast at the fold or a rock in the basket. The sky is cleared, the
beasts in it count as gone, and after 1.3 seconds play goes on from mid-rope.

**Finishing a fold.** 500 points, and 500 more if no life was lost in it. A life is
gained after the fourth and eighth folds, up to five.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between folds) and `over`,
with `won` for Hebron. The moment after a lost life is `hurtFor > 0` inside `playing`,
so it can be paused like the rest.

## Screen

The board is always the same 640 by 480 of the world, so no screen has an advantage.
`fitBoard()` makes it as large as fits. Upright phones have the touch buttons below
the board, and sideways ones have them either side. In a short window the buttons shrink. The canvas uses real device
pixels, up to three per CSS pixel.

## Input

Keys, mouse and touch buttons all end up in `keys` (`up`, `down`, `sling`) or in
`aim`, the height a pointer asks for. The basket goes to `aim` at its own pace, so a
mouse is no quicker than the keys. Pressing a key drops `aim`. Only the first finger on
the board leads. Where there are no touch buttons, as on a laptop with a touch screen,
it slings as well.

## Saves

| Key | Value |
|---|---|
| `pooyan-best` | best score, from before the list existed |
| `shepherdssling-scores` | the top five: `[{ name, score, fold }]` |
| `shepherdssling-reached` | how many folds are open |
| `shepherdssling-name` | the last name used |
| `shepherdssling-pending` | the score of a game whose tab is hidden, in case it is never come back to |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used. A phone can kill a
hidden tab without telling it, so the score is noted when the tab is hidden, and the
next visit moves it to the list.

## Tests

`shepherds-sling.spec.js` has the rules, `folds.spec.js` the folds, scores, saves, keys
and window sizes, and `shepherds-sling.touch.spec.js` the phone. Tests turn `autoStep`
off and call `step()` themselves.

`playFold` in `helpers.js` keeps a whole fold as a careful person might: it decides a
little over twice a second and its aim is a little out. Each fold must
be finished with eight seeds, at least six of them within three lives, so a change
that makes a fold unfair or impossible fails.

## Bugs fixed

- A wolf could throw a rock right beside the basket, too near to dodge.
- `Space` pressed as the last life went started a new game before the result was read.
- A key held while a life was lost or a wave began was forgotten, and the basket stopped.
- Letting go of `W` with Shift down left the basket riding by itself.
- Switching window left the game running, and a held key stuck.
- `Ctrl` with a letter was taken as play.
- A stone could pass through a near wolf and hit a farther one that came earlier.
- The wolves drifted in backwards, tail first.
- The game stopped with an error if the browser blocks storage.
- On a phone the page was shrunk to fit, which made its text tiny.

## Assumptions

1. **The places and verses are real; the balloons, the basket and the beasts at each
   fold are made up.** Verses are from the King James Version, which can be quoted
   freely. Some are part of a longer verse.
2. **Nobody is hurt.** Beasts whose balloon goes drop to the grass and run home. A
   mishap costs a life and David goes on.
3. **Twelve folds instead of waves without end.** An endless game cannot be finished,
   and gives no reason to come back but the score.
4. **David grows up over the twelve folds in the story, not in the picture.** Drawing
   him at several ages would add art and change nothing in play.
5. **A game over offers the same fold again** with the score back at zero.
6. **Starting from a later fold is allowed to reach the high scores.** It means fewer
   folds to score in.
7. **`Space` starts, goes on and slings.** Presses in the half second after a game
   stops are ignored, as is a key held from before.
8. **The file keeps the old best score under its old key,** so it still counts, though
   it came from the endless game and may be hard to beat.
9. **A game open in a hidden tab, and a second opened beside it,** can put the first
   one's halfway score in the list as well as its final one. That is better than losing it.
