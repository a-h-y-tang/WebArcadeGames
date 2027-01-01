# Streets of the City: design

## Concept

The two-bat ball game: send the ball back until somebody misses. The game was Pong,
which is a trademark, so it has a new name. The rules and the controls are the same.

Zechariah 8:5 promises a city whose streets are full of children playing, and a ball
sent back and forth between friends fits it. The streets, things standing in them,
the score, the menus and the high scores are new. The folder and the `pong-` storage
keys keep the old name, so links and saves still work.

## Files

| File | What it holds |
|---|---|
| `streets.js` | the twelve streets: friend, verse, speeds, what stands there |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay` and `updateHud` in `ui.js`.

## Mechanics

**Court.** 700 by 500 pixels, as before. The canvas adds a 16 pixel wall above and
below, and is scaled to fit the window.

**Moves.** `step()` cuts time into slices of 4 ms at most. The ball goes under
3 pixels in one, so it cannot jump over a bat or a jar on a slow computer.

**Bats.** Where the ball strikes a bat sets its angle, up to 0.72 radians at the
ends. Each strike makes it 6% quicker, up to the street's `top`.

**Things in the way.** All are round. `bounceOff()` reflects the ball at the same
speed and always leaves it at least half of that along the street, so it cannot go up
and down between two walls. Each bounce is also turned a little by chance, or the
ball could find a loop and stay in it.

**Fairness.** Each thing is set again on the far side, turned half round. Sheep move
only while the ball does.

**Your friend** runs towards the ball when it is coming, no faster than `quick`, and
is out by up to `slip`, a new guess for each strike. Otherwise your friend goes back
to the middle.

**Serves** go to whoever lost the last point, and first to your friend. `wait` holds
the ball before a serve and after a pause; bats can move meanwhile.

**Rallies.** A strike counts only if the other side struck last, so hitting the ball
again off a jar adds nothing. Only ten returns in a point score, so there is no gain
in putting off the end of one.

**Chance.** Everything random goes through `random()`, so `seedRng(n)` replays a match.

**States.** `idle`, `playing`, `paused`, `cleared` (the card between streets) and
`over`, with `won` after the last street.

## Controls

Keys set `held`, and the mouse puts the bat level with itself, anywhere in the window.
A finger moves the bat as far as it moves, from wherever it is put down, so a thumb
below the street hides nothing. The ▲ ▼ buttons come from `shared/touch-controls.js`.

## Screen

The whole street is always shown. Upright phones have the buttons below it, and
sideways ones have them either side. Paving, chalk and walls are painted once for
each street and size.

## Saves

| Key | Value |
|---|---|
| `pong-best` | the longest rally, as in the first game |
| `pong-scores` | the top five: `[{ name, score, street }]` |
| `pong-reached` | how many streets are open |
| `pong-name` | the last name used |

If the browser blocks storage they last as long as the page. A top five score nobody
signs, or a game left halfway, is kept under the last name used. That relies on the
browser saying the page is closing, which a phone may not do for a page it drops while
out of sight.

## Tests

`rules.spec.js` has the rules of play, `streets.spec.js` the twelve streets,
`menus.spec.js` menus, scores, keys and window sizes, and
`streets-of-the-city.touch.spec.js` the phone. Tests turn `autoStep` off and call
`step()` themselves.

`playMatch` in `helpers.js` plays by the keys. It sees the ball 180 ms late, judges a
quick ball worse than a slow one, and sometimes tries for a corner. Over 100 matches a
street it won 93% on the first, about half on the ninth and about 30% on the last, which is
how `quick` and `slip` were set. The suite asks for 4 wins in 20. It is a rough guide:
no person has played the game through.

## Bugs fixed

- `Space` during play started the match again, because Start kept the focus.
- An arrow key while paused threw the match away.
- An arrow still held as the match ended started a new one and skipped the result.
- On a slow computer the ball could go straight through a bat.
- Every match was served and answered the same way.
- The game ran on when its window lost focus, and a key let go meanwhile stayed held.
- The ball was served the instant a point ended.
- `Ctrl+S` moved the bat and was kept from the browser.
- The mouse worked only over the board.
- The board was a fixed 700 pixels wide.
- It did not start when the browser blocked storage.
- Found while building this version: your friend's guess, or the angle off a tub, came
  out the same each time, and a point could go on for ever.

## Assumptions

1. **Children playing ball is the simplest story that fits the rules.** The verse says
   they play, not at what.
2. **Verses are from the King James Version,** which can be quoted freely. Some are
   cut short.
3. **The places are named in the Bible, and their layouts are made up.** No street is
   set inside the temple.
4. **Seven points still win.** A match takes about two minutes.
5. **The old game's friend never misjudged,** so only a steep ball beat it. Now a
   friend can be fooled, more easily in the early streets.
6. **The old best rally is not a score,** so it is shown beside the top five and not in
   it.
7. **Starting from a later street can reach the high scores.** It means fewer streets
   to score in, so it is no advantage.
