# Land of Inheritance: design

## Concept

A puzzle of the Shikaku family, themed on the dividing of Canaan in Joshua 13 to 19. The
land is cut into rectangles, each with one numbered stone and that many squares. There is
no clock and no losing: the only pressure is the wish to mark each field once and ask for
no hint.

The game was three sizes of random land with no score and nothing saved. The name, the
rules, the controls and the random lands are kept. The twelve lands, undo, marking by two
taps, hints that explain, scoring, saving and high scores are new.

## Files

| File | What it holds |
|---|---|
| `lands.js` | the twelve lands: tribe, verse, size and names for the fields |
| `scores.js` | everything saved in the browser, checked as it is read |
| `survey.js` | making a land, and the reasoning behind hints |
| `game.js` | the rules, the scoring and the journey |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | figures, menus, pointer and keyboard |

They are classic scripts loaded in that order, so the tests reach every name. `game.js`
calls `refresh`, `showScreen` and `hideOverlay` in `ui.js`.

## Lands

| Lands | Size | Largest field | Fields, about |
|---|---|---|---|
| 1–3 Reuben, Gad, Judah | 7×7 | 6 | 9–13 |
| 4–5 Ephraim, Manasseh | 8×8 | 8 | 9–15 |
| 6–7 Benjamin, Simeon | 9×9 | 8 | 12–22 |
| 8 Zebulun | 9×9 | 9 | 10–19 |
| 9–10 Issachar, Asher | 10×10 | 9 | 16–25 |
| 11–12 Naphtali, Dan | 11×11 | 9 | 17–31 |

`makeLand(size, most, seed)` always makes the same land from the same seed:

1. cut the ground at random into fields of 2 squares or more, 64 ways;
2. take the ways with the fewest and roomiest fields first;
3. set a stone at random in each field, and keep the first land `solveLand` can finish.

A land that reasoning can finish has only one answer, as every step is forced.
`countAnswers` in `tests/helpers.js` works another way and confirms it. A land took 7 ms
on average at the largest size, and 40 ms at worst in 400.

**Changing `survey.js` or a land's size changes the lands that saved seeds make.** Fields
that no longer fit are then dropped from a save.

## Mechanics

**Marking.** `whyNot` refuses a field that overlaps another or does not have one stone.
A field of the wrong size is allowed. The stones add up to the whole ground, so the land
is divided as soon as every stone has a field of the right size.

**Hints.** Wrong fields are taken away first, all together. If there are none,
`findField` reasons from the land to one more:

1. a stone has only one field left that fits; or
2. a square can be reached by only one field.

The field is set for good, with a thicker border, and the reason is given in words. Undo
cannot go back past it.

**Scoring.** 20 for each square the player allots, half of it for care. Each field of the
right size over the fewest takes 20 from care. Squares set by a hint pay nothing, so hints
alone pay 0. A hint that takes wrong fields away costs 100.

**States.** `menu`, `playing`, `cleared` (the card between lands) and `over`, with `won`
for the last land. `underway` says whether there is a journey to go on with.

## Screen

The land is the largest square its grid row leaves free (`container-type: size`), so no
script sizes it. In a short, wide window the figures and tools move beside it. A
`ResizeObserver` gives the canvas real device pixels. While a field is being marked its
count is drawn at the corner where it was begun, away from the finger, and the status line
tells what the stone asks for. That line is always two lines high below the land, so that it never moves during
a drag. Wrong fields are told by a broken border as well as colour.

## Saves

| Key | Value |
|---|---|
| `land-of-inheritance-bests` | the most each land has paid |
| `land-of-inheritance-reached` | how many lands are open |
| `land-of-inheritance-journey` | `{ land, seed, score, marked, corrections, fields }` |
| `land-of-inheritance-scores` | the top five: `[{ name, score, land }]` |
| `land-of-inheritance-name` | the last name used |

If the browser blocks storage they last as long as the page. Fields in a save that could
not have been marked are dropped, and a score higher than the lands before it could have
paid is refused. A top five score nobody signs, or a journey dropped for a new one, is
kept under the last name used.

## Bugs fixed

- No button could be pressed from the keyboard: the land took every `Space` and `Enter`,
  so a player without a mouse could not go on to the next land.
- A field of the right size in the wrong place was given no name, which gave it away.
- The same lands came in the same order on every visit.
- A tap on a stone marked a field of one square, which can never be right.
- A touch taken away by the system left a field half marked under no finger.
- `Ctrl`+`H`, `N` and `R` worked the game as well as the browser.
- New land, or another size, wiped the land at once with no way back.
- Hints took the next field in reading order and gave no reason.
- The canvas was a fixed 460 pixels: blurred on phones, and below the fold on laptops.
- Nothing on the land could be read by a screen reader.
- "Shared out among 17 tribes": fields now have the names of towns and families.

## Assumptions

1. **The name stays.** It is a phrase from the Bible, not a trademark.
2. **Size buttons became a journey.** The three old sizes are lands 1, 6 and 11 on. Any
   land reached can be chosen from the menu.
3. **Lands stay random.** Fixed lands would have taken away something the game had. A new
   land may be asked for at any time, and starts its own count of care and hints.
4. **Names of fields** come from the chapters that divide the land (Joshua 13 to 21). They
   are names only: where they stand on the grid is not a map. Manasseh has families too.
5. **Verses** are from the King James Version, some shortened.
6. **Trying a field of the right size is allowed but not free.** A wrong size is most
   often a slip of the finger, so it costs nothing.
7. **There is no clock.** A perfect journey is therefore possible, and equal scores keep
   the older one ahead.
8. **The branch is `land-of-inheritance-polish`**, as other polished games that kept their
   name have it.
