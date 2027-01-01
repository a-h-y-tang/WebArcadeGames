# Stork in the Heaven: design

## Concept

A landing game: something heavy, one push that follows the way you lean, little fuel,
and a small place to set down. It was called Lunar Lander, the name of an Atari arcade
game, and its README called it a recreation of that game. It has a new name and story. The
rules and the controls are the same: thrust is beating her wings, and fuel is her
strength.

White storks do fly north up the Jordan valley each spring. Jeremiah 8:7 speaks of the
stork who knows her times, and Psalm 104:17 of her house in the fir trees of Lebanon, so
the game goes from one to the other.

The places, nests of different worth, wind, warm air, menus, high scores and the count
before a flight are new. The folder and the `lunar-lander-` storage keys keep the old
name, so links and saves still work.

## Files

| File | What it holds |
|---|---|
| `places.js` | the twelve places: verse, land, nests, wind, warm air and colours |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay`, `updateHud` and `say` in `ui.js`.

## Mechanics

**The sky** is 600 by 500 units, as before, whatever its size on the screen.

**Flying.** `flyFor(ms)` adds up what pulls and pushes her, and moves her. The pull, the
push, the turning speed and the strength used are the old game's. `step` cuts time into
ticks of 10 ms or less, so she cannot pass through a nest between two frames.

**Places.** `layOut()` turns an entry of `PLACES` into `field`. Half the time it is
mirrored, wind and all, so a place is not quite the same twice. Between tries it stays.

**What is solid.** `solidAt(x, y)` is the one answer: under the land, over the roof, or
inside something that holds a nest. `reachAt()` gives the width of a tree, rock or tower
at any height. The picture of rocks and firs uses it too, so they are where they look.

**Touching.** `touch()` looks first for her feet on a nest, then for the ground, then for
her sides and head. On a nest the old limits hold: 0.06 down, 0.03 across and 0.25
radians. `mishap` keeps what went wrong, and the banner says it.

**Phases.** In play, `phase` goes `ready`, `fly`, then `home` or `tumble`. A landing is
scored and the next place opened as `home` begins, before its card.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between places) and `over`,
with `won` after the last place.

**Chance.** Only the mirroring is random. It goes through `random()`, so `seedRng(n)`
repeats it.

## Places

| | Place | New there |
|---|---|---|
| 1 | Elim | still air |
| 2 | Ezion-geber | a breeze |
| 3 | Arnon | ledges in a gorge |
| 4 | En-gedi | rock overhead |
| 5 | Jericho | warm air |
| 6 | Jerusalem | towers close together |
| 7 | Gilead | more wind |
| 8 | Tabor | warm air and wind |
| 9 | Carmel | the strongest wind |
| 10 | Galilee | gusts |
| 11 | Hermon | a cave, and a harder pull |
| 12 | Lebanon | wind, gusts and warm air |

## Screen

The sky is always shown whole, as large as the window allows. Upright phones have the
touch buttons below it, and sideways ones have them either side, with the figures over
the left ones. The land is painted once and kept until the place or the size changes.

The figures to land by have ✓ or ✕ as well as a colour. They are rounded so that
anything over the limit shows as over it.

## Saves

| Key | Value |
|---|---|
| `lunar-lander-scores` | the top five: `[{ name, score, place }]` |
| `lunar-lander-reached` | how many places are open |
| `lunar-lander-name` | the last name used |
| `lunar-lander-best` | the old game's best score: shown under High scores, never written |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` has flying, landing and scoring, `places.spec.js` the twelve places,
`menus.spec.js` menus, scores, keys and window sizes, and
`stork-in-the-heaven.touch.spec.js` the phone. Tests turn `autoStep` off and call
`step()` themselves.

`fly` in `helpers.js` flies a landing using only leaning and beating. It decides about
three or four times a second and misjudges her speed. It must come home to every nest in
at least 5 of 24 tries. It manages 19 of 24 on the plain nest at Elim and 15 at
Lebanon. It is a rough guide: no person has played the game through.

## Bugs fixed

- The pull grew with each level until, at level 20, it was stronger than the thrust and
  no landing was possible.
- A soft landing was meant to earn more, but never did.
- The thrust and turning keys also started a game, so holding one as the last lander
  crashed skipped the result.
- A key held while the window lost focus, or let go after Shift, stayed down.
- The game ran on when its window lost focus.
- A crash gave no reason, and nothing showed how fast was too fast.
- Half the lander could go out of sight at the sides.
- The picture was a fixed 600 by 500 pixels.
- It could not be loaded where the browser blocks storage.

## Assumptions

1. **The simplest story that fits the rules:** a bird that must land softly. A mishap
   costs some feathers and she is not hurt.
2. **She cannot lean past level with the ground.** The lander could turn right over, but
   a bird flying upside down would look wrong, and it was never any use.
3. **Verses are from the King James Version,** which can be quoted freely. Some are cut
   short. Jeremiah 48:28 is spoken to Moab, whose border was the Arnon.
4. **Twelve places and an end,** where the old game went on until you lost.
5. **The old best was scored by other rules,** so it is shown beside the top five and not
   in it.
6. **Starting from a later place is allowed to reach the high scores.** It means fewer
   landings to score in, so it is no advantage.
7. **Saving, menus and screen fitting are the same code as in other games here,** as each
   game is a folder that stands alone.
