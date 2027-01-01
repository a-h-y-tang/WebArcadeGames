# As Birds Flying: design

## Concept

Flap to fly, and win a meeting by being higher. The game was Joust, with riders over
lava; the name belongs to an arcade game, so it has a new one. The flight, the
height rule, the eggs and the controls are the same.

Isaiah 31:5 likens the LORD's care of Jerusalem to birds flying over it. The swallow
that nests at the altars (Psalm 84:3) wins back eggs that birds of prey have taken.
The twelve places, the kite and the hawk, moving ledges, rising water, shelter, the
row of eggs, the menus and the high scores are new. The folder and the `joust-`
storage keys keep the old name, so links and saved best scores still work.

## Files

| File | What it holds |
|---|---|
| `places.js` | the twelve places: verse, ledges, flock, pace, light |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it (it owns the camera) |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**World.** 700 by 500 units, joined at the sides. Positions are centres.
`acrossTo(a, b)` is the shorter way round, and everything that compares two places
uses it, so meetings and ledges work across the seam.

**Time.** `step(ms)` is cut into ticks of 10 ms at most. Nothing can move further in
a tick than a ledge is thick.

**Ledges** are solid from above only. `glide()` moves the swallow, the birds and the
eggs alike, lands them, and carries them on a ledge that swings.

**Birds** come down from the top, on the far side from the swallow, up to `air` at
once. Every second or so a bird decides whether to make for the swallow (`bold`) or
go its own way. Its kind says how far above the swallow it aims to be. Birds never
fly above `BIRD_TOP`, and the swallow can, so there is always room to get above one.

**Meetings.** More than `HEIGHT_EDGE` (8) higher wins. A win lifts the swallow
slightly, and the egg cannot be gathered for the first 350 ms, so it has to be
followed.

**Eggs.** One left lying for `snatch` ms becomes a raven worth nothing. Its egg still
counts, once. So the points in a place are limited, and waiting never pays.

**Losing.** The swallow goes back to its nest with `SHELTER_MS` of shelter. The birds
and eggs stay as they were.

**Chance.** Everything random goes through `random()`, so `seedRng(n)` replays a place.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between places) and
`over`, with `won` after the last place.

## Screen

The board always shows the full height of the sky. A wide window shows its full
width too. A narrow one shows down to 440 units of it, and the camera follows the
swallow; otherwise a bird on an upright phone would be 19 pixels wide. `wrapped()`
paints each thing wherever it shows, and the hills and waves are whole sine waves,
so the seam cannot be seen. Upright phones have the touch buttons below the board,
and sideways ones have them either side.

## Saves

| Key | Value |
|---|---|
| `joust-best` | best score, from before the list existed |
| `joust-scores` | the top five: `[{ name, score, place }]` |
| `joust-reached` | how many places are open |
| `joust-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score
nobody signs, or a game left halfway, is kept under the last name used.

## Tests

`rules.spec.js` has the rules of play, `places.spec.js` the twelve places,
`menus.spec.js` menus, scores, keys and window sizes, and
`as-birds-flying.touch.spec.js` the phone. Tests turn `autoStep` off and call
`step()` themselves.

`playPlace` in `helpers.js` plays through the controls with slow reactions and a poor
eye for height. It must clear every place in at least three of 24 tries. It clears
the first nearly nine times in ten and the last about once in seven, which is how
the flocks and their pace were set.

## Bugs fixed

- The swallow could fly out of the top of the board and stay there.
- After a lost life a bird could be waiting on the start ledge and take the next one.
- An egg dropped on to the player and was gathered at once.
- On a slow frame a fast fall went through a ledge.
- Birds on opposite sides of the seam passed through each other.
- Leaving eggs to hatch and beating the bird again paid without limit.
- A steering key still held was forgotten after a lost life.
- Switching window with a key down left the player steering, and the game running.
- A key pressed just as the game ended skipped the result.
- The birds came in the same way every time the page was opened.
- The board was a fixed 700 pixels wide.

## Assumptions

1. **The simplest story that fits the rules:** robbed nests. Isaiah's verse is about
   the LORD's care; the swallow does not stand for him.
2. **Verses are from the King James Version,** which can be quoted freely. Some are
   cut short.
3. **The places are real, and their layouts are not.** Water runs below all of them.
4. **Twelve places replace the endless waves,** so a game can be finished. The old
   best score is kept, though it was earned under other rules.
5. **Starting from a later place is allowed to reach the high scores.** It means
   fewer places to score in, so it is no advantage.
6. **`Space` starts, goes on and flaps.** Presses in the half second after play stops
   are ignored, as is a key held from before.
