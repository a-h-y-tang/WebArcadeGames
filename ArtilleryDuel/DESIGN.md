# Uzziah's Engines: design

## Concept

A duel by turns on 2 Chronicles 26:15. King Uzziah's craftsmen build engines for the
towers of Jerusalem "to shoot arrows and great stones withal". Two crews try theirs
against each other: each sets an angle and a power, allows for the wind, and throws a
stone at the other crew's three painted marks.

It was Artillery Duel: two tanks, one hit to win a round, one hit to lose the game, and
one saved number. The angle, the power, the wind and the turns are the same. Nobody is
shot at now: the marks are boards on posts.

Twelve trials, each at a place named in the chapter, with its verse.

## Files

| File | What it holds |
|---|---|
| `trials.js` | the board's measures and the twelve trials: ground, marks, wind, the rival's error |
| `scores.js` | everything saved in the browser, checked as it is read |
| `game.js` | the rules: `step(ms)` and all state |
| `draw.js` | the picture; reads state, never changes it |
| `ui.js` | HUD, menus, input, fitting the screen, the frame loop |

They are classic scripts loaded in that order, so the tests reach every name.
`game.js` calls `showScreen`, `hideOverlay`, `updateHud` and `tellShot` in `ui.js`, and
otherwise does not touch the page.

## Mechanics

**World.** 500 by 440 units, whatever the size on the screen. Heights are measured up from
`BASE`. The ground is a line through a list of corners.

**Flight.** A stone moves in sub-steps of 4 ms, whatever the length of a frame, so the
same shot always lands in the same place. Gravity pulls it down and wind pushes it along.
It ends on a mark or on the ground; hills and walls are ground. It passes its own side's
marks by.

**Wind** is a whole number from 0 to 9, and the figure shown is exactly the wind that
blows. It holds for a trial until the ninth. From then on it changes each time your turn
comes, so both crews always shoot once in the same wind.

**Turns.** You shoot, it comes down, a rest of 0.6 seconds, the rival aims for 0.9 and
shoots. A side with no marks left has lost.

**The rival** picks one of your standing marks. `solve()` tries real flights at seven
angles until one passes near the middle of it, in the wind there is and over whatever is
in the way. Then its hand strays by a random amount, up to the trial's `err`.

**The last stone's path** stays on the board, so that the next can be better.

**States.** `idle`, `running`, `paused`, `cleared` (the card between trials) and `over`,
with `won` for the last trial.

## Controls

A key press or a touch of the pad moves the aim by one, and holding it repeats. A drag on
the board aims like a sling. A mouse click shoots. A tap by finger does not, because the
Shoot button is there and a stray tap would cost a turn.

## Levels

| Trials | New |
|---|---|
| 1 to 4 | wind from the second; towers |
| 5 to 8 | walls, a mountain and a cliff |
| 9 to 12 | wind that changes each turn |

The marks get smaller and the rival gets better from one four to the next. A test holds
that every mark can be hit, by either side, with a whole-number aim, in the strongest wind
of its trial either way and in none. Another holds the rival's hits, with all your marks
up, between 4 and 32 in a hundred, rising from four to four.

The difficulty was set with a simple computer player that strays, and strays less after
each miss. A middling one won about 9 trials in 10 up to the eighth and about 7 in 10 from
the ninth. **No person's play was measured.**

## Saved in the browser

| Key | What |
|---|---|
| `artillery-duel-scores` | the top five: name, score, trial |
| `artillery-duel-reached` | the furthest trial open |
| `artillery-duel-name` | the last name signed |

If storage is refused, the page keeps them in memory until it is closed.

The first game's `artillery-best` counted rounds, so it cannot join a list of points. It
is left where it is and not shown.

## Bugs fixed

- The rival took no account of the wind, so in a strong one it could hardly hit.
- A faint wind was shown as `→ 0`.
- An arrow key held down as the game ended started a new one at once, so the result could
  go unread. Presses in the first half second after play stops are ignored.
- Holding Space shot again as soon as your turn came.
- The page took browser shortcuts such as Ctrl+P for its own keys.
- Leaving the window left the game running.
- A stone blown off the side was lost even if the wind would have brought it back.
- The board was a fixed 500 by 500, blurred on sharp screens and too tall for a phone held
  sideways.

## Assumptions

- The folder and the catalogue id stay `ArtilleryDuel` and `artillery-duel`, so links go on
  working.
- The Bible does not tell of a contest between crews. That is the game's own.
- Trials have fresh marks for both sides and no lives are carried over: it stays a duel.
- Lost, a trial is tried again with a score of 0. A game may start at any trial reached, so
  the score list shows the trial.
- A top five score that nobody signs is kept under the last name used, or "Friend".
- No sound, like the other games here.
